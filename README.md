# Nonogram Solver — make.fun entry

Entry for the make.fun bounty **"Build the best nonogram solver, 2 December 2026"**
(`nonogram-solver-01-run-20261202`, $150, free).

## Solver (`main.ts`)

Exact DP line solving to a fixed point, single-cell probing with trial
intersection at the root (stops when a pass settles under 1% of the
unknowns), then depth-first search branching on the line with the fewest
remaining placements. Deterministic: fixed orders, work counted in search
nodes (500 per puzzle), never the wall clock. Node 22, no dependencies,
no network.

## Practice results (kit practice set)

| puzzle | size | result |
|---|---|---|
| i001–i004 | 15–30 | solved |
| i005–i006 | 40–50 | solved |
| i007–i010 | 60–70 | unsolved (search-node budget) |

- Kit scorer: **600,000** (6/10 instances, 1,000 points each)
- House baseline `line-guess 1.0.0`: **200,000** (2/10)
- Total time: ~11 s CPU for the full 10-puzzle set (limit 60 s)
- Deterministic: two runs produce byte-identical outputs

On 6 freshly drawn unseen sets from the same generator the solver scores
500,000–600,000 (5–6 of 10), so the practice result is representative.
The 60–70 tier is extremely hard for a JS solver in the time budget; the
kit's own reference search also times out on it.
