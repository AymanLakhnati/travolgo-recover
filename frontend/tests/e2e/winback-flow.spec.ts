import { test, expect } from "@playwright/test";

// MUTATES the DB (edits, approves and 'sends' the top draft). Only for throwaway clones / rehearsals:
//   E2E_REAL=1 E2E_MUTATE=1 npx playwright test tests/e2e/winback-flow.spec.ts
test.skip(!process.env.E2E_REAL || !process.env.E2E_MUTATE, "mutating real-data flow; set E2E_REAL=1 E2E_MUTATE=1");

test("win-back end to end on real data: pick lead, edit, approve, send", async ({ page }) => {
  await page.goto("/winback");
  await expect(page.getByTestId("lead-item")).toHaveCount(25);
  await page.getByTestId("lead-item").first().click();
  await expect(page.getByTestId("tool-step").first()).toBeVisible();
  await expect(page.getByTestId("phone-frame")).toBeVisible();
  const ta = page.getByTestId("draft-textarea");
  await ta.fill("EDITED by a human reviewer before sending. Merci!");
  await expect(page.getByTestId("phone-bubble").first()).toContainText("EDITED by a human");
  await page.getByTestId("approve-btn").click();
  await expect(page.getByTestId("draft-status")).toHaveText("approved");
  await page.getByTestId("send-btn").click();
  await expect(page.getByTestId("sent-tick")).toBeVisible();
  await expect(page.getByTestId("draft-status")).toHaveText("sent");
});
