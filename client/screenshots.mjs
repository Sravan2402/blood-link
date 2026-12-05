import lambdaChromium from "@sparticuz/chromium";
import { chromium as engine } from "playwright-core";
import { mkdirSync } from "fs";

const OUT = "/home/user/blood-link/screenshots";
mkdirSync(OUT, { recursive: true });

const APP = "http://localhost:5001";

function session(role, name, extra = {}) {
  const user = {
    full_name: name,
    email: `${role.toLowerCase()}@demo.test`,
    phone: "+91 98480 12345",
    role,
    profile_image: null,
    is_verified: true,
    ...extra,
  };
  return {
    token: `demo-${role}-${Date.now()}`,
    user: JSON.stringify(user),
  };
}

const SHOTS = [
  { file: "01-login.png", url: "/#/login", auth: null, width: 1440, height: 900 },
  { file: "02-donor-dashboard.png", url: "/#/app/dashboard", auth: session("DONOR", "Ravi Kumar", { blood_group: "O+" }), width: 1440, height: 900 },
  { file: "03-donor-map.png", url: "/#/app/map", auth: session("DONOR", "Ravi Kumar", { blood_group: "O+" }), width: 1440, height: 900 },
  { file: "04-hospital-request-tracking.png", url: "/#/app/request-tracking", auth: session("HOSPITAL", "City Care Hospital"), width: 1440, height: 900 },
  { file: "05-hospital-reports.png", url: "/#/app/reports", auth: session("HOSPITAL", "City Care Hospital"), width: 1440, height: 900 },
  { file: "06-bloodbank-stock-alerts.png", url: "/#/app/stock-alerts", auth: session("BLOOD_BANK", "Red Life Blood Bank", { blood_bank_name: "Red Life Blood Bank", registration_number: "BB-2021-0042" }), width: 1440, height: 900 },
  { file: "07-bloodbank-expiring.png", url: "/#/app/expiring-stock", auth: session("BLOOD_BANK", "Red Life Blood Bank", { blood_bank_name: "Red Life Blood Bank", registration_number: "BB-2021-0042" }), width: 1440, height: 900 },
  { file: "08-admin-reported-requests.png", url: "/#/app/reported-requests", auth: session("ADMIN", "Platform Admin"), width: 1440, height: 900 },
  { file: "09-settings-privacy.png", url: "/#/app/settings", auth: session("DONOR", "Ravi Kumar", { blood_group: "O+" }), width: 1440, height: 900, fullPage: true },
  { file: "10-mobile-donor.png", url: "/#/app/dashboard", auth: session("DONOR", "Ravi Kumar", { blood_group: "O+" }), width: 390, height: 844, dsf: 2 },
];

const browser = await engine.launch({
  executablePath: await lambdaChromium.executablePath(),
  args: lambdaChromium.args,
  headless: true,
});

for (const shot of SHOTS) {
  const ctx = await browser.newContext({
    viewport: { width: shot.width, height: shot.height },
    deviceScaleFactor: shot.dsf || 1.5,
  });
  if (shot.auth) {
    await ctx.addInitScript(({ token, user }) => {
      localStorage.setItem("token", token);
      localStorage.setItem("demoUser", user);
    }, shot.auth);
  }
  const page = await ctx.newPage();
  try {
    await page.goto(APP + shot.url, { waitUntil: "networkidle", timeout: 25000 });
    await page.waitForTimeout(1200); // let charts/spinners settle
    await page.screenshot({ path: `${OUT}/${shot.file}`, fullPage: !!shot.fullPage });
    console.log("captured", shot.file);
  } catch (err) {
    console.log("FAILED", shot.file, err.message.split("\n")[0]);
  }
  await ctx.close();
}

await browser.close();
console.log("DONE");
