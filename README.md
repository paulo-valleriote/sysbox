# Sysbox

Simulador de system design que roda 100% no navegador. Você monta um design com componentes num canvas, passa tráfego por ele, injeta pressão e vê onde ele aguenta ou cede, e por quê.

Sem backend, sem conta, sem telemetria e sem chamadas de rede em runtime.

## O que dá para fazer

- **Playground:** canvas livre, com tempo simulado acelerável ou pausável e tráfego ajustável ao vivo. Nada é aprovado ou reprovado.
- **Cenários:** um enunciado, um design inicial fraco e objetivos mensuráveis (latência p99, disponibilidade, custo etc.). Uma timeline determinística aplica picos e falhas, e o diagnóstico mostra qual componente virou gargalo.
- **Criar cenário:** o app gera um prompt para você usar no LLM que preferir; a resposta colada de volta é validada e vira um cenário.
- **Componentes:** Load Balancer, Service, Cache, Database (com réplicas de leitura), Queue, Worker, CDN, WAF, API Gateway, Object Storage, External API, Search, Secrets e Serverless Function.
- Interface em inglês e português (pt-BR), temas claro e escuro, autosave em IndexedDB, exportação/importação de designs em JSON e cópia como Mermaid.

### Cenários incluídos

URL Shortener, Flash Sale, Upload Pipeline, Social Feed and Search e Real-time Chat. Os arquivos estão em [`scenarios/`](scenarios/).

## Começando

Requer Node.js `^22.12.0`, `^24.0.0` ou `>=26.0.0`.

```bash
git clone https://github.com/paulo-valleriote/sysbox.git
cd sysbox
npm install
npm run dev
```

Abra o endereço que o Vite mostrar no terminal.

Para gerar a versão estática:

```bash
npm run build
npm run preview -w @sysbox/web
```

O resultado fica em `apps/web/dist` e pode ser servido por qualquer servidor estático.

## Scripts

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm test` | Testes (Vitest) |
| `npm run typecheck` | Checagem de tipos |
| `npm run generate:schema` | Regenera o JSON Schema dos cenários |
| `npm run bench` | Benchmark da engine |

Alguns testes medem tempo de execução da engine e podem falhar em máquinas mais lentas.

## Estrutura

```
apps/web          Interface (React, React Flow, Vite, web workers)
packages/engine   Simulação de eventos discretos, avaliação e diagnóstico
packages/schema   Schema Zod e JSON Schema de cenários e designs
scenarios         Cenários incluídos e seus testes
docs              Plano de implementação e decisões de arquitetura (ADRs)
```

## Documentação

- [Glossário](GLOSSARY.md): vocabulário do domínio
- [Plano de implementação](docs/PLAN.md)
- Decisões de arquitetura: [`docs/adr/`](docs/adr/)

Os custos mostrados no app são pontos abstratos para comparar designs, não valores em dinheiro.
