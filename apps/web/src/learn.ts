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
  worker: {
    label: "Worker",
    models: "Processes messages pulled from a queue in the background. Nobody waits for the result.",
    knobs: ["Instances x concurrency: how many messages are processed at once.", "Service time: work per message."],
    watch: [
      "Drain rate = servers / service time. If it is below the arrival rate, the queue keeps growing.",
      "Adding workers while the queue is deep shrinks the backlog quickly.",
    ],
  },
  cdn: {
    label: "CDN",
    models: "Edge caches close to users. Answers repeated reads of static or popular content itself and only goes to the origin on a miss.",
    knobs: ["Max keys: how much content the edge holds.", "TTL: how long an entry is served before it is fetched again."],
    watch: [
      "A CDN absorbs read traffic so the origin only sees misses; check the hit ratio.",
      "Writes and uncacheable requests pass straight through to the origin.",
    ],
  },
  waf: {
    label: "WAF",
    models: "Web application firewall in front of the system. Inspects every request and turns away what exceeds its rate limit.",
    knobs: ["Rate limit: requests per second let through; the rest are rejected at the edge.", "Instances x concurrency: how fast it can inspect."],
    watch: [
      "A limit protects what is behind it from a flood, at the price of rejecting real users too.",
      "Rejections here are cheap; the same overload deeper in the Design is expensive.",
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
      "Put a CDN in front for objects that are read often.",
    ],
  },
  "external-api": {
    label: "External API",
    models: "A third-party service you do not control. It is slow, has its own quota, and fails on its own schedule.",
    knobs: ["Rate limit: the quota the provider gives you; beyond it calls are rejected.", "Service time: how slow the provider answers."],
    watch: [
      "You cannot scale it: protect it with a queue, a cache or timeouts instead.",
      "Retries against a rate-limited API make the rejections worse.",
    ],
  },
  search: {
    label: "Search",
    models: "A search index. Queries are costly and scan many documents, so each takes longer than a key lookup.",
    knobs: ["Instances and concurrency: queries served at once.", "Service time: cost of one query."],
    watch: [
      "Search is read-heavy: cache popular queries instead of scaling the index first.",
      "Keep it off the write path; update the index asynchronously through a queue.",
    ],
  },
  secrets: {
    label: "Secrets",
    models: "A secrets manager. Very fast lookups of credentials, but small capacity: not meant to sit on every request.",
    knobs: ["Concurrency: lookups served at once.", "Service time: lookup time."],
    watch: [
      "Reading a secret on every request turns a small service into a bottleneck: cache them in the caller.",
      "A failure here fails everything that needs a credential.",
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
  worker: {
    models: "Processa em segundo plano mensagens puxadas de uma fila. Ninguém espera o resultado.",
    knobs: ["Instâncias × concorrência: quantas mensagens são processadas ao mesmo tempo.", "Tempo de serviço: trabalho por mensagem."],
    watch: [
      "Taxa de escoamento = servidores / tempo de serviço. Se for menor que a taxa de chegada, a fila não para de crescer.",
      "Adicionar workers com a fila funda reduz o backlog rápido.",
    ],
  },
  cdn: {
    models: "Caches na borda, perto dos usuários. Responde sozinha leituras repetidas de conteúdo estático ou popular e só vai à origem num erro de cache.",
    knobs: ["Máximo de chaves: quanto conteúdo a borda guarda.", "TTL: por quanto tempo uma entrada é servida antes de ser buscada de novo."],
    watch: [
      "Uma CDN absorve o tráfego de leitura para que a origem veja só os erros; confira o hit ratio.",
      "Escritas e requisições não cacheáveis passam direto para a origem.",
    ],
  },
  waf: {
    models: "Firewall de aplicação na frente do sistema. Inspeciona toda requisição e barra o que passa do limite de taxa.",
    knobs: ["Limite de taxa: requisições por segundo que passam; o resto é rejeitado na borda.", "Instâncias × concorrência: com que rapidez ele inspeciona."],
    watch: [
      "Um limite protege o que vem depois de uma enxurrada, ao preço de rejeitar usuários reais também.",
      "Rejeitar aqui é barato; a mesma sobrecarga mais fundo no Design é cara.",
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
      "Ponha uma CDN na frente de objetos lidos com frequência.",
    ],
  },
  "external-api": {
    models: "Um serviço de terceiros que você não controla. É lento, tem cota própria e falha no seu próprio ritmo.",
    knobs: ["Limite de taxa: a cota que o provedor te dá; além dela as chamadas são rejeitadas.", "Tempo de serviço: quão devagar o provedor responde."],
    watch: [
      "Você não consegue escalá-lo: proteja-o com fila, cache ou timeouts.",
      "Retries contra uma API com limite de taxa pioram as rejeições.",
    ],
  },
  search: {
    models: "Um índice de busca. As consultas são caras e varrem muitos documentos, então cada uma demora mais que uma busca por chave.",
    knobs: ["Instâncias e concorrência: consultas atendidas ao mesmo tempo.", "Tempo de serviço: custo de uma consulta."],
    watch: [
      "Busca é pesada em leitura: ponha em cache as consultas populares antes de escalar o índice.",
      "Mantenha-a fora do caminho de escrita; atualize o índice de forma assíncrona por uma fila.",
    ],
  },
  secrets: {
    models: "Um gerenciador de segredos. Consultas muito rápidas de credenciais, mas com pouca capacidade: não serve para ficar em toda requisição.",
    knobs: ["Concorrência: consultas atendidas ao mesmo tempo.", "Tempo de serviço: tempo da consulta."],
    watch: [
      "Ler um segredo em toda requisição transforma um serviço pequeno em gargalo: guarde-os em cache no chamador.",
      "Uma falha aqui derruba tudo que precisa de credencial.",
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
