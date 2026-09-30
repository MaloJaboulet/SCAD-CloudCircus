# P01

## Function Size Limit: E3

The function size was increased incrementally from 10,000 to 1,000,000 lines.
Functions with 10,000 and 100,000 lines were accepted, while the 1,000,000-line
function was rejected after deployment because it exceeded the Cloudflare
Workers size limit. The deployed function was expanded to approximately
2.5 million lines. Based on this test, functions of approximately 800,000
lines can be uploaded, subject to the 64 MB limit.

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
Red line median E0 concurrent, yellow line median E4 concurrent, blue line median E0 sequential, green line median E4 sequential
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
