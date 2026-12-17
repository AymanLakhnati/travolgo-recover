import { test, expect } from "@playwright/test";

test.skip(!!process.env.E2E_REAL, "mock-fixture assertions; real-data spec is real.spec.ts");

test("overview shows KPIs, sankey, heatmap, eval and cost", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("health-badge")).toContainText(/Demo replay|Live Claude/);
  await expect(page.getByTestId("kpi-total-value")).toHaveText("300", { timeout: 5000 });
  await expect(page.getByTestId("kpi-rate-value")).toContainText("65.3%");
  await expect(page.getByTestId("kpi-lost-value")).toContainText("MAD");
  await expect(page.getByTestId("sankey")).toBeVisible();
  await expect(page.getByTestId("sankey").locator("text").filter({ hasText: "Price too high" }).first()).toBeVisible();
  expect(await page.getByTestId("heat-cell").count()).toBeGreaterThanOrEqual(20);
  await expect(page.getByTestId("eval-card")).toContainText("n=196 on synthetic data");
  await expect(page.getByTestId("eval-caveat")).toBeVisible();
  await expect(page.getByTestId("cost-card")).toContainText("US$");
});

test("conversations list filters and detail shows RTL bubble, drop marker, autopsy", async ({ page }) => {
  await page.goto("/conversations");
  await expect(page.getByTestId("conv-row").first()).toBeVisible();
  const all = await page.getByTestId("conv-row").count();
  await page.getByTestId("f-language").selectOption("ar");
  await expect.poll(async () => page.getByTestId("conv-row").count()).toBeLessThan(all);
  await expect(page.getByTestId("conv-row").first()).toContainText("Casablanca");
  await page.getByTestId("conv-row").first().click();

  await expect(page).toHaveURL(/\/conversations\/\d+/);
  const rtl = page.locator('[data-testid="bubble"][data-rtl="1"], [data-testid="drop-bubble"][data-rtl="1"]').first();
  await expect(rtl).toBeVisible();
  expect(await rtl.getAttribute("dir")).toBe("auto");
  expect(await rtl.evaluate((el) => getComputedStyle(el).direction)).toBe("rtl");
  await expect(page.getByTestId("drop-marker")).toContainText("Customer lost here");
  await expect(page.getByTestId("drop-bubble")).toBeVisible();
  await expect(page.getByTestId("evidence-quote").first()).toBeVisible();
  const card = page.getByTestId("autopsy-card");
  await expect(card).toContainText("Payment friction");
  await expect(page.getByTestId("source-chip")).toContainText("model");
  await expect(page.getByTestId("quote-verified")).toContainText("verified");
  await expect(page.getByTestId("gt-chip")).toBeVisible();
  await expect(page.getByTestId("recov-gauge")).toBeVisible();
  await page.getByTestId("draft-winback").click();
  await expect(page).toHaveURL(/\/winback\?conv=33/);
  await expect(page.getByTestId("winback-detail")).toContainText("#33");
});

test("win-back inbox: capped offer, edit, approve and send", async ({ page }) => {
  await page.goto("/winback");
  await expect(page.getByTestId("lead-item").first()).toBeVisible();
  await page.getByTestId("lead-item").filter({ hasText: "#12" }).click();
  await expect(page.getByTestId("tool-step")).toHaveCount(3);
  await expect(page.getByTestId("capped-badge")).toContainText("capped at 12%");
  await expect(page.getByTestId("phone-frame")).toBeVisible();
  const ta = page.getByTestId("draft-textarea");
  await ta.fill("Salam! Offre speciale pour vous, 12% de remise sur Riad Yasmine.");
  await expect(page.getByTestId("phone-bubble")).toContainText("Offre speciale");
  await page.getByTestId("approve-btn").click();
  await expect(page.getByTestId("draft-status")).toHaveText("approved");
  await page.getByTestId("send-btn").click();
  await expect(page.getByTestId("sent-tick")).toBeVisible();
  await expect(page.getByTestId("draft-status")).toHaveText("sent");
  await expect(page.getByTestId("sent-banner")).toBeVisible();
  // Arabic lead renders RTL
  await page.getByTestId("lead-item").filter({ hasText: "#33" }).click();
  await expect(page.getByTestId("phone-bubble")).toHaveAttribute("data-rtl", "1");
});

test("beat this price: sample -> extraction -> counter-offer", async ({ page }) => {
  await page.goto("/price");
  await expect(page.getByTestId("sample")).toHaveCount(3);
  await page.getByTestId("sample").first().click();
  await expect(page.getByTestId("vision-steps")).toContainText("Claude vision is reading the screenshot");
  await expect(page.getByTestId("extracted")).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("ex-hotel")).toContainText("Riad Dar Zitoun");
  await expect(page.getByTestId("ex-price")).toContainText("4,950");
  await expect(page.getByTestId("offer-card")).toContainText("Riad Yasmine");
  await expect(page.getByTestId("phone-bubble")).toContainText("4,884");
});

test("bot coach: 3 clusters, patch diff, before/after sims", async ({ page }) => {
  await page.goto("/coach");
  await expect(page.getByTestId("cluster-card")).toHaveCount(3);
  await expect(page.getByTestId("coach-summary")).toContainText("0/10");
  await expect(page.getByTestId("after-count")).toHaveText("7/10");
  await expect(page.getByTestId("patch-block").first()).toContainText("HARD ceiling");
  await expect(page.getByTestId("sim-compare").first()).toBeVisible();
  await expect(page.getByTestId("outcome-chip").first()).toBeVisible();
  await page.getByTestId("sim-tab").nth(1).click();
  await expect(page.getByTestId("transcript-after").first()).toBeVisible();
});

test("live mode: simulate new chat streams chat, autopsy steps and card", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("simulate-btn").click();
  await expect(page.getByTestId("live-panel")).toBeVisible();
  await expect(page.getByTestId("live-chat").getByText("bghit chambre").first()).toBeVisible({ timeout: 10000 });
  await expect(page.getByTestId("live-step").first()).toBeVisible({ timeout: 15000 });
  await expect(page.getByTestId("live-autopsy")).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId("live-autopsy")).toContainText("Price too high");
  await expect(page.getByTestId("live-chat").getByTestId("drop-marker")).toContainText("Customer lost here");
  await page.getByTestId("view-in-explorer").click();
  await expect(page).toHaveURL(/\/conversations\/1001/);
  await expect(page.getByTestId("autopsy-card")).toBeVisible();
});

test("signals panel: rule flags highlight their turn, verdict and language decision", async ({ page }) => {
  await page.goto("/conversations/41");
  await expect(page.getByTestId("signals-panel")).toBeVisible();
  await expect(page.getByTestId("verdict-agree")).toContainText("disagree");
  await expect(page.getByTestId("lang-source")).toContainText("rules");
  await page.getByTestId("signal-flag").first().click();
  await expect(page.getByTestId("flag-detail")).toBeVisible();
  await expect(page.getByTestId("flag-highlight")).toBeVisible();
  // chats without signals render no panel and do not crash
  await page.goto("/conversations/100");
  await expect(page.getByTestId("autopsy-card")).toBeVisible();
  await expect(page.getByTestId("signals-panel")).toHaveCount(0);
});

test("overview: hero, pipeline and language-by-method bars", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("hero-recoverable")).toContainText("MAD");
  await expect(page.getByTestId("pipeline-step")).toHaveCount(5);
  await expect(page.getByTestId("lang-method-hybrid")).toContainText("85.0%");
});

test("command palette opens a conversation by id; tour walks six steps", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("hero")).toBeVisible();
  await page.keyboard.press("Control+k");
  await page.getByTestId("palette-input").fill("33");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/conversations\/33/);
  await page.goto("/");
  await page.getByTestId("hero-tour").click();
  await expect(page.getByTestId("tour-card")).toContainText("step 1 of 6");
  await page.keyboard.press("ArrowRight");
  await expect(page).toHaveURL(/\/conversations\/143/);
  await expect(page.getByTestId("tour-card")).toContainText("step 2 of 6");
  await page.getByTestId("tour-exit").click();
  await expect(page.getByTestId("tour-card")).toHaveCount(0);
});

test("booking-state lab: JGA chart, replay and try-it", async ({ page }) => {
  await page.goto("/lab");
  await expect(page.getByTestId("lab-hero")).toBeVisible();
  await expect(page.getByTestId("jga-row")).toHaveCount(5);
  await expect(page.getByTestId("jga-rules")).toContainText("49.1%");
  await expect(page.getByTestId("lab-credit")).toContainText("MIT");
  await expect(page.getByTestId("slot-grid")).toBeVisible();
  const first = await page.getByTestId("turn-text").innerText();
  await page.getByTestId("turn-next").click();
  await expect(page.getByTestId("turn-text")).not.toHaveText(first);
  await page.getByTestId("try-run").click();
  await expect(page.getByTestId("try-source")).toBeVisible();
  await expect(page.getByTestId("try-grid")).toBeVisible();
});

test("dataset switch: real MultiWOZ view persists and marks assumed revenue", async ({ page }) => {
  await page.goto("/?dataset=multiwoz");
  await expect(page.getByTestId("overview")).toHaveAttribute("data-dataset", "multiwoz");
  await expect(page.getByTestId("data-card")).toContainText("Real dialogues");
  await expect(page.getByTestId("assumed-mark").first()).toBeVisible();
  await page.goto("/conversations");
  await expect(page).toHaveURL(/dataset=multiwoz/);
  await expect(page.getByTestId("real-banner")).toBeVisible();
  await page.getByTestId("dataset-synthetic").first().click();
  await expect(page).not.toHaveURL(/dataset=/);
  await expect(page.getByTestId("real-banner")).toHaveCount(0);
});
