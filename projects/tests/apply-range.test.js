const test = require('node:test');
const assert = require('node:assert/strict');
const {
  imageTools,
  videoPipeline,
  videoOps,
  unsupportedVideoTools,
  validatePipelineTools,
  validateApplyRangeParams,
} = require('../utils/video');
const { makePreviewCacheKey } = require('../utils/cacheKey');

const innerParams = (tool) => ({
  brightness: { brightness: 1.5 },
  contrast: { contrastFactor: 1.5 },
  saturation: { saturationFactor: 1.5 },
  binarization: { threshold: 128 },
}[tool]);

const rangeTool = (params = {}) => ({
  procedure: 'apply_range',
  params: {
    tool: 'brightness',
    toolParams: { brightness: 1.5 },
    start: 1,
    end: 2,
    ...params,
  },
});

test('range validation accepts allowed inner tools and boundaries', () => {
  for (const tool of ['brightness', 'contrast', 'saturation', 'binarization']) {
    assert.equal(validateApplyRangeParams(rangeTool({ tool, toolParams: innerParams(tool) }).params), null);
  }
  assert.equal(validateApplyRangeParams(rangeTool({ start: 0, end: 1 }).params), null);
  assert.equal(validateApplyRangeParams(rangeTool({ start: 2.5, end: 7.2 }).params), null);
});

test('range validation rejects bad outer and inner parameters', () => {
  const invalid = [
    rangeTool({ start: -0.01 }),
    rangeTool({ start: 1, end: 1 }),
    rangeTool({ start: 2, end: 1 }),
    rangeTool({ start: 0, end: 0.5 }),
    rangeTool({ start: 0.05, end: 1.05 }),
    rangeTool({ start: '0' }),
    rangeTool({ start: true }),
    rangeTool({ start: Number.NaN }),
    rangeTool({ end: '1' }),
    rangeTool({ end: Number.POSITIVE_INFINITY }),
    rangeTool({ tool: 'rotate', toolParams: { degrees: 90 } }),
    rangeTool({ tool: 'resize', toolParams: { width: 10, height: 10 } }),
    rangeTool({ tool: 'border', toolParams: { borderWidth: 2, r: 0, g: 0, b: 0 } }),
    rangeTool({ tool: 'apply_range', toolParams: {} }),
    rangeTool({ tool: 'trim', toolParams: {} }),
    rangeTool({ tool: null }),
    rangeTool({ toolParams: null }),
    rangeTool({ toolParams: [] }),
    rangeTool({ tool: 'brightness', toolParams: {} }),
    rangeTool({ tool: 'brightness', toolParams: { brightness: -1 } }),
    rangeTool({ tool: 'brightness', toolParams: { brightness: 2.1 } }),
    rangeTool({ tool: 'brightness', toolParams: { brightness: '1' } }),
    rangeTool({ tool: 'brightness', toolParams: { brightness: true } }),
    rangeTool({ tool: 'contrast', toolParams: { contrastFactor: 3 } }),
    rangeTool({ tool: 'saturation', toolParams: { saturationFactor: null } }),
    rangeTool({ tool: 'binarization', toolParams: { threshold: 128.5 } }),
    rangeTool({ tool: 'binarization', toolParams: { threshold: 256 } }),
    rangeTool({ tool: 'text_overlay', toolParams: { text: 'Hi', position: 'top-left', fontSize: 20, color: '#ff0000', opacity: 1 } }),
    rangeTool({ tool: 'lut', toolParams: { preset: 'sepia', intensity: 1 } }),
    null,
  ];
  for (const tool of invalid) {
    assert.match(validateApplyRangeParams(tool && tool.params !== undefined ? tool.params : tool), /range|tool|params|start|end|brightness|contrast|saturation|threshold/i);
  }
  assert.match(validateApplyRangeParams(null), /range|params/i);
  const missing = rangeTool();
  delete missing.params.start;
  assert.match(validateApplyRangeParams(missing.params), /start/i);
  const missingEnd = rangeTool();
  delete missingEnd.params.end;
  assert.match(validateApplyRangeParams(missingEnd.params), /end/i);
});

test('pipeline validation includes range effect and keeps other validations', () => {
  assert.equal(validatePipelineTools([rangeTool()]), null);
  assert.match(validatePipelineTools([rangeTool({ tool: 'lut', toolParams: { preset: 'sepia', intensity: 1 } })]), /range|tool/i);
  assert.equal(validatePipelineTools([rangeTool({ start: 0, end: 30 })], 'free'), null);
  assert.match(validatePipelineTools([rangeTool({ start: 0, end: 30.1 })], 'free'), /30|limit|plan/i);
  assert.equal(validatePipelineTools([rangeTool({ start: 0, end: 300 })], 'premium'), null);
  assert.match(validatePipelineTools([rangeTool({ start: 0, end: 300.1 })], 'premium'), /300|limit|plan/i);
  assert.match(
    validatePipelineTools([
      rangeTool({ start: 2, end: 1 }),
      { procedure: 'extract_frames', params: { mode: 'count', count: 2, format: 'png' } },
    ]),
    /range|start|end|frame extraction/i,
  );
});

test('range effect is video-only and applies to every video', () => {
  const project = {
    imgs: [
      { _id: 'v1', media_type: 'video' },
      { _id: 'v2', media_type: 'video' },
      { _id: 'i1', media_type: 'image' },
    ],
    tools: [
      { position: 0, procedure: 'apply_range', params: rangeTool().params },
      { position: 1, procedure: 'trim', params: { imgId: 'v1', start: 0, end: 1 } },
    ],
  };
  assert.deepEqual(imageTools(project).map((t) => t.procedure), []);
  assert.deepEqual(videoPipeline(project, 'v1').map((t) => t.procedure), ['apply_range', 'trim']);
  assert.deepEqual(videoPipeline(project, 'v2').map((t) => t.procedure), ['apply_range']);
  assert.deepEqual(unsupportedVideoTools(project), []);
  assert.equal(videoOps(project), 3);
});

test('preview cache key changes with range parameters', () => {
  const base = makePreviewCacheKey('sha', [rangeTool()]);
  assert.notEqual(base, makePreviewCacheKey('sha', [rangeTool({ start: 0.5 })]));
  assert.notEqual(base, makePreviewCacheKey('sha', [rangeTool({ end: 3 })]));
  assert.notEqual(base, makePreviewCacheKey('sha', [rangeTool({ toolParams: { brightness: 0.5 } })]));
  assert.notEqual(base, makePreviewCacheKey('sha', [rangeTool({ tool: 'binarization', toolParams: innerParams('binarization') })]));
});
