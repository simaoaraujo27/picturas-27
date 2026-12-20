---
name: change-video-pipeline
description: Use when changing the PictuRAS video pipeline rules or video worker - ordering, temporal tools (trim, speed, subtitles, extract_frames), preview, batch, cache, quotas, or frame effects.
---

# Change the PictuRAS video pipeline

Read `AGENTS.md` (Processing flow, Media types, Known pitfalls) and keep image
and video behavior consistent.

## Semantics to pin down before coding

- Videos: `projects` sends ONE message per video with the whole pipeline to
  `video_queue`. The worker decodes once, applies frame effects, encodes once to
  MP4/H.264 + AAC keeping audio, reports progress on `ws_queue`, acks only at
  the end and leaves no partial output on failure.
- Preview renders only the first `VIDEO_PREVIEW_SECONDS` (default 3 s).
- Images: one message per (image, tool); video-only tools are skipped by
  `imageTools`.
- Per-video tools (`params.imgId`: trim, speed) apply only to their video;
  project-wide tools apply to every media item of the right type.
- `extract_frames` is video-only, terminal and unique; ordering rules live in
  `validateFrameExtraction` / `insertPipelineTool`.
- Each effect applied to a video counts as one operation (`videoOps`),
  independent of duration.
- The preview cache key (`projects/utils/cacheKey.js`) includes tool order and
  params.

## Files

- `projects/utils/video.js`: procedure lists (`VIDEO_TOOLS`,
  `VIDEO_ONLY_TOOLS`, `PER_VIDEO_TOOLS`), `videoPipeline`, `imageTools`,
  validation/insertion helpers and `videoOps`. Add rules here and call them
  from the POST tool / process routes in `projects/routes/projects.js`.
- `Tools/video/effects.py`: frame effects mirroring `Tools/<tool>`;
  `FRAME_EFFECTS`, `TIME_EFFECTS`, `SUPPORTED`.
- `Tools/video/video_processor.py`: `validate_tools`, `resolve_trim`,
  `resolve_speed`, `_process_video`, stage composition for
  subtitles/extract_frames and `process_video`.
- `Tools/video/tests/` (pytest) and `projects/tests/`
  (`video-pipeline.test.js`, `frame-extraction.test.js`, `process-batch.test.js`).
- Frontend mirrors: `frontend/lib/tool-types.ts`,
  `frontend/components/toolbar/`, `frontend/app/dashboard/[pid]/page.tsx`
  (video-only exclusions, progress, AI list).

## Workflow

1. Write the rule in one place: `projects/utils/video.js` for media targeting
   and ordering, `video_processor.py` for execution.
2. Define edge cases first: invalid ranges, values outside duration, interaction
   with trim/speed (which timeline the times refer to), subtitles/extract_frames
   ordering, preview length, missing audio, malformed messages.
3. Validate at the trust boundary (`projects`) and again in the worker; return
   clear error codes/messages via `project_queue`; ack only after completion.
4. Keep frame math identical between the image tool and `effects.py`; keep
   audio in sync (`resolve_trim`, `resolve_speed`, `atempo_chain`).
5. Tests: `cd Tools/video && .venv/bin/python -m pytest -q tests` (needs
   ffmpeg/ffprobe on PATH); `cd projects && npm install` once then
   `node --test tests`. Reuse `make_video`/`sample_video` fixtures. Cover
   success, boundaries, error paths, preview and regression of existing tools.
6. Rebuild: `docker compose up -d --build video_tool projects frontend` and
   `docker compose restart nginx` after a frontend rebuild. Verify preview,
   full processing and progress events manually.

Done when media types, ordering and combinations are documented, quotas are
correct, preview is consistent, regression tests pass, no partial outputs or
early acks remain, and `README.md`/`AGENTS.md` are updated if the contract
changed.
