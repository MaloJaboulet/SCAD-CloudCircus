# Lab 01 - E7 Results
After running the prime number calculation the function fetches a free webshop [API]("https://api.predic8.de/shop/v2/products") and lists the amount of products.
The website call adds ~30ms of extra runtime compared to the median sequential runtime of E0. The first call of the function was the slowest due to the cold start.
The concurrent run results show that the provisioning of extra instances increased the median function runtime by ~500ms compared to the sequential median. The same behaviour 
was observed with E0, but a bit stronger for this function. The reason is likely linked to the load of the cloudflare servers at the time of the test, the response time of the API and varying network latency.
## 1. Run
22.09.2026 14:26

=== Sequential (n=100) ===
min:    2045.38 ms
max:    2357.59 ms
mean:   2073.18 ms
median: 2053.91 ms


=== Concurrent (n=100) ===
min:    2060.86 ms
max:    2687.41 ms
mean:   2490.69 ms
median: 2509.15 ms

## 2. Run
22.09.2026 22:43

=== Sequential (n=100) ===
min:    2027.24 ms
max:    2303.44 ms
mean:   2046.67 ms
median: 2031.56 ms

=== Concurrent (n=100) ===
min:    2031.13 ms
max:    2518.49 ms
mean:   2377.24 ms
median: 2389.99 ms

## 3. Run
29.09.2026 18:00

=== Sequential (n=100) ===
min:    2047.57 ms
max:    2450.25 ms
mean:   2089.14 ms
median: 2067.23 ms

=== Concurrent (n=100) ===
min:    2069.05 ms
max:    3117.67 ms
mean:   2763.68 ms
median: 2767.80 ms

### Diagrams
#### Mean runtime

The green bar represents sequential execution; the blue represents concurrent execution.

```mermaid
xychart-beta
    title "Mean runtime by run"
    x-axis ["Run 1", "Run 2", "Run 3"]
    y-axis "Runtime (ms)" 1800 --> 2800
	line "Con" [2490.69, 2377.24, 2763.68]
	line "Seq" [2073.18, 2046.67, 2089.14]
```

#### Runtime range
Green min and blue max time in sequential execution
```mermaid
xychart-beta
    title "Runtime range by run"
    x-axis ["Run 1", "Run 2", "Run 3"]
    y-axis "Runtime (ms)" 1800 --> 2800
	bar [2357.59, 2303.44, 2450.25]
    bar [2045.38, 2027.24, 2047.57]
```

Green min and blue max time in concurrent execution
```mermaid
xychart-beta
    title "Runtime range by run"
    x-axis ["Run 1", "Run 2", "Run 3"]
    y-axis "Runtime (ms)" 1800 --> 3200
	bar [2687.41, 2518.49, 3117.67]
	bar [2060.86, 2031.13, 2069.05]
```

#### Median runtime
Blue median time in sequential execution; green median time in concurrent execution.
```mermaid
xychart-beta
    title "Median runtime by run"
    x-axis ["Run 1", "Run 2", "Run 3"]
    y-axis "Runtime (ms)" 1800 --> 2800
    line "Seq" [2053.91, 2031.56, 2067.23]
    line "Con" [2509.15, 2389.99, 2767.80]
```
