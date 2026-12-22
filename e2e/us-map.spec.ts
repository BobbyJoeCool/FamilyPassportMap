/** Exercises pointer and keyboard editing on the US map. */
import { expect, test } from "@playwright/test";
import { newUser } from "./helpers";

// Marking states on the US map. Colorado is used because it's a rectangle: a click at the center
// of its box always lands on it.

/**
 * Verifies that the app marks and unmarks a state, and the visit survives a reload.
 * @param props - the supplied test fixtures (page).
 */
test("marks and unmarks a state, and the visit survives a reload", async ({ page }) => {
  await newUser(page, "usmap");
  const colorado = page.locator('[data-state-code="CO"]');
  await expect(page.getByText("0/50 states")).toBeVisible();

  await colorado.click();
  await expect(page.getByText("1/50 states")).toBeVisible();
  await expect(colorado).toHaveCSS("fill", "rgb(51, 102, 204)");

  await page.reload();
  await expect(page.getByText("1/50 states")).toBeVisible();
  await expect(colorado).toHaveCSS("fill", "rgb(51, 102, 204)");

  await colorado.click();
  await expect(page.getByText("0/50 states")).toBeVisible();
  await page.reload();
  await expect(page.getByText("0/50 states")).toBeVisible();
  await expect(colorado).toHaveCSS("fill", "rgb(229, 229, 229)");
});

/**
 * Verifies that hovering a state shows its full name.
 * @param props - the supplied test fixtures (page).
 */
test("hovering a state shows its full name", async ({ page }) => {
  await newUser(page, "usmap");
  await page.locator('[data-state-code="CO"]').hover();
  await expect(page.getByText("Colorado", { exact: true })).toBeVisible();
});

/**
 * Verifies that the app changes a state visit with the keyboard checklist.
 * @param props - the supplied test fixtures (page).
 */
test("changes a state visit with the keyboard checklist", async ({ page }) => {
  await newUser(page, "usmap");
  await page.getByText("Edit state visits", { exact: true }).press("Enter");
  const colorado = page.getByRole("checkbox", { name: "Colorado", exact: true });

  const saved = page.waitForResponse(
    /**
     * Matches the HTTP response for the requested visit update.
     * @param response - the HTTP response.
     * @returns whether this response belongs to the expected write.
     */
    (response) => response.url().endsWith("/visits/CO") && response.request().method() === "PUT");
  await colorado.press("Space");
  expect((await saved).ok()).toBe(true);
  await expect(colorado).toBeChecked();
  await expect(colorado).toHaveAttribute("aria-disabled", "false");

  const cleared = page.waitForResponse(
    /**
     * Matches the HTTP response for the requested visit update.
     * @param response - the HTTP response.
     * @returns whether this response belongs to the expected write.
     */
    (response) => response.url().endsWith("/visits/CO") && response.request().method() === "DELETE");
  await colorado.press("Space");
  expect((await cleared).ok()).toBe(true);
  await expect(colorado).not.toBeChecked();
});
