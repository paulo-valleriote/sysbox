import type { ComponentKind } from "@sysbox/schema";

export interface LearnEntry {
  label: string;
  /** For the narrow sidebar, when the label would wrap. */
  short?: string;
  models: string;
  knobs: string[];
  watch: string[];
}

export const LEARN: Record<ComponentKind, LearnEntry> = {
  client: {
    label: "Client",
    models: "A source of traffic. Requests arrive at random (Poisson) at the configured rate, never in lockstep.",
    knobs: ["Requests per second: the baseline request rate. The Pressure slider scales it live."],
    watch: [
      "Real traffic is bursty; even a steady average rate produces short spikes that fill queues.",
      "Sudden multiples of the baseline (a launch, a retry storm) are what break designs.",
    ],
  },
  "load-balancer": {
    label: "Load Balancer",
    models: "Spreads requests over the components it points to, taking turns. It is fast but has its own limits.",
    knobs: [
      "Instances x concurrency: how many requests it can hold at once.",
      "Connect it to two or more targets, otherwise it balances nothing.",
    ],
    watch: [
      "It only helps if the targets behind it can really absorb the traffic.",
      "A single balancer is itself a single point of failure unless it has several instances.",
    ],
  },
  service: {
    label: "Service",
    models: "Application code. Each instance serves a few requests at a time; with every slot busy, new requests are rejected at once.",
    knobs: [
      "Instances: more copies of the service (horizontal scaling).",
      "Concurrency: requests one instance serves at once (threads or workers).",
      "Autoscale up to: lets the instances follow the load.",
      "Service time: mean work per request; lognormal gives realistic slow outliers.",
    ],
    watch: [
      "Even well below 100% utilization, random bursts find every slot busy and get rejected.",
      "To absorb bursts, put a Queue in front of it: it turns rejections into waiting.",
    ],
  },
  cache: {
    label: "Cache",
    models:
      "Remembers answers by key (least recently used first out). A hit answers immediately; a miss goes on to the next component.",
    knobs: [
      "Max keys: how many distinct keys fit. Bigger raises the hit ratio, at a cost in real life.",
      "TTL: entries expire after this long, trading freshness for hit ratio.",
    ],
    watch: [
      "Popular keys (zipf traffic) make small caches effective; evenly spread keys need a cache as big as the keyspace.",
      "Only cacheable requests use it; writes always pass through.",
      "A cold cache sends everything downstream at first: the database sees the full request rate until it warms up.",
    ],
  },
  database: {
    label: "Database",
    models:
      "Stores data. Writes go to the primary; reads rotate over the primary and its read replicas, each with the primary's capacity.",
    knobs: [
      "Read replicas: extra copies that serve reads, multiplying read capacity.",
      "Replica lag: how long a replica trails the primary. Reads served inside that window right after a write are stale.",
    ],
    watch: [
      "Replicas do nothing for writes: a write-heavy traffic still hits one primary.",
      "Stale reads grow with both lag and write rate.",
    ],
  },
  queue: {
    label: "Queue",
    models:
      "The only place requests wait. Async: acknowledges the sender right away and hands the message to a consumer later, when it has a free server. Sync: the caller waits in line for the consumer's answer.",
    knobs: [
      "Max messages: backlog the queue can hold; beyond it producers are rejected.",
      "Mode: async acknowledges at once; sync keeps the caller waiting, so the line counts in its Latency.",
      "Instances and concurrency: how fast it can accept messages.",
    ],
    watch: [
      "The backlog (queue depth) is the gap between arrival rate and consumer capacity. It grows without bound while consumers are slower.",
      "Async producers feel nothing until the queue is full: latency stays low while the problem builds up. In sync mode the line is Latency, and callers that timed out are dropped from it.",
    ],
  },
  "api-gateway": {
    label: "API Gateway",
    models: "Single entry point for clients: authenticates, routes and rate-limits before requests reach services.",
    knobs: ["Rate limit: requests per second let through.", "Max connections: requests it holds at once."],
    watch: [
      "It adds a hop of latency to every request, and it is a single point of failure unless it has instances.",
      "Throttling here keeps a spike from filling every queue behind it.",
    ],
  },
  "object-storage": {
    label: "Object Storage",
    models: "Durable storage for large blobs (images, uploads). Huge capacity, but each request is slow compared with a database.",
    knobs: ["Concurrency: parallel transfers it serves.", "Service time: time to move one object."],
    watch: [
      "Large objects occupy a transfer slot for a long time; throughput is slots over service time.",
      "Put a Cache in front for objects that are read often.",
    ],
  },
  "serverless-function": {
    label: "Serverless Function",
    short: "Serverless",
    models: "Code that runs on demand. Capacity follows load, but a new container pays a cold start before its first request.",
    knobs: [
      "Instances x concurrency: the most containers it may start.",
      "Cold start: extra wait for a request that needs a new container.",
      "Idle time: how long without requests before containers go cold again.",
    ],
    watch: [
      "Spiky traffic hits cold starts again and again: watch the cold start count and p99.",
      "There is no idle capacity to pay for, but the first requests of a burst are slow.",
    ],
  },
};

/** The texts of a LearnEntry that are translated; the Component's name stays as the technical term. */
type LearnText = Pick<LearnEntry, "models" | "knobs" | "watch">;

const LEARN_PT: Record<ComponentKind, LearnText> = {
  client: {
    models: "Uma fonte de tráfego. As requisições chegam ao acaso (Poisson) na taxa configurada, nunca em fila indiana.",
    knobs: ["Requisições por segundo: a taxa base. O controle de Pressure a multiplica ao vivo."],
    watch: [
      "Tráfego real vem em rajadas; mesmo uma média estável produz picos curtos que enchem filas.",
      "Múltiplos súbitos da taxa base (um lançamento, uma tempestade de retries) é o que quebra os designs.",
    ],
  },
  "load-balancer": {
    models: "Distribui as requisições entre os Components para onde aponta, em rodízio. É rápido, mas tem seus próprios limites.",
    knobs: [
      "Instâncias × concorrência: quantas requisições ele segura ao mesmo tempo.",
      "Conecte-o a dois ou mais destinos, senão ele não balanceia nada.",
    ],
    watch: [
      "Só ajuda se os destinos atrás dele aguentam mesmo o tráfego.",
      "Um balanceador único é ponto único de falha, a menos que tenha várias instâncias.",
    ],
  },
  service: {
    models: "Código da aplicação. Cada instância atende poucas requisições por vez; com todos os slots ocupados, as novas são rejeitadas na hora.",
    knobs: [
      "Instâncias: mais cópias do serviço (escala horizontal).",
      "Concorrência: requisições que uma instância atende ao mesmo tempo (threads ou workers).",
      "Autoescalar até: deixa as instâncias acompanharem a carga.",
      "Tempo de serviço: trabalho médio por requisição; lognormal dá casos lentos realistas.",
    ],
    watch: [
      "Mesmo bem abaixo de 100% de utilização, rajadas aleatórias encontram todos os slots ocupados e são rejeitadas.",
      "Para absorver rajadas, ponha um Queue na frente: ele transforma rejeições em espera.",
    ],
  },
  cache: {
    models: "Lembra respostas por chave (a menos usada recentemente sai primeiro). Um acerto responde na hora; um erro segue para o próximo Component.",
    knobs: [
      "Máximo de chaves: quantas chaves distintas cabem. Maior aumenta o hit ratio, com custo na vida real.",
      "TTL: as entradas expiram depois desse tempo, trocando frescor por hit ratio.",
    ],
    watch: [
      "Chaves populares (tráfego zipf) fazem caches pequenos funcionarem; chaves uniformes pedem um cache do tamanho do espaço de chaves.",
      "Só requisições cacheáveis o usam; escritas sempre passam direto.",
      "Um cache frio manda tudo adiante no começo: o banco vê a taxa cheia até o cache esquentar.",
    ],
  },
  database: {
    models: "Guarda dados. Escritas vão para o primário; leituras se alternam entre o primário e suas réplicas de leitura, cada uma com a capacidade do primário.",
    knobs: [
      "Réplicas de leitura: cópias extras que atendem leituras, multiplicando a capacidade de leitura.",
      "Atraso das réplicas: quanto uma réplica fica atrás do primário. Leituras nessa janela logo após uma escrita vêm desatualizadas.",
    ],
    watch: [
      "Réplicas não ajudam escritas: um tráfego pesado de escrita ainda cai num único primário.",
      "Leituras desatualizadas crescem com o atraso e com a taxa de escrita.",
    ],
  },
  queue: {
    models: "O único lugar onde requisições esperam. Async: avisa o remetente na hora e entrega a mensagem a um consumidor depois, quando ele tem um servidor livre. Sync: quem chamou espera na fila pela resposta do consumidor.",
    knobs: [
      "Máximo de mensagens: backlog que a fila segura; além disso os produtores são rejeitados.",
      "Modo: async confirma na hora; sync mantém quem chamou esperando, então a fila conta na Latência dele.",
      "Instâncias e concorrência: com que rapidez ela aceita mensagens.",
    ],
    watch: [
      "O backlog (profundidade da fila) é a diferença entre a taxa de chegada e a capacidade dos consumidores. Cresce sem limite enquanto os consumidores são mais lentos.",
      "No async, os produtores não sentem nada até a fila encher: a latência fica baixa enquanto o problema se acumula. No sync a fila é Latência, e quem já estourou o timeout sai da fila.",
    ],
  },
  "api-gateway": {
    models: "Ponto único de entrada para os clientes: autentica, roteia e limita a taxa antes de as requisições chegarem aos serviços.",
    knobs: ["Limite de taxa: requisições por segundo que passam.", "Máximo de conexões: requisições que ele segura ao mesmo tempo."],
    watch: [
      "Soma um salto de latência a toda requisição e é ponto único de falha, a menos que tenha instâncias.",
      "Limitar aqui impede que um pico encha todas as filas atrás dele.",
    ],
  },
  "object-storage": {
    models: "Armazenamento durável para blobs grandes (imagens, uploads). Capacidade enorme, mas cada requisição é lenta comparada a um banco.",
    knobs: ["Concorrência: transferências paralelas que ele atende.", "Tempo de serviço: tempo para mover um objeto."],
    watch: [
      "Objetos grandes ocupam um slot de transferência por muito tempo; a vazão é slots sobre o tempo de serviço.",
      "Ponha um Cache na frente de objetos lidos com frequência.",
    ],
  },
  "serverless-function": {
    models: "Código que roda sob demanda. A capacidade acompanha a carga, mas um container novo paga um cold start antes da primeira requisição.",
    knobs: [
      "Instâncias × concorrência: o máximo de containers que ela pode iniciar.",
      "Cold start: espera extra de uma requisição que precisa de um container novo.",
      "Ocioso até esfriar: quanto tempo sem requisições até os containers esfriarem de novo.",
    ],
    watch: [
      "Tráfego em picos cai em cold starts de novo e de novo: observe a contagem de cold starts e o p99.",
      "Não há capacidade ociosa para pagar, mas as primeiras requisições de uma rajada são lentas.",
    ],
  },
};

/** What the Learn tab shows for a kind in a locale. */
export function learnEntry(locale: "en" | "pt-BR", kind: ComponentKind): LearnEntry {
  return locale === "en" ? LEARN[kind] : { ...LEARN[kind], ...LEARN_PT[kind] };
}

export function paletteLabel(kind: ComponentKind): string {
  return LEARN[kind].short ?? LEARN[kind].label;
}
