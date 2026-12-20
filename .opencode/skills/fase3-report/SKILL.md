---
name: fase3-report
description: Use when writing, reviewing, or packaging the PictuRAS Phase 3 report, requirements, architectural decisions, tests traceability, AI-use evidence, or deliverables.
---

# Phase 3 report and deliverables (PictuRAS)

Use `fase3_guidelines.pdf` as the source of truth. The report is short and
delta-focused: reference Phase 1 reports and the official repo instead of
repeating them.

## Deliverables

- `doc-integracao.pdf`: individual report.
- `src-doc-integracao.zip`: editable report source (e.g. LaTeX/Typst).
- `solucao-integracao.zip`: repository with the 3 integrated features,
  including `.git`, without generated artifacts (`node_modules/`, etc.).
- AI evidence: agent configuration, skills (`.opencode/skills/<id>/SKILL.md`),
  relevant prompts, in the report and in the solution.
- Run instructions: report annex and/or `README.md`.

## Selected features (see `report/features-selecionadas.md`)

| Feature | Origin (Phase 1) | Media |
| --- | --- | --- |
| Sobrepor texto ao vídeo | PL3-G7/UC-VID-004 | image + video |
| Tratamento de cor com LUTs | PL1-G7/UC-VID-002 or PL3-G7/UC-VID-005 | image + video |
| Aplicar ferramenta a um intervalo do vídeo | PL3-G6/UC-VID-001 | video |

Confirm the exact scope in the Phase 1 reports/MVP before freezing
requirements; record what was reused/adapted/rewritten and credit the origin
team in `AUTHORS.md`.

## Identifiers (never reuse a deleted ID)

- `UC-F3-nn`: revised use case, one per integrated feature.
- `REQ-F3-{FUNC}-nnn`: requirement (e.g. `REQ-F3-TEXT-001`,
  `REQ-F3-LUT-001`, `REQ-F3-INTERVAL-001`), with acceptance criteria and
  verifiable NFRs (limits, response times, failure behavior).
- `DA-nn`: architectural decision with context, alternatives, consequences and
  linked requirements.
- `TST-{FUNC}-nn`: test id.
- Origin ids: `PLx-Gy/UC-VID-nnn`, `PLx-Gy/REQ-VID-*`; base ids `UC-VID-nnn`,
  `REQ-VID-*`.

## Report structure

1. Introduction.
2. Chosen features: table with feature, origin team/UC, reused/adapted/rewritten
   and final state; justify the choice for stakeholders and fit with existing
   tools.
3. Requirements: revised use cases (only the delta), FR/NFR with acceptance
   criteria, impact on use-case diagram, domain model and base requirements.
4. Architecture and integration: updated component view (new/changed
   highlighted), `DA-nn` decisions, sequence diagram for at least one feature,
   pipeline and batch integration rules.
5. Production readiness: robustness (validation, errors, partial failures,
   limits, quotas), configuration, deployment, logging, docs; what is still
   missing for real production.
6. AI-assisted implementation: tools/models/configuration (skills, project
   instructions), supported tasks, validation done, evidence, critical
   analysis. Keep a short usage log (e.g. `report/ai-usage.md`).
7. Tests and traceability: strategy and environment, new and regression
   results, matrix requirement -> component(s) -> test(s) -> result,
   limitations and known defects.
8. Conclusion: contributions, left undone and why, lessons learned.
Annexes: how to build/run the solution and run tests.
Cover: student name/number, starting commit (official
`picturas-um/picturas-27`, start commit `0523102` unless noted), delivered
version.

## Before submitting (checklist)

- [ ] 3 distinct features, new vs the official repo, adequate complexity,
      origin team and UC identified.
- [ ] Starting commit identified.
- [ ] Revised spec with verifiable requirements and acceptance criteria.
- [ ] Each feature works in the pipeline and batch, with clear media and
      compatibility rules.
- [ ] DAs linked to requirements with alternatives and consequences.
- [ ] Error cases, limits and quotas handled and tested; no secrets in code.
- [ ] Automatic tests (new and regression) with results recorded.
- [ ] `README.md`, `AGENTS.md` and deployment config updated; origin team
      credited.
- [ ] AI-agent use documented with validation and evidence.
- [ ] `solucao-integracao.zip` includes `.git` and excludes generated artifacts
      (e.g. `node_modules`).
