import { test, expect } from "../support/app";
import {
  channelSpread,
  decodeImage,
  diffImages,
  extractVideoFrame,
  probeVideo,
} from "../support/media";

test.describe("Color LUT", () => {
  test("previews every preset and intensity, saves params and applies them to images", async ({
    app,
    page,
  }) => {
    const session = await app.registerUser();
    const project = await app.createProject(session, "LUT image E2E", ["image"]);
    await app.openProject(session, project);
    const originalBuffer = await app.download(project.imgs[0].url);
    const original = decodeImage(originalBuffer);

    await app.openTool("Color LUT");
    const save = page.getByRole("button", { name: "Save", exact: true });
    const preview = page.getByRole("button", { name: "Preview", exact: true });
    await expect(save).toBeEnabled();
    await expect(preview).toBeEnabled();
    await expect(page.locator("#lut-preset")).toHaveValue("warm");
    await expect(page.getByRole("slider")).toHaveAttribute("aria-valuenow", "0.5");

    const warm = await app.preview();
    expect(warm.isVideo).toBe(false);
    const warmStats = diffImages(original, decodeImage(await app.download(warm.url)));
    expect(warmStats.meanDelta[0]).toBeGreaterThan(10);
    expect(warmStats.meanDelta[2]).toBeLessThan(-8);
    expect(warmStats.changedRatio).toBeGreaterThan(0.5);
    await app.closePreview();

    await app.openTool("Color LUT");
    await app.setSlider(0, { min: 0, max: 1, step: 0.05 });
    const zero = await app.preview();
    expect(diffImages(original, decodeImage(await app.download(zero.url))).meanAbs).toBeLessThan(0.5);
    await app.closePreview();

    await app.openTool("Color LUT");
    await page.locator("#lut-preset").selectOption("cool");
    await app.setSlider(0.5, { min: 0, max: 1, step: 0.05 });
    const cool = await app.preview();
    const coolStats = diffImages(original, decodeImage(await app.download(cool.url)));
    expect(coolStats.meanDelta[0]).toBeLessThan(-8);
    expect(coolStats.meanDelta[2]).toBeGreaterThan(10);
    await app.closePreview();

    await app.openTool("Color LUT");
    await page.locator("#lut-preset").selectOption("mono");
    await app.setSlider(0.5, { min: 0, max: 1, step: 0.05 });
    const mono = await app.preview();
    const monoImage = decodeImage(await app.download(mono.url));
    expect(channelSpread(monoImage)).toBeLessThan(channelSpread(original) * 0.65);
    expect(channelSpread(monoImage)).toBeGreaterThan(20);
    await app.closePreview();

    await app.openTool("Color LUT");
    await page.locator("#lut-preset").selectOption("cool");
    await app.setSlider(0.75, { min: 0, max: 1, step: 0.05 });
    await app.saveTool("lut");
    const stored = async () =>
      (await app.getProject(session, project._id)).tools.find((tool) => tool.procedure === "lut");
    await expect.poll(async () => (await stored())?.params.preset).toBe("cool");
    await expect.poll(async () => Number((await stored())?.params.intensity)).toBeCloseTo(0.75, 5);

    const results = await app.applyProject(session, project._id, 1);
    await expect(page.locator("button.aspect-square img").first()).toBeVisible();
    const final = decodeImage(await app.download(results.imgs[0].url));
    const finalStats = diffImages(original, final);
    expect(finalStats.meanDelta[0]).toBeLessThan(-10);
    expect(finalStats.meanDelta[2]).toBeGreaterThan(10);
    expect(finalStats.changedRatio).toBeGreaterThan(0.5);
  });

  test("grades video previews and results with warm and cool presets without timeouts", async ({
    app,
    page,
  }) => {
    const session = await app.registerUser();
    const project = await app.createProject(session, "LUT video E2E", ["video"]);
    await app.openProject(session, project);
    const originalVideo = await app.download(project.imgs[0].url);

    await app.openTool("Color LUT");
    await page.locator("#lut-preset").selectOption("warm");
    await app.setSlider(0.75, { min: 0, max: 1, step: 0.05 });
    const warm = await app.preview();
    expect(warm.isVideo).toBe(true);
    const warmVideo = await app.download(warm.url);
    expect(probeVideo(warmVideo).duration).toBeGreaterThan(2.5);
    expect(probeVideo(warmVideo).duration).toBeLessThan(3.5);
    const sourceFrame = extractVideoFrame(originalVideo, 1);
    const warmFrame = extractVideoFrame(warmVideo, 1);
    const warmStats = diffImages(sourceFrame, warmFrame);
    expect(warmStats.meanDelta[0]).toBeGreaterThan(10);
    expect(warmStats.meanDelta[2]).toBeLessThan(-8);
    expect(warmStats.changedRatio).toBeGreaterThan(0.5);
    await app.closePreview();

    await app.openTool("Color LUT");
    await page.locator("#lut-preset").selectOption("cool");
    await app.setSlider(0.5, { min: 0, max: 1, step: 0.05 });
    const cool = await app.preview();
    expect(cool.isVideo).toBe(true);
    const coolVideo = await app.download(cool.url);
    const coolFrame = extractVideoFrame(coolVideo, 1);
    const coolStats = diffImages(sourceFrame, coolFrame);
    expect(coolStats.meanDelta[0]).toBeLessThan(-8);
    expect(coolStats.meanDelta[2]).toBeGreaterThan(10);
    expect(coolStats.changedRatio).toBeGreaterThan(0.5);
    expect(diffImages(warmFrame, coolFrame).meanAbs).toBeGreaterThan(15);
    await app.closePreview();

    await app.openTool("Color LUT");
    await app.saveTool("lut");
    await expect
      .poll(async () => {
        const stored = await app.getProject(session, project._id);
        return stored.tools.find((tool) => tool.procedure === "lut")?.params;
      })
      .toMatchObject({ preset: "cool", intensity: 0.5 });

    const results = await app.applyProject(session, project._id, 1);
    await expect(page.locator("button.aspect-square video")).toBeVisible();
    await expect(page.locator(".animate-pulse")).toHaveCount(0);
    const resultVideo = await app.download(results.imgs[0].url);
    const info = probeVideo(resultVideo);
    expect(info.duration).toBeCloseTo(4, 1);
    expect(info.audioCodec).toBe("aac");
    for (const time of [0.5, 3]) {
      const frame = extractVideoFrame(resultVideo, time);
      const stats = diffImages(extractVideoFrame(originalVideo, time), frame);
      expect(stats.meanDelta[0]).toBeLessThan(-8);
      expect(stats.meanDelta[2]).toBeGreaterThan(8);
    }
  });

  test("rejects invalid LUT parameters while accepting valid boundaries", async ({ app }) => {
    const session = await app.registerUser();
    const project = await app.createProject(session, "LUT validation E2E");

    const invalid = [
      { preset: "sepia", intensity: 0.5 },
      { preset: "warm\n", intensity: 0.5 },
      { preset: 42, intensity: 0.5 },
      { preset: "warm", intensity: -0.01 },
      { preset: "warm", intensity: 1.01 },
      { preset: "warm", intensity: "0.5" },
      { preset: "warm" },
      { intensity: 0.5 },
      { preset: "warm", intensity: null },
    ];
    for (const params of invalid) {
      const response = await app.addToolRaw(session, project._id, "lut", params);
      expect(response.status(), JSON.stringify(params)).toBe(400);
    }

    for (const params of [
      { preset: "warm", intensity: 0 },
      { preset: "cool", intensity: 1 },
      { preset: "mono", intensity: 0.5 },
    ]) {
      const response = await app.addToolRaw(session, project._id, "lut", params);
      expect(response.status(), await response.text()).toBe(201);
    }
    const stored = await app.getProject(session, project._id);
    expect(stored.tools.map((tool) => tool.params)).toEqual([
      { preset: "warm", intensity: 0 },
      { preset: "cool", intensity: 1 },
      { preset: "mono", intensity: 0.5 },
    ]);
  });
});
