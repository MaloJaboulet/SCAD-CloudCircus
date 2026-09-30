# Lab 01 - E1 Results

I conducted three load tests on the Cloudflare Worker with 770 kB input data.
The input was passed to the function as JSON in the request body via POST requests.
Despite Cloudflare's 100 MB request body size limit, larger payloads (1.5 MB) triggered HTTP 503 errors because processing exceeded the 10 ms CPU time limit per request.
Sequential requests remained stable at around 2100 ms across all runs.
Concurrent requests got slower over time because Cloudflare's 10 ms CPU time limit per request forced the worker to queue and throttle simultaneous requests.
Sequential mode is recommended for reliable performance on the Free Plan, while payload size and concurrent request counts should be limited to stay within CPU time constraints.

## Run 1
27.09.2026 21:15

### Testing with input size: large (770 kB)
=== Sequential (n=100) ===
- min:    2048.08 ms
- max:    2327.07 ms
- mean:   2102.17 ms
- median: 2072.00 ms

=== Concurrent (n=100) ===
- min:    2467.21 ms
- max:    3870.99 ms
- mean:   3264.82 ms
- median: 3387.29 ms


## Run 2
28.09.2026 16:30

### Testing with input size: large (770 kB)
=== Sequential (n=100) ===
- min:    2051.25 ms
- max:    2374.96 ms
- mean:   2118.12 ms
- median: 2099.17 ms

=== Concurrent (n=100) ===
- min:    3080.67 ms
- max:    5235.27 ms
- mean:   3877.20 ms
- median: 3611.65 ms


## Run 3
29.09.2026 08:30

### Testing with input size: large (770 kB)
=== Sequential (n=100) ===
- min:    2047.81 ms
- max:    2930.27 ms
- mean:   2160.80 ms
- median: 2149.16 ms

=== Concurrent (n=100) ===
- min:    2600.34 ms
- max:    9578.01 ms
- mean:   7788.27 ms
- median: 8342.38 ms


## Diagrams
#### Mean runtime

The green bar represents sequential execution; the blue represents concurrent execution.

```mermaid
    xychart-beta
    title "Mean runtime by run"
    x-axis ["Run 1", "Run 2", "Run 3"]
    y-axis "Runtime (ms)" 1800 --> 8000
    line "Con" [3264.82, 3877.20, 7788.27]
    line "Seq" [2102.17, 2118.12, 2160.80]
```

#### Runtime range
Green min and blue max time in sequential execution
```mermaid
    xychart-beta
    title "Runtime range by run"
    x-axis ["Run 1", "Run 2", "Run 3"]
    y-axis "Runtime (ms)" 1800 --> 3100
    bar [2327.07, 2374.96, 2930.27]
    bar [2048.08, 2051.25, 2047.81]
```

Green min and blue max time in concurrent execution
```mermaid
    xychart-beta
    title "Runtime range by run"
    x-axis ["Run 1", "Run 2", "Run 3"]
    y-axis "Runtime (ms)" 1800 --> 10000
    bar [3870.99, 5235.27, 9578.01]
    bar [2467.21, 3080.67, 2600.34]

```

#### Median runtime
Blue median time in sequential execution; green median time in concurrent execution.
```mermaid
    xychart-beta
	title "Median runtime by run"
	x-axis ["Run 1", "Run 2", "Run 3"]
	y-axis "Runtime (ms)" 1800 --> 8500
	line [2072.00, 2099.17, 2149.16]
	line [3387.29, 3611.65, 8342.38]
```

---
Author:

- Elias Marti (martiel3)
