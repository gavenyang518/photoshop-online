import { expect, test } from "@playwright/test";

const TINY_PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAFAgIAlL1KqQAAAABJRU5ErkJggg==";

test("root opens the standalone PixelForge home", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");

  await expect(page.getByTestId("editor-home")).toBeVisible();
  await expect(page.getByRole("heading", { name: "PixelForge" })).toBeVisible();
  await expect(page.getByRole("button", { name: "New Project" })).toBeVisible();
  await expect(page.locator(".ed-menubar, .ed-toolbox, .ed-panels, .lp-cap")).toHaveCount(0);
  await expect(page.locator(".ed-format")).toHaveCount(8);
});

test("new project transitions from home to the editor", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New Project" }).click();
  await expect(page.getByRole("dialog", { name: "New Canvas" })).toBeVisible();

  const dimensions = page.locator('.ed-form input[type="number"]');
  await dimensions.nth(0).fill("640");
  await dimensions.nth(1).fill("480");
  await page.getByRole("button", { name: "Create" }).click();

  await expect(page.locator(".ed-root")).toBeVisible();
  await expect(page.getByTestId("editor-home")).toHaveCount(0);
  await expect(page.locator(".ed-statusbar")).toContainText("640 × 480px");
});

test("templates, sample, square canvas, and shortcuts are wired", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Templates", exact: true }).first().click();
  await expect(page.getByRole("dialog", { name: "Start From a Template" })).toBeVisible();
  await expect(page.locator(".ed-template-card")).toHaveCount(6);
  await page.getByRole("button", { name: "Sunset Study" }).click();
  await expect(page.locator(".ed-statusbar")).toContainText("640 × 400px");

  await page.goto("/");
  await page.getByRole("button", { name: "Open Sample" }).click();
  await expect(page.locator(".ed-statusbar")).toContainText("640 × 400px");

  await page.goto("/");
  await page.getByRole("button", { name: "Square Canvas" }).click();
  await expect(page.locator(".ed-statusbar")).toContainText("1080 × 1080px");

  await page.goto("/");
  await page.getByRole("button", { name: "Keyboard Guide" }).first().click();
  await expect(page.getByRole("dialog", { name: "Keyboard Shortcuts" })).toBeVisible();
});

test("drop target reports invalid files and opens valid images", async ({ page }) => {
  await page.goto("/");
  const dropTarget = page.getByRole("button", { name: "Drop an image here or open one from your computer" });

  await dropTarget.evaluate((element) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(["not an image"], "notes.txt", { type: "text/plain" }));
    element.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
  });
  await expect(dropTarget).toContainText("That file is not an image.");

  await dropTarget.evaluate((element, base64) => {
    const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], "pixel.png", { type: "image/png" }));
    element.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
  }, TINY_PNG);
  await expect(page.locator(".ed-root")).toBeVisible();
  await expect(page.locator(".ed-statusbar")).toContainText("1 × 1px");
});

for (const viewport of [
  { width: 1440, height: 900, sidebar: true, rail: true, mobile: false },
  { width: 768, height: 900, sidebar: true, rail: false, mobile: false },
  { width: 390, height: 844, sidebar: false, rail: false, mobile: true },
]) {
  test(`home is responsive at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto("/");
    await expect(page.getByTestId("editor-home")).toBeVisible();

    const sizes = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      scroll: document.documentElement.scrollWidth,
    }));
    expect(sizes.scroll).toBeLessThanOrEqual(sizes.viewport);
    if (viewport.sidebar) await expect(page.locator(".ed-home-sidebar")).toBeVisible();
    else await expect(page.locator(".ed-home-sidebar")).toBeHidden();

    if (viewport.rail) await expect(page.locator(".ed-home-rail")).toBeVisible();
    else await expect(page.locator(".ed-home-rail")).toBeHidden();

    if (viewport.mobile) await expect(page.locator(".ed-home-mobile-head")).toBeVisible();
    else await expect(page.locator(".ed-home-mobile-head")).toBeHidden();
  });
}
