import { test, expect } from "../support/app";

test.describe("Toolbar and grid UX", () => {
  test("shows loaded video/image thumbnails, tooltips and non-clipped dialogs", async ({
    app,
    page,
  }) => {
    const session = await app.registerUser();
    const project = await app.createProject(session, "UX regressions E2E", ["image", "video"]);
    await app.openProject(session, project, { view: "grid" });

    await expect(page.locator('img[alt="colors.png"]').first()).toBeVisible();
    const thumb = page.locator("button.aspect-square video").first();
    await expect(thumb).toBeVisible();
    expect(await thumb.getAttribute("src")).toContain("#t=0.1");
    await expect.poll(() => thumb.evaluate((video) => (video as HTMLVideoElement).readyState)).toBeGreaterThanOrEqual(1);
    await expect(page.locator(".animate-pulse")).toHaveCount(0);

    await page.getByRole("button", { name: "Carousel view" }).click();
    await expect(page.getByText("1 / 2", { exact: true })).toBeVisible();

    for (const label of ["Color LUT", "Overlay Text", "Apply to range"]) {
      await page.getByRole("button", { name: label, exact: true }).hover();
      await expect(page.getByRole("tooltip")).toContainText(label);
      await page.mouse.move(720, 450, { steps: 5 });
      await expect(page.getByRole("tooltip")).toHaveCount(0);
    }

    for (const label of ["Overlay Text", "Apply to range"]) {
      await app.openTool(label);
      const menu = page.getByRole("menu");
      await expect(menu).toBeVisible();
      const box = await menu.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(320);
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(1440);
      await app.closeToolMenu();
    }

    await app.openTool("Color LUT");
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Preview", exact: true })).toBeEnabled();
  });
});
