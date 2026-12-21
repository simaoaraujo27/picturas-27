import { test, expect } from "../support/app";
import {
  diffImages,
  extractVideoFrame,
  meanLuma,
  nearBinaryRatio,
  probeVideo,
} from "../support/media";

test.describe("Apply to range", () => {
  test("applies brightness only inside the interval in preview and full result", async ({
    app,
    page,
  }) => {
    const session = await app.registerUser();
    const project = await app.createProject(session, "Range brightness E2E", ["video"]);
    await app.openProject(session, project);
    const originalVideo = await app.download(project.imgs[0].url);

    await app.openTool("Apply to range");
    const save = page.getByRole("button", { name: "Save", exact: true });
    const preview = page.getByRole("button", { name: "Preview", exact: true });
    await expect(save).toBeEnabled();
    await expect(preview).toBeEnabled();
    await expect(page.locator("#range-tool")).toHaveValue("brightness");
    await expect(page.locator("#range-factor")).toHaveCount(1);
    await expect(page.getByRole("slider")).toHaveAttribute("aria-valuenow", "1.2");
    await expect(page.locator("#range-start")).toHaveValue("0");
    await expect(page.locator("#range-end")).toHaveValue("1");

    await app.setSlider(1.8, { min: 0, max: 2, step: 0.05 });
    await page.locator("#range-start").fill("1");
    await page.locator("#range-end").fill("2.5");

    const previewed = await app.preview();
    expect(previewed.isVideo).toBe(true);
    const previewVideo = await app.download(previewed.url);
    const previewInfo = probeVideo(previewVideo);
    expect(previewInfo.duration).toBeGreaterThan(2.5);
    expect(previewInfo.duration).toBeLessThan(3.5);

    const insideTime = 1.5;
    const outsideTimes = [0.3, 2.7];
    const sourceInside = extractVideoFrame(originalVideo, insideTime);
    const previewInside = extractVideoFrame(previewVideo, insideTime);
    const insideStats = diffImages(sourceInside, previewInside);
    expect(meanLuma(previewInside)).toBeGreaterThan(meanLuma(sourceInside) * 1.2);
    expect(insideStats.meanAbs).toBeGreaterThan(20);
    for (const time of outsideTimes) {
      const outsideStats = diffImages(
        extractVideoFrame(originalVideo, time),
        extractVideoFrame(previewVideo, time),
      );
      expect(outsideStats.meanAbs).toBeLessThan(8);
      expect(outsideStats.meanAbs).toBeLessThan(insideStats.meanAbs / 4);
    }
    await app.closePreview();

    await app.openTool("Apply to range");
    await expect(page.locator("#range-start")).toHaveValue("1");
    await expect(page.locator("#range-end")).toHaveValue("2.5");
    await app.saveTool("apply_range");
    const stored = async () =>
      (await app.getProject(session, project._id)).tools.find(
        (tool) => tool.procedure === "apply_range",
      );
    await expect.poll(async () => (await stored())?.params.tool).toBe("brightness");
    await expect.poll(async () => Number((await stored())?.params.start)).toBe(1);
    await expect.poll(async () => Number((await stored())?.params.end)).toBe(2.5);
    await expect
      .poll(async () => Number(((await stored())?.params.toolParams as { brightness?: number })?.brightness))
      .toBeCloseTo(1.8, 5);

    const results = await app.applyProject(session, project._id, 1);
    await expect(page.locator("button.aspect-square video")).toBeVisible();
    await expect(page.locator(".animate-pulse")).toHaveCount(0);
    const resultVideo = await app.download(results.imgs[0].url);
    const resultInfo = probeVideo(resultVideo);
    expect(resultInfo.duration).toBeCloseTo(4, 1);
    expect(resultInfo.audioCodec).toBe("aac");

    const resultInside = extractVideoFrame(resultVideo, insideTime);
    expect(meanLuma(resultInside)).toBeGreaterThan(
      meanLuma(extractVideoFrame(originalVideo, insideTime)) * 1.2,
    );
    expect(
      diffImages(extractVideoFrame(originalVideo, insideTime), resultInside).meanAbs,
    ).toBeGreaterThan(20);
    for (const time of [0.3, 3.2]) {
      const outsideStats = diffImages(
        extractVideoFrame(originalVideo, time),
        extractVideoFrame(resultVideo, time),
      );
      expect(outsideStats.meanAbs).toBeLessThan(8);
      expect(outsideStats.changedRatio).toBeLessThan(0.15);
    }
  });

  test("exposes every allowed inner tool and applies binarization only inside the range", async ({
    app,
    page,
  }) => {
    const session = await app.registerUser();
    const project = await app.createProject(session, "Range binarization E2E", ["video"]);
    await app.openProject(session, project);
    const originalVideo = await app.download(project.imgs[0].url);

    await app.openTool("Apply to range");
    await expect(page.locator("#range-tool option")).toHaveText([
      "Brightness",
      "Contrast",
      "Saturation",
      "Binarization",
      "Text overlay",
      "Color LUT",
    ]);
    await expect(page.locator("#range-tool option")).toHaveCount(6);

    for (const tool of ["brightness", "contrast", "saturation"]) {
      await page.locator("#range-tool").selectOption(tool);
      await expect(page.locator("#range-factor")).toHaveCount(1);
      await expect(page.getByRole("slider")).toHaveCount(1);
    }
    await page.locator("#range-tool").selectOption("binarization");
    await expect(page.locator("#range-threshold")).toHaveValue("128");
    await expect(page.getByRole("slider")).toHaveCount(0);
    await page.locator("#range-tool").selectOption("text_overlay");
    await expect(page.locator("#range-text")).toBeVisible();
    await expect(page.locator("#range-position")).toBeVisible();
    await expect(page.locator("#range-font-size")).toBeVisible();
    await expect(page.locator("#range-color")).toBeVisible();
    await expect(page.getByRole("slider")).toHaveCount(1);
    await page.locator("#range-tool").selectOption("lut");
    await expect(page.locator("#range-lut-preset")).toBeVisible();
    await expect(page.locator("#range-lut-intensity")).toHaveCount(1);
    await expect(page.getByRole("slider")).toHaveCount(1);

    await page.locator("#range-tool").selectOption("binarization");
    await page.locator("#range-threshold").fill("128");
    await page.locator("#range-start").fill("1");
    await page.locator("#range-end").fill("2.5");

    const previewed = await app.preview();
    expect(previewed.isVideo).toBe(true);
    const previewVideo = await app.download(previewed.url);
    const previewInside = extractVideoFrame(previewVideo, 1.5);
    expect(nearBinaryRatio(previewInside)).toBeGreaterThan(0.9);
    for (const time of [0.3, 2.7]) {
      expect(
        diffImages(
          extractVideoFrame(originalVideo, time),
          extractVideoFrame(previewVideo, time),
        ).meanAbs,
      ).toBeLessThan(8);
    }
    await app.closePreview();

    await app.openTool("Apply to range");
    await app.saveTool("apply_range");
    await expect
      .poll(async () => {
        const stored = await app.getProject(session, project._id);
        return stored.tools.find((tool) => tool.procedure === "apply_range")?.params;
      })
      .toEqual({
        tool: "binarization",
        toolParams: { threshold: 128 },
        start: 1,
        end: 2.5,
      });

    const results = await app.applyProject(session, project._id, 1);
    const resultVideo = await app.download(results.imgs[0].url);
    expect(probeVideo(resultVideo).audioCodec).toBe("aac");
    expect(nearBinaryRatio(extractVideoFrame(resultVideo, 1.5))).toBeGreaterThan(0.9);
    for (const time of [0.3, 3.2]) {
      expect(
        diffImages(
          extractVideoFrame(originalVideo, time),
          extractVideoFrame(resultVideo, time),
        ).meanAbs,
      ).toBeLessThan(8);
    }
  });

  test("supports LUT and text overlay as inner range tools", async ({ app, page }) => {
    const session = await app.registerUser();
    const project = await app.createProject(session, "Range inner tools E2E", ["video"]);
    await app.openProject(session, project);
    const originalVideo = await app.download(project.imgs[0].url);

    await app.openTool("Apply to range");
    await page.locator("#range-tool").selectOption("lut");
    await page.locator("#range-lut-preset").selectOption("cool");
    await app.setSlider(1, { min: 0, max: 1, step: 0.05 });
    await page.locator("#range-start").fill("1");
    await page.locator("#range-end").fill("2.5");

    const lutPreview = await app.preview();
    expect(lutPreview.isVideo).toBe(true);
    const lutVideo = await app.download(lutPreview.url);
    const lutInside = extractVideoFrame(lutVideo, 1.5);
    const lutStats = diffImages(extractVideoFrame(originalVideo, 1.5), lutInside);
    expect(lutStats.meanDelta[0]).toBeLessThan(-10);
    expect(lutStats.meanDelta[2]).toBeGreaterThan(10);
    expect(
      diffImages(extractVideoFrame(originalVideo, 0.3), extractVideoFrame(lutVideo, 0.3))
        .meanAbs,
    ).toBeLessThan(8);
    await app.closePreview();

    await app.openTool("Apply to range");
    await page.locator("#range-tool").selectOption("text_overlay");
    await page.locator("#range-text").fill("RANGE");
    await page.locator("#range-position").selectOption("top-left");
    await page.locator("#range-font-size").fill("36");
    await page.locator("#range-start").fill("1");
    await page.locator("#range-end").fill("2.5");

    const textPreview = await app.preview();
    expect(textPreview.isVideo).toBe(true);
    const textVideo = await app.download(textPreview.url);
    const sourceInside = extractVideoFrame(originalVideo, 1.5);
    const textInside = extractVideoFrame(textVideo, 1.5);
    const topLeft = diffImages(sourceInside, textInside, {
      x: 0,
      y: 0,
      width: 0.65,
      height: 0.45,
    });
    expect(topLeft.changedPixels).toBeGreaterThan(20);
    expect(
      diffImages(
        extractVideoFrame(originalVideo, 0.3),
        extractVideoFrame(textVideo, 0.3),
        { x: 0, y: 0, width: 0.65, height: 0.45 },
      ).changedRatio,
    ).toBeLessThan(topLeft.changedRatio / 2);
    await app.closePreview();

    await app.openTool("Apply to range");
    await app.saveTool("apply_range");
    await expect
      .poll(async () => {
        const stored = await app.getProject(session, project._id);
        return stored.tools.find((tool) => tool.procedure === "apply_range")?.params;
      })
      .toMatchObject({
        tool: "text_overlay",
        toolParams: {
          text: "RANGE",
          position: "top-left",
          fontSize: 36,
          color: "#ffffff",
          opacity: 1,
        },
        start: 1,
        end: 2.5,
      });
  });

  test("validates range inputs in the UI/API and hides the tool for image-only projects", async ({
    app,
    page,
  }) => {
    const session = await app.registerUser();
    const imageProject = await app.createProject(session, "Range image-only E2E", ["image"]);
    await app.openProject(session, imageProject);
    await expect(page.getByRole("button", { name: "Apply to range", exact: true })).toHaveCount(0);

    const videoProject = await app.createProject(session, "Range validation E2E", ["video"]);
    await app.openProject(session, videoProject);
    await app.openTool("Apply to range");
    const save = page.getByRole("button", { name: "Save", exact: true });
    const preview = page.getByRole("button", { name: "Preview", exact: true });

    await page.locator("#range-start").fill("2");
    await page.locator("#range-end").fill("1");
    await expect(page.getByText("End must be after start.")).toBeVisible();
    await expect(save).toBeDisabled();
    await expect(preview).toBeDisabled();

    await page.locator("#range-start").fill("-1");
    await page.locator("#range-end").fill("1");
    await expect(page.getByText("Start must be a non-negative number of seconds.")).toBeVisible();
    await expect(save).toBeDisabled();

    await page.locator("#range-start").fill("0");
    await page.locator("#range-end").fill("1");
    await expect(save).toBeEnabled();
    await expect(preview).toBeEnabled();

    await page.locator("#range-tool").selectOption("binarization");
    await page.locator("#range-threshold").fill("256");
    await expect(
      page.getByText("Threshold must be a whole number between 0 and 255."),
    ).toBeVisible();
    await expect(save).toBeDisabled();
    await page.locator("#range-threshold").fill("128");
    await expect(save).toBeEnabled();

    await page.locator("#range-tool").selectOption("text_overlay");
    await page.locator("#range-text").fill("");
    await expect(page.getByText("Enter some text to overlay.")).toBeVisible();
    await expect(save).toBeDisabled();
    await page.locator("#range-text").fill("ok");
    await expect(save).toBeEnabled();
    await app.closeToolMenu();

    const invalid = [
      null,
      {},
      { tool: "rotate", toolParams: { degrees: 90 }, start: 0, end: 1 },
      { tool: "apply_range", toolParams: {}, start: 0, end: 1 },
      { tool: "brightness", toolParams: { brightness: -0.1 }, start: 0, end: 1 },
      { tool: "brightness", toolParams: { brightness: 2.1 }, start: 0, end: 1 },
      { tool: "brightness", toolParams: { brightness: "1" }, start: 0, end: 1 },
      { tool: "binarization", toolParams: { threshold: 1.5 }, start: 0, end: 1 },
      { tool: "binarization", toolParams: { threshold: 256 }, start: 0, end: 1 },
      {
        tool: "text_overlay",
        toolParams: { text: "", position: "top-left", fontSize: 20, color: "#ffffff", opacity: 1 },
        start: 0,
        end: 1,
      },
      { tool: "lut", toolParams: { preset: "sepia", intensity: 1 }, start: 0, end: 1 },
      { tool: "lut", toolParams: { preset: "warm", intensity: 2 }, start: 0, end: 1 },
      { tool: "brightness", toolParams: { brightness: 1 }, start: -1, end: 1 },
      { tool: "brightness", toolParams: { brightness: 1 }, start: 1, end: 1 },
      { tool: "brightness", toolParams: { brightness: 1 }, start: 2, end: 1 },
      { tool: "brightness", toolParams: { brightness: 1 }, start: "0", end: 1 },
      { tool: "brightness", toolParams: { brightness: 1 }, start: true, end: 1 },
      { tool: "brightness", toolParams: { brightness: 1 }, start: 0 },
    ];
    for (const params of invalid) {
      const response = await app.addToolRaw(
        session,
        videoProject._id,
        "apply_range",
        params,
      );
      expect(response.status(), JSON.stringify(params)).toBe(400);
    }

    const valid = await app.addToolRaw(session, videoProject._id, "apply_range", {
      tool: "brightness",
      toolParams: { brightness: 0 },
      start: 0,
      end: 0.01,
    });
    expect(valid.status(), await valid.text()).toBe(201);
    const stored = await app.getProject(session, videoProject._id);
    expect(stored.tools).toHaveLength(1);
    expect(stored.tools[0].params).toEqual({
      tool: "brightness",
      toolParams: { brightness: 0 },
      start: 0,
      end: 0.01,
    });
  });
});
