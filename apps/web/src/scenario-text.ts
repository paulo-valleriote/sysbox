import type { Scenario } from "@sysbox/schema";
import type { Locale } from "./i18n";

interface Translated {
  title: string;
  description: string;
  /** By Objective id, for the Objectives that have a description of their own. */
  objectives: Record<string, string>;
}

/**
 * The texts of the bundled Scenarios per locale, keyed by Scenario id. The JSON in `scenarios/` stays the
 * English source; a Scenario without an entry (one a learner wrote) is shown as it is written.
 */
const TRANSLATIONS: Partial<Record<Locale, Record<string, Translated>>> = {
  "pt-BR": {
    "url-shortener": {
      title: "Encurtador de URLs",
      description:
        "As pessoas seguem links curtos muito mais do que criam, e alguns links são muito populares. Um link viraliza no minuto 1 e o tráfego quintuplica; no minuto 2, uma instância da API cai por 30 segundos. Mantenha os redirecionamentos rápidos, quase todas as requisições atendidas e a conta sob controle.",
      objectives: { "fast-redirects": "99% dos redirecionamentos em até 150 ms" },
    },
    "flash-sale": {
      title: "Promoção Relâmpago",
      description:
        "Uma loja inicia uma promoção relâmpago aos 20 segundos: o tráfego salta dezesseis vezes por um minuto, e uma em cada cinco requisições é um checkout que precisa gravar no banco. As páginas do catálogo são populares e podem ir para o cache; os pedidos não. Aguente o pico sem recusar compradores e sem deixar o banco sobrecarregar.",
      objectives: {
        "browse-fast": "99% das páginas do catálogo em até 250 ms",
        "orders-served": "Pelo menos 97% dos checkouts dão certo",
        "orders-calm": "A fila de pedidos continua limitada",
      },
    },
    "upload-pipeline": {
      title: "Pipeline de Upload",
      description:
        "Um app de fotos permite enviar imagens e vê-las. Todo envio precisa ser analisado por um serviço de terceiros (que aceita 300 chamadas por segundo) e depois armazenado; a visualização é cheia de leituras e as fotos populares se repetem. O tráfego triplica aos 30 segundos, e a camada de armazenamento desacelera muito aos 70. Mantenha os envios aceitos e a visualização rápida, sem sobrecarregar o analisador.",
      objectives: {
        "views-fast": "99% das visualizações em até 300 ms",
        "uploads-accepted": "Pelo menos 98% dos envios são aceitos",
        backlog: "A fila de envios continua limitada",
      },
    },
    "social-feed-search": {
      title: "Feed Social e Busca",
      description:
        "Uma rede social serve feeds de início, buscas e novas publicações. Algumas contas são muito populares, então feeds e consultas se repetem. Aos 40 segundos um grande evento triplica o tráfego; aos 90, um nó de busca cai por 20 segundos. Mantenha feeds e buscas rápidos, as novas publicações chegando ao banco de dados e ao índice de busca, e o banco fora de apuros.",
      objectives: {
        "feed-fast": "99% dos feeds em até 150 ms",
        "search-fast": "95% das buscas em até 250 ms",
      },
    },
    "realtime-chat": {
      title: "Chat em Tempo Real",
      description:
        "Um app de chat mantém muita gente conectada. A maioria das requisições são pequenos heartbeats de presença, um quarto são mensagens que precisam ser armazenadas e enviadas a todos os ouvintes, e poucas são entradas em salas. Aos 30 segundos uma grande comunidade entra no ar e o tráfego triplica. Aos 70 segundos os servidores de chat passam a falhar 30% das requisições que tratam, por 20 segundos. Mantenha os heartbeats baratos, as mensagens entregues e o banco fora do caminho crítico.",
      objectives: {
        "heartbeats-fast": "99% dos heartbeats em até 80 ms",
        "messages-delivered": "Pelo menos 98% das mensagens são aceitas",
      },
    },
  },
};

/**
 * The Scenario as it reads in a locale: title, story and Objective descriptions translated when a translation
 * exists. Everything that drives the simulation (ids, Design, Timeline, Objective kinds and limits) is untouched.
 */
export function localizeScenario(scenario: Scenario, locale: Locale): Scenario {
  const text = TRANSLATIONS[locale]?.[scenario.id];
  if (text === undefined) return scenario;
  return {
    ...scenario,
    title: text.title,
    description: text.description,
    objectives: scenario.objectives.map((objective) => ({
      ...objective,
      description: text.objectives[objective.id] ?? objective.description,
    })),
  };
}
