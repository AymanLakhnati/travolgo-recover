import { test } from "@playwright/test";
import path from "path";

const OUT = path.resolve(__dirname, "../../../docs/screenshots");
const real = !!process.env.E2E_REAL;
test.skip(!process.env.SHOTS, "screenshots only with SHOTS=1");
test.use({ viewport: { width: 1440, height: 900 } });
const settle = (ms = 1800) => new Promise((r) => setTimeout(r, ms));

test("screenshots", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/"); await settle(2500);
  await page.screenshot({ path: `${OUT}/overview.png`, fullPage: true });
  await page.goto(real ? "/conversations/143" : "/conversations/33");
  if (real) { await settle(1500); }
  await settle(); await page.screenshot({ path: `${OUT}/conversation.png` });
  await page.goto("/winback"); await settle(2000); await page.screenshot({ path: `${OUT}/winback.png`, fullPage: true });
  await page.goto("/price"); await settle(800); await page.getByTestId("sample").first().click();
  await page.getByTestId("extracted").waitFor({ timeout: 20000 }); await settle(1800);
  await page.screenshot({ path: `${OUT}/price.png`, fullPage: true });
  await page.goto("/coach"); await settle(2000); await page.screenshot({ path: `${OUT}/coach.png`, fullPage: true });
  await page.goto("/"); await settle(800); await page.getByTestId("simulate-btn").click();
  await page.getByTestId("live-autopsy").waitFor({ timeout: 40000 }); await settle(1500);
  await page.screenshot({ path: `${OUT}/live.png` });
  await page.goto("/conversations"); await settle(); await page.screenshot({ path: `${OUT}/conversations.png` });
});
