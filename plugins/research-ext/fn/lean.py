# Lean 4 and Mathlib for the researcher: a formal proof checked by Lean's kernel. Runs in a container of its own image (python:3.12 —
# it has git and curl), never on this computer itself. The first use installs elan, the Lean toolchain of Mathlib's newest release and
# Mathlib's compiled library (its cache) into the function's volume /opt/lean (kept, and fast; without it the session's folder) — about
# 11 GB and some 15 minutes, in the background: "status" says how far it is.
# A check compiles the code against Mathlib on its own and says every error, warning and `sorry`. For the theorems it names, a small Lean
# program of the check's own then reads the compiled file — without running any of it — and says what each is and which axioms it rests
# on, and Lean's leanchecker replays the file through the kernel. Code that would run programs while it is compiled (IO, Lean's
# meta-programming, unsafe, native code) is not run at all: it could change the checker. A clean check of a finding's theorems — no
# error, no sorry, theorems of this file, only Lean's standard axioms, the kernel's replay passed — marks that finding checked in Lean,
# with the code.
# inputs: { action?: "check" | "status" | "setup", code?, theorems?: "name, name", finding?, purpose? }
import json
import os
import re
import secrets
import shutil
import subprocess
import time

if not (os.path.exists("/.dockerenv") or os.path.exists("/run/.containerenv")):
    raise RuntimeError("lean runs only in a container: start Docker (the function brings its own image).")
if not shutil.which("git") or not shutil.which("curl"):
    raise RuntimeError("lean needs git and curl in its container (its image is python:3.12).")

FINDINGS = "@research-ext.i3"
# (the volume the manifest declares; a Zeff without volumes keeps it in the session's folder — slow where that folder is shared from
# Windows or macOS)
ROOT = "/opt/lean" if os.path.ismount("/opt/lean") else os.path.join(os.getcwd(), "lean")
ELAN = os.path.join(ROOT, "elan")
PROJ = os.path.join(ROOT, "proj")
LOG = os.path.join(ROOT, "setup.log")
READY = os.path.join(ROOT, "ready.json")
PID = os.path.join(ROOT, "setup.pid")
TOOL = os.path.join(PROJ, ".lake", "build", "bin", "zeffaxioms")
CHECKS = "/tmp/zeff-lean"
CHECK_SECONDS = 420
STANDARD = {"propext", "Classical.choice", "Quot.sound"}
# What would run programs while the file is compiled — they could change the checker itself — or get a proof past the kernel. Matched
# in the whole code, comments too (a word in a comment is refused as well: say it otherwise).
RUNS_CODE = [
    (r"\bIO\b|BaseIO|\bEIO\b", "IO"),
    (r"Elab|\belab|_elab\b|MetaM|CoreM|TacticM", "Lean's meta-programming (elab, Elab, MetaM, CoreM, TacticM)"),
    (r"\brun_(cmd|elab|meta|tac)\b", "run_cmd, run_elab, run_meta, run_tac"),
    (r"\bd?simproc\b|simproc_decl", "simprocs"),
    (r"\b(builtin_)?initialize\b", "initialize"),
    (r"\bunsafe\b", "unsafe"),
    (r"implemented_by|\bextern\b", "implemented_by, extern"),
    (r"native_decide|\bnative\b|reduceBool", "native code (native_decide, decide +native: the compiler is trusted, not the kernel)"),
    (r"skipKernelTC|addDeclWithoutChecking|\bdebug\.", "switching the kernel's check off"),
    (r"@\[\s*(tactic|init|command_parser|term_parser)\b", "attributes that run code"),
]
os.makedirs(ROOT, exist_ok=True)
ENV = dict(
    os.environ,
    ELAN_HOME=ELAN,
    PATH=os.path.join(ELAN, "bin") + ":" + os.environ.get("PATH", ""),
    XDG_CACHE_HOME=os.path.join(ROOT, "cache"),
    ROOT=ROOT,
    PROJ=PROJ,
    READY=READY,
    GIT_CONFIG_COUNT="1",
    GIT_CONFIG_KEY_0="safe.directory",
    GIT_CONFIG_VALUE_0="*",
    # (the container may not change a file's owner: tar would fail on the owners stored in an archive)
    TAR_OPTIONS="--no-same-owner",
)

# The check's own program: loads a compiled module without running any of its code and, for each name asked, finds the declaration
# among the module's own (not one it imports) — its kind and the axioms it rests on. One JSON object a line.
AXIOMS_TOOL = r"""import Lean
open Lean

abbrev M := StateT Environment IO
instance : MonadEnv M where
  getEnv := get
  modifyEnv f := modify f

def main (args : List String) : IO UInt32 := do
  match args with
  | [] => IO.eprintln "usage: zeffaxioms Module name…"; return 2
  | mod :: names =>
    initSearchPath (← findSysroot)
    let modName := mod.toName
    let env ← importModules #[{ module := modName }] {} (loadExts := false)
    let some idx := env.getModuleIdx? modName | IO.println (Json.compress (Json.mkObj [("module", Json.str mod)])); return 3
    let own := env.header.moduleData[idx.toNat]!.constNames
    for n in names do
      let target := n.toName
      let hits := own.filter fun c => c == target || target.isSuffixOf c
      match hits.toList with
      | [c] =>
        let kind := match env.find? c with
          | some (.thmInfo _) => "theorem" | some (.axiomInfo _) => "axiom" | some (.defnInfo _) => "def"
          | some (.opaqueInfo _) => "opaque" | some _ => "other" | none => "none"
        let axs : Array Name ← StateT.run' (collectAxioms (m := M) c) env
        IO.println (Json.compress (Json.mkObj [("name", Json.str n), ("full", Json.str c.toString), ("kind", Json.str kind), ("axioms", Json.arr (axs.map fun a => Json.str a.toString))]))
      | cs => IO.println (Json.compress (Json.mkObj [("name", Json.str n), ("matches", Json.arr (cs.toArray.map fun c => Json.str c.toString))]))
    return 0
"""
LAKE_EXE = '\n[[lean_exe]]\nname = "zeffaxioms"\nroot = "ZeffAxioms"\n'

SETUP = r"""set -euo pipefail
step() { echo "== $*"; }
cd "$ROOT"
step "elan"
if [ ! -x "$ELAN_HOME/bin/elan" ]; then
  curl -sSfL https://raw.githubusercontent.com/leanprover/elan/master/elan-init.sh -o elan-init.sh
  sh elan-init.sh -y --default-toolchain none --no-modify-path
fi
mkdir -p "$PROJ" && cd "$PROJ"
if [ ! -f lakefile.toml ]; then
  step "Mathlib's newest release"
  REV=$(git ls-remote --tags --refs https://github.com/leanprover-community/mathlib4 | sed -E 's|.*refs/tags/||' | grep -E '^v4\.[0-9]+\.[0-9]+$' | sort -V | tail -1 || true)
  [ -n "$REV" ] || REV=master
  curl -sSfL "https://raw.githubusercontent.com/leanprover-community/mathlib4/$REV/lean-toolchain" -o lean-toolchain
  printf 'name = "research"\n\n[[require]]\nname = "mathlib"\ngit = "https://github.com/leanprover-community/mathlib4"\nrev = "%s"\n' "$REV" > lakefile.toml
  echo "$REV" > mathlib-rev
fi
step "Lean $(cat lean-toolchain)"
elan toolchain install "$(cat lean-toolchain)"
step "Mathlib's sources"
lake update
step "Mathlib's compiled library (the largest part)"
lake exe cache get
step "a first check"
printf 'import Mathlib.Tactic.NormNum\n\ntheorem two_add_two : (2 : Nat) + 2 = 4 := by norm_num\n' > Ready.lean
lake env lean Ready.lean
rm -f Ready.lean
step "the check's own program"
grep -q zeffaxioms lakefile.toml || printf '%s' "$LAKE_EXE" >> lakefile.toml
lake build zeffaxioms
rm -rf "$XDG_CACHE_HOME"
printf '{"mathlib": "%s", "toolchain": "%s", "at": "%s"}\n' "$(cat mathlib-rev)" "$(cat lean-toolchain)" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$READY"
step "ready"
"""


def ready():
    try:
        with open(READY) as f:
            return json.load(f)
    except Exception:
        return None


def installing():
    try:
        with open(PID) as f:
            pid = int(f.read().strip())
        with open(f"/proc/{pid}/cmdline", "rb") as f:
            return b"setup.sh" in f.read()
    except Exception:
        return False


def log_tail(n=25):
    try:
        with open(LOG, encoding="utf-8", errors="replace") as f:
            lines = [l[-400:] for l in f.read().splitlines()]
    except Exception:
        return [], ""
    steps = [l[3:] for l in lines if l.startswith("== ")]
    return lines[-n:], steps[-1] if steps else ""


def write_tool():
    """The check's own program in the project (and in its lakefile); True when it was already there as it is."""
    os.makedirs(PROJ, exist_ok=True)
    src = os.path.join(PROJ, "ZeffAxioms.lean")
    try:
        with open(src, encoding="utf-8") as f:
            same = f.read() == AXIOMS_TOOL
    except OSError:
        same = False
    if not same:
        with open(src, "w", encoding="utf-8") as f:
            f.write(AXIOMS_TOOL)
    lakefile = os.path.join(PROJ, "lakefile.toml")
    if os.path.exists(lakefile):
        with open(lakefile, encoding="utf-8") as f:
            listed = "zeffaxioms" in f.read()
        if not listed:
            with open(lakefile, "a", encoding="utf-8") as f:
                f.write(LAKE_EXE)
            same = False
    return same


def start():
    if installing():
        return False
    write_tool()
    script = os.path.join(ROOT, "setup.sh")
    with open(script, "w") as f:
        f.write(SETUP)
    with open(LOG, "a") as log:
        log.write(f"\n--- setup {time.strftime('%Y-%m-%d %H:%M:%S')}\n")
        log.flush()
        p = subprocess.Popen(["bash", script], cwd=ROOT, env=dict(ENV, LAKE_EXE=LAKE_EXE), stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, start_new_session=True)
    with open(PID, "w") as f:
        f.write(str(p.pid))
    return True


def where_it_stands(started=False):
    tail, step = log_tail()
    busy = installing()
    failed = not busy and not started and not ready() and os.path.exists(LOG)
    return {
        "ready": False,
        "installing": busy,
        "started": started,
        "step": step,
        "failed": failed,
        "log": "\n".join(tail)[-3000:],
        "note": (
            "Lean and Mathlib are being installed in the function's container (about 11 GB, some 15 minutes the first time): ask again with action \"status\". Meanwhile reason and compute as usual."
            if busy or started
            else 'The install stopped before it was done — see the log; action "setup" starts it again (it goes on where it can).'
            if failed
            else 'Lean is not installed yet: action "setup" (or a check) installs it.'
        ),
    }


action = str(inputs.get("action") or "check").strip().lower()
if action not in ("check", "status", "setup"):
    raise ValueError('action is "check", "status" or "setup".')
info = ready()
if not info:
    return where_it_stands(started=start() if action in ("check", "setup") else False)
if action != "check":
    return {"ready": True, **info, "installing": False}

code = str(inputs.get("code") or "")
if not code.strip():
    raise ValueError("lean: give the code — a Lean 4 file, its imports first (import only the parts of Mathlib you need).")
if len(code) > 200_000:
    raise ValueError("lean: that file is too long — split it.")
names = [n for n in re.split(r"[,\s]+", str(inputs.get("theorems") or "")) if n]
for n in names:
    if not re.fullmatch(r"[^\s,;#()\[\]{}\"`]{1,200}", n):
        raise ValueError(f"theorems: names of theorems, comma separated — not {n[:40]!r}.")
finding = str(inputs.get("finding") or "").strip().lstrip("#")
if finding and not re.fullmatch(r"\d+", finding):
    raise ValueError("finding: a finding's id.")
base = {"purpose": str(inputs.get("purpose") or "")[:300], "ready": True, "mathlib": info.get("mathlib"), "toolchain": info.get("toolchain")}

refused = [why for pattern, why in RUNS_CODE if re.search(pattern, code)]
if refused:
    return {
        **base,
        "ok": False,
        "clean": False,
        "ran": False,
        "verdict": "Not run: the code uses " + "; ".join(refused) + ". Lean code here is definitions, statements and proofs — nothing that runs programs while it is compiled, or gets past the kernel (to compute, use compute).",
        "marked": None,
    }

t0 = time.time()


def left():
    return max(5, CHECK_SECONDS - (time.time() - t0))


def memory_full():
    """Whether the container came to its memory limit (cgroup v2): Lean then pages its library in and out and crawls."""
    try:
        limit = open("/sys/fs/cgroup/memory.max").read().strip()
        peak = int(open("/sys/fs/cgroup/memory.peak").read().strip())
        return limit != "max" and peak >= int(limit) * 0.97, int(limit) // 2**20 if limit != "max" else None
    except Exception:
        return False, None


MEMORY_HINT = "import only the parts of Mathlib you need (import Mathlib whole needs more), or raise the Notebook's memory limit in Settings → Notebook"


def lake_env(args, extra_path=None):
    """A program in the project's environment (Mathlib on LEAN_PATH), with the check's folder added to LEAN_PATH."""
    cmd = ["lake", "env"] + (["sh", "-c", 'LEAN_PATH="$LEAN_PATH:$0" exec "$@"', extra_path] if extra_path else []) + args
    r = subprocess.run(cmd, cwd=PROJ, env=ENV, capture_output=True, text=True, timeout=left())
    return r.returncode, (r.stdout or "") + (r.stderr or "")


shutil.rmtree(CHECKS, ignore_errors=True)
module = f"Check{secrets.token_hex(6)}"
folder = os.path.join(CHECKS, module)
os.makedirs(folder)
path = os.path.join(folder, f"{module}.lean")
with open(path, "w", encoding="utf-8") as f:
    f.write(code.rstrip("\n") + "\n")
timed_out = False
found, missing, ambiguous, kernel = {}, [], [], None
try:
    exit_code, out = lake_env(["lean", "-R", folder, "-o", os.path.join(folder, f"{module}.olean"), path])
    head = re.compile(r"^[^\n]*" + re.escape(module) + r"\.lean:(\d+):(\d+): (error|warning|info)(?:\([^)\n]*\))?: ?", re.M)
    hits = list(head.finditer(out))
    messages = []
    for i, m in enumerate(hits):
        end = hits[i + 1].start() if i + 1 < len(hits) else len(out)
        messages.append({"line": int(m.group(1)), "column": int(m.group(2)), "severity": m.group(3), "text": out[m.end():end].strip()[:3000]})
    errors = [m for m in messages if m["severity"] == "error"]
    warnings = [m for m in messages if m["severity"] == "warning"]
    ok = exit_code == 0 and not errors
    if ok and names:
        if not write_tool() or not os.path.exists(TOOL):
            r = subprocess.run(["lake", "build", "zeffaxioms"], cwd=PROJ, env=ENV, capture_output=True, text=True, timeout=left())
            if r.returncode != 0 or not os.path.exists(TOOL):
                raise RuntimeError("The check's own program could not be built: " + ((r.stdout or "") + (r.stderr or ""))[-1500:])
        tool_exit, tool_out = lake_env([TOOL, module] + names, extra_path=folder)
        for line in tool_out.splitlines():
            try:
                x = json.loads(line)
            except ValueError:
                continue
            if not isinstance(x, dict) or "name" not in x:
                continue
            if "full" in x:
                found[x["name"]] = {"full": x["full"], "kind": x.get("kind"), "axioms": list(x.get("axioms") or [])}
            elif x.get("matches"):
                ambiguous.append(f"{x['name']} ({', '.join(x['matches'][:5])})")
            else:
                missing.append(x["name"])
        if tool_exit != 0 or any(n not in found and n not in missing and not any(a.startswith(n + " ") for a in ambiguous) for n in names):
            raise RuntimeError("The check's own program did not answer for every theorem: " + tool_out[-1500:])
except subprocess.TimeoutExpired:
    timed_out = True
    exit_code, out, messages, errors, warnings, ok = None, "", [], [], [], False
seconds = round(time.time() - t0, 1)
full, limit = memory_full()
if timed_out:
    shutil.rmtree(CHECKS, ignore_errors=True)
    why = f"the container came to its memory limit ({limit} MB): {MEMORY_HINT}" if full else "import less of Mathlib, or split the proof"
    return {**base, "ok": False, "clean": False, "verdict": f"Lean took longer than {CHECK_SECONDS} seconds — {why}.", "seconds": seconds, "marked": None}

axioms = {v["full"]: v["axioms"] for v in found.values()}
sorry = sum(1 for m in warnings if "sorry" in m["text"]) + sum(1 for ax in axioms.values() if "sorryAx" in ax)
not_theorems = [f"{n} is {'an' if v['kind'] in ('axiom', 'opaque', 'other') else 'a'} {v['kind']}" for n, v in found.items() if v["kind"] != "theorem"]
beyond = {k: [a for a in ax if a not in STANDARD and a != "sorryAx"] for k, ax in axioms.items()}
beyond = {k: v for k, v in beyond.items() if v}
memory = exit_code in (137, -9) or "out of memory" in out.lower() or (full and not ok)
clean = ok and bool(names) and not missing and not ambiguous and not not_theorems and not beyond and sorry == 0
if clean:
    try:
        k_exit, k_out = lake_env(["leanchecker", module], extra_path=folder)
        kernel = {"ok": k_exit == 0 and "exception" not in k_out.lower(), "output": k_out.strip()[-1500:]}
    except subprocess.TimeoutExpired:
        kernel = {"ok": False, "output": f"leanchecker took longer than the check's {CHECK_SECONDS} seconds"}
    clean = kernel["ok"]
seconds = round(time.time() - t0, 1)
shutil.rmtree(CHECKS, ignore_errors=True)

why = []
if memory:
    why.append(f"Lean ran out of memory{f' ({limit} MB)' if limit else ''}: {MEMORY_HINT}")
if errors:
    why.append(f"{len(errors)} error(s)")
if exit_code not in (0, 1) and not memory and not errors:
    why.append(f"Lean ended with code {exit_code}")
if sorry:
    why.append("it uses sorry")
if not names:
    why.append("no theorem named (theorems) — nothing to mark as checked")
if missing:
    why.append(f"not a theorem of this file: {', '.join(missing)}")
if ambiguous:
    why.append(f"more than one declaration of that name: {'; '.join(ambiguous)} — give the full name")
if not_theorems:
    why.append("not theorems: " + "; ".join(not_theorems))
if beyond:
    why.append("axioms beyond Lean's standard ones: " + "; ".join(f"{k}: {', '.join(v)}" for k, v in beyond.items()))
if kernel and not kernel["ok"]:
    why.append("Lean's kernel, replaying the file (leanchecker), rejects it: " + kernel["output"][-600:])

marked = None
if finding and clean:
    note = f"Lean {info.get('toolchain', '').split(':')[-1]} · Mathlib {info.get('mathlib', '')} · " + "; ".join(f"{k}: {', '.join(v) or 'no axioms'}" for k, v in axioms.items()) + f" · kernel replay passed · {time.strftime('%Y-%m-%d %H:%M')}"
    zeff.update_row(FINDINGS, int(finding), {"Lean": "Checked", "Formal": code[:40000], "LeanNote": note[:1000]})
    marked = int(finding)

return {
    **base,
    "ok": ok,
    "clean": clean,
    "verdict": "Checked by Lean's kernel: no error, no sorry, theorems of this file resting only on Lean's standard axioms, and the kernel's replay passed." if clean else "Not a checked proof: " + "; ".join(why) + ".",
    "errors": errors[:20],
    "warnings": warnings[:20],
    "sorry": sorry,
    "theorems": found,
    "marked": marked,
    "notMarked": None if marked or not finding else "the check wasn't clean — the finding stays as it is",
    "seconds": seconds,
    "output": "" if clean else out[-4000:],
}
