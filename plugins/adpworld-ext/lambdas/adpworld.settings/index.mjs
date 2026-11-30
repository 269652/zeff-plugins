const SIGNIN = "https://online.emea.adp.com/signin/v1/?APPID=ADPworld&productId=d3012000-a7b7-6167-e053-f282530b58ef";
const PAYSLIPS = "https://adpworld.adp.com/ADPWorld/";

/** The plugin's two addresses (its settings, else the defaults) — https only. */
export async function handler(_event, context) {
  const url = (v, d) => (/^https:\/\/\S+$/i.test(String(v ?? "").trim()) ? String(v).trim() : d);
  const de = String(context.language ?? "").startsWith("de");
  return {
    signinUrl: url(context.secrets?.SIGNIN_URL, SIGNIN),
    payslipUrl: url(context.secrets?.PAYSLIP_URL, PAYSLIPS),
    notRunning: de ? "Der Automations-Chrome läuft nicht. Nicht synchronisiert." : "The automation Chrome isn't running. Not synced.",
  };
}
