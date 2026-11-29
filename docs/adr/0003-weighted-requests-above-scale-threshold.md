# Above a request-rate threshold, simulate weighted requests with proportionally scaled capacity

Beyond roughly 20k simulated requests per second, each simulated request carries weight k > 1 and Component capacity/concurrency is divided by k; percentiles and metrics are weighted. This keeps a 10-minute Evaluation at 10k+ rps within about 10 seconds on a laptop while preserving queueing behavior approximately. The alternative (one event per real request) is exact but too slow for the 1M rps ceiling we want to support; the cost is small distortion of tail percentiles at extreme scale.
