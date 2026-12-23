# PictuRAS Authors

PictuRAS is a cumulative effort of several generations of students of _Requisitos e Arquitetura
de Software_ at the **University of Minho**. Please keep this file growing rather than
replacing it: add a new section for each new generation or contribution.

## Original authors — Group A, 2024/2025

The initial design and implementation:

- **PG55926** — Carlos Alberto Ribeiro
- **PG55932** — Diogo Cardoso Ferreira
- **PG55934** — Diogo Gomes Matos
- **PG55946** — Guilherme João Fernandes Barbosa
- **PG57558** — João Henrique Costa Ferreira
- **PG55958** — João Manuel Matos Fernandes
- **PG55969** — José Filipe Ribeiro Rodrigues
- **PG55973** — Juciano Gomes Farias Junior
- **PG55989** — Nuno Ricardo Silva Gomes

## Evolution — Group PL3-G, 2025/2026

Contributed HTTPS/TLS termination, encryption at rest and field-level encryption, automated
database backups, the generative expand tool with its local mock, third-party watermark tool
integration, and assorted frontend and service improvements:

- **PG60259** — Gabriel Veloso Antunes
- **PG60263** — Guilherme Pinto Pinho
- **PG60284** — Miguel Freixo Machado
- **PG61515** — Diogo Miguel Pinto
- **PG61534** — Mariana Miguel Pinto

## Video support — Group PL1-G4, 2026/2027

Contributed video support as an MVP: video upload with validation and per-plan limits, the
`video_tool` ffmpeg worker, the video-only `trim` and `speed` tools, and the frontend for video
upload, playback and editing:

- **PG61468** — José Nuno Fernandes do Vale Taveira Campelo
- **PG62409** — Martim Pereira Ribeiro
- **PG63966** — Gonçalo José Vieira de Castro
- **PG64019** — Pedro Miguel Cardoso Ribeiro

## Phase 1 ideas — Groups PL2-G5 and PL5-G6, 2026/2027

Automatic subtitles and frame extraction were adapted by the lecturers from these groups'
Phase 1 submissions (see [Video Tools](README.md#-video-tools)); they are not wholesale imports.

**PL2-G5** — automatic subtitles with local Faster-Whisper, speech/no-audio handling, and
interval-based frame sampling with bounded output:

- **PG63933** — Cláudio Rafael Oliveira Ferreira
- **PG63948** — Diogo Linhares Campos
- **PG64003** — Marco António Ferreira Abreu
- **PG64010** — Nelson Daniel Araújo Sousa

**PL5-G6** — count-based PNG/JPEG frame extraction, frame manifests with timestamps and atomic
output:

- **PG64011** — Nuno Daniel Abreu da Silva
- **PG64042** — Vicente Alexandre Fernandes da Silva
- **PG64044** — Vítor Hugo Inácio Mina
- **PG65418** — João Pedro Belece Bernardo

## Phase 3 integration — 2026/2027

Credits are for the Phase 1 specifications that were adapted into the integrated features; no
Phase 1 code was copied (the scope was rewritten as a minimal production-ready subset of each
use case — see `report/doc-integracao.typ`).

**PL3-G7** — text overlay over images and videos (UC-VID-004, `REQ-VID-TXT-001..012`), adapted
into the shared `Tools/utils/text_effect.py` renderer and `text_overlay` tool. Static text only
(SRT/VTT import, timed blocks and soft-sub were not integrated). The same group's colour grading
specification (UC-VID-005, `REQ-VID-COL-001..010`) was adapted into the shared
`Tools/utils/lut_effect.py` renderer, four bundled `.cube` presets (`sepia`, `high_contrast`,
`black_white`, `cinematic`), 17³/33³/65³ grid validation and the `lut` tool (user `.cube` upload
and GPU preview were not integrated):

- **pg63951** — Duarte Pinto Bravo
- **pg63976** — Ivo Costa Sousa
- **pg62405** — João Afonso Almeida Sousa
- **pg64022** — Ricardo Eusebio Cerqueira
- **pg65445** — Tiago Gonçalves Melo

**PL3-G6** — applying a frame effect to a time range of a video (UC-VID-001,
`REQ-VID-APLIC-001..013`), adapted into the `apply_range` composite pipeline tool, validation in
`projects/utils/video.js` and `Tools/utils/range_effect.py`, and execution in `Tools/video/`. It
keeps the four allowed inner tools (`brightness`, `contrast`, `saturation`, `binarization`),
enforces 0.1 s resolution, a 1 s minimum and the per-plan cap (30 s free, 300 s premium), and
validates the interval against the duration at that pipeline point in the worker; omitting
`start`/`end` to mean the whole video (Should) was not integrated. The Phase 1 report cover shows
the group as PL3-G36; the catalogue and this credit use PL3-G6:

- **PG65447** — Tomás Ramalhete
- **PG63985** — João Tomás
- **PG63972** — Hugo Cunha
- **PG65422** — Lourenço Martins
- **PG63943** — Diogo Costa

## Continuation — Group PL?-?, 2026/2027

That is you. Add your names here as you start working on the project:

- **pg64029** — Simão Araújo

_Note: minor improvements and adjustments have also been introduced by the course lecturers._
