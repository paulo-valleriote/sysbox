# Sysbox

An offline, local-only playground where a learner builds a system design from components and runs a simulation to see how it behaves under pressure.

## Language

**Scenario**:
A system design challenge: the problem statement, the traffic it faces, the components available, and the Objectives the Design must meet.
_Avoid_: Challenge, exercise, level

**Objective**:
A measurable requirement of a Scenario (e.g. p99 latency, availability, throughput under a given failure) that is automatically checked as passing or failing after a run.
_Avoid_: Goal, requirement, SLO, criterion

**Pressure**:
Anything the learner turns up live in the Playground to stress the system: request rate and shape, request mix, injected failures, or component parameters. Not offered in a Scenario, where its Timeline sets the load.
_Avoid_: Load (too narrow), chaos, stress

**Design**:
The arrangement of Components and connections the learner builds on the canvas to answer a Scenario.
_Avoid_: Diagram, architecture, solution

**Component**:
A draggable building block of a Design (e.g. Load Balancer, Cache, Database) that abstracts a real-world technology into a configurable behavior model.
_Avoid_: Node, service (reserved for the Service component), box

**Queue**:
The only Component where requests wait. Any other Component that is fully busy turns requests away instead of holding them, so a buffer in front of a Component is something the learner places in the Design. Either synchronous (the caller waits in line, so the wait counts in Latency, and a message whose caller already timed out is dropped) or asynchronous (the producer is acknowledged at once and consumers take messages later). Behaves the same in the Playground and in a Scenario.
_Avoid_: Buffer, backlog, waiting room

**Autoscaling**:
A Component's ability to add and remove instances by itself to follow load, within a minimum and maximum the learner sets. The instance count shown while running is the current one, not the configured one.
_Avoid_: Auto-scaling, elasticity

**Tier**:
A named size preset (small / medium / large) for how many requests each instance of a Component serves at once: medium is what that kind of Component is built for, small half and large double. A Component whose size matches no Tier is Custom. Not offered where half of the reference would not be a whole number (Serverless Function).
_Avoid_: Instance type, size, flavor

**Request class**:
A named category of traffic defined by a Scenario (e.g. `read-feed`, `upload`) with its own mix share, size, cacheability and key popularity, used to route and cost requests.
_Avoid_: Request type, traffic type, endpoint

**Weight**:
How many real requests one simulated request stands for above ~20k requests per second (ADR 0003). Counts are reported at real scale; capacities are divided by it and rounded to whole servers, so very small pools are coarse at high Weight.
_Avoid_: Sampling rate, scale factor

## Modes

**Playground**:
The free mode where simulated time can be sped up or paused and Pressure is adjusted live; nothing passes or fails.
_Avoid_: Sandbox, free mode

**Evaluation**:
The deterministic mode that runs a Scenario's scripted Timeline against the Design and reports each Objective as passing or failing.
_Avoid_: Grading, test run, submission

**Timeline**:
The scripted sequence of traffic changes and failure events that a Scenario defines for Evaluation (e.g. ramp, spike, replica failure at minute 8).
_Avoid_: Script, load profile

## Running a Design

**Service time**:
How long a Component takes to process one request, not counting waiting. The learner configures it; it is never what an Objective measures.
_Avoid_: Latency (that is the end-to-end time), processing time

**Latency**:
The total time a Client waits for a request: queueing, service time at each Component on the path, hops, retries and timeouts. Objectives measure it.
_Avoid_: Response time, delay, ms (as a bare noun)

**Fault**:
A failure injected into a Component or connection during a run or Timeline (kill instances, slow-down, error rate, network latency, packet loss, partition, saturate).
_Avoid_: Chaos event, incident, outage

**Cost points**:
An abstract relative measure of how expensive a Design is (Tier × instances), used by cost Objectives; never real money.
_Avoid_: Price, dollars, bill

**Reference design**:
A hidden Design bundled with a Scenario that proves its Objectives are achievable; never shown to the learner.
_Avoid_: Solution, answer key

**Diagnosis**:
The rule-based explanation shown after an Evaluation of which Component bottlenecked and what generic levers might help.
_Avoid_: Feedback, hint (a hint is author-written and optional)
