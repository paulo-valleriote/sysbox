# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Estudantes e devs júnior-pleno aprendendo system design por conta própria, offline, para estudo ou preparação de entrevistas. O trabalho: montar um Design, aplicar carga e falhas e entender por que ele aguenta ou cede.

## Product Purpose

Sysbox é um simulador offline e local de system design. O aprendiz posiciona Components (serviços, caches, bancos, filas...) num canvas, conecta-os num Design e roda tráfego por ele. Requests fluem ao vivo, filas enchem e falhas mostram onde o Design quebra. Sucesso: o aprendiz sai com intuição de capacidade, latência e falha, não só com um pass/fail.

## Positioning

Simulação determinística avaliada contra Objectives mensuráveis (Scenario + Timeline roteirizada), com diagnóstico que explica a causa, rodando 100% no navegador, sem backend nem conta. Um simulador vizinho não pode copiar com verdade a combinação de avaliação reprodutível e explicação do porquê.

## Operating Context

- Dois modos: Playground (canvas livre, tempo acelerável/pausável, Pressure ao vivo, sem pass/fail) e Scenario/Evaluation (história, Design inicial fraco, Objectives, Timeline determinística).
- Cenários embutidos em `scenarios/` (url-shortener, flash-sale, realtime-chat, social-feed-search, upload-pipeline) e criação de cenário próprio via prompt gerado para qualquer LLM, com a resposta colada de volta.
- Persistência local (autosave, IndexedDB), arquivos de Design, simulação em web workers.

## Capabilities and Constraints

- Vocabulário canônico em `/GLOSSARY.md` (Scenario, Objective, Pressure, Design, Component, Tier, Request class, Weight, Playground, Evaluation, Timeline, Service time, Latency, Fault, Cost points). Evitar os termos listados como "Avoid" lá; "ms" nunca é substantivo solto.
- Offline e local-only: nenhuma dependência de rede em runtime.
- Cost points são abstratos, nunca dinheiro real.
- Pressure só existe no Playground; em Scenario a Timeline define a carga.
- Engine e schema vivem em `packages/` e são independentes da UI.

## Evidence on Hand

Cinco cenários reais em `scenarios/`, ADRs em `docs/adr`, plano em `docs/PLAN.md`. Sem usuários, depoimentos ou métricas de adoção: não fabricar.

## Product Principles

1. Explicar, não só pontuar: todo resultado diz por quê.
2. Determinismo: mesma entrada, mesma avaliação.
3. Offline e local primeiro: nada exige conta ou rede.
4. Vocabulário preciso: o glossário é lei, também na UI.
5. Aprender mexendo: o aprendiz muda o Design e vê o efeito de imediato.

## Accessibility & Inclusion

Idiomas: en e pt-BR (paridade de strings em `i18n.ts`). Contraste verificado por teste (`model/contrast.test.ts`). Nenhum padrão WCAG formal declarado.
