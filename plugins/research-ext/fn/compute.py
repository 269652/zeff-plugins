# The researcher's computation: its Python run in the Notebook's container — never on this computer itself (the code is written by an
# AI that reads the web). sympy, mpmath and numpy are put into the session's folder on first use (that needs the containers' network;
# without it the standard library is there: fractions, decimal, math, itertools).
# inputs: { code: Python — print what matters, or set `result`; purpose: one line }
import contextlib
import io
import os
import subprocess
import sys
import time
import traceback

if not (os.path.exists("/.dockerenv") or os.path.exists("/run/.containerenv")):
    raise RuntimeError("compute runs only in a container: set the Notebook's Python to Docker (Settings → Notebook) and start Docker.")

code = str(inputs.get("code") or "")
if not code.strip():
    raise ValueError("compute: give the code.")

LIBS = os.path.join(os.getcwd(), ".research-libs")
WANT = ["sympy", "mpmath", "numpy"]
if LIBS not in sys.path:
    sys.path.insert(0, LIBS)


def have(name):
    try:
        __import__(name)
        return True
    except Exception:
        return False


note = ""
missing = [m for m in WANT if not have(m)]
if missing:
    try:
        r = subprocess.run([sys.executable, "-m", "pip", "install", "--quiet", "--disable-pip-version-check", "--no-input", "--target", LIBS, *missing], capture_output=True, text=True, timeout=240)
        if r.returncode != 0:
            note = f"{', '.join(missing)} could not be installed: {(r.stderr or r.stdout).strip()[-400:]}"
    except Exception as e:
        note = f"{', '.join(missing)} could not be installed: {e}"
    import importlib

    importlib.invalidate_caches()

ns = {"__name__": "__research__"}
out = io.StringIO()
t0 = time.time()
error = None
try:
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        exec(compile(code, "<research>", "exec"), ns)
except BaseException:
    error = traceback.format_exc(limit=8)[-4000:]
printed = out.getvalue()
result = ns.get("result")
return {
    "purpose": str(inputs.get("purpose") or "")[:300],
    "ok": error is None,
    "printed": printed[-8000:],
    "result": None if result is None else repr(result)[:6000],
    "error": error,
    "seconds": round(time.time() - t0, 2),
    "libraries": {m: have(m) for m in WANT},
    "note": note,
}
