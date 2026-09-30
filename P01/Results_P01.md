# P01

## Experiment Reports

- [E0 report](E0/Result_E0.md)
- [E1 report](E1/Result_E1.md)
- [E3 report](E3/Result_E3.md)
- [E4 report](E4/Result_E4.md)
- [E7 report](E7/Result_E7.md)

## Runtime Comparison: E0 to E1

This comparison shows the runtime change from the E0 prime-counting worker to
E1, which processes a 770 kB JSON request body. Each run contains 100
sequential and 100 concurrent invocations. Because E1 changes both the
workload and the request size, the results indicate the effect of processing a
large payload rather than the cost of a code-only change.

### Mean runtime

Red line mean E0 concurrent, yellow line mean E1 concurrent, blue line mean E0 sequential, green line mean E1 sequential

```mermaid
xychart-beta
	title "Mean runtime: E0 vs E1"
	x-axis ["Run 1", "Run 2", "Run 3"]
	y-axis "Runtime (ms)" 1800 --> 8000
	line "E0 sequential" [2035.36, 2036.68, 2046.02]
	line "E1 sequential" [2102.17, 2118.12, 2160.80]
	line "E0 concurrent" [2367.52, 2180.77, 2293.07]
	line "E1 concurrent" [3264.82, 3877.20, 7788.27]
```

### Median runtime

Red line median E0 concurrent, yellow line median E1 concurrent, blue line median E0 sequential, green line median E1
sequential

```mermaid
xychart-beta
	title "Median runtime: E0 vs E1"
	x-axis ["Run 1", "Run 2", "Run 3"]
	y-axis "Runtime (ms)" 1800 --> 8500
	line "E0 sequential" [2025.30, 2027.56, 2021.70]
	line "E1 sequential" [2072.00, 2099.17, 2149.16]
	line "E0 concurrent" [2359.31, 2154.58, 2283.07]
	line "E1 concurrent" [3387.29, 3611.65, 8342.38]
```

### Summary

| Mode       | E0 average mean | E1 average mean |                 Change |
|------------|----------------:|----------------:|-----------------------:|
| Sequential |      2039.35 ms |      2127.03 ms |     +87.68 ms (+4.30%) |
| Concurrent |      2280.45 ms |      4976.76 ms | +2696.31 ms (+118.23%) |

| Mode       | E0 average median | E1 average median |                 Change |
|------------|------------------:|------------------:|-----------------------:|
| Sequential |        2024.85 ms |        2106.78 ms |     +81.92 ms (+4.05%) |
| Concurrent |        2265.65 ms |        5113.77 ms | +2848.12 ms (+125.71%) |

Sequential execution is only slightly slower in E1, with an average mean
increase of 4.30%. Concurrent execution is substantially slower and becomes
increasingly unstable across the E1 runs, reaching an average mean increase of
118.23% and an average median increase of 125.71%. This is consistent with the
additional 770 kB payload and the resulting request queuing and throttling
under concurrent load.

---
Author:

- Elias Marti (martiel3)

Peer reviewers:

- Leo Widmer (widmele2)
- Malo Jaboulet (jaboumal)

## Function Size Limit: E3

The function size was increased incrementally from 10,000 to 1,000,000 lines.
Functions with 10,000 and 100,000 lines were accepted, while the 1,000,000-line
function was rejected after deployment because it exceeded the Cloudflare
Workers size limit. The deployed function was expanded to approximately
2.5 million lines. Based on this test, functions of approximately 800,000
lines can be uploaded, subject to the 64 MB limit.

---
Author:

- Malo Jaboulet (jaboumal)

Peer reviewers:

- Leo Widmer (widmele2)
- Elias Marti (martiel3)

## Runtime Comparison: E0 to E4

This comparison shows how the runtime changed after the E4 implementation
added `moment-timezone` and `expressJS` to the E0 prime-counting worker.
Each run contains 100 sequential and 100 concurrent invocations.

### Mean runtime

Red line mean E0 concurrent, yellow line mean E4 concurrent, blue line mean E0 sequential, green line mean E4 sequential

```mermaid
xychart-beta
	title "Mean runtime: E0 vs E4"
	x-axis ["Run 1", "Run 2", "Run 3"]
	y-axis "Runtime (ms)" 1800 --> 2600
	line "E0 sequential" [2035.36, 2036.68, 2046.02]
	line "E4 sequential" [2043.26, 2035.73, 2045.28]
	line "E0 concurrent" [2367.52, 2180.77, 2293.07]
	line "E4 concurrent" [2296.73, 2198.33, 2370.14]
```

### Median runtime

Red line median E0 concurrent, yellow line median E4 concurrent, blue line median E0 sequential, green line median E4
sequential

```mermaid
xychart-beta
	title "Median runtime: E0 vs E4"
	x-axis ["Run 1", "Run 2", "Run 3"]
	y-axis "Runtime (ms)" 1800 --> 2500
	line "E0 sequential" [2025.30, 2027.56, 2021.70]
	line "E4 sequential" [2027.29, 2024.30, 2027.09]
	line "E0 concurrent" [2359.31, 2154.58, 2283.07]
	line "E4 concurrent" [2308.75, 2167.69, 2376.11]
```

### Summary

| Mode       | E0 average mean | E4 average mean |            Change |
|------------|----------------:|----------------:|------------------:|
| Sequential |      2039.35 ms |      2041.42 ms | +2.07 ms (+0.10%) |
| Concurrent |      2280.45 ms |      2288.40 ms | +7.95 ms (+0.35%) |

The sequential runtime remains effectively unchanged. Concurrent execution is
also broadly comparable, with small differences attributable to request timing
and Cloudflare server load rather than the added libraries.

---
Author:

- Malo Jaboulet (jaboumal)
- Leo Widmer (widmele2)
- Elias Marti (martiel3)

## Runtime Comparison: E0 to E7

This comparison shows the runtime change from the E0 prime-counting worker to
E7, which additionally fetches a product list from an external webshop API.
Each run contains 100 sequential and 100 concurrent invocations. The results
therefore include the additional API request and its network latency.

### Mean runtime

Red line mean E0 concurrent, yellow line mean E7 concurrent, blue line mean E0 sequential, green line mean E7 sequential

```mermaid
xychart-beta
	title "Mean runtime: E0 vs E7"
	x-axis ["Run 1", "Run 2", "Run 3"]
	y-axis "Runtime (ms)" 1800 --> 3000
	line "E0 sequential" [2035.36, 2036.68, 2046.02]
	line "E7 sequential" [2073.18, 2046.67, 2089.14]
	line "E0 concurrent" [2367.52, 2180.77, 2293.07]
	line "E7 concurrent" [2490.69, 2377.24, 2763.68]
```

### Median runtime

Red line median E0 concurrent, yellow line median E7 concurrent, blue line median E0 sequential, green line median E7
sequential

```mermaid
xychart-beta
	title "Median runtime: E0 vs E7"
	x-axis ["Run 1", "Run 2", "Run 3"]
	y-axis "Runtime (ms)" 1800 --> 3000
	line "E0 sequential" [2025.30, 2027.56, 2021.70]
	line "E7 sequential" [2053.91, 2031.56, 2067.23]
	line "E0 concurrent" [2359.31, 2154.58, 2283.07]
	line "E7 concurrent" [2509.15, 2389.99, 2767.80]
```

### Summary

| Mode       | E0 average mean | E7 average mean |               Change |
|------------|----------------:|----------------:|---------------------:|
| Sequential |      2039.35 ms |      2069.66 ms |   +30.31 ms (+1.49%) |
| Concurrent |      2280.45 ms |      2543.87 ms | +263.42 ms (+11.55%) |

| Mode       | E0 average median | E7 average median |               Change |
|------------|------------------:|------------------:|---------------------:|
| Sequential |        2024.85 ms |        2050.90 ms |   +26.05 ms (+1.29%) |
| Concurrent |        2265.65 ms |        2555.65 ms | +290.00 ms (+12.80%) |

The external API call adds a small overhead during sequential execution, with
the average mean increasing by 1.49% and the average median by 1.29%.
Concurrent execution shows a larger increase of 11.55% for the average mean
and 12.80% for the average median. The additional variation is consistent
with external API response time, Cloudflare server load, and network latency.

---
Author:

- Leo Widmer (widmele2)

Peer reviewers:

- Malo Jaboulet (jaboumal)
- Elias Marti (martiel3)

---
## Cloudflare Free-tier limits
[Cloudflare Workers limits documentation](https://developers.cloudflare.com/workers/platform/limits/)

### Workers

| Resource                          |                    Free limit |
|-----------------------------------|------------------------------:|
| Worker requests                   |               100,000 per day |
| CPU time                          |          10 ms per invocation |
| Memory                            |            128 MB per isolate |
| Subrequests                       |             50 per invocation |
| Simultaneous outgoing connections |                 6 per request |
| Worker size                       |                        64 MiB |
| Request body                      |                        100 MB |
| Environment variables             | 64 per Worker, 5 KB per value |
| Workers per account               |                           100 |
| Cron triggers                     |                 5 per account |
