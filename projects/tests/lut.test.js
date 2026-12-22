const test = require('node:test');
const assert = require('node:assert/strict');
const {
  imageTools,
  videoPipeline,
  videoOps,
  unsupportedVideoTools,
  validatePipelineTools,
  validateLutParams,
} = require('../utils/video');
const { makePreviewCacheKey } = require('../utils/cacheKey');

const lut = (params = {}) => ({
  procedure: 'lut',
  params: {
    preset: 'sepia',
    intensity: 0.5,
    ...params,
  },
});

test('lut params accept every preset and intensity boundaries', () => {
  for (const preset of ['sepia', 'high_contrast', 'black_white', 'cinematic']) {
    assert.equal(validateLutParams(lut({ preset, intensity: 0 }).params), null);
    assert.equal(validateLutParams(lut({ preset, intensity: 1 }).params), null);
  }
  assert.equal(validateLutParams(lut({ intensity: 0.5 }).params), null);
});

test('lut params reject unknown presets and malformed intensities', () => {
  const invalid = [
    lut({ preset: '' }),
    lut({ preset: 'warm' }),
    lut({ preset: 'cool' }),
    lut({ preset: 'mono' }),
    lut({ preset: '../sepia' }),
    lut({ preset: 'sepia\n' }),
    lut({ preset: null }),
    lut({ preset: 123 }),
    lut({ intensity: -0.01 }),
    lut({ intensity: 1.01 }),
    lut({ intensity: '0.5' }),
    lut({ intensity: null }),
    lut({ intensity: true }),
    lut({ intensity: Number.NaN }),
    lut({ intensity: Number.POSITIVE_INFINITY }),
    { procedure: 'lut', params: { preset: 'sepia' } },
    { procedure: 'lut', params: { intensity: 0.5 } },
    { procedure: 'lut', params: null },
  ];
  for (const tool of invalid) {
    assert.match(validateLutParams(tool.params), /lut|preset|intensity/i);
  }
});

test('pipeline validation includes lut and keeps existing tool validation', () => {
  assert.equal(validatePipelineTools([lut()]), null);
  assert.match(validatePipelineTools([lut({ preset: 'warm' })]), /lut|preset/i);
  assert.match(
    validatePipelineTools([
      lut({ intensity: 2 }),
      { procedure: 'extract_frames', params: { mode: 'count', count: 2, format: 'png' } },
    ]),
    /lut|intensity|frame extraction/i,
  );
  assert.match(
    validatePipelineTools([
      { procedure: 'text_overlay', params: { text: '' } },
      lut(),
    ]),
    /text/i,
  );
});

test('lut applies to both images and videos and counts per video', () => {
  const project = {
    imgs: [
      { _id: 'v1', media_type: 'video' },
      { _id: 'v2', media_type: 'video' },
      { _id: 'i1', media_type: 'image' },
    ],
    tools: [
      { position: 0, procedure: 'lut', params: lut().params },
      { position: 1, procedure: 'trim', params: { imgId: 'v1', start: 0, end: 1 } },
    ],
  };
  assert.deepEqual(imageTools(project).map((t) => t.procedure), ['lut']);
  assert.deepEqual(videoPipeline(project, 'v1').map((t) => t.procedure), ['lut', 'trim']);
  assert.deepEqual(videoPipeline(project, 'v2').map((t) => t.procedure), ['lut']);
  assert.deepEqual(unsupportedVideoTools(project), []);
  assert.equal(videoOps(project), 3);
});

test('preview cache key changes with lut preset and intensity', () => {
  const base = makePreviewCacheKey('sha', [lut()]);
  assert.notEqual(base, makePreviewCacheKey('sha', [lut({ preset: 'high_contrast' })]));
  assert.notEqual(base, makePreviewCacheKey('sha', [lut({ intensity: 0.75 })]));
});
