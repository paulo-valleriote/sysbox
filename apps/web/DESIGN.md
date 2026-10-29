---
name: Sysbox
description: Simulador offline de system design; bancada densa e neutra onde a cor só significa estado.
colors:
  bench-paper: "#f6f7f9"
  panel-white: "#ffffff"
  ink: "#1c2128"
  ink-muted: "#5d6673"
  hairline: "#d5dae1"
  signal-blue: "#2557d6"
  signal-blue-text: "#ffffff"
  signal-blue-text-night: "#0d1117"
  cool-green: "#1e7a48"
  warm-amber: "#d9961a"
  hot-red: "#c42a2a"
  warm-amber-text: "#1c2128"
  warn-wash: "#fff4d6"
  error-wash: "#fde3e3"
  stage-paper: "#eceff3"
  bench-night: "#12151a"
  stage-night: "#0b0d11"
  panel-night: "#1b2027"
  ink-night: "#e6e9ee"
  ink-muted-night: "#9aa4b2"
  hairline-night: "#323a45"
  signal-blue-night: "#6c93ff"
  particle-night: "#8fb0ff"
  cool-green-night: "#4cc585"
  warm-amber-night: "#f0b13a"
  hot-red-night: "#ff6b6b"
  scrim: "#00000066"
typography:
  display:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "88px"
    fontWeight: 800
    lineHeight: 0.95
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: 1.2
  title:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.4
  metric:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.2
  title-lg:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: 1.4
  body:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.4
  label:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0.04em"
rounded:
  xs: "3px"
  sm: "4px"
  md: "6px"
  lg: "8px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button:
    backgroundColor: "{colors.panel-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  button-primary:
    backgroundColor: "{colors.signal-blue}"
    textColor: "{colors.signal-blue-text}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  button-danger:
    backgroundColor: "{colors.hot-red}"
    textColor: "{colors.signal-blue-text}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  input:
    backgroundColor: "{colors.bench-paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "5px 8px"
  component-card:
    backgroundColor: "{colors.panel-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "10px 12px"
    width: "200px"
  scenario-card:
    backgroundColor: "{colors.panel-white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "14px 16px"
---

# Design System: Sysbox

## Overview

**Creative North Star: "The Lab Bench"**

Sysbox é uma bancada de experimento: o canvas é a mesa, os Components são instrumentos e a interface recua para que o aprendiz manipule e observe. Superfícies neutras e frias, tipografia do sistema e densidade de ferramenta (14px base, 13px para quase todo o resto). A cor não decora: verde, âmbar e vermelho significam folga, pressão e falha; o azul significa "isto é o que você controla".

O sistema é tátil e confiante onde há ação (primário preenchido, seleção tingida, handles grandes no canvas) e quieto onde há leitura (métricas tabulares, rótulos em cinza). Tema claro e escuro são equivalentes, seguem o sistema e podem ser forçados por `data-theme`.

**Key Characteristics:**
- Cor = estado (cool/warm/hot) ou controle (azul), nunca ornamento.
- Densidade alta: 13px para rótulos e corpo secundário, números sempre tabulares.
- Profundidade por camadas tonais (fundo vs. painel) e linhas de 1px; sombra só em flutuantes.
- Cada Component do canvas tem a família pela forma (portão: Client, Load Balancer, API Gateway; cilindro: Database, Object Storage, Cache; pílula: Queue; retângulo arredondado: Service, Serverless Function), nunca pela cor; a cor só diz carga.
- Movimento só quando informa: pulso do relógio, flash de rejeição, preenchimento de medidores.

## Colors

Paleta fria e contida, azul único de acento, três cores de estado.

### Primary
- **Signal Blue** (#2557d6 claro / #6c93ff escuro): botão primário, foco, seleção, aba ativa, partículas de request, valores alterados. O único acento de controle. No tema escuro o texto sobre ele é #0d1117 e as partículas de request usam #8fb0ff, mais claro, para ler sobre o canvas.

### Secondary (estado)
- **Cool Green** (#1e7a48 / #4cc585): dentro do limite, Objective passando, medidor folgado.
- **Warm Amber** (#d9961a / #f0b13a): pressão, aviso, medidor quase cheio. Texto sobre Warm é sempre Ink claro (#1c2128) nos dois temas.
- **Hot Red** (#c42a2a / #ff6b6b): falha, Objective reprovado, ação destrutiva, request falho.

### Neutral
- **Bench Paper** (#f6f7f9 / #12151a): fundo do app e dos campos.
- **Stage** (#eceff3 / #0b0d11, `--stage`): fundo do canvas, um degrau abaixo da bancada; segue o tema, nunca é escuro à força. Os nós (Panel) e a faixa de Signal Blue do Client se destacam nele.
- **Panel White** (#ffffff / #1b2027): barras, painéis, cartões, botões.
- **Ink** (#1c2128 / #e6e9ee): texto principal.
- **Ink Muted** (#5d6673 / #9aa4b2): rótulos, dicas, unidades.
- **Hairline** (#d5dae1 / #323a45): todas as bordas e divisores.
- **Warn Wash** (#fff4d6 / #3b3115) e **Error Wash** (#fde3e3 / #432020): fundos de lint e avisos.

### Component shapes
O Client é um campo chapado de Signal Blue (texto `accent-text`), como na Home: é de onde a Pressure nasce. A forma diz a família do Component (o rótulo em caixa-alta diz o tipo); a cor só diz carga (cool, warm, hot). O cartão não tem cor de categoria: a borda é Hairline e passa a Warm ou Hot conforme a carga. Depois de uma Evaluation, o Component apontado como gargalo ganha borda Hot e a etiqueta "bottleneck" no topo (cor mais texto), e escreve a causa no próprio nó: "waiting X" e "service Y" (tempo que as requisições lentas passaram na fila e sendo atendidas).

### Named Rules
**The State-Only Color Rule.** Verde, âmbar e vermelho aparecem só para dizer algo sobre o estado da simulação. Nunca como decoração de categoria.
**The One Control Blue Rule.** Há um único azul de controle por tema; novos acentos não entram.
**The Shape Is Family Rule.** A família de um Component se lê na forma (e no glifo da paleta); nunca em uma cor própria. São quatro silhuetas; uma família nova pede uma forma nova, não uma cor.
**The Stripe Is Meaning Rule.** A faixa lateral só existe quando carrega significado: resultado do Objective (cumprido, não cumprido, dentro, acima) e campo alterado em relação ao padrão. Nunca como ornamento.

## Typography

**Display/Body Font:** system-ui (com -apple-system, Segoe UI, Roboto, sans-serif)
**Mono:** ui-monospace, apenas em áreas de colar JSON/prompt.

**Character:** neutra e nativa; a hierarquia vem de peso, caixa-alta pequena e números tabulares, não de famílias diferentes.

### Hierarchy
- **Display** (800, `clamp(44px, 5.4vw, 88px)`, 0.95, -0.04em): só o título do palco da Home; a terceira linha é itálica. Títulos de banda da Home descem para 60px e 48px (700, -0.03em); o nome dentro dos nós do palco vai até 44px.
- **Headline** (700, 20px, 1.2): título de telas internas (criar cenário); valores grandes (totais da barra e visão geral do cenário) usam 22px/700.
- **Title** (600, 15–16px): títulos de seção, de cartão de cenário e nome do Component.
- **Body** (400, 14px, 1.4): texto base. Texto corrido limitado a ~68ch.
- **Label** (400, 13px, 0.06em, **itálico** e caixa-alta nos `h4`, no tipo do nó, nos `dt` de totais e nos títulos da paleta): rótulos, dicas, unidades, métricas. Dados de nó e estados de Objective também em itálico.
- **Instrument** (800, 28px, 1.05, -0.03em, tabulares): os três totais da barra de execução (P99, vazão, erros), com a unidade em 13px itálico. O relógio usa 20px/800 e o título do cenário 22px/800. É a escala de leitura de instrumento; os 88px continuam só da Home.

### Named Rules
**The Tabular Numbers Rule.** Todo número que muda ao vivo usa `font-variant-numeric: tabular-nums`.
**The 13px Floor Rule.** Nada abaixo de 13px, nem o glifo do ícone de informação.

## Layout

App em três colunas: paleta/menu (190px), canvas (1fr), inspetor/cenário (320px), sob uma barra de execução no topo. A barra quebra em linha, com grupos separados por divisores verticais. A tela Criar é uma coluna centrada (máx. 760px) ao lado do menu de 220px; a Home ocupa a largura toda em três faixas, com a lista de cenários limitada a 1240px. Ritmo de espaçamento: 4, 8, 12, 16, 24. Abaixo de 900px tudo empilha: navegação em fila rolável, barra (que quebra em linhas), canvas (mín. 320px de altura), paleta como bandeja horizontal, inspetor, e por fim arquivo e preferências. Alvos de toque sobem para 36–44px nas telas de leitura.

## Elevation & Depth

Híbrido quieto. A profundidade primária é tonal: fundo (Bench Paper) sob painéis (Panel White). Linhas de 1px ficam só nas bordas externas das regiões; dentro delas, blocos se separam por tom e espaço (inspetor e cenário são painéis brancos sobre fundo Bench Paper, rodapé da paleta em Bench Paper). Sombra só onde algo flutua ou é um objeto no canvas.

### Shadow Vocabulary
- **Card rest** (`box-shadow: 0 1px 3px rgb(0 0 0 / 0.12)`): cartões de Component no canvas.
- **Popover** (`0 4px 16px rgb(0 0 0 / 0.25)`): painel "mais".
- **Dialog** (`0 8px 32px rgb(0 0 0 / 0.3)`) com backdrop `rgb(0 0 0 / 0.4)`: confirmações.

### Named Rules
**The Flat Panels Rule.** Barras e painéis nunca têm sombra; só objetos arrastáveis e camadas flutuantes.

## Shapes

Cantos suaves e curtos: 6px em botões, campos e itens; 8px em cartões, popovers e diálogos; 3–4px em chips, medidores e etiquetas; círculo para badges e ponto de pulso. Raios elípticos são geometria de forma, não tokens: o cilindro usa `50% / 14px` (a altura da tampa) e o flash de rejeição segue o contorno do nó com 3px a mais (11px, 31px/11px, 17px). Bordas de 1px em Hairline; faixas de 4px à esquerda para resultado (Objective) e campo alterado; cartões de Component têm borda de 2px. Grupos segmentados compartilham borda (margem -1px).

## Components

Tátil e confiante onde se age, quieto onde se lê.

### Buttons
- **Shape:** 6px, borda 1px Hairline, padding 6px 12px. A ação primária da tela (Play no Playground, Evaluate no Scenario, inclusive o da faixa de Objectives) leva a silhueta de portão: `20px 6px 6px 20px`, peso 700.
- **Default:** Panel White; hover só troca a borda para Signal Blue.
- **Primary:** Signal Blue cheio, texto de contraste, largura mínima 72px.
- **Danger:** Hot Red cheio (confirmações destrutivas).
- **Segmented:** borda compartilhada; selecionado ganha tinta de 18% de azul, borda azul e peso 600.
- **Disabled:** opacidade 0.5.

### Inputs / Fields
- **Style:** fundo Bench Paper, borda Hairline, 6px, padding 5px 8px; rótulo 13px em Ink Muted acima.
- **Focus:** contorno de 2px Signal Blue com offset 2px (global em `:focus-visible`).
- **Error:** borda Hot Red e mensagem 13px vermelha. **Alterado:** barra de 3px em azul à esquerda e botão de reverter.

### Component card (canvas)
Forma por família (portão com 28px à esquerda e 8px à direita, retângulo de 8px, pílula ou cilindro), Panel White, borda de 2px, sombra de repouso. Uma régua de 1px em Ink Muted (marcas a 25, 50 e 75%) na borda direita faz do preenchimento um medidor. Tipo em caixa-alta 13px, nome 16px/600, `×N` das instâncias; a carga preenche a própria forma por baixo (cool/warm/hot) e "N% busy" só aparece em warm/hot. Fila e rejeitadas são etiquetas na borda, só acima de 0; badge circular no canto para avisos e erros. Selecionado: contorno azul 2px; origem de conexão: contorno tracejado.

### Navegação
Abas verticais no menu lateral: a tela atual é um campo cheio de Signal Blue (texto `accent-text`, peso 700) na silhueta de portão `18px 6px 6px 18px`. Abaixo de 900px a fila rolável usa o mesmo preenchimento. Abas do inspetor: sublinhado de 2px em azul, um só tab stop com setas, Home e End movendo e selecionando. Itens da paleta levam um glifo pequeno da forma do Component.

### Info tip
Um "i" em itálico serifado dentro de um círculo de 18px (borda 1px, Ink Muted), ao lado de um rótulo ou Objective; abre a explicação como texto na linha seguinte (Escape fecha). Na barra de execução o texto abre como painel flutuante (Panel White, 8px, Popover shadow) para não engordar a barra. A área de toque cresce além do círculo (5px, 15px em ponteiro grosso).

### Run bar
Instrumentos, não botões soltos: o relógio e os totais em escala de leitura (Instrument). A Pressure é lida numa régua: marcas a cada décimo, trilho em Hairline e preenchimento em Signal Blue até o polegar (círculo com aro, como os handles do canvas). A régua só existe onde algo é medido (Pressure e Timeline); as bordas das regiões e do canvas não levam réguas.

### Canvas
O canvas é o Stage com grade de pontos discreta. Conexões em Signal Blue a 70%, 2.5px, com handles redondos de 16px (aro na cor do Stage) e setas; cada request é uma barra inclinada (16×7px, skew -24°), como no palco da Home, em Particle, ou em Hot se falhou. O tipo do nó é itálico caixa-alta 0.06em, o nome 17px/700 e o dado (rps, busy) itálico. Na transição Home → Playground (botão "Start now" ou "Continue") o Client, o Service e o Database do palco viram os do canvas via View Transitions (`view-transition-name` só enquanto `html[data-vt]`); sem a API ou com `prefers-reduced-motion`, a troca é direta.

### Scenario panel
O cabeçalho (título, Evaluate, Restart scenario e o resultado em uma linha) fica fixo no topo do painel; Evaluate é o único botão primário numa Scenario (Play fica neutro). O Diagnosis (gargalo com botão "Select", e até 3 formas de aliviar; o resto fica em "N more ways") vem logo abaixo, antes das seções. Seções: Problem statement, Objectives e Follow-ups abertas; Expected traffic fechada, por ser referência. O Problem statement se recolhe sozinho no primeiro Play ou Evaluate e reabre ao reiniciar. O Problem statement abre com o `DesignMap` do Design inicial (banco escuro com réguas, 112px) acima do texto, e se recolhe junto com ele. O resultado da Evaluation vem em 22px/800 itálico. O Diagnosis ganha borda de 2px em Hot e a etiqueta "bottleneck" pendurada no topo, a mesma do nó. Cada Objective é uma linha: nome, depois a palavra de estado em itálico caixa-alta (MET, NOT MET, within the limit...) seguida do valor, mantendo a faixa de 4px. A Timeline é uma régua de 30px: marcas pequenas a intervalos redondos, trilho de 6px (preenchimento azul até o relógio) e cada evento em pé na régua com um handle redondo no topo; a lista abaixo marca com handle cheio (alcançado) ou vazio (futuro). No Diagnosis, o detalhamento do atraso é uma lista de linhas com barra de 6px em Hot (largura proporcional à média) e o total tabular à direita. Evaluate pausa a execução ao vivo: o relatório vale para a Timeline inteira. Uma Scenario abre a 5× (o Timeline dura minutos); o Playground, a 0.5×. Abaixo de 900px o cabeçalho deixa de ser fixo.

### Objective strip
Faixa sob a barra de execução, só em Scenario: um chip (canto de portão 14px/4px) por Objective (nome, limite e o estado em palavras: cumprido, não cumprido, dentro/acima do limite, a medir), com borda 1px em Cool, Hot ou Hairline. Mantém a meta à vista enquanto o Design roda. Abaixo de 900px ela leva também o botão Evaluate (o do painel some), porque o painel fica muito abaixo do canvas.

### Stage notices
Pilha no topo do canvas, uma região `role="status"` sempre presente: conexão em andamento (azul), pausa com o motivo e "Resume", e a sugestão de Pressure do Playground ("Try 8×", dispensável, lembrada em `localStorage`). Avisos flutuantes usam Panel White com Popover shadow.

### Brand mark
Quatro silhuetas de Component (portão, cilindro, pílula, retângulo) em traço de 1.8px, uma delas preenchida como medidor, antes do nome "Sysbox" no topo da navegação. Monocromático: a cor continua sendo só estado.

### Scenario card / Objectives
Cartão de 8px com borda; o cartão "seu cenário" usa borda tracejada. Objectives são linhas com faixa de 4px: verde passa, vermelho reprova, cinza pendente.

### Timeline
Trilho de 8px em Hairline, preenchimento azul, marcas de 2px; eventos em lista 13px, concluídos em cor cheia, futuros em cinza.

### Confirm dialog
`<dialog>` nativo, 8px, máx. 420px, padding 20px, ações alinhadas à direita.

## Home

A Persuade surface inside the bench: it may be louder than the tool, but it uses the same vocabulary. Three bands.

- **Stage** (always dark, `color-scheme: dark` on `.hero`, ruler ticks on three edges): a scripted Design (Client, Service, Queue, Database, and a faded dashed "cache" bleeding off the right) built from the real node silhouettes at poster scale. One 16 s CSS loop (`@property` counters) raises the Pressure, heats the Service to hot, shows "bottleneck" and rejects, adds instances and cools it; color is still load only. The Client is a flat Signal Blue field. Headline is Display (above), type labels in italic caps, data lines italic 600. The two buttons take the gate silhouette (28px left, 10px right, 56px tall) and "Start now" is the Signal Blue fill. Rests on the bottleneck frame under `prefers-reduced-motion`.
- **Blue band**: Signal Blue as a full field (text in `accent-text`), the three steps wired together by one line with a handle where each begins.
- **Scenarios**: full-width rows, not cards. Each row pairs a map of the Scenario's starting Design (same silhouettes and handles, drawn by `DesignMap` from the real Design) on a dark ruled bench with the full description.

Scale is the exception, not new tokens: radii up to 96px (gate) and sizes up to 88px exist only here.

## Do's and Don'ts

### Do:
- **Do** usar variáveis (`--accent`, `--cool`, `--warm`, `--hot`, `--panel`, `--border`) e testar ambos os temas.
- **Do** dar a todo estado uma segunda pista além da cor (ícone ▲, texto, faixa).
- **Do** manter 13px como mínimo e `tabular-nums` em números vivos.
- **Do** usar o vocabulário do GLOSSARY.md nos rótulos (Objective, Design, Pressure...).
- **Do** respeitar `prefers-reduced-motion` em toda animação.

### Don't:
- **Don't** usar verde/âmbar/vermelho como cor de categoria ou decoração.
- **Don't** pôr sombra em barras e painéis; só em objetos do canvas e flutuantes.
- **Don't** adicionar um segundo acento além do Signal Blue.
- **Don't** dar ao Component uma cor própria; a identidade é a forma e a cor só diz carga.
- **Don't** usar textos abaixo de 13px nem famílias tipográficas extras.
