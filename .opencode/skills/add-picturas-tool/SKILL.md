---
name: add-picturas-tool
description: Use when adding a new image/video tool (procedure) to PictuRAS, wiring its Python microservice, RabbitMQ queue, projects orchestrator, video worker effect, frontend toolbar, tests, and docs.
---

# Add a PictuRAS tool

Checklist for a new procedure that must work in the image pipeline and/or the
video worker. Read `AGENTS.md` first and keep the existing architecture.

## 1. Image microservice (`Tools/<tool>/`)

- Copy the simplest matching tool: `Tools/border/` for a PIL operation
  (`<tool>.py`, `Dockerfile`, `requirements.txt`, `__init__.py`).
- Use shared `Tools/utils` (`Img_Handler`, `ToolMSG`, `env`) and keep the
  message contract (`messageId`, `timestamp`, `procedure`,
  `parameters.inputImageURI` / `outputImageURI`).
- Validate parameters inside the tool before processing and return the tool's
  error code/message. Image tools auto-ack and swap ids on error replies, so
  validate in `projects` too.
- Parameter names must match the frontend and `Tools/video/effects.py`.

## 2. Wiring across services

- `rabbitMQ/definitions.json`: add `<tool>_queue` (durable) and a binding from
  exchange `picturas` with routing key `<tool>_queue`.
- `projects/utils/project_msg.js`: add `'<tool>': '<tool>_queue'`.
- `docker-compose.yaml`: copy a simple service block (e.g. `border_tool`) with
  `build.context: ./Tools`, `dockerfile: <tool>/Dockerfile`,
  `depends_on.rabbitmq.condition: service_healthy`, `networks: [elk]` and
  `volumes: [image_data:/app/images]`.
- `projects/utils/video.js`: add the procedure to `VIDEO_TOOLS`; use
  `VIDEO_ONLY_TOOLS` if images must skip it and `PER_VIDEO_TOOLS` if params
  carry `imgId` like trim/speed. Add ordering rules like
  `validateFrameExtraction` when needed.

## 3. Video worker (`Tools/video/`)

- Mirror the image operation in `Tools/video/effects.py` (same PIL math and
  parameter names). Frame effects go into `FRAME_EFFECTS`.
- If the tool changes time or audio, implement it in `video_processor.py`
  (`validate_tools`, `resolve_*`, `_process_video` / stage composition) and
  keep the 3 s preview, trim/speed sync and no-partial-output guarantees.
- Confirm `validate_tools` allows the new procedure.

## 4. Frontend

- `frontend/lib/tool-types.ts`: add a `<Tool>Params` interface and add the
  procedure to `ToolNames`.
- `frontend/components/toolbar/<tool>-tool.tsx`: copy `border-tool.tsx` (state,
  `ToolbarButton`, defaults). Register the import and render it in `toolbar.tsx`.
- `frontend/app/dashboard/[pid]/page.tsx`: update the video-only exclusion list
  for `imageToolCount` and `aiProcedures` when applicable. In projects with
  videos, image-only tools stay hidden.
- `toolbar-button.tsx`: extend long-running preview timeouts only for slow tools
  (same pattern as subtitles / extract_frames).
- Preview cache (`projects/utils/cacheKey.js`) hashes procedure + params; make
  sure any external file (e.g. LUT) is represented in the params/hash.

## 5. Tests and verification

- Video worker (host, needs ffmpeg/ffprobe):
  `cd Tools/video && python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt`
  then `.venv/bin/python -m pytest -q tests`.
- Projects tests: `cd projects && npm install` once, then `node --test tests`.
- Add unit/boundary/error tests for the new tool and regression tests for
  existing effects; cover preview, batch and quotas where relevant.
- Rebuild changed services:
  `docker compose up -d --build <tool>_tool video_tool projects frontend`
  and `docker compose restart nginx` after a frontend rebuild. For RabbitMQ
  definition changes, rebuild/recreate rabbitmq so definitions are reloaded.

## 6. Docs

- Update `README.md` (tool and parameters), `AGENTS.md` (architecture/pitfalls)
  and credit the Phase 1 origin team in `AUTHORS.md` when the tool derives from
  Phase 1. Never put secrets in code.

Done when tests pass, compose builds, the tool works via preview and full
processing on its supported media types, error cases are covered and docs are
updated.
