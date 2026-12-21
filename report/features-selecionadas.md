# Fase 3 — Funcionalidades selecionadas

Seleção de três funcionalidades para integração production-ready no PictuRAS,
com âmbito mínimo e execução sólida ("básico muito bem feito").

| # | Funcionalidade | Origem (Fase 1) | Mídia |
| - | -------------- | --------------- | ----- |
| 1 | Sobrepor texto ao vídeo | PL3-G7/UC-VID-004 | imagem + vídeo |
| 2 | Tratamento de cor com LUTs | PL1-G7/UC-VID-002 ou PL3-G7/UC-VID-005 | imagem + vídeo |
| 3 | Aplicar uma ferramenta a um intervalo do vídeo | PL3-G6/UC-VID-001 | vídeo |

Nota: o âmbito exato de cada caso de uso e a equipa de origem dos LUTs devem
ser confirmados nos relatórios/MVP da Fase 1 antes de fechar os requisitos.

## 1. Sobrepor texto ao vídeo

- **Origem:** PL3-G7/UC-VID-004
- **Mídia:** imagem e vídeo.
- **Âmbito mínimo:** texto, posição (âncoras), tamanho, cor e opacidade, com
  fonte incluída no projeto.
- **Bem feito:** validar texto vazio/longo, tamanho e opacidade nos limites,
  caracteres e fonte; aplicar de forma consistente em imagem e em vídeo;
  integrar no pipeline, lote, preview e quota; testar casos vazios, limites,
  cores diferentes e vídeo com trim/speed.

## 2. Tratamento de cor com LUTs

- **Origem:** PL1-G7/UC-VID-002 ou PL3-G7/UC-VID-005 (escolher a equipa com o
  relatório/MVP mais claro).
- **Mídia:** imagem e vídeo.
- **Âmbito mínimo:** LUTs pré-definidos (`.cube` incluídos no repo) com
  intensidade 0–1, aplicados com PIL (`Color3DLUT`) e parser em numpy.
- **Bem feito:** parser `.cube` com validação (formato, dimensão, limite de
  tamanho), interpolação trilinear correta, LUT incluído na chave de cache de
  preview, consistência imagem/vídeo e testes com cores conhecidas e limites.

## 3. Aplicar uma ferramenta a um intervalo do vídeo

- **Origem:** PL3-G6/UC-VID-001
- **Mídia:** vídeo apenas.
- **Âmbito mínimo:** efeito composto com uma ferramenta interna restrita a
  efeitos de fotograma (ex.: brilho, contraste, saturação, texto, LUT), com
  `start` e `end`.
- **Bem feito:** validar ferramenta interna permitida, `end > start >= 0` e
  intervalos fora da duração; tempos relativos ao vídeo nesse ponto do
  pipeline; preview coerente; quota; testes de fronteira e combinação com
  trim/speed.

## Justificação da escolha

- São funcionalidades novas face ao repositório oficial e com complexidade
  adequada (não são meras extensões de ferramentas existentes).
- Não introduzem modelos de ML nem alterações ao modelo multi-vídeo: o esforço
  concentra-se na integração, validação, testes e documentação.
- Cobrem preocupações diferentes: sobreposição/edição visual (1), color
  grading (2) e semântica de pipeline/tempo (3).
- Evitam-se funcionalidades mais pesadas ou arriscadas: anonimização de rostos
  (ML e performance), juntar/transição de vídeos (multi-vídeo), conversão/
  compressão e marca de água (risco de serem vistas como pequena extensão de
  algo existente).

## Ordem de execução

1. Sobrepor texto ao vídeo — monta o padrão de tool de imagem + efeito no
   worker de vídeo + frontend + testes.
2. LUTs — reaproveita o mesmo padrão.
3. Aplicar ferramenta a um intervalo — lógica/validação sobre a base já rodada.

## Estado da integração (20/12/2026)

| # | Funcionalidade | Estado | Commits principais |
| - | -------------- | ------ | ------------------ |
| 1 | Sobrepor texto ao vídeo | Integrada, testada e documentada | `06e0a8b` |
| 2 | Tratamento de cor com LUTs | Integrada, testada e documentada | `6dd0555` |
| 3 | Aplicar uma ferramenta a um intervalo do vídeo | Integrada, testada e documentada | `2d02964` |

- Validação global: 123 testes Python (`Tools/video/tests`), 23 testes Node
  (`projects/tests`), `tsc --noEmit` sem erros e build/smoke test Docker dos
  serviços `video_tool`, `projects` e `frontend`.
- Relatório, requisitos, decisões arquiteturais, rastreabilidade e evidências
  de IA: `report/doc-integracao.typ`, `report/ai-usage.md` e `.opencode/skills/`.
- Nota: os relatórios/MVP da Fase 1 não estavam disponíveis neste ambiente; o
  âmbito mínimo foi fixado a partir do catálogo do Anexo A das diretrizes e os
  nomes dos autores de origem ficam a confirmar em `AUTHORS.md`.
