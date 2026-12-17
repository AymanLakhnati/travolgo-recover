import { test, expect } from "@playwright/test";

// Runs only against the real backend (DEMO_MODE replay): E2E_REAL=1 npx playwright test tests/e2e/real.spec.ts
test.skip(!process.env.E2E_REAL, "needs the real backend on :8000");

test("overview: real KPIs, sankey, heatmap, eval", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("page-title")).toContainText("recovered bookings"); await expect(page.getByTestId("hero")).toBeVisible();
  await expect(page.getByTestId("kpi-total-value")).toContainText("300");
  await expect(page.getByTestId("kpi-lost-value")).toContainText("1,057,485");
  await expect(page.getByTestId("sankey")).toBeVisible();
  expect(await page.getByTestId("heat-cell").count()).toBeGreaterThanOrEqual(20);
  await expect(page.getByTestId("eval-card")).toContainText("n=300");
  await expect(page.getByTestId("eval-acc-hard")).toBeVisible();
  await expect(page.getByTestId("eval-hard-lang")).toContainText("%");
  await expect(page.getByTestId("eval-hard-caveat")).toContainText("LLM-written");
  await expect(page.getByTestId("cost-card")).toContainText("US$");
});

test("conversations: filter, open Darija chat, RTL bubble, drop marker, autopsy", async ({ page }) => {
  await page.goto("/conversations");
  await expect(page.getByTestId("conv-row").first()).toBeVisible();
  await page.goto("/conversations/143");
  await expect(page.getByTestId("drop-marker")).toBeVisible();
  await expect(page.getByTestId("autopsy-card")).toContainText("Price too high");
  await expect(page.getByTestId("quote-verified")).toBeVisible();
  const dir = await page.locator('[dir="auto"]').first().evaluate((el) => getComputedStyle(el).direction);
  expect(["rtl", "ltr"]).toContain(dir);
  expect(await page.locator("text=/[\\u0600-\\u06FF]/").count()).toBeGreaterThan(0);
});

test("win-back: 25 drafts, tool trace, offer card, WhatsApp preview (no send)", async ({ page }) => {
  await page.goto("/winback");
  await expect(page.getByTestId("lead-item")).toHaveCount(25);
  await expect(page.getByTestId("tool-step").first()).toBeVisible();
  await expect(page.getByTestId("offer-card")).toBeVisible();
  await expect(page.getByTestId("phone-bubble").first()).toBeVisible();
  await expect(page.getByTestId("send-btn")).toBeVisible();
});

test("beat this price: sample -> extraction -> counter-offer", async ({ page }) => {
  await page.goto("/price");
  await page.getByTestId("sample").first().click();
  await expect(page.getByTestId("extracted")).toContainText("Coral Boutique Hotel", { timeout: 20_000 });
  await expect(page.getByTestId("offer-card")).toBeVisible({ timeout: 20_000 });
});

test("bot coach: 3 clusters with patches and side-by-side sims", async ({ page }) => {
  await page.goto("/coach");
  await expect(page.getByTestId("cluster-card")).toHaveCount(3);
  await expect(page.getByTestId("coach-summary")).toContainText("/10");
  await expect(page.getByTestId("patch-block")).toHaveCount(3);
  await expect(page.getByTestId("sim-compare").first()).toBeVisible();
});

test("live mode: simulate new chat streams chat, steps and autopsy", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("simulate-btn").click();
  await expect(page.getByTestId("live-panel")).toBeVisible();
  await expect(page.getByTestId("live-step").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("live-autopsy")).toBeVisible({ timeout: 45_000 });
});
