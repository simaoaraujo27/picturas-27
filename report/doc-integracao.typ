#set page(paper: "a4", margin: (x: 1.7cm, y: 1.7cm), numbering: "1 / 1")
#set text(font: "DejaVu Sans", size: 9.5pt, lang: "pt")
#set par(justify: true, leading: 0.65em)
#set heading(numbering: "1.")
#show heading.where(level: 1): set text(size: 14pt, fill: rgb("#1d4ed8"))
#show heading.where(level: 2): set text(size: 11pt, fill: rgb("#1e3a8a"))
#show link: set text(fill: rgb("#1d4ed8"))
#show figure: set block(breakable: true)

#let smalltable(body) = text(size: 8.4pt, body)

#align(center)[
  #v(1.0cm)
  #text(size: 12pt, weight: "bold")[Universidade do Minho] \
  Mestrado em Engenharia Informática \
  Requisitos e Arquitetura de Software — Fase 3
  #v(1.4cm)
  #text(size: 19pt, weight: "bold")[Integração de três funcionalidades de vídeo no PictuRAS] \
  #v(0.3cm)
  #text(size: 12pt)[Relatório individual de integração production-ready]
  #v(0.6cm)
  #text(size: 11pt)[PictuRAS v27.1]
  #v(1.8cm)
  #block(width: 88%, align(left)[
    *Aluno:* Simão Araújo \
    *Número:* pg64029 \
    *Repositório oficial de partida:* `picturas-um/picturas-27`, commit `0523102` \
    *Versão entregue:* branch `main` (`cd57c8b` para o código e testes; documentação em `report/`) \
    *Data:* 23 de dezembro de 2026
  ])
  #v(1.2cm)
  #block(width: 92%, inset: 12pt, fill: rgb("#f8fafc"), stroke: 0.5pt + rgb("#cbd5e1"))[
    *Resumo.* Este relatório documenta a integração, numa lógica _production-ready_, de três
    funcionalidades propostas na Fase 1: sobreposição de texto em imagem e vídeo, tratamento de
    cor com LUTs 3D em imagem e vídeo, e aplicação de uma ferramenta de fotograma a um intervalo
    temporal de vídeo. As três funcionalidades foram adaptadas à arquitetura atual do PictuRAS
    (orquestrador `projects`, gateway, frontend, armazenamento S3, filas RabbitMQ, um worker
    único de vídeo e um microserviço Python por ferramenta de imagem), com validação nas
    fronteiras de confiança, testes unitários, de integração e end-to-end (Playwright),
    documentação e deploy atualizados. O relatório apresenta apenas o delta face à base oficial
    e às especificações de origem, identificando o que foi reutilizado, adaptado ou deixado de
    fora dos relatórios da Fase 1.
  ]
]

#pagebreak()

= Introdução

Esta fase parte do repositório oficial `picturas-um/picturas-27` no commit `0523102`, que já
inclui suporte a vídeo (upload validado, `video_tool`, `trim`, `speed`, legendagem automática,
extração de fotogramas e processamento em lote) e as ferramentas de imagem existentes. Foram
escolhidas e integradas três funcionalidades novas face a essa base:

+ *Sobrepor texto ao vídeo* — origem PL3-G7/UC-VID-004, aplicada a imagem e vídeo.
+ *Tratamento de cor com LUTs* — origem PL3-G7/UC-VID-005, aplicada a imagem e vídeo.
+ *Aplicar uma ferramenta a um intervalo do vídeo* — origem PL3-G6/UC-VID-001, exclusiva de vídeo.

O catálogo do Anexo A indicava também PL1-G7/UC-VID-002 para LUTs. O relatório dessa equipa
especifica apenas brilho, contraste, saturação e preto e branco — funcionalidades já existentes
na base — e não LUTs 3D; por isso a origem de LUTs é PL3-G7/UC-VID-005, que especifica
explicitamente LUTs. As especificações de origem foram usadas para fixar requisitos e créditos;
o código não foi copiado, foi reescrito para o pipeline e as regras de media atuais. A solução foi
validada com testes Python e Node, verificação TypeScript, build Docker, _smoke tests_ em
contentores e testes end-to-end.

= Funcionalidades escolhidas

#table(
  columns: (1.15fr, 1fr, 2.1fr, 0.75fr),
  stroke: 0.5pt + rgb("#cbd5e1"),
  fill: (_, y) => if y == 0 { rgb("#eff6ff") } else { white },
  inset: 5pt,
  align: left + top,
  table.header([*Funcionalidade*], [*Origem / UC*], [*Reaproveitado, adaptado ou reescrito*], [*Estado*]),
  [Sobrepor texto ao vídeo], [PL3-G7 / `UC-VID-004`],
  [Âmbito reduzido ao texto estático sobre imagem e vídeo: texto, 9 âncoras, tamanho, cor e
   opacidade. Renderer PIL partilhado em `Tools/utils/text_effect.py` com DejaVu Sans incluído.
   Nova ferramenta de imagem `text_overlay_tool` e fila `text_overlay_queue`; efeito de fotograma
   no `video_tool`; validação em `projects` e no worker; toolbar/UI própria. Importação SRT/VTT,
   blocos de texto com tempo e faixa _soft-sub_ ficaram de fora (ver rastreabilidade).],
  [Integrada, testada e documentada],
  [Tratamento de cor com LUTs], [PL3-G7 / `UC-VID-005`],
  [Âmbito mínimo revisto: presets `.cube` incluídos no repositório e intensidade 0–1 (UI em
   0–100%). Parser 3D comum com grelhas 17³/33³/65³ (limite 16 MiB) e interpolação trilinear com
   `PIL.ImageFilter.Color3DLUT` em `Tools/utils/lut_effect.py`; quatro presets `sepia`,
   `high_contrast`, `black_white`, `cinematic`; microserviço `lut_tool` e fila `lut_queue`; efeito
   no worker de vídeo; validação; UI e testes. Importação de `.cube` pelo utilizador (Premium na
   origem) e preview acelerado por GPU ficaram de fora.],
  [Integrada, testada e documentada],
  [Aplicar ferramenta a um intervalo do vídeo], [PL3-G6 / `UC-VID-001`],
  [Efeito composto `apply_range` com lista fechada de quatro efeitos de fotograma internos
   (brilho, contraste, saturação, binarização), `start`/`end` com resolução de 0,1 s, mínimo de
   1 s e teto por perfil (30 s free / 300 s premium), e semântica temporal relativa ao ponto do
   pipeline. Executado no worker único de vídeo; validação no orquestrador e no worker;
   integração com trim, speed, preview e legendas; UI e testes. O preenchimento automático do
   vídeo integral quando `start`/`end` são omitidos (Should) ficou de fora; o PictuRAS usa o
   pipeline existente e valida a duração contra o vídeo nesse ponto no worker.],
  [Integrada, testada e documentada]
)

#text(size: 8.8pt)[
*Nota sobre a origem.* A revisão usou os relatórios da Fase 1 fornecidos (`picturas-27-fase1/`):
PL3-G7/UC-VID-004 (texto), PL3-G7/UC-VID-005 (LUTs) e PL3-G6/UC-VID-001 (intervalo). Os nomes
dos autores de origem estão em `AUTHORS.md`. O que foi feito é uma adaptação ao PictuRAS — os
casos de uso, requisitos e fluxos de origem foram reduzidos ao âmbito mínimo e reescritos para o
pipeline, as regras de media, o lote, as quotas e o preview existentes —, não uma importação
literal de código da Fase 1.
]

== Justificação da escolha

As três funcionalidades cobrem dimensões complementares do editor e ajustam-se bem à arquitetura
existente: edição visual (texto), color grading (LUTs) e semântica temporal do pipeline
(intervalo). São claramente novas face à base oficial (não são meras extensões de ferramentas
existentes), têm complexidade adequada — parser e interpolação numérica, renderização
polimórfica e composição temporal — e evitam riscos desproporcionados como modelos de ML,
concatenação/transições multi-vídeo ou compressão. Cada uma acrescenta valor direto a
_stakeholders_ que editam imagens e vídeos no mesmo projeto e permite demonstrar integração
completa: requisito → componente → teste → produção.

= Requisitos

Os requisitos abaixo representam a revisão/delta face às especificações de origem. Os
identificadores de origem são os do catálogo e ficam qualificados pela equipa; os requisitos
novos usam `UC-F3-nn` e `REQ-F3-{FUNC}-nnn`.

== Casos de uso revistos (delta)

- *UC-F3-01 — Sobrepor texto a imagens e vídeos.* O utilizador escolhe texto, posição (9
  âncoras), tamanho de fonte, cor e opacidade, guarda a ferramenta no pipeline e faz preview ou
  processa o projeto. Aplica-se a todas as imagens e todos os vídeos; o texto é desenhado em cada
  fotograma de vídeo. Exceções: texto vazio/longo/caracteres de controlo, âncora inválida,
  tamanho/cor/opacidade fora dos limites ou fonte em falta são rejeitados sem output parcial.
- *UC-F3-02 — Aplicar um LUT de cor a imagens e vídeos.* O utilizador escolhe um preset
  (`sepia`, `high_contrast`, `black_white` ou `cinematic`) e uma intensidade 0–1 (mostrada como
  0–100% na UI); a imagem ou cada fotograma é transformado por interpolação trilinear e mistura
  linear com o original. Exceções: preset desconhecido, intensidade fora de 0–1, `.cube` inválido
  (incluindo grelha diferente de 17³/33³/65³), oversized ou fora de gama são rejeitados antes de
  escrever output.
- *UC-F3-03 — Aplicar uma ferramenta a um intervalo de vídeo.* O utilizador escolhe uma das
  quatro ferramentas internas permitidas (`brightness`, `contrast`, `saturation`, `binarization`),
  os seus parâmetros e um intervalo `[start, end)` com resolução de 0,1 s, duração mínima de 1 s
  e dentro do teto do perfil (30 s free / 300 s premium). Só os fotogramas cujo tempo, no ponto
  do pipeline, satisfaz `start <= t < end` recebem o efeito. Tempos relativos a trim/speed
  anteriores; o fim é validado contra a duração nesse ponto do pipeline no worker. Exceções:
  ferramenta não permitida, parâmetros internos inválidos, `start` negativo, `end <= start`,
  intervalo inferior a 1 s, resolução diferente de 0,1 s, teto excedido ou intervalo fora da
  duração são rejeitados sem output parcial.

== Rastreabilidade face aos requisitos de origem

Os requisitos dos relatórios da Fase 1 foram classificados em *reutilizado* (regra mantida),
*adaptado* (regra revista para o âmbito mínimo e a base atual) ou *adiado* (fora do MVP).

#smalltable[
#table(
  columns: (1.3fr, 0.7fr, 2.8fr),
  stroke: 0.5pt + rgb("#cbd5e1"),
  fill: (_, y) => if y == 0 { rgb("#eff6ff") } else { white },
  inset: 4pt,
  align: left + top,
  table.header([*Origem (relatório Fase 1)*], [*Tratamento*], [*No PictuRAS*]),
  [PL3-G7 \ `REQ-VID-TXT-001`], [Adaptado],
   [Controlos de texto, posição, tamanho, cor e opacidade mantidos; a pré-visualização em tempo
   real no reprodutor foi substituída pelo preview no servidor (primeiros 3 s) e render por
   fotograma, igual às restantes ferramentas.],
  [PL3-G7 \ `REQ-VID-TXT-002`], [Adiado],
   [Importação SRT/VTT e blocos de texto temporizados não existem; a ferramenta aplica um texto
   estático a toda a imagem/vídeo.],
  [PL3-G7 \ `REQ-VID-TXT-003`], [Reutilizado],
   [Texto queimado nos fotogramas (_hardcode_), incluindo em vídeo, preservando o áudio.],
  [PL3-G7 `REQ-VID-TXT-004`..`012`], [Adiado],
   [Faixa _soft-sub_ Premium, blocos com `t_in`/`t_out`, animações e edição de legendas
   importadas ficaram fora do MVP.],
  [PL3-G7 \ `REQ-VID-COL-001`], [Adaptado],
   [Pré-visualização no cliente com GPU substituída pelo preview no servidor, igual às restantes
   ferramentas; a chave de cache inclui preset e intensidade.],
  [PL3-G7 \ `REQ-VID-COL-002`], [Adiado],
   [Importação de `.cube` pelo utilizador (Premium na origem) não existe; apenas os presets
   incluídos no repositório são oferecidos.],
  [PL3-G7 \ `REQ-VID-COL-007`], [Reutilizado],
   [Galeria com os quatro presets `sepia` (Sépia), `high_contrast` (Alto Contraste),
   `black_white` (Preto & Branco) e `cinematic` (Cinematográfico), com intensidade 0–1 na API e
   0–100% na UI.],
  [PL3-G7 \ `REQ-VID-COL-008`], [Adiado],
   [Brilho, contraste e saturação já existem como ferramentas próprias; gama ficou de fora.],
  [PL3-G7 \ `REQ-VID-COL-009`], [Adaptado],
   [Grelha restrita a 17³/33³/65³; cabeçalho 3D, gama 0–1, UTF-8 e limite de 16 MiB para
   acomodar 65³.],
  [PL3-G7 \ `REQ-VID-COL-010`], [Reutilizado],
   [O filtro é aplicado a todos os fotogramas do vídeo.],
  [PL3-G6 \ `REQ-VID-APLIC-001..004`], [Reutilizado],
   [Lista fechada às quatro ferramentas internas da origem (brilho, contraste, saturação,
   binarização), com os mesmos parâmetros das ferramentas de imagem; o pipeline ordenado do
   PictuRAS permite várias ferramentas no mesmo projeto em vez de uma por pedido.],
  [PL3-G6 \ `REQ-VID-APLIC-005`], [Reutilizado],
   [`start`/`end` em segundos com resolução de 0,1 s validada na UI, em `projects` e no worker.],
  [PL3-G6 \ `REQ-VID-APLIC-006`], [Adiado],
   [Should: `start`/`end` são obrigatórios; omiti-los não assume o vídeo integral (a UI começa
   em 0–1 s e o utilizador indica o intervalo).],
  [PL3-G6 \ `REQ-VID-APLIC-007`], [Adaptado],
   [`start >= end`, resolução inválida e intervalo < 1 s são rejeitados em `projects` antes de
   criar tarefa; o fim além da duração no ponto do pipeline é rejeitado no worker contra a
   duração real sem criar output parcial.],
  [PL3-G6 \ `REQ-VID-APLIC-008`], [Reutilizado],
   [Teto por perfil: 30 s (free) / 300 s (premium), configurável por
   `VIDEO_FREE_MAX_RANGE_S`/`VIDEO_PREMIUM_MAX_RANGE_S` e validado em `projects` através de
   `validatePipelineTools(tools, userType)`.],
  [PL3-G6 \ `REQ-VID-APLIC-009..013`], [Reutilizado],
   [Regras existentes de perfis, autoria e quota aplicam-se sem alterações: anónimos não
   processam vídeo e cada efeito por vídeo conta uma operação.]
)
]

== Requisitos funcionais e não funcionais

#smalltable[
#table(
  columns: (1.05fr, 1.75fr, 2.0fr),
  stroke: 0.5pt + rgb("#cbd5e1"),
  fill: (_, y) => if y == 0 { rgb("#eff6ff") } else { white },
  inset: 4.5pt,
  align: left + top,
  table.header([*ID*], [*Requisito*], [*Critério de aceitação verificável*]),
  [REQ-F3-TEXT-001], [Parâmetros e validação de texto: `text` não vazio/até 200 caracteres, sem
   caracteres de controlo (newlines permitidas), 9 posições, `fontSize` inteiro 8–512,
   `color` `#RRGGBB`, `opacity` 0–1.],
   [Valores válidos nos limites aceites; todos os inválidos rejeitados com erro claro em
   `projects` e no worker; nenhum output criado em falha.],
  [REQ-F3-TEXT-002], [Renderização consistente em imagem e vídeo com fonte incluída no
   projeto.], [A mesma matemática PIL em `Tools/utils/text_effect.py`; testo colorido/opacidade
   e âncoras verificados por testes unitários e em frames reais de vídeo.],
  [REQ-F3-TEXT-003], [Integração no pipeline, lote, quota, preview e cache; aplica-se a imagem e
   vídeo, uma operação por efeito/vídeo.], [Testes Node de `imageTools`/`videoPipeline`/`videoOps`
   e chaves de cache; preview com trim/speed; ordem do pipeline respeitada.],
  [REQ-F3-LUT-001], [Parser `.cube` 3D apenas: `LUT_3D_SIZE` em {17, 33, 65}, ficheiro até
   16 MiB, exatamente `size³` linhas RGB, valores finitos em 0–1, UTF-8; erros explícitos.],
   [Testes de ficheiros válidos nas três grelhas, malformados, grelhas rejeitadas (2, 16, 18,
   66), oversized, encoding inválido, gama inválida e contagem de linhas; todos rejeitados com
   `InvalidLut`.],
  [REQ-F3-LUT-002], [Presets `sepia`, `high_contrast`, `black_white`, `cinematic` empacotados;
   interpolação trilinear correta (eixo vermelho mais rápido no `.cube`) e intensidade 0–1 com
   0 = no-op e 1 = LUT completo.],
   [Testes comparam cores conhecidas, identidade, limites preto/branco, mistura linear a 0.5 e
   validação de presets/intensidade nos limites e fora deles.],
  [REQ-F3-LUT-003], [Integração imagem/vídeo, pipeline, lote, quota e preview/cache consistentes
   com o texto; microserviço `lut_tool` e fila `lut_queue`.],
   [Testes de vídeo processado, composição com outras ferramentas/trim/speed/preview, validação
   Node e smoke test do microserviço; erros sem output parcial.],
  [REQ-F3-INTERVAL-001], [Ferramenta interna restrita a efeitos de fotograma: `brightness`,
   `contrast`, `saturation`, `binarization`; validar também os parâmetros internos com os mesmos
   limites das ferramentas normais; `text_overlay`, `lut` e outros são rejeitados.],
   [Testes Python (14) e Node aceitam os quatro tipos e rejeitam ferramentas/valores inválidos,
   tipos errados, `NaN`/infinito e campos em falta.],
  [REQ-F3-INTERVAL-002], [`start`/`end` finitos, resolução de 0,1 s, `0 <= start < end`,
   duração mínima de 1 s, teto de 30 s/300 s por perfil em `projects` e `end` dentro da duração
   do vídeo no ponto do pipeline; `start` inclusive, `end` exclusivo.],
   [Testes de fronteira em frames (0.99, 1.0, 2.0), resolução/mínimo/teto na validação Node,
   validação contra duração original/após trim ou speed, e rejeição sem output.],
  [REQ-F3-INTERVAL-003], [Tempos relativos aos trims/speeds anteriores; preview coerente com os
   primeiros 3 s; interação com estágios de legendas e extração de fotogramas (terminal).],
   [Testes reais de vídeo com trim/speed antes/depois, preview após legendas com intervalo
   tardio, combinação com outros efeitos e regra de terminalidade mantida.],
  [REQ-F3-INTERVAL-004], [Ferramenta exclusiva de vídeo, project-wide, uma operação por vídeo;
   imagens ignoram-na; cache de preview inclui parâmetros.],
   [Testes Node de `imageTools`, `videoPipeline`, `videoOps`, `validatePipelineTools` e
   `makePreviewCacheKey`; smoke test do worker.],
  [REQ-F3-NFR-001], [Falhas não deixam output parcial nem alteram o input; worker só faz ack da
   mensagem RabbitMQ no fim; erros distintos por código/mensagem.],
   [Testes de parâmetros inválidos verificam ausência de ficheiro; código existente de
   processamento atómico mantido; smoke tests e logs do worker.]
)
]

== Impacto na base

- *Casos de uso/domínio:* não surgem novas entidades de domínio. `Project.tools` continua a ser
  uma lista ordenada de `{procedure, params}`; os novos valores de `procedure` são
  `text_overlay`, `lut` e `apply_range`. O impacto é no catálogo de ferramentas e nas regras de
  media/validação do pipeline.
- *Requisitos base afetados:* `imageTools`/`videoPipeline`/`videoOps` passam a contar e incluir
  as novas ferramentas; `validatePipelineTools` agrega validações novas sem remover as regras de
  extração de fotogramas; chaves de preview incluem os parâmetros por já fazerem parte do
  payload canónico; quotas diárias e perfis mantêm-se inalterados (cada efeito conta como uma
  operação por vídeo e as ferramentas novas não são `advanced_tools`).

= Arquitetura e integração

#figure(
  image("assets/architecture.svg", width: 100%),
  caption: [Vista de componentes atualizada. Laranja: novos microserviços/fila e renderers
  partilhados; azul: componentes alterados (frontend, `projects`, `video_tool` e RabbitMQ).]
)

== Decisões arquiteturais

#smalltable[
#table(
  columns: (0.5fr, 1.8fr, 1.7fr),
  stroke: 0.5pt + rgb("#cbd5e1"),
  fill: (_, y) => if y == 0 { rgb("#eff6ff") } else { white },
  inset: 4.5pt,
  align: left + top,
  table.header([*ID*], [*Contexto, decisão e requisitos*], [*Alternativas e consequências*]),
  [DA-01], [*Código de efeito partilhado em `Tools/utils/`.* `text_effect.py` e `lut_effect.py`
   são usados pelo microserviço de imagem e pelo `video_tool`; evita divergência entre imagem e
   vídeo. Requisitos: REQ-F3-TEXT-002, REQ-F3-LUT-002.],
   [Alternativa rejeitada: duplicar matemática no worker de vídeo (risco de resultados
   diferentes). Consequência: `Tools/video` e imagens dependem de módulos/utils copiados no
   build; `numpy` fica nas requirements do vídeo e do `lut_tool`, não em utils partilhados.],
  [DA-02], [*Microserviço por ferramenta de imagem + efeito de fotograma no vídeo.* Novas
   ferramentas de imagem seguem o padrão existente (`text_overlay_tool`, `lut_tool`, filas
   próprias); em vídeo o pipeline é uma única mensagem para o worker único. Requisitos:
   REQ-F3-TEXT-003, REQ-F3-LUT-003.],
   [Alternativa rejeitada: novo microserviço/worker de vídeo por efeito (fragmentaria o pipeline
   e causaria múltiplas descodificações/codificações). Consequência: o worker ganha efeitos e
   validação, mantendo uma única passagem de decode/encode.],
  [DA-03], [*LUTs 3D `.cube` incluídos, sem upload arbitrário.* Parser restrito a 3D,
   grelhas 17³/33³/65³, limite 16 MiB, dados em gama, interpolação trilinear com Pillow
   `Color3DLUT`; UI oferece os quatro presets conhecidos. Requisitos: REQ-F3-LUT-001,
   REQ-F3-LUT-002.],
   [Alternativa rejeitada: LUTs 1D ou upload de ficheiros pelo utilizador (mais superfície de
   ataque/DoS e UI/armazenamento extra). Consequência: catálogo fixo de quatro presets cobre a
   galeria da origem e mantém o âmbito mínimo e seguro; extensível no futuro.],
  [DA-04], [*`apply_range` como ferramenta composta dentro do worker.* Whitelist das quatro
   ferramentas internas, validação de resolução (0,1 s), duração mínima (1 s), teto por perfil
   (30 s/300 s) e cálculo por frame do tempo no ponto do pipeline (`resolve_range_contexts`); o
   efeito interno só corre dentro de `[start,end)`. Requisitos: REQ-F3-INTERVAL-001/002/003 e
   REQ-VID-APLIC-005/008.],
   [Alternativa rejeitada: novo microserviço de vídeo ou corte/edição em segmentos (perda de
   qualidade/áudio, complexidade e múltiplas mensagens). Consequência: o worker precisa de
   contexto temporal e o preview com legendas tem de preservar o último estágio temporal.],
  [DA-05], [*Validação em duas fronteiras.* `projects` valida antes de guardar/preview/processar
   (incluindo o teto de intervalo por perfil, obtendo o tipo do utilizador em `users`) e contorna
   o pitfall de erros das ferramentas de imagem; o worker valida novamente e valida a duração
   real do vídeo no ponto do pipeline. Requisitos:
   REQ-F3-{TEXT,LUT,INTERVAL}-001/002, REQ-VID-APLIC-007/008 e NFR-001.],
   [Alternativa rejeitada: confiar apenas no cliente/UI ou apenas no worker. Consequência:
   lógica de limites pequena duplicada em JS e Python; testes de contrato em ambos os lados.],
  [DA-06], [*Preview e cache coerentes.* Mantém-se o preview dos primeiros
   `VIDEO_PREVIEW_SECONDS` (3 s); `makePreviewCacheKey` já inclui ordem e parâmetros; estágios
   temporais (`trim`, `speed`, `apply_range`) são tidos em conta para não truncar demais antes de
   legendas. Requisitos: REQ-F3-TEXT-003, REQ-F3-LUT-003, REQ-F3-INTERVAL-003.],
   [Alternativa rejeitada: cache por id de ferramenta (colisões ao mudar parâmetros) ou preview
   sempre completo (mais custo). Consequência: preview fora do intervalo não mostra o efeito,
   comportamento documentado e testado.],
  [DA-07], [*Deploy e configuração explícitos.* `text_overlay_tool` e `lut_tool` adicionados ao
   `docker-compose.yaml` com dependência RabbitMQ saudável e volume `image_data`; filas
   declaradas em `definitions.json`; fonte DejaVu e quatro presets `.cube` versionados; tetos de
   intervalo por perfil em `VIDEO_FREE_MAX_RANGE_S`/`VIDEO_PREMIUM_MAX_RANGE_S`. Requisitos:
   REQ-F3-TEXT-003, REQ-F3-LUT-003, REQ-VID-APLIC-008.],
   [Alternativa rejeitada: instalar fontes/LUTs em tempo de execução a partir da rede. Consequência:
   builds reproduzíveis e offline; atualizar presets exige novo build/commit, aceitável no
   âmbito.]
)
]

== Sequência de integração (exemplo: `apply_range`)

#figure(
  image("assets/sequence.svg", width: 100%),
  caption: [Fluxo de preview/processamento de `apply_range`. A validação de parâmetros acontece
  em `projects` e novamente no worker; a validação contra a duração e o cálculo do tempo por
  frame acontecem no `video_tool`; o ack RabbitMQ só ocorre no fim.]
)

== Regras de pipeline e lote

- *Media:* `text_overlay` e `lut` aplicam-se a imagens e vídeos; `apply_range` é exclusivo de
  vídeo (imagens ignoram-no em `imageTools`). Em projetos só com imagens, ferramentas de vídeo
  não são oferecidas pela toolbar; em projetos com vídeos, ferramentas só de imagem (IA,
  watermark) e PDF continuam escondidas.
- *Âmbito:* `trim` e `speed` continuam por vídeo (`params.imgId`); `text_overlay`, `lut`,
  `apply_range`, `subtitles` e `extract_frames` são project-wide. Cada efeito aplicado a cada
  vídeo conta uma operação (`videoOps`); as imagens contam por ferramenta aplicada, como na base.
- *Ordem:* o pipeline é ordenado por `position`. `extract_frames` continua único e terminal;
  `insertPipelineTool` insere novas ferramentas antes dele e `validatePipelineTools` rejeita
  violações. `apply_range` pode coexistir com `subtitles`, `trim` e `speed`; a sua validação de
  duração usa o prefixo do pipeline nesse ponto (trims encolhem e speeds redimensionam a linha
  temporal).
- *Preview:* renderiza os primeiros 3 s do output final; a chave de cache inclui os parâmetros
  completos de cada ferramenta (incluindo `tool`, `toolParams`, `start`, `end`), pelo que mudar
  qualquer um destes invalida o cache. `apply_range` fora dos 3 s não altera visualmente o
  preview, mas continua a ser validado contra a duração total nesse ponto.
- *Atomicidade:* falhas de validação ou processamento não deixam output parcial; o worker de
  vídeo só faz ack da mensagem no fim e os erros são reportados por `project_queue`/`ws_queue`.
  O input original nunca é modificado.

= Preparação para produção

== Robustez, validação e erros

- Todas as ferramentas novas validam tipos, limites e valores finitos; valores `bool` não são
  aceites como números. Rejeitam-se campos em falta, listas/objetos no sítio errado, `NaN` e
  infinito. As mensagens de erro são claras e estáveis em `projects` (HTTP 400 antes de
  enfileirar/preview) e em Python (`InvalidTextOverlay`, `InvalidLut`, `InvalidRangeEffect`).
- Códigos do worker de vídeo: `invalid_text_overlay` 2006, `invalid_lut` 2007 e `invalid_range`
  2008; os microserviços de imagem usam 3100–3102 (texto) e 3200–3202 (LUT), no padrão existente.
- Em `apply_range`, a validação do intervalo contra a duração é feita no worker por vídeo e no
  ponto exato do pipeline; um intervalo inválido em qualquer vídeo do lote falha explicitamente
  em vez de truncar silenciosamente. Não se aplicam efeitos parciais nem se altera o ficheiro de
  entrada.
- Limites e quotas: `FREE_DAILY_OP` = 5 mantém-se e cada novo efeito conta como uma operação por
  vídeo (ou por ferramenta em imagem); as ferramentas novas não estão em `advanced_tools`, pelo
  que seguem as regras de perfis existentes (anónimos apenas imagem; upload de vídeo exige
  conta). O tamanho e duração de vídeo continuam limitados por `VIDEO_FREE_*`/`VIDEO_PREMIUM_*`.

== Configuração, deployment e documentação

- `docker-compose.yaml` ganhou `text_overlay_tool` e `lut_tool` (build `Tools/`, dependência
  RabbitMQ saudável, volume `image_data`); o `video_tool` existente foi atualizado e o
  `projects` e `frontend` reconstruídos. Acrescentaram-se as variáveis
  `VIDEO_FREE_MAX_RANGE_S=30` e `VIDEO_PREMIUM_MAX_RANGE_S=300` em `projects`; nenhum segredo
  novo.
- `rabbitMQ/definitions.json` declara as novas filas duráveis `text_overlay_queue` e
  `lut_queue` e bindings no exchange `picturas`; `Tools/utils/tool_msg.py` e
  `projects/utils/project_msg.js` mapeiam os nomes das ferramentas para as filas. O worker de
  vídeo continua a consumir `video_queue`.
- Dependências: `pillow`, `pika` e `pytz` nos microserviços novos; `numpy==2.2.6` adicionado a
  `Tools/lut/requirements.txt`, `Tools/video/requirements.txt` e `requirements-dev.txt`. A fonte
  DejaVu Sans e a sua licença estão em `Tools/utils/fonts/`; os quatro `.cube` (`sepia`,
  `high_contrast`, `black_white`, `cinematic`) estão em `Tools/utils/luts/`.
- Observabilidade: mantêm-se os logs existentes do orquestrador (`[T-03][PREVIEW]`) e do worker
  (`[video] msg=... tools=...`, resultado/tempo/frames); eventos de progresso usam `ws_queue`.
  Não foram adicionadas métricas dedicadas.
- Documentação atualizada: `README.md` (funcionalidades, secções _Color LUTs_, _Text Overlay_,
  _Apply a tool to a time range_, estrutura e testes), `AGENTS.md` (regras de media, validação,
  ficheiros) e `AUTHORS.md` (crédito às origens). `report/ai-usage.md` regista a utilização de
  IA; `.opencode/skills/` contém as skills usadas.

== O que faltaria para uma instalação real em produção

Herdadas da base e fora do âmbito desta fase: segredos e certificados internos comprometidos no
repositório, certificados internos expirados com `rejectUnauthorized: false`, `video_tool` sem
réplicas/escalabilidade horizontal, ausência de métricas/tracing estruturados e o pitfall de as
ferramentas de imagem trocarem `messageId`/`correlationId` em respostas de erro. A integração
mitiga o último ponto validando no orquestrador, mas não altera o protocolo legado. Também não
existe upload de LUTs personalizadas nem UI dedicada para preview do intervalo fora dos 3 s; são
extensões naturais futuras.

= Implementação assistida por agentes de IA

- *Ferramenta, modelo e configuração:* OpenCode com modelo DeepSeek V4.1 Flash (variante Free),
  em modo de alterações mínimas e completas; instruções do projeto em `AGENTS.md` e skills
  versionadas em `.opencode/skills/add-picturas-tool/SKILL.md`,
  `.opencode/skills/change-video-pipeline/SKILL.md` e
  `.opencode/skills/fase3-report/SKILL.md`. O registo detalhado está em `report/ai-usage.md`.
- *Tarefas apoiadas:* criação das skills; scaffold e implementação dos renderers partilhados,
  microserviços, filas, validações, integração no worker/orquestrador/frontend; escrita e
  correção de testes; rebuild/smoke tests Docker; documentação e preparação do relatório.
- *Validação feita:* execução das suites no host (124 testes Python, 23 Node, 11 end-to-end
  Playwright), `tsc --noEmit`, build dos contentores `video_tool`, `lut_tool`, `projects` e
  `frontend`, `docker compose restart nginx`, HTTP 200 em `https://localhost:8080/` e smoke tests
  de processamento/validação em contentores. O agente também verificou `git diff --check`, sintaxe
  e preservação de CRLF.
- *Evidência:* commits `2be5f84`, `aa0d2a2`, `1a1594f`, `06e0a8b`, `6dd0555`, `2d02964`,
  `f522e72`, `0986dcf` e `cd57c8b`; skills e instruções no repositório; testes automáticos e
  `report/ai-usage.md`.
- *Análise crítica:* o agente foi útil na velocidade e na consistência de scaffolding/testes, mas
  gerou inicialmente asserções de teste demasiado agressivas para o vídeo sintético (`testsrc`
  saturava com brilho 2.0), detetadas e corrigidas após execução; a interação com legendas
  obrigou a um ajuste específico no estágio de preview. A revisão com os relatórios da Fase 1 foi
  feita depois da implementação e corrigiu a origem de LUTs (PL3-G7/UC-VID-005, não PL1-G7) e o
  âmbito real dos três casos de uso, documentado na rastreabilidade acima. A responsabilidade
  final pelo código, decisões e texto é do aluno.

= Testes e rastreabilidade

== Estratégia e ambiente

- *Worker de vídeo (Python):* `pytest` em `Tools/video/tests`, com `ffmpeg`/`ffprobe` no host; o
  `venv` inclui `requirements-dev.txt`. Os testes usam vídeos reais sintéticos (`testsrc`, 4 s,
  320×240, com áudio) e verificam frames reais por amostragem com `ffmpeg`.
- *Orquestrador (`projects`):* `node --test tests`; testes unitários puros de validação,
  regras de media, contagem de operações e chaves de cache (sem precisar de MongoDB/RabbitMQ).
- *Frontend:* verificação estática com `tsc --noEmit` dentro da imagem `picturas-frontend:latest`.
- *Contentores:* build/arranque Docker Compose, logs de arranque e smoke tests de imports,
  validação no `projects` e `process_video` com `apply_range`.
- *End-to-end (Playwright):* `e2e/tests` contra a stack viva em `https://localhost:8080` com
  `ffmpeg`/`ffprobe` no host; cobre UI, preview, processamento real, validação e UX da toolbar
  para as três funcionalidades.

#smalltable[
#table(
  columns: (1.4fr, 1.2fr, 1.4fr, 1.2fr),
  stroke: 0.5pt + rgb("#cbd5e1"),
  fill: (_, y) => if y == 0 { rgb("#eff6ff") } else { white },
  inset: 4.5pt,
  align: left + top,
  table.header([*Suite / verificação*], [*Ficheiro*], [*Resultado*], [*Notas*]),
  [Testes Python do worker], [`Tools/video/tests`], [*124 passed*], [1 warning de deprecação do Pillow em teste existente],
  [Testes Node do orquestrador], [`projects/tests`], [*23 pass*], [Inclui 15 testes novos das 3 funcionalidades],
  [End-to-end Playwright], [`e2e/tests`], [*11 passed*], [Stack viva; texto, LUT, intervalo e UX],
  [TypeScript], [`frontend/`], [*0 erros*], [`tsc --noEmit` na imagem Docker],
  [Build/deploy], [`docker-compose.yaml`], [*OK*], [`video_tool`, `lut_tool`, `projects`, `frontend`; nginx; HTTP 200],
  [Smoke contentor], [`video_tool` / `projects`], [*OK*], [`apply_range`: duração 3.0 s, 30 frames; validação devolve `null`]
)
]

Novos testes: `test_text_overlay.py` (16), `test_lut.py` (19), `test_apply_range.py` (14) e um
caso paramétrico adicional em `test_subtitles.py` (preview com intervalo após legendas);
`text-overlay.test.js` (5), `lut.test.js` (5) e `apply-range.test.js` (5). Os restantes testes
da base (processamento de vídeo, trim/speed, legendas, extração, batch) continuam a passar,
constituindo regressão. Os 11 testes Playwright em `e2e/tests/` cobrem `text-overlay.spec.ts`
(4), `lut.spec.ts` (3), `apply-range.spec.ts` (3) e `ux.spec.ts` (1, toolbar, tooltips e grid).

== Matriz de rastreabilidade

#smalltable[
#table(
  columns: (1.05fr, 1.35fr, 1.65fr, 0.85fr),
  stroke: 0.5pt + rgb("#cbd5e1"),
  fill: (_, y) => if y == 0 { rgb("#eff6ff") } else { white },
  inset: 4pt,
  align: left + top,
  table.header([*Requisito*], [*Componentes*], [*Testes (TST / ficheiro)*], [*Resultado*]),
  [REQ-F3-TEXT-001], [`projects/utils/video.js`; `Tools/utils/text_effect.py`; `Tools/text_overlay/text_overlay.py`],
   [TST-TEXT-01: `test_text_overlay_validation_boundaries_and_errors`, `test_invalid_text_overlay_rejected_without_output`; `text-overlay.test.js` (aceitar/rejeitar)],
   [Pass],
  [REQ-F3-TEXT-002], [`Tools/utils/text_effect.py`; `Tools/utils/fonts/`; `Tools/video/effects.py`],
   [TST-TEXT-02: `test_text_overlay_anchors_place_text_near_the_expected_corner`, `center_and_middle_positions`, `color_opacity_and_multiline`, `renders_on_frames`],
   [Pass],
  [REQ-F3-TEXT-003], [`projects/utils/video.js`; `frontend/components/toolbar/text-overlay-tool.tsx`; `projects/utils/cacheKey.js`],
   [TST-TEXT-03: `test_text_overlay_works_with_trim_speed_and_preview`; `text-overlay.test.js` (pipeline, media, cache)],
   [Pass],
  [REQ-F3-LUT-001], [`Tools/utils/lut_effect.py`; `Tools/utils/luts/*.cube`],
   [TST-LUT-01: `test_bundled_presets_parse_with_expected_shape_and_range`, `test_cube_parser_accepts_only_the_required_grid_sizes`, `test_cube_parser_rejects_malformed_files`, `test_cube_loader_enforces_file_size_encoding_and_missing_file`, `test_lut_params_validation_boundaries_and_errors`],
   [Pass],
  [REQ-F3-LUT-002], [`Tools/utils/lut_effect.py`; `Tools/lut/lut.py`; `Tools/video/effects.py`],
   [TST-LUT-02: `test_trilinear_interpolation_uses_correct_axes_and_identity`, `test_presets_transform_known_colours_and_limits`, `test_intensity_zero_is_noop_and_half_blends_linearly`],
   [Pass],
  [REQ-F3-LUT-003], [`projects/utils/video.js`; `Tools/lut/`; `frontend/components/toolbar/lut-tool.tsx`],
   [TST-LUT-03: `test_lut_is_supported_for_video_and_processes_frames`, `test_invalid_lut_rejected_without_output`, `test_lut_composes_with_other_effects_trim_speed_and_preview`; `lut.test.js`],
   [Pass],
  [REQ-F3-INTERVAL-001], [`projects/utils/video.js`; `Tools/utils/range_effect.py`],
   [TST-INT-01: `test_range_validation_accepts_allowed_inner_tools_and_boundaries`, `test_range_validation_rejects_bad_outer_and_inner_parameters`; `apply-range.test.js` (validação, teto por perfil)],
   [Pass],
  [REQ-F3-INTERVAL-002], [`Tools/utils/range_effect.py`; `Tools/video/video_processor.py`],
   [TST-INT-02: `test_every_inner_tool_applies_only_inside_the_interval`, `test_range_times_are_relative_to_trim_before_it`, `test_range_times_follow_speed_position_in_pipeline`, `test_range_validation_against_duration_at_that_pipeline_point`],
   [Pass],
  [REQ-F3-INTERVAL-003], [`Tools/video/video_processor.py`; `Tools/video/effects.py`],
   [TST-INT-03: `test_range_effect_applies_only_inside_interval_in_processed_video`, `test_range_effect_composes_with_other_effects_preview_and_extract_refusal`, `test_preview_after_temporal_edit[apply_range]`],
   [Pass],
  [REQ-F3-INTERVAL-004], [`projects/utils/video.js`; `frontend/components/toolbar/apply-range-tool.tsx`],
   [TST-INT-04: `test_range_effect_composes_with_other_effects_preview_and_extract_refusal`; `apply-range.test.js` (`range effect is video-only...`, `preview cache key changes with range parameters`)],
   [Pass],
  [REQ-F3-NFR-001], [`Tools/video/video.py`; `Tools/video/video_processor.py`; `Tools/text_overlay/`; `Tools/lut/`],
   [TST-NFR-01: testes `invalid_*_rejected_without_output`; `test_model_failure_does_not_publish_partial_output`; smoke de worker],
   [Pass]
)
]

== Limitações e defeitos conhecidos

- Âmbito reduzido face aos relatórios da Fase 1, por opção de MVP _básico mas bem feito_:
  importação SRT/VTT, blocos de texto temporizados, faixa _soft-sub_ Premium, pré-visualização
  em tempo real no reprodutor, importação de `.cube` pelo utilizador, aceleração GPU e o
  preenchimento automático do vídeo integral em `apply_range` quando `start`/`end` são omitidos
  (Should) ficaram de fora (detalhe na rastreabilidade). Créditos em `AUTHORS.md`.
- Em `apply_range`, a duração do vídeo no ponto do pipeline é validada no worker (que rejeita
  sem output parcial); `projects` valida formato, resolução, mínimo 1 s e teto por perfil antes
  de enfileirar/guardar. Não há pré-cálculo dessa duração no orquestrador porque trims/speeds
  anteriores alteram a linha temporal.
- `apply_range` é project-wide: num projeto com vídeos de durações diferentes, um intervalo
  válido para um vídeo mais longo pode falhar no vídeo mais curto (por validação explícita na
  duração desse vídeo), em vez de ser truncado ou ignorado.
- O preview só mostra os primeiros 3 s; um intervalo posterior não é visível no preview. Isto é
  coerente com o preview existente e está documentado em `README.md`.
- Limitações herdadas: segredos/certificados no repositório, TLS interno sem validação,
  `video_tool` sem réplicas e respostas de erro de ferramentas de imagem com troca de IDs. Não
  há defeitos conhecidos nos testes automáticos das novas funcionalidades.

= Conclusão

Foram integradas três funcionalidades distintas e novas face à base oficial: `text_overlay`,
`lut` e `apply_range`, com suporte coerente em imagem/vídeo (quando aplicável), pipeline, lote,
quotas, preview/cache, frontend, validação em duas fronteiras, testes e documentação. O âmbito
foi confrontado com os relatórios da Fase 1, que confirmaram as origens (PL3-G7/UC-VID-004,
PL3-G7/UC-VID-005 e PL3-G6/UC-VID-001), os autores e o que foi adaptado ou adiado. A
arquitetura existente foi preservada e estendida (novos microserviços apenas onde o padrão de
imagem o exigia; vídeo continua num worker único com uma passagem de decode/encode). A
rastreabilidade requisito → componente → teste → resultado está registada neste relatório e a
utilização de IA está documentada e criticamente analisada.

Ficaram de fora, conscientemente, funcionalidades mais arriscadas (ML/anonimização,
concatenação/transições, compressão), extensões da origem adiadas (legendas temporizadas,
upload de LUTs, GPU) e melhorias de produção herdadas (segredos externos, TLS interno válido,
réplicas do worker). As principais lições foram a importância de definir a semântica temporal
no ponto exato do pipeline, de validar cedo no orquestrador sem dispensar a validação no worker
e de testar combinações reais (trim/speed/legendas/preview) em vez de apenas o caso típico.

#heading(numbering: none)[Anexos — execução e testes]

*Arranque completo da solução:*

```bash
docker compose up -d --build
docker compose restart nginx
# abrir https://localhost:8080 e aceitar o certificado
```

*Reconstruir apenas os serviços alterados nesta fase:*

```bash
docker compose up -d --build text_overlay_tool lut_tool video_tool projects frontend
docker compose restart nginx
docker compose logs -f video_tool projects frontend
```

*Testes do worker de vídeo (host, requer `ffmpeg`/`ffprobe`):*

```bash
cd Tools/video
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
.venv/bin/python -m pytest -q tests
```

*Testes do orquestrador (`projects`):*

```bash
cd projects
npm install
node --test tests
```

*Verificação estática do frontend (imagem já construída):*

```bash
docker run --rm -v "$PWD/frontend:/usr/src/app" -v /usr/src/app/node_modules \
  -w /usr/src/app picturas-frontend:latest ./node_modules/.bin/tsc --noEmit
```

*Testes end-to-end Playwright (host com `ffmpeg`/`ffprobe` e stack viva):*

```bash
cd e2e
npm install
npx playwright install chromium
npm test
```

*Notas de operação:* para substituir um checkout antigo com volumes incompatíveis, executar
uma vez `docker compose down -v --remove-orphans`. A documentação de utilizador e de manutenção
está em `README.md` e `AGENTS.md`; o registo de IA em `report/ai-usage.md`.
