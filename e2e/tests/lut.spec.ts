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
    await expect(page.locator("#lut-preset")).toHaveValue("sepia");
    await expect(page.getByRole("slider")).toHaveAttribute("aria-valuenow", "0.5");

    const sepia = await app.preview();
    expect(sepia.isVideo).toBe(false);
    const sepiaStats = diffImages(original, decodeImage(await app.download(sepia.url)));
    expect(sepiaStats.meanDelta[0]).toBeGreaterThan(15);
    expect(sepiaStats.meanDelta[2]).toBeLessThan(-3);
    expect(sepiaStats.changedRatio).toBeGreaterThan(0.5);
    await app.closePreview();

    await app.openTool("Color LUT");
    await app.setSlider(0, { min: 0, max: 1, step: 0.05 });
    const zero = await app.preview();
    expect(diffImages(original, decodeImage(await app.download(zero.url))).meanAbs).toBeLessThan(0.5);
    await app.closePreview();

    await app.openTool("Color LUT");
    await page.locator("#lut-preset").selectOption("high_contrast");
    await app.setSlider(0.5, { min: 0, max: 1, step: 0.05 });
    const highContrast = await app.preview();
    const highContrastImage = decodeImage(await app.download(highContrast.url));
    expect(channelSpread(highContrastImage)).toBeGreaterThan(channelSpread(original) * 1.15);
    expect(diffImages(original, highContrastImage).changedRatio).toBeGreaterThan(0.5);
    await app.closePreview();

    await app.openTool("Color LUT");
    await page.locator("#lut-preset").selectOption("black_white");
    await app.setSlider(0.5, { min: 0, max: 1, step: 0.05 });
    const blackWhite = await app.preview();
    const blackWhiteImage = decodeImage(await app.download(blackWhite.url));
    expect(channelSpread(blackWhiteImage)).toBeLessThan(channelSpread(original) * 0.65);
    expect(channelSpread(blackWhiteImage)).toBeGreaterThan(20);
    await app.closePreview();

    await app.openTool("Color LUT");
    await page.locator("#lut-preset").selectOption("cinematic");
    await app.setSlider(0.75, { min: 0, max: 1, step: 0.05 });
    const cinematic = await app.preview();
    const cinematicImage = decodeImage(await app.download(cinematic.url));
    expect(channelSpread(cinematicImage)).toBeGreaterThan(channelSpread(original) * 1.1);
    expect(diffImages(original, cinematicImage).meanAbs).toBeGreaterThan(5);
    await app.closePreview();

    await app.openTool("Color LUT");
    await page.locator("#lut-preset").selectOption("cinematic");
    await app.setSlider(0.75, { min: 0, max: 1, step: 0.05 });
    await app.saveTool("lut");
    const stored = async () =>
      (await app.getProject(session, project._id)).tools.find((tool) => tool.procedure === "lut");
    await expect.poll(async () => (await stored())?.params.preset).toBe("cinematic");
    await expect.poll(async () => Number((await stored())?.params.intensity)).toBeCloseTo(0.75, 5);

    const results = await app.applyProject(session, project._id, 1);
    await expect(page.locator("button.aspect-square img").first()).toBeVisible();
    const final = decodeImage(await app.download(results.imgs[0].url));
    const finalStats = diffImages(original, final);
    expect(finalStats.meanAbs).toBeGreaterThan(5);
    expect(finalStats.changedRatio).toBeGreaterThan(0.5);
  });

  test("grades video previews and results with sepia and black and white presets without timeouts", async ({
    app,
    page,
  }) => {
    const session = await app.registerUser();
    const project = await app.createProject(session, "LUT video E2E", ["video"]);
    await app.openProject(session, project);
    const originalVideo = await app.download(project.imgs[0].url);

    await app.openTool("Color LUT");
    await page.locator("#lut-preset").selectOption("sepia");
    await app.setSlider(0.75, { min: 0, max: 1, step: 0.05 });
    const sepia = await app.preview();
    expect(sepia.isVideo).toBe(true);
    const sepiaVideo = await app.download(sepia.url);
    expect(probeVideo(sepiaVideo).duration).toBeGreaterThan(2.5);
    expect(probeVideo(sepiaVideo).duration).toBeLessThan(3.5);
    const sourceFrame = extractVideoFrame(originalVideo, 1);
    const sepiaFrame = extractVideoFrame(sepiaVideo, 1);
    const sepiaStats = diffImages(sourceFrame, sepiaFrame);
    expect(sepiaStats.meanDelta[0]).toBeGreaterThan(20);
    expect(sepiaStats.meanDelta[2]).toBeLessThan(-4);
    expect(sepiaStats.changedRatio).toBeGreaterThan(0.5);
    await app.closePreview();

    await app.openTool("Color LUT");
    await page.locator("#lut-preset").selectOption("black_white");
    await app.setSlider(0.75, { min: 0, max: 1, step: 0.05 });
    const blackWhite = await app.preview();
    expect(blackWhite.isVideo).toBe(true);
    const blackWhiteVideo = await app.download(blackWhite.url);
    const blackWhiteFrame = extractVideoFrame(blackWhiteVideo, 1);
    expect(channelSpread(blackWhiteFrame)).toBeLessThan(channelSpread(sourceFrame) * 0.35);
    expect(diffImages(sepiaFrame, blackWhiteFrame).meanAbs).toBeGreaterThan(10);
    await app.closePreview();

    await app.openTool("Color LUT");
    await app.saveTool("lut");
    await expect
      .poll(async () => {
        const stored = await app.getProject(session, project._id);
        return stored.tools.find((tool) => tool.procedure === "lut")?.params;
      })
      .toMatchObject({ preset: "black_white", intensity: 0.75 });

    const results = await app.applyProject(session, project._id, 1);
    await expect(page.locator("button.aspect-square video")).toBeVisible();
    await expect(page.locator(".animate-pulse")).toHaveCount(0);
    const resultVideo = await app.download(results.imgs[0].url);
    const info = probeVideo(resultVideo);
    expect(info.duration).toBeCloseTo(4, 1);
    expect(info.audioCodec).toBe("aac");
    for (const time of [0.5, 3]) {
      const originalFrame = extractVideoFrame(originalVideo, time);
      const frame = extractVideoFrame(resultVideo, time);
      expect(channelSpread(frame)).toBeLessThan(channelSpread(originalFrame) * 0.35);
      expect(diffImages(originalFrame, frame).meanAbs).toBeGreaterThan(20);
    }
  });

  test("rejects invalid LUT parameters while accepting valid boundaries", async ({ app }) => {
    const session = await app.registerUser();
    const project = await app.createProject(session, "LUT validation E2E");

    const invalid = [
      { preset: "", intensity: 0.5 },
      { preset: "warm", intensity: 0.5 },
      { preset: "cool", intensity: 0.5 },
      { preset: "mono", intensity: 0.5 },
      { preset: "sepia\n", intensity: 0.5 },
      { preset: 42, intensity: 0.5 },
      { preset: "sepia", intensity: -0.01 },
      { preset: "sepia", intensity: 1.01 },
      { preset: "sepia", intensity: "0.5" },
      { preset: "sepia" },
      { intensity: 0.5 },
      { preset: "sepia", intensity: null },
    ];
    for (const params of invalid) {
      const response = await app.addToolRaw(session, project._id, "lut", params);
      expect(response.status(), JSON.stringify(params)).toBe(400);
    }

    const valid = [
      { preset: "sepia", intensity: 0 },
      { preset: "high_contrast", intensity: 1 },
      { preset: "black_white", intensity: 0.5 },
      { preset: "cinematic", intensity: 0.5 },
    ];
    for (const params of valid) {
      const response = await app.addToolRaw(session, project._id, "lut", params);
      expect(response.status(), await response.text()).toBe(201);
    }
    const stored = await app.getProject(session, project._id);
    expect(stored.tools.map((tool) => tool.params)).toEqual(valid);
  });
});
