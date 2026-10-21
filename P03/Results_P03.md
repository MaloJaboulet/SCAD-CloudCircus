# P03 - Flow of Functions

### Function Overview
- F0: removes HTML tags and checks if the input is not empty or longer than 10000 characters
- F1: converts input to lowercase
- F2: converts input to uppercase
- F3: replaces letters with numbers (e.g Hello -> H3ll0)
- F4: flips the input upside down (hello -> ollǝɥ)
- F5: orders the input words alphabetically

### Methodology
All measurements were run with same payload:
`"Far far away, behind the word mountains, far from the countries Vokalia and Consonantia, there live the blind texts. Separated they live in Bookmarksgrove right at the coast of the Semantics, a large language ocean. A small river named Duden flows by their place and supplies it with the necessary regelialia. It is a paradisematic country, in which roasted parts of sentences fly into your mouth. Even the all-powerful Pointing has no control about the blind texts it is an almost unorthographic life."`

The function order was: f0->f1->f2->f3->f4->f5

All times are measured in miliseconds. The measurements were taken 10 minutes apart to allow coldstarts to happen.

To run the test, enter the directory `workflow-engine/src` and start the test client using `node testClient.js`
#### Function runtimes using no prewarming
|       | Run 1 | Run 2 | Run 3 |
| ----- | ----- | ----- | ----- |
| **f0**    | 69    | 44    | 68    |
| **f1**    | 42    | 32    | 23    |
| **f2**    | 39    | 36    | 25    |
| **f3**    | 75    | 41    | 53    |
| **f4**    | 68    | 37    | 22    |
| **f5**    | 55    | 33    | 43    |
| **Total** | 348   | 223   | 234   |

#### Function runtimes using horizon-based prewarming
|       | Run 1 | Run 2 | Run 3 |
| ----- | ----- | ----- | ----- |
| **f0**    | 38    | 88    | 62    |
| **f1**    | 5     | 12    | 10    |
| **f2**    | 5     | 10    | 6     |
| **f3**    | 6     | 12    | 8     |
| **f4**    | 6     | 8     | 6     |
| **f5**    | 9     | 12    | 7     |
| **Total** | 69    | 142   | 99    |

#### Function runtimes when prewarming all
|       | Run 1 | Run 2 | Run 3 |
| ----- | ----- | ----- | ----- |
| **f0**    | 6     | 7     | 6     |
| **f1**    | 6     | 9     | 8     |
| **f2**    | 7     | 6     | 7     |
| **f3**    | 6     | 6     | 8     |
| **f4**    | 6     | 7     | 9     |
| **f5**    | 8     | 7     | 8     |
| **Total** | 39    | 42    | 46    |

### Comparison
From the data it is clearly visible that prewarming drastically reduced the latency of the function calls, 
compared to no prewarming. The difference between horizon based prewarming and prewarming all was mainly due
to the fact, that the first function was not prewarmed in horizon based prewarming. After the initial function
completed the latency was similar between the two methods.

### Is prewarming more helpful with longer sequences?
Prewarming makes sense when the function runtime is very short. If the sequence consists of many short functions then
horizon-based prewarming makes sense. Prewarming all functions beforehand could result in functions sitting idle and shutting
down again before processing data. If the functions run for a longer time, the cold start effect becomes a small fraction of the
total execution time, making prewarming less helpful. 

### Did our workflow manager function time out?
Yes, when we tried to execute more than 50 functions we hit the maximum limit of subrequests that Cloudflare free tier allows.
Therefore the limit is either 50 functions without prewarming or 25 functions with either form of prewarming.

### Function Link
- Workflow Engine: `https://scad-p03-workflow-engine.widmele2.workers.dev/`
- F0: `https://scad-03-f0.martiel3.workers.dev/`
- F1: `https://scad-03-f1.martiel3.workers.dev/`
- F2: `https://scad-03-f2.martiel3.workers.dev/`
- F3: `https://scad-p03-f3.jaboumal.workers.dev/`
- F4: `https://scad-p03-f4.jaboumal.workers.dev/`
- F5: `https://scad-p03-f5.jaboumal.workers.dev/`

### AI Declaration
| AI tool             | Purpose        | Application Area                                     |
|---------------------|----------------|------------------------------------------------------|
| Claude (Sonnet 5.5) | Code Structure | Structure the code and debug errors.                 |
| Copilot             | "              | "                                                    |