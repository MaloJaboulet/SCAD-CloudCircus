# Lab 01 - EO Results
The function counts the number of primes between 1 and the specified number. In our test we found out that 300'000 was the maximum number that can be processed without issues. We tried lager number, but the function got flacky, sometimes working, sometimes failing.
The code runs for a small time with the CPU in Cloudflare. The rest of the time it does a wait. The CPU can only be active for a max of 10ms before the error 1102 stops the worker.

## 1. Run
20.09.2026 14:20

Running sequential invocations...

=== Sequential (n=100) ===
- min:    2027.29 ms
- max:    2175.24 ms
- mean:   2040.51 ms
- median: 2031.31 ms

Running concurrent invocations...

=== Concurrent (n=100) ===
- min:    2088.97 ms
- max:    9643.44 ms
- mean:   4865.81 ms
- median: 4528.84 ms

## 2. Run
21.09.2026 19:30

=== Sequential (n=100) ===
- min:    2018.36 ms
- max:    2200.16 ms
- mean:   2036.68 ms
- median: 2027.56 ms

Running concurrent invocations...

=== Concurrent (n=100) ===
- min:    2107.30 ms
- max:    2533.61 ms
- mean:   2180.77 ms
- median: 2154.58 ms

## 3. Run
28.09.2026 10:00

=== Sequential (n=100) ===
- min:    2015.96 ms
- max:    3629.87 ms
- mean:   2046.02 ms
- median: 2021.70 ms

Running concurrent invocations...

=== Concurrent (n=100) ===
- min:    2096.10 ms
- max:    2528.26 ms
- mean:   2293.07 ms
- median: 2283.07 ms
---
Author:
- Malo Jaboulet (jaboumal)
- Elias Marti (martiel3)
- Leo Widmer (widmele2)
