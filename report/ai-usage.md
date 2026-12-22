# Registo de utilização de agentes de IA — Fase 3

Este registo acompanha o relatório `doc-integracao.pdf` e documenta a utilização de
agentes de IA na integração das três funcionalidades no PictuRAS. O aluno é
responsável por todo o código, decisões e texto entregues.

## Ferramentas, modelo e configuração

- **Agente:** OpenCode (sessão de coding agent no repositório `picturas-27`).
- **Modelo:** DeepSeek V4.1 Flash (variante Free), em modo de resposta concisa
  (`ponytail` full) com instrução de alterações mínimas e completas.
- **Instruções de projeto:** `AGENTS.md` na raiz (arquitetura, regras de media,
  convenções, pitfalls e comandos de teste).
- **Skills do projeto (versionadas em `.opencode/skills/`):**
  - `add-picturas-tool` — procedimento para adicionar uma ferramenta de imagem:
    microserviço Python, fila RabbitMQ, orquestrador, worker de vídeo,
    frontend, testes e documentação.
  - `change-video-pipeline` — regras do pipeline de vídeo, preview, quota,
    validação no orquestrador e no worker, testes e rebuild.
  - `fase3-report` — requisitos, decisões arquiteturais, rastreabilidade,
    evidências de IA e preparação dos entregáveis.
- **Outras instruções usadas:** `README.md`, `AUTHORS.md`, `fase3_guidelines.pdf`
  e o estado do repositório (`git log`/`git status`) para partir do commit
  oficial `0523102`.
- **Evidência no repositório:** commits `2be5f84` (skills), `aa0d2a2`
  (fiabilidade do pip), `1a1594f` (seleção documentada), `06e0a8b` (texto),
  `6dd0555` (LUTs), `2d02964` (intervalo) e os ficheiros citados no relatório.

## Tarefas apoiadas pelo agente

1. Revisão da base oficial e criação das skills de projeto para padronizar a
   integração de ferramentas e do pipeline de vídeo.
2. Implementação assistida de:
   - `text_overlay`: renderer PIL partilhado, fonte DejaVu Sans, microserviço
     de imagem `text_overlay_tool`, fila, efeito no `video_tool`, validação no
     orquestrador, UI e testes.
   - `lut`: parser `.cube` 3D com numpy, interpolação trilinear com Pillow
     (`Color3DLUT`), quatro presets incluídos (`sepia`, `high_contrast`,
     `black_white`, `cinematic`), validação de grelhas 17³/33³/65³,
     microserviço `lut_tool`, fila, efeito de vídeo, validação, UI e testes.
   - `apply_range`: efeito composto de vídeo, lista restrita de quatro efeitos
     internos (`brightness`, `contrast`, `saturation`, `binarization`), validação
     de `tool`/`toolParams`/`start`/`end` (resolução 0,1 s, mínimo 1 s e teto por
     plano), conversão de tempo relativa ao ponto do pipeline, integração no
     preview e nos estágios de legendas, UI e testes.
3. Escrita e correção de testes Python (`pytest`) e Node (`node --test`),
   validação TypeScript, rebuild/smoke tests com Docker Compose e atualização
   de `README.md`, `AGENTS.md` e `AUTHORS.md`.
4. Apoio na redação dos documentos de requisitos, decisões arquiteturais,
   rastreabilidade e deste registo de utilização de IA.

## Prompts / pedidos representativos (síntese)

- Pedido inicial: completar a Fase 3 individual do PictuRAS integrando três
  funcionalidades novas da Fase 1 (`text_overlay`, LUTs de cor e aplicação de
  uma ferramenta a um intervalo de vídeo), com qualidade production-ready,
  âmbito mínimo mas bem feito, testes e documentação.
- Restrições fornecidas: manter a arquitetura existente (um microserviço
  Python por ferramenta de imagem + fila RabbitMQ; vídeo num único
  `video_tool`), integrar no pipeline/lote/preview/quota e no frontend,
  preservar line endings, não cometer segredos nem artefactos gerados.
- Pedidos de continuação: escrever primeiro os testes (TDD), correr as suites
  no host, corrigir falhas de teste, rebuild dos serviços Docker e smoke tests
  de ponta a ponta.
- Revisões/follow-ups: adicionar o caso de preview com `apply_range` depois de
  `subtitles`, garantir que o intervalo é validado na duração do vídeo nesse
  ponto do pipeline e atualizar a documentação de utilizador/manutenção.

## Validação efetuada

- `Tools/video/.venv/bin/python -m pytest -q Tools/video/tests`:
  **124 passed** (1 warning de deprecação do Pillow em teste existente).
- `cd projects && node --test tests`: **23 pass**.
- `cd e2e && npm test` (Playwright, stack viva, `ffmpeg`/`ffprobe` no host):
  **11 passed** (`text-overlay`, `lut`, `apply-range` e `ux`).
- `tsc --noEmit` no frontend: sem erros.
- `docker compose up -d --build video_tool lut_tool projects frontend` e
  `docker compose restart nginx`: imagens e arranque OK; `https://localhost:8080/`
  respondeu `200`.
- Smoke tests em contentores: importação e execução de `process_video` com
  `apply_range` (`duration=3.0`, 30 frames), validação de `apply_range` no
  `projects`, e verificação anterior dos presets LUT no contentor `lut_tool`
  (cinzento `(128,128,128)` com `sepia` → `(173,154,120)`; grelhas fora de
  17³/33³/65³ rejeitadas).
- Correções após testes manuais: LUT passou a usar `Color3DLUT` (preview
  de vídeo de ~60 s para ~5 s e Apply de ~220 s para ~14 s no sample 720p),
  presets `sepia`/`high_contrast`/`black_white`/`cinematic` alinhados com a
  galeria da origem, UI de ferramentas alargada, dicas em hover na toolbar,
  thumbs de vídeo no grid, defaults de LUT/texto/intervalo utilizáveis e timeout
  de preview ajustado para vídeo.
- Revisão final contra os relatórios da Fase 1: alinhamento das grelhas LUT
  (17³/33³/65³) e da galeria de presets, restrição do `apply_range` às quatro
  ferramentas internas da origem e validação de resolução/mínimo/teto por plano;
  testes Python, Node e Playwright e documentos atualizados.
- Revisão de `git diff --check`, sintaxe Python/Node e preservação de CRLF nos
  ficheiros existentes que o usam.

## Evidência de prompts e decisões

- As decisões de arquitetura e os requisitos revistos estão no relatório
  (`report/doc-integracao.typ` / `doc-integracao.pdf`), incluindo alternativas
  consideradas.
- O agente seguiu as skills acima; as suas instruções estão versionadas em
  `.opencode/skills/<id>/SKILL.md`, dentro da solução entregue.
- Os commits pequenos listados acima registam a evolução e permitem auditar o
  trabalho gerado/revisto.

## Análise crítica e limitações

- O agente acelerou o scaffolding, a escrita de testes e a documentação, mas
  produziu inicialmente asserções de teste demasiado fortes para o vídeo de
  teste (`testsrc` saturava com brilho `2.0`); as falhas foram observadas e os
  testes corrigidos para valores/medições robustos.
- A validação de `apply_range` em preview com legendas exigiu ajustar o estágio
  de preview para tratar `apply_range` como ferramenta temporal; foi adicionado
  um teste de regressão específico.
- A revisão com os relatórios da Fase 1 fornecidos (`picturas-27-fase1/`)
  confirmou as origens e os autores, corrigiu a origem de LUTs para
  PL3-G7/UC-VID-005 (PL1-G7/UC-VID-002 cobre apenas filtros básicos já na base)
  e permitiu classificar os requisitos de origem em reutilizados, adaptados e
  adiados (`report/doc-integracao.typ`). O âmbito continua a ser um subconjunto
  mínimo dos casos de uso de origem, não uma importação do MVP da Fase 1.
- Limitações herdadas da base não foram alteradas para não sair do âmbito:
  segredos/certificados internos comprometidos, TLS interno sem validação,
  `video_tool` sem réplicas e respostas de erro das ferramentas de imagem com
  troca de `messageId`/`correlationId`.
