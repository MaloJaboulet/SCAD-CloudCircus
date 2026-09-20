# Lab 01 - EO Results
The code runs for a small time with the CPU in Cloudflare. The rest of the time it does a wait. The CPU can only be active with a max of 10ms before the error 1102 stops the worker.

## 1. Run
20.09.2026 14:20

Running sequential invocations...

=== Sequential (n=100) ===
- min:    2514.97 ms
- max:    2633.50 ms
- mean:   2520.88 ms
- median: 2518.87 ms

Running concurrent invocations...

=== Concurrent (n=100) ===
- min:    2606.92 ms
- max:    3307.37 ms
- mean:   2882.76 ms
- median: 2861.76 ms
