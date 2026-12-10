# H.I.M. campaign intelligence

## Behavior before the update

- GA searched legal deployments with seeded random, template and synergy starts. It also seeded recent committed Machine victories, treating outcomes under current rules as a proxy for formation quality. It sampled recent, difficult, diverse and synthetic opponents and scored candidates in screening, refinement and finalist passes. The difficulty-specific population, generation and deadline settings were fixed across Epochs.
- PSO searched three existing dimensions per deployed class. Machine PSO used the revealed matchup after formation selection, and optional Humanity PSO followed against the selected Machine battle profile. Both used separate paired matchup-validation seeds. Campaign weights always returned the incumbent and both campaign validation flags were hardcoded false.
- Both optimizers called the shared simulator with reduced recording. They used request-local caches and wall-clock deadlines. The browser worker sent progress and results, and the UI ignored superseded pipeline responses.
- Each Year recorded a result in the current Epoch. Winning an Epoch and advancing committed those records to training history. Year retry removed the current result and recomputed rewards; Epoch retry cleared provisional Years. Replay and Codex used playback or independent simulations. Save migration retained original battlefield and rules information for legacy observations.
- The economy controlled army space and upgrades. Both sides started each Epoch without earned resources. Existing Year rewards granted Valor and the UI named Machine Valor Chips. Three consecutive losses temporarily lowered effective difficulty by one step.
- H.I.M. narrative used battle telemetry, recent formation history, tactical weight changes and simulator counterfactuals through the existing evidence pipeline. GA received previous formations and outcomes, with the current deployment only entering PSO after the Machine army was selected.

## Campaign learning

- The Year log is the historical record. New logs carry deployment budgets, actual tactical weights, active synergies and available team and tactical telemetry. Older formations still contribute to composition modeling when their coordinates can be migrated. Outcome rankings require matching combat rules, and archive trials require an observed legal budget.
- Each policy snapshot pins the archive, tactical profile, recency-weighted player model, historical record IDs, benchmark version and search configuration. GA can warm-start with a legal archived formation or deploy a scaled version of its strategic pattern. GA sees the opposing side's budget and historical evidence before selecting the army. PSO sees the lineup after GA finishes.
- PSO retains its three optimized dimensions per deployed class. Paired current-match seeds choose battle weights. A separate fixed cross-matchup suite evaluates promising tactical challengers. A successful profile becomes eligible for the next Epoch policy review, and a campaign save keeps up to four activated tactical revisions.
- A background worker starts policy review after the final Year of a won Epoch. The Chronicle can be opened and progression can continue during review. A completed review can activate at the boundary or during Year 1 preparation before the battle pipeline starts. After deployment starts, validated candidates remain available for the next review. Only advancing commits the source records. Retries discard provisional records and their tactical candidates.
- Live optimizer deadlines retain their previous difficulty limits. The tactical generalization pass has an additional 850 ms budget. Epoch review uses a 20-second worker budget, with up to four seconds for archive trials. The whole-policy comparison runs GA, PSO and the simulator under a compact, versioned search configuration so it can finish in the background.
- Both challengers and incumbents face the same promotion fixtures, seeds and reviewed difficulty. Promotion requires at least a 0.02 absolute gain on the normalized 0–1 fitness scale, no overall win-rate decline, and limits on sampled category, worst-category and survivability regression. Incomplete trials retain the incumbent. The invariant applies to these paired trials under the benchmark's search limits.

## Developer benchmark

```sh
npm run --silent benchmark:intelligence > intelligence.json
npm run --silent benchmark:intelligence -- --full-holdout > intelligence-full.json
npm run --silent benchmark:intelligence -- --live-search > intelligence-timed.json
```

The command prints a readable table to standard error and machine-readable results to standard output. The default runs reproducible compact evaluation counts for all three configurations and records wall time. The timed option exercises live preparation limits and the live Epoch review deadline. The baseline keeps legacy optimizer behavior under the common experiment budget. Persistent learning adds validated archive and tactical memory while holding search capacity fixed. Full progression adds prediction, portfolio sampling, pattern transfer and capped Epoch search growth.

The promotion and default holdout partitions each cover all ten archetypes and all five Years, with two seeds per scenario. The extended holdout covers every archetype in every Year. Training, tactical validation, archive validation, promotion and holdout each have separate seed streams. The holdout is only read by the developer benchmark. The paired bootstrap samples scenario clusters because the two seeds for the same formation are related. Treat the resulting interval as descriptive when the suite contains just ten independent scenarios.

## Measured five-Epoch experiment

Each cell gives Machine holdout win rate and normalized fitness across 20 trials.

| Epoch | Baseline | Persistent learning | Full progression |
| --- | ---: | ---: | ---: |
| I | 70% / 0.679 | 45% / 0.466 | 55% / 0.538 |
| II | 50% / 0.515 | 45% / 0.466 | 55% / 0.538 |
| III | 45% / 0.459 | 45% / 0.466 | 55% / 0.538 |
| IV | 50% / 0.503 | 45% / 0.466 | 55% / 0.538 |
| V | 50% / 0.495 | 45% / 0.466 | 55% / 0.538 |

Both learning configurations retained revision 0 throughout this fixed-work run. The strongest full-progression proposal raised promotion win rate from 65% to 85% and fitness from 0.620 to 0.791, but the aggressive and synergy archetypes lost one of two wins each and exceeded the category fitness limit. A later tactical challenger passed its own cross-matchup validation and remained pending because its combined policy proposal failed promotion.

By Epoch V, the paired holdout difference between full progression and baseline was +5 percentage points, with a scenario-bootstrap interval of −30 to +40 points. Mean remaining-HP margin was +1.8 points for full progression and −2.3 points for baseline. The sample supports a plateau in this campaign and leaves the generalization difference inconclusive. The host suspended during the benchmark, so wall-clock stage totals are unsuitable for device performance comparisons.
