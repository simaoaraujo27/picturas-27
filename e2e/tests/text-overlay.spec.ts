import { test, expect } from "../support/app";
import {
  decodeImage,
  diffImages,
  extractVideoFrame,
  nearBinaryRatio,
  probeVideo,
} from "../support/media";

test.describe("Text overlay", () => {
  test("overlays styled multilingual text on an image and a video in one batch", async ({
    app,
    page,
  }) => {
    const session = await app.registerUser();
    const project = await app.createProject(session, "Text batch E2E", ["image", "video"]);
    await app.openProject(session, project);
    const originalImage = await app.download(project.imgs[0].url);
    const originalVideo = await app.download(project.imgs[1].url);

    await app.openTool("Overlay Text");
    const save = page.getByRole("button", { name: "Save", exact: true });
    const preview = page.getByRole("button", { name: "Preview", exact: true });
    await expect(save).toBeEnabled();
    await expect(preview).toBeEnabled();

    await page.locator("#overlay-text").fill("Olá\nE2E");
    await page.locator("#overlay-position").selectOption("bottom-right");
    await page.locator("#overlay-size").fill("24");
    await page.locator("#overlay-color").fill("ff3300");
    await app.setSlider(0.75, { min: 0, max: 1, step: 0.05 });

    const previewed = await app.preview();
    expect(previewed.isVideo).toBe(false);
    const previewImage = decodeImage(await app.download(previewed.url));
    const baseImage = decodeImage(originalImage);
    const bottomRight = diffImages(baseImage, previewImage, {
      x: 0.5,
      y: 0.5,
      width: 0.5,
      height: 0.5,
    });
    const topLeft = diffImages(baseImage, previewImage, {
      x: 0,
      y: 0,
      width: 0.4,
      height: 0.4,
    });
    expect(bottomRight.changedPixels).toBeGreaterThan(50);
    expect(bottomRight.changedRatio).toBeGreaterThan(0.01);
    expect(topLeft.changedPixels).toBe(0);
    await app.closePreview();

    await app.openTool("Overlay Text");
    await expect(page.locator("#overlay-text")).toHaveValue("Olá\nE2E");
    await app.saveTool("text_overlay");
    await expect
      .poll(async () => {
        const stored = await app.getProject(session, project._id);
        return stored.tools.find((tool) => tool.procedure === "text_overlay")?.params;
      })
      .toMatchObject({
        text: "Olá\nE2E",
        position: "bottom-right",
        fontSize: 24,
        color: "#ff3300",
        opacity: 0.75,
      });

    const results = await app.applyProject(session, project._id, 2);
    await expect(page.locator("button.aspect-square video")).toBeVisible();
    await expect(page.locator(".animate-pulse")).toHaveCount(0);

    const resultImage = results.imgs.find((item) => item.name === "colors.png");
    const resultVideo = results.imgs.find((item) => item.name === "sample.mp4");
    expect(resultImage).toBeTruthy();
    expect(resultVideo).toBeTruthy();

    const finalImage = decodeImage(await app.download(resultImage!.url));
    const previewToResult = diffImages(previewImage, finalImage);
    expect(previewToResult.meanAbs).toBeLessThan(1);
    expect(
      diffImages(baseImage, finalImage, { x: 0.5, y: 0.5, width: 0.5, height: 0.5 })
        .changedPixels,
    ).toBeGreaterThan(50);

    const finalVideo = await app.download(resultVideo!.url);
    const videoInfo = probeVideo(finalVideo);
    expect(videoInfo.duration).toBeCloseTo(4, 1);
    expect(videoInfo.audioCodec).toBe("aac");
    const sourceFrame = extractVideoFrame(originalVideo, 0.5);
    const finalFrame = extractVideoFrame(finalVideo, 0.5);
    expect(
      diffImages(sourceFrame, finalFrame, { x: 0.5, y: 0.5, width: 0.5, height: 0.5 })
        .changedPixels,
    ).toBeGreaterThan(20);
    expect(
      diffImages(sourceFrame, finalFrame, { x: 0, y: 0, width: 0.4, height: 0.4 })
        .changedRatio,
    ).toBeLessThan(0.02);
  });

  test("previews and applies a top-left video overlay while keeping audio", async ({
    app,
    page,
  }) => {
    const session = await app.registerUser();
    const project = await app.createProject(session, "Text video E2E", ["video"]);
    await app.openProject(session, project);
    const originalVideo = await app.download(project.imgs[0].url);

    await app.openTool("Overlay Text");
    await page.locator("#overlay-text").fill("VIDEO\nE2E");
    await page.locator("#overlay-position").selectOption("top-left");
    await page.locator("#overlay-size").fill("32");
    await page.locator("#overlay-color").fill("00cc44");

    const previewed = await app.preview();
    expect(previewed.isVideo).toBe(true);
    const previewVideo = await app.download(previewed.url);
    const previewInfo = probeVideo(previewVideo);
    expect(previewInfo.duration).toBeGreaterThan(2.5);
    expect(previewInfo.duration).toBeLessThan(3.5);
    const previewFrame = extractVideoFrame(previewVideo, 0.5);
    const sourcePreviewFrame = extractVideoFrame(originalVideo, 0.5);
    const previewTopLeft = diffImages(sourcePreviewFrame, previewFrame, {
      x: 0,
      y: 0,
      width: 0.55,
      height: 0.4,
    });
    expect(previewTopLeft.changedPixels).toBeGreaterThan(20);
    expect(
      diffImages(sourcePreviewFrame, previewFrame, {
        x: 0.55,
        y: 0.6,
        width: 0.45,
        height: 0.4,
      }).changedRatio,
    ).toBeLessThan(previewTopLeft.changedRatio / 2);
    await app.closePreview();

    await app.openTool("Overlay Text");
    await app.saveTool("text_overlay");
    await expect
      .poll(async () => {
        const stored = await app.getProject(session, project._id);
        return stored.tools.find((tool) => tool.procedure === "text_overlay")?.params;
      })
      .toMatchObject({
        text: "VIDEO\nE2E",
        position: "top-left",
        fontSize: 32,
        color: "#00cc44",
        opacity: 1,
      });

    const results = await app.applyProject(session, project._id, 1);
    await expect(page.locator("button.aspect-square video")).toBeVisible();
    const resultVideo = await app.download(results.imgs[0].url);
    const info = probeVideo(resultVideo);
    expect(info.duration).toBeCloseTo(4, 1);
    expect(info.audioCodec).toBe("aac");

    for (const time of [0.5, 3]) {
      const sourceFrame = extractVideoFrame(originalVideo, time);
      const resultFrame = extractVideoFrame(resultVideo, time);
      expect(
        diffImages(sourceFrame, resultFrame, { x: 0, y: 0, width: 0.55, height: 0.4 })
          .changedPixels,
      ).toBeGreaterThan(20);
      expect(
        diffImages(sourceFrame, resultFrame, { x: 0.55, y: 0.6, width: 0.45, height: 0.4 })
          .changedRatio,
      ).toBeLessThan(0.02);
    }
  });

  test("validates overlay text in the UI and at API boundaries", async ({ app, page }) => {
    const session = await app.registerUser();
    const project = await app.createProject(session, "Text validation E2E", ["image"]);
    await app.openProject(session, project);

    await app.openTool("Overlay Text");
    const save = page.getByRole("button", { name: "Save", exact: true });
    const preview = page.getByRole("button", { name: "Preview", exact: true });

    await page.locator("#overlay-text").fill("");
    await expect(page.getByText("Enter some text to overlay.")).toBeVisible();
    await expect(save).toBeDisabled();
    await expect(preview).toBeDisabled();

    await page.locator("#overlay-text").fill("x".repeat(201));
    await expect(page.getByText("Text must be at most 200 characters.")).toBeVisible();
    await expect(save).toBeDisabled();

    await page.locator("#overlay-text").fill("ok");
    await expect(save).toBeEnabled();
    await page.locator("#overlay-size").fill("7");
    await expect(page.getByText("Font size must be between 8 and 512 px.")).toBeVisible();
    await expect(save).toBeDisabled();
    await page.locator("#overlay-size").fill("513");
    await expect(save).toBeDisabled();
    await page.locator("#overlay-size").fill("32");
    await expect(save).toBeEnabled();
    await app.closeToolMenu();

    const base = {
      text: "ok",
      position: "top-left",
      fontSize: 32,
      color: "#00ff00",
      opacity: 1,
    };
    const invalid = [
      { ...base, text: "" },
      { ...base, text: "   " },
      { ...base, text: "x".repeat(201) },
      { ...base, text: "bad\u0001char" },
      { ...base, position: "top" },
      { ...base, fontSize: 7 },
      { ...base, fontSize: 513 },
      { ...base, fontSize: 12.5 },
      { ...base, color: "green" },
      { ...base, opacity: -0.01 },
      { ...base, opacity: 1.01 },
      { ...base, opacity: "0.5" },
    ];
    for (const params of invalid) {
      const response = await app.addToolRaw(session, project._id, "text_overlay", params);
      expect(response.status(), JSON.stringify(params)).toBe(400);
    }

    let response = await app.addToolRaw(session, project._id, "text_overlay", {
      text: "x".repeat(200),
      position: "bottom-right",
      fontSize: 8,
      color: "#00ff00",
      opacity: 0,
    });
    expect(response.status(), await response.text()).toBe(201);
    response = await app.addToolRaw(session, project._id, "text_overlay", {
      ...base,
      fontSize: 512,
    });
    expect(response.status(), await response.text()).toBe(201);

    const stored = await app.getProject(session, project._id);
    expect(stored.tools.filter((tool) => tool.procedure === "text_overlay")).toHaveLength(2);
    expect(stored.tools[0].params).toMatchObject({
      text: "x".repeat(200),
      fontSize: 8,
      opacity: 0,
    });
    expect(stored.tools[1].params).toMatchObject({ fontSize: 512, opacity: 1 });
  });

  test("accepts all nine overlay positions on an image result", async ({ app }) => {
    const session = await app.registerUser();
    const projectImage = await app.createProject(session, "Text positions E2E", ["image"]);
    const original = decodeImage(await app.download(projectImage.imgs[0].url));
    const positions = [
      "top-left",
      "top-center",
      "top-right",
      "middle-left",
      "middle-center",
      "middle-right",
      "bottom-left",
      "bottom-center",
      "bottom-right",
    ];
    const corners = ["top-left", "middle-center", "bottom-right"];
    for (const position of positions) {
      const response = await app.addToolRaw(session, projectImage._id, "text_overlay", {
        text: "X",
        position,
        fontSize: 40,
        color: "#ff0000",
        opacity: 1,
      });
      expect(response.status(), `${position}: ${await response.text()}`).toBe(201);
    }
    const stored = await app.getProject(session, projectImage._id);
    expect(stored.tools.map((tool) => tool.params.position)).toEqual(positions);
    expect(corners.length).toBe(3);

    await app.openProject(session, projectImage);
    await app.applyProject(session, projectImage._id, 1);
    const results = await app.getResults(session, projectImage._id);
    const edited = decodeImage(await app.download(results.imgs[0].url));
    expect(diffImages(original, edited).changedPixels).toBeGreaterThan(50);
    expect(nearBinaryRatio(edited)).toBeLessThan(1);
  });
});
