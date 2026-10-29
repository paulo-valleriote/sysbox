---
version: 1
slug: "src-components-home-tsx"
primary_target: "src/components/Home.tsx"
related_targets: []
---

# Home (Persuade)

Scope: Home route of apps/web. Mode: Persuade. Audience: quem estuda system design e decide em segundos se abre o Playground ou um cenário. Action: "Start now" (Playground) e escolher um cenário. Proof: o próprio mecanismo, animado, com formas reais de Component; sem métricas, depoimentos ou claims inventados. Brief pinado pelo usuário: inspirado em duas landings (preto + campos de cor chapados, formas angulares grandes, tipografia enorme, réguas de tick, rótulos itálicos); acento = Signal Blue do app em escala grande (sem laranja); hero = mini-design scriptado.

## Direction contract

THESIS: A Home é o mecanismo do produto em cena: um mini-Design vivo (Client → Service → Queue → Database) ocupa o hero em escala de pôster, em vez de cabeçalho de texto sobre cartões. Recusa o hero split texto+screenshot e a grade de cartões iguais.

OWN-WORLD: palco sempre escuro (color-scheme dark) com réguas de tick nas bordas; um campo grande de Signal Blue (o Client, origem da Pressure), nós escuros com contorno hairline e preenchimento de carga cool/warm/hot (cor = estado, nunca decoração), conexões azuis com handles quadrados e partículas, rótulos itálicos oblíquos, display system-ui 700 em escala enorme com tracking apertado. Cenários são linhas largas com o mapa real do Design inicial (silhuetas + conexões) num banco escuro com réguas.

STORY: o visitante entende em 3 s que monta caixas conectadas, empurra tráfego e vê onde quebra (o Service esquenta, enche, rejeita, ganha instâncias e esfria); acredita porque as formas são as do canvas; clica Start now ou abre um cenário.

FIRST VIEWPORT: faixa de réguas no topo; fileira de 4 nós grandes sobrepostos (Client azul chapado, Service, Queue, Database) ligados por fios com handles e partículas, ~55% da altura; abaixo, headline de 3 linhas ("Build it. Push it. Watch it break.") à esquerda em 72–96px, e à direita o parágrafo, "Start now" (primário, pálido sobre preto) e "Continue".

FORM: palco-diagrama animado por CSS (@property), 16 s em loop, estático no hero "gargalo" com prefers-reduced-motion; position 1 (pinado pelo brief; sem roll); seed: none (direction pinned by the user's references; no roll was run).

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
