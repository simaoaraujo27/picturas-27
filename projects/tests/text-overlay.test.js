const test = require('node:test');
const assert = require('node:assert/strict');
const {
  imageTools,
  videoPipeline,
  videoOps,
  unsupportedVideoTools,
  validatePipelineTools,
  validateTextOverlayParams,
} = require('../utils/video');
const { makePreviewCacheKey } = require('../utils/cacheKey');

const overlay = (params = {}) => ({
  procedure: 'text_overlay',
  params: {
    text: 'Hello',
    position: 'bottom-center',
    fontSize: 32,
    color: '#ffffff',
    opacity: 1,
    ...params,
  },
});

test('text overlay params accept defaults, boundaries and trimmed content', () => {
  assert.equal(validateTextOverlayParams(overlay().params), null);
  assert.equal(validateTextOverlayParams(overlay({ fontSize: 8, opacity: 0 }).params), null);
  assert.equal(validateTextOverlayParams(overlay({ fontSize: 512, opacity: 1 }).params), null);
  assert.equal(validateTextOverlayParams(overlay({ text: 'a'.repeat(200) }).params), null);
  for (const position of [
    'top-left', 'top-center', 'top-right',
    'middle-left', 'middle-center', 'middle-right',
    'bottom-left', 'bottom-center', 'bottom-right',
  ]) {
    assert.equal(validateTextOverlayParams(overlay({ position }).params), null);
  }
});

test('text overlay params reject empty, long, malformed and out-of-range values', () => {
  const invalid = [
    overlay({ text: '' }),
    overlay({ text: '   ' }),
    overlay({ text: '\n\t ' }),
    overlay({ text: 'a'.repeat(201) }),
    overlay({ text: 'bad\u0000char' }),
    overlay({ text: 123 }),
    overlay({ position: 'top' }),
    overlay({ position: null }),
    overlay({ fontSize: 7 }),
    overlay({ fontSize: 513 }),
    overlay({ fontSize: 20.5 }),
    overlay({ fontSize: '32' }),
    overlay({ fontSize: true }),
    overlay({ color: 'red' }),
    overlay({ color: '#fff' }),
    overlay({ color: '#gggggg' }),
    overlay({ color: null }),
    overlay({ color: '#ffffff\n' }),
    overlay({ opacity: -0.01 }),
    overlay({ opacity: 1.01 }),
    overlay({ opacity: '1' }),
    overlay({ opacity: null }),
    overlay({ opacity: Number.NaN }),
  ];
  for (const tool of invalid) {
    assert.match(validateTextOverlayParams(tool.params), /text|position|font size|color|opacity/i);
  }
  assert.match(validateTextOverlayParams(null), /params/i);
});

test('pipeline validation includes text overlay params and preserves frame extraction rules', () => {
  assert.equal(validatePipelineTools([overlay()]), null);
  assert.match(validatePipelineTools([overlay({ color: 'red' })]), /color/i);
  assert.match(
    validatePipelineTools([
      { procedure: 'extract_frames', params: { mode: 'count', count: 2, format: 'png' } },
      overlay({ fontSize: 3 }),
    ]),
    /frame extraction|font size/i,
  );
});

test('text overlay applies to both images and videos and counts per video', () => {
  const project = {
    imgs: [
      { _id: 'v1', media_type: 'video' },
      { _id: 'v2', media_type: 'video' },
      { _id: 'i1', media_type: 'image' },
    ],
    tools: [
      { position: 0, procedure: 'text_overlay', params: overlay().params },
      { position: 1, procedure: 'trim', params: { imgId: 'v1', start: 0, end: 1 } },
    ],
  };
  assert.deepEqual(imageTools(project).map((t) => t.procedure), ['text_overlay']);
  assert.deepEqual(videoPipeline(project, 'v1').map((t) => t.procedure), ['text_overlay', 'trim']);
  assert.deepEqual(videoPipeline(project, 'v2').map((t) => t.procedure), ['text_overlay']);
  assert.deepEqual(unsupportedVideoTools(project), []);
  assert.equal(videoOps(project), 3);
});

test('preview cache key changes with text overlay params', () => {
  const tools = [{ procedure: 'text_overlay', params: overlay().params }];
  const base = makePreviewCacheKey('sha', tools);
  assert.notEqual(base, makePreviewCacheKey('sha', [overlay({ color: '#000000' })]));
  assert.notEqual(base, makePreviewCacheKey('sha', [overlay({ text: 'Other' })]));
  assert.notEqual(base, makePreviewCacheKey('sha', [overlay({ opacity: 0.5 })]));
});
