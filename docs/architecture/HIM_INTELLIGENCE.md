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
- PSO searches three preferences for Knights and four for each other deployed class. Paired current-match seeds choose battle weights. A separate fixed cross-matchup suite evaluates promising tactical challengers. A successful profile becomes eligible for the next Epoch policy review, and a campaign save keeps up to four activated tactical revisions.
- A background worker starts policy review after the final Year of a won Epoch. The Chronicle can be opened and progression can continue during review. A completed review can activate at the boundary or during Year 1 preparation before the battle pipeline starts. After deployment starts, validated candidates remain available for the next review. Only advancing commits the source records. Retries discard provisional records and their tactical candidates.
- Live optimizer deadlines retain their previous difficulty limits. The tactical generalization pass has an additional 850 ms budget. Epoch review uses a 20-second worker budget, with up to four seconds for archive trials. The whole-policy comparison runs GA, PSO and the simulator under a compact, versioned search configuration so it can finish in the background.
- Both challengers and incumbents face the same promotion fixtures, seeds and reviewed difficulty. Promotion requires at least a 0.02 absolute gain on the normalized 0–1 fitness scale, no overall win-rate decline, and limits on sampled category, worst-category and survivability regression. Incomplete trials retain the incumbent. The invariant applies to these paired trials under the benchmark's search limits.

## Search and adaptation in rules version 11

- The opening GA screen compares legal candidates on the same opponent and seed subset. A cutoff returns a scored candidate from the deepest available comparison. The population includes mono-class and two-class variants and tries both wide and concentrated tier spending.
- Live opponent modeling uses completed Years in the current Epoch and observed battles from previous Epochs. The held-out policy review still evaluates campaign promotion separately. Player class shares, tier investment, synergy rank, and formation geometry inform complete legal trials at the upcoming Year's budget. Predictability is smoothed across recent strategy changes and blends the weight targets for recent, difficult, diverse and synthetic opponents.
- PSO keeps the best training particle for holdout evaluation. If time runs short, it can use a completed smaller paired holdout against the incumbent. A battle profile needs measured improvement before replacing the incumbent. Campaign promotion still uses cross-matchup validation.
- The collapsed Battle Report technical panel identifies evaluated populations, selected GA stage, cutoff status, and PSO iterations and gains. Research runs can compare the individual opponent model, GA, PSO and gameplay changes through `npm run benchmark:balance`.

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

## Rules 11 balance results

The historical numbers below use rules 11. The current release adds after-hit Assassin reveal, Mage starting Mana, Knight guarding and a targeted Tier III bubble. [Rules 12 comparison](BALANCE_RULES_12.md)

The combat comparison used 100 battles per pairing, 6,600 per profile, across five Years, paired battlefield sides, varied deployments and equal legal budgets. Rates below average the ten other lineups with equal weight and award half a point for exact ties. One thousand additional equivalent-faction trials yielded 50.0% per faction under each ruleset. Flipping faction control preserved the raw winner, duration and side metrics on all 250 paired trials per profile.

| Lineup | Original | Overhaul | Change |
| --- | ---: | ---: | ---: |
| All Knight | 33.9% | 24.6% | −9.3 pp |
| All Barbarian | 64.4% | 43.0% | −21.4 pp |
| All Assassin | 83.6% | 79.4% | −4.2 pp |
| All Archer | 42.6% | 61.9% | +19.3 pp |
| All Mage | 5.3% | 11.8% | +6.5 pp |
| Balanced | 54.4% | 66.3% | +11.9 pp |
| Barbarian–Knight bruisers | 42.9% | 33.9% | −9.0 pp |
| Screened ranged | 64.9% | 73.5% | +8.6 pp |
| Knight–Mage | 42.4% | 50.5% | +8.1 pp |
| Assassin–Barbarian | 80.5% | 67.8% | −12.7 pp |
| Frontline-heavy | 35.2% | 37.2% | +2.0 pp |
| Median combat duration | 15.85 s | 16.68 s | +0.83 s |
| Sudden Death | 24.5% | 22.3% | −2.2 pp |

Year 1 Barbarian win rate went from 84.0% to 51.7%. Across the full matrix, screened ranged beat all Barbarians in 100/100 trials, while Barbarians won 78/100 against all Assassins. Assassins still won 87.0% across the Year 1 pool and beat screened ranged 97/100 over all Years. Knight–Mage improved as a mixed composition. Mono-Knight and mono-Mage remain narrow strategies.

### Gameplay ablations

Each row uses the same 20 battles per pairing from the larger comparison. Values average all ten opponents for the indicated mono-class lineup. The completed exports also include the larger 100-per-pair synergy and Archer trials.

| Changes enabled | Knight | Barbarian | Assassin | Archer | Mage | Median duration | Sudden Death |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 38.0% | 66.0% | 83.5% | 46.0% | 3.0% | 16.35 s | 24.3% |
| Synergy | 35.8% | 68.0% | 84.0% | 43.0% | 5.5% | 16.15 s | 24.4% |
| Barbarian | 40.3% | 52.5% | 89.0% | 53.5% | 6.0% | 16.55 s | 25.3% |
| Assassin | 39.0% | 69.0% | 78.0% | 48.0% | 3.0% | 16.90 s | 24.3% |
| Knight | 38.3% | 62.7% | 84.0% | 47.0% | 2.3% | 16.00 s | 23.6% |
| Archer | 35.0% | 59.5% | 84.0% | 61.5% | 3.5% | 15.43 s | 22.9% |
| Mage | 35.0% | 63.0% | 83.5% | 45.5% | 10.5% | 16.38 s | 23.9% |
| All proposed stats and synergies | 30.8% | 47.8% | 79.0% | 66.0% | 7.5% | 16.73 s | 23.3% |
| Tactics | 36.0% | 63.0% | 83.0% | 47.0% | 6.5% | 16.20 s | 22.7% |
| Complete | 27.8% | 42.3% | 77.5% | 68.0% | 10.0% | 16.60 s | 22.0% |

### Optimizer comparisons

The paired compact search used 12 repeated three-Year openings against four player lineups, for 36 trial outcomes per method and profile. Static and optimized trials used the same combat seeds and budget schedule. The last column counts player sweeps against GA + PSO.

| Profile | Static machine | GA machine | GA + PSO machine | GA + PSO vs GA duel | Player sweeps |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original | 29.2% | 33.3% | 36.1% | 45.8% | 3/12 |
| Opponent model only | 29.2% | 58.3% | 55.6% | 52.8% | 1/12 |
| GA execution only | 29.2% | 38.9% | 38.9% | 52.8% | 2/12 |
| PSO execution only | 29.2% | 33.3% | 36.1% | 45.8% | 3/12 |
| Complete | 41.7% | 55.6% | 55.6% | 54.2% | 3/12 |

GA averaged 14 search battles per compact request in both the original and complete profile. The complete profile selected changed PSO weights with positive paired fitness in 4/36 Machine requests, and its aggregate win count matched GA alone. GA + PSO went from 2/9 to 4/9 against repeated Assassins and from 2/9 to 8/9 against repeated Barbarians. Each profile gave up one Assassin sweep. Barbarian sweeps went from one to zero, and screened ranged sweeps went from one to two. These are small, repeated-strategy samples, and matchup changes should be checked on more openings.

A four-opening timed run with campaign-sized searches gave H.I.M. 4/12 wins on the original profile and 9/12 on the complete profile. Both profiles hit the GA and PSO limits in 12/12 requests each. GA returned an unevaluated fallback in 10/12 original requests and zero complete requests, with eight scored refinements and four finalists in the overhaul. Mean GA simulations rose from 55.1 to 89.4. Mean PSO simulations rose from 28.8 to 51.4. Those timing results depend on machine load. The raw exports record phase, cutoffs, search simulations and elapsed time.

### Follow-up priorities

1. Test Assassin opening pressure against protection. The isolated synergy change barely moved Assassin performance and the complete profile still lets it win most Year 1 fields. Start with ways for nearby protectors to occupy approach lanes, then test any opening-Vanish timing change against the established Barbarian matchup.
2. Track Knight protection and Mage first-cast rates in mixed armies. The healthy Knight–Mage result and weak mono results favor testing support contribution and matchups individually.
3. Extend the optimizer comparison against screened ranged and other mixed alternatives. The opponent model helped most in the compact ablation. PSO needs a larger paired-seed sample before attributing a win-rate gain to it.
4. Review the Knight-heavy matchups entering Sudden Death. All-Knight mirrors and all-Knight versus all-Barbarian reached Sudden Death in 100/100 overhaul trials each. The overall rate improved to 22.3%, above the 15% evaluation target, while median duration landed inside the target range.

The [testing guide](../development/TESTING_GUIDE.md#run-the-balance-benchmark) documents how to regenerate the raw JSON and both matchup matrices.
