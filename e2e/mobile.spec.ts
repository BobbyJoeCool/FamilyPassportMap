/** Checks responsive navigation and phone-sized interactions in Chromium. */
import { expect, test } from "@playwright/test";
import { newUser } from "./helpers";

// The main screens at a phone viewport (the "mobile" project: Pixel 7, touch).

/**
 * Verifies that the bottom tab bar reaches every screen.
 * @param props - the supplied test fixtures (page).
 */
test("the bottom tab bar reaches every screen", async ({ page }) => {
  await newUser(page, "mobile");
  const tabBar = page.locator("nav.fixed");
  await expect(tabBar).toBeVisible();
  // The desktop top nav is hidden at this width.
  await expect(page.locator("nav").first()).toBeHidden();

  await tabBar.getByRole("link", { name: /World/ }).tap();
  await expect(page).toHaveURL(/\/world\/map$/);
  await expect(page.getByRole("heading", { name: "World Map" })).toBeVisible();

  await tabBar.getByRole("link", { name: /People/ }).tap();
  await expect(page.getByRole("heading", { name: "People" })).toBeVisible();

  await tabBar.getByRole("link", { name: /US/ }).tap();
  await expect(page).toHaveURL(/\/us\/map$/);
});

/**
 * Verifies that the map fits the screen and a tap marks a state.
 * @param props - the supplied test fixtures (page).
 */
test("the map fits the screen and a tap marks a state", async ({ page }) => {
  await newUser(page, "mobile");
  const map = page.locator("main svg");
  const box = await map.boundingBox();
  const viewport = page.viewportSize()!;
  expect(box!.width).toBeLessThanOrEqual(viewport.width);

  await page.locator('[data-state-code="CO"]').tap();
  await expect(page.getByText("1/50 states")).toBeVisible();
});

/**
 * Verifies that the account menu is in the top bar.
 * @param props - the supplied test fixtures (page).
 */
test("the account menu is in the top bar", async ({ page }) => {
  const { displayName } = await newUser(page, "mobile");
  // The visible initial and the accessible account name are both available on phones.
  const accountMenu = page.locator("header").getByRole("button", { name: `${displayName} account menu`, exact: true });
  await expect(accountMenu.getByText("M", { exact: true })).toBeVisible();
  await accountMenu.tap();
  await expect(page.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
});
