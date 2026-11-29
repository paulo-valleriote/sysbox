# Instances and resilience policies are parameters, not canvas nodes

Replicas, read replicas, autoscaling, timeouts, retries, circuit breakers and load shedding are configuration on Components and edges (`instances: N`, `readReplicas: N`, edge timeout/retry/breaker), not separate draggable nodes. Modeling each instance or policy as a node would clutter the canvas and bury the lesson; the learner learns by changing numbers and watching the effect. The UI still shows the fan-out visually. Rate limiting additionally lives inside API Gateway and WAF.
