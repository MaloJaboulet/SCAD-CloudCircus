# Lab 01 - E4 Results

I added the library "moment-timezone" and "expressJS" to the project.
Moment-timezone has a size of ~ 790kb (minified).
ExpressJS has a size of ~ 590kb (minified).
The libraries are added as lines to the function. The libraries added a total of 30'000 lines to the function.
There was no change in the performance of the function. The change in the time is due to the time when the function is
called and the load of the cloudflare server.

## 1. Run

24.09.2026 15:30
=== Sequential (n=100) ===

- min:    2017.36 ms
- max:    2577.59 ms
- mean:   2043.26 ms
- median: 2027.29 ms

Running concurrent invocations...

=== Concurrent (n=100) ===

- min:    2088.27 ms
- max:    2500.54 ms
- mean:   2296.73 ms
- median: 2308.75 ms

## 2. Run

23.09.2026 09:00
=== Sequential (n=100) ===

- min:    2016.04 ms
- max:    2344.61 ms
- mean:   2035.73 ms
- median: 2024.30 ms

Running concurrent invocations...

=== Concurrent (n=100) ===

- min:    2112.88 ms
- max:    2482.80 ms
- mean:   2198.33 ms
- median: 2167.69 ms

## 3. Run

28.09.2026 16:00
=== Sequential (n=100) ===

- min:    2015.59 ms
- max:    2892.56 ms
- mean:   2045.28 ms
- median: 2027.09 ms

Running concurrent invocations...

=== Concurrent (n=100) ===

- min:    2126.72 ms
- max:    2592.03 ms
- mean:   2370.14 ms
- median: 2376.11 ms

### Diagrams
#### Mean runtime

The green bar represents sequential execution; the blue represents concurrent execution.

```mermaid
xychart-beta
    title "Mean runtime by run"
    x-axis ["Run 1", "Run 2", "Run 3"]
    y-axis "Runtime (ms)" 1800 --> 2500
	line "Con" [2296.73, 2198.33, 2370.14]
	line "Seq" [2043.26, 2035.73, 2045.28]
```

#### Runtime range
Green min and blue max time in sequential execution
```mermaid
xychart-beta
    title "Runtime range by run"
    x-axis ["Run 1", "Run 2", "Run 3"]
    y-axis "Runtime (ms)" 1800 --> 3000
	bar [2577.59, 2344.61, 2892.56]
    bar [2017.36, 2016.04, 2015.59]
```

Green min and blue max time in concurrent execution
```mermaid
xychart-beta
    title "Runtime range by run"
    x-axis ["Run 1", "Run 2", "Run 3"]
    y-axis "Runtime (ms)" 1800 --> 3000
	bar [2500.54, 2482.80, 2592.03]
	bar [2088.27, 2112.88, 2126.72]

```

#### Median runtime
Blue median time in sequential execution; green median time in concurrent execution.
```mermaid
xychart-beta
    title "Median runtime by run"
    x-axis ["Run 1", "Run 2", "Run 3"]
    y-axis "Runtime (ms)" 1800 --> 2500
    line [2027.29, 2024.30, 2027.09]
    line [2308.75, 2167.69, 2376.11]
```

---
Author:

- Malo Jaboulet (jaboumal)
- Elias Marti (martiel3)
- Leo Widmer (widmele2)
n
