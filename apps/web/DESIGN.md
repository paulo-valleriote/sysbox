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
  cool-green: "#1e7a48"
  warm-amber: "#d9961a"
  hot-red: "#c42a2a"
  warn-wash: "#fff4d6"
  error-wash: "#fde3e3"
  bench-night: "#12151a"
  panel-night: "#1b2027"
  ink-night: "#e6e9ee"
  ink-muted-night: "#9aa4b2"
  hairline-night: "#323a45"
  signal-blue-night: "#6c93ff"
  cool-green-night: "#4cc585"
  warm-amber-night: "#f0b13a"
  hot-red-night: "#ff6b6b"
  scrim: "#00000066"
typography:
  display:
    fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.2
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
- Cada Component do canvas tem identidade pela forma (cilindro: Database e Object Storage; pílula: Queue; retângulo arredondado: o resto), nunca pela cor; a cor só diz carga.
- Movimento só quando informa: pulso do relógio, flash de rejeição, preenchimento de medidores.

## Colors

Paleta fria e contida, azul único de acento, três cores de estado.

### Primary
- **Signal Blue** (#2557d6 claro / #6c93ff escuro): botão primário, foco, seleção, aba ativa, partículas de request, valores alterados. O único acento de controle.

### Secondary (estado)
- **Cool Green** (#1e7a48 / #4cc585): dentro do limite, Objective passando, medidor folgado.
- **Warm Amber** (#d9961a / #f0b13a): pressão, aviso, medidor quase cheio.
- **Hot Red** (#c42a2a / #ff6b6b): falha, Objective reprovado, ação destrutiva, request falho.

### Neutral
- **Bench Paper** (#f6f7f9 / #12151a): fundo do app, do canvas e dos campos.
- **Panel White** (#ffffff / #1b2027): barras, painéis, cartões, botões.
- **Ink** (#1c2128 / #e6e9ee): texto principal.
- **Ink Muted** (#5d6673 / #9aa4b2): rótulos, dicas, unidades.
- **Hairline** (#d5dae1 / #323a45): todas as bordas e divisores.
- **Warn Wash** (#fff4d6 / #3b3115) e **Error Wash** (#fde3e3 / #432020): fundos de lint e avisos.

### Component shapes
A forma diz o tipo do Component; a cor só diz carga (cool, warm, hot). O cartão não tem cor de categoria: a borda é Hairline e passa a Warm ou Hot conforme a carga.

### Named Rules
**The State-Only Color Rule.** Verde, âmbar e vermelho aparecem só para dizer algo sobre o estado da simulação. Nunca como decoração de categoria.
**The One Control Blue Rule.** Há um único azul de controle por tema; novos acentos não entram.
**The Shape Is Identity Rule.** A categoria de um Component se lê na forma (e no glifo da paleta); nunca em uma cor própria.
**The Stripe Is Meaning Rule.** A faixa lateral só existe quando carrega significado: resultado do Objective (cumprido, não cumprido, dentro, acima) e campo alterado em relação ao padrão. Nunca como ornamento.

## Typography

**Display/Body Font:** system-ui (com -apple-system, Segoe UI, Roboto, sans-serif)
**Mono:** ui-monospace, apenas em áreas de colar JSON/prompt.

**Character:** neutra e nativa; a hierarquia vem de peso, caixa-alta pequena e números tabulares, não de famílias diferentes.

### Hierarchy
- **Display** (700, 28px, 1.2): título da Home.
- **Headline** (700, 20px, 1.2): título de telas internas (criar cenário); valores grandes (totais da barra e visão geral do cenário) usam 22px/700.
- **Title** (600, 15–16px): títulos de seção, de cartão de cenário e nome do Component.
- **Body** (400, 14px, 1.4): texto base. Texto corrido limitado a ~68ch.
- **Label** (400, 13px, 0.04em, caixa-alta nos `h4`/`dt` de totais): rótulos, dicas, unidades, métricas.

### Named Rules
**The Tabular Numbers Rule.** Todo número que muda ao vivo usa `font-variant-numeric: tabular-nums`.
**The 13px Floor Rule.** Nada abaixo de 13px, exceto o glifo do ícone de informação.

## Layout

App em três colunas: paleta/menu (190px), canvas (1fr), inspetor/cenário (320px), sob uma barra de execução no topo. A barra quebra em linha, com grupos separados por divisores verticais. Telas de Home e Criar são colunas centradas (máx. 960px e 760px). Ritmo de espaçamento: 4, 8, 12, 16, 24. Abaixo de 900px tudo empilha: barra, paleta, canvas (mín. 320px de altura), inspetor. Alvos de toque sobem para 36–44px nas telas de leitura.

## Elevation & Depth

Híbrido quieto. A profundidade primária é tonal: fundo (Bench Paper) sob painéis (Panel White). Linhas de 1px ficam só nas bordas externas das regiões; dentro delas, blocos se separam por tom e espaço (inspetor e cenário são painéis brancos sobre fundo Bench Paper, rodapé da paleta em Bench Paper). Sombra só onde algo flutua ou é um objeto no canvas.

### Shadow Vocabulary
- **Card rest** (`box-shadow: 0 1px 3px rgb(0 0 0 / 0.12)`): cartões de Component no canvas.
- **Popover** (`0 4px 16px rgb(0 0 0 / 0.25)`): painel "mais".
- **Dialog** (`0 8px 32px rgb(0 0 0 / 0.3)`) com backdrop `rgb(0 0 0 / 0.4)`: confirmações.

### Named Rules
**The Flat Panels Rule.** Barras e painéis nunca têm sombra; só objetos arrastáveis e camadas flutuantes.

## Shapes

Cantos suaves e curtos: 6px em botões, campos e itens; 8px em cartões, popovers e diálogos; 3–4px em chips, medidores e etiquetas; círculo para badges e ponto de pulso. Bordas de 1px em Hairline; faixas de 4px à esquerda para resultado (Objective) e campo alterado; cartões de Component têm borda de 2px. Grupos segmentados compartilham borda (margem -1px).

## Components

Tátil e confiante onde se age, quieto onde se lê.

### Buttons
- **Shape:** 6px, borda 1px Hairline, padding 6px 12px.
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
Forma por tipo (retângulo de 8px, pílula ou cilindro), Panel White, borda de 2px, sombra de repouso. Tipo em caixa-alta 13px, nome 16px/600, `×N` das instâncias; a carga preenche a própria forma por baixo (cool/warm/hot) e "N% busy" só aparece em warm/hot. Fila e rejeitadas são etiquetas na borda, só acima de 0; badge circular no canto para avisos e erros. Selecionado: contorno azul 2px; origem de conexão: contorno tracejado.

### Navegação
Abas verticais no menu lateral: item selecionado com tinta azul 16% e filete interno de 3px à esquerda. Abas do inspetor: sublinhado de 2px em azul. Itens da paleta levam um glifo pequeno da forma do Component.

### Scenario card / Objectives
Cartão de 8px com borda; o cartão "seu cenário" usa borda tracejada. Objectives são linhas com faixa de 4px: verde passa, vermelho reprova, cinza pendente.

### Timeline
Trilho de 8px em Hairline, preenchimento azul, marcas de 2px; eventos em lista 13px, concluídos em cor cheia, futuros em cinza.

### Confirm dialog
`<dialog>` nativo, 8px, máx. 420px, padding 20px, ações alinhadas à direita.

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
