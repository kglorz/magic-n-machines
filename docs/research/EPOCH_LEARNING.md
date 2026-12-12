# Cross-Epoch learning

Run `node --import tsx tools/benchmarks/epochLearning.ts 3 > epoch-learning.json` after building the browser framework. The [testing guide](../development/TESTING_GUIDE.md) includes the campaign test and build command.

## Method

Three paired runs use Normal difficulty and six Epochs of three Years. Each pair uses the same training fixtures, deployment constraints, seeds and search caps. Both arms observe the current Epoch, optimize, and pay for a review. The reset arm discards both memories and observations at each boundary. The retention arm transfers observations, the active strategic policy, pending candidates and shared tactical memory. This controlled sequence advances independently of victory so both arms encounter the same changes. The separate [campaign test](../../src/game/campaign/epochLearning.test.ts) exercises the actual victory gate, retry, delayed review, save slots, reloading, reuse and reassessment through Epoch 3.

Each Year allows 64 GA and 128 PSO battle simulations. Each strategic review allows 640, including archive trials. Complete panels, cache reuse, new candidates, the size of the history and validation needs affect actual work. The 54 searches per arm used 3,346 GA battles each, 5,330 reset and 5,780 retention PSO battles, and 7,416 reset and 9,216 retention review battles. These are equal caps. The experiment does not control elapsed time or force equal spending.

GA selects a Machine deployment with fixed tactics. PSO independently optimizes a shared profile on common fixture armies. Each Year scores four held-out deployments of the current archetype and four of a separate area-damage archetype. GA scores Machine victories. PSO scores victories from each candidate-controlled side against fixed tactics on the same armies. The area panel is absent from the training sequence, though synthetic opponents and validation may contain that archetype. Holdout results never enter either memory.

## Wins on matched opponents

| Epoch | Player strategy | GA reset / retained (36 each) | PSO reset / retained (72 each) |
| --- | --- | ---: | ---: |
| 1 | Infiltration | 15 / 15 | 42 / 42 |
| 2 | Repeated infiltration | 19 / 19 | 33 / 39 |
| 3 | Switch to ranged | 18 / 18 | 37 / 37 |
| 4 | Repeated ranged | 24 / 24 | 35 / 37 |
| 5 | Unconventional | 32 / 32 | 37 / 38 |
| 6 | Returning infiltration | 27 / 27 | 35 / 36 |
| Total | Matched | 135 / 135 | 219 / 229 |
| Total | Held-out area | 131 / 131 | 217 / 219 |

The first accepted general tactical profiles arrived in Years 1, 3 and 3 of Epoch 1. All 15 later openings in the retention arm started with validated general tactics. The swarm evaluated a contextual alternative eight times with retention and once with reset. Four of the retained uses occurred on the return to infiltration.

The matched tactical advantage was 10/432 trials (+2.3 percentage points). The area panel gained 2/432 (+0.5 points). After the ranged switch, both arms won 37/72, followed by a two-win advantage on repetition. On returning to infiltration, the retained arm rose from 12/24 wins in Year 1 to 14/24 in Year 3, against 12/24 and 11/24 after reset. It still fell short of the original 42/72. Year-specific budgets and opponents change, so these comparisons cannot isolate a recovery rate. Three paired runs with repeated holdouts give limited evidence for generalization.

## Strategic adoption

Only one of 18 retention reviews promoted a strategic policy, at the end of Epoch 6 in the first run. Until then the live GA had no promoted archive. Individual formations passing archive validation remained candidates. This explains the identical GA results in the sequence.

The benchmark immediately tests each accepted policy on a separate panel with no current-Epoch evidence. This compares the combined player model and archive against a fresh policy on four archetypes, three Years and four holdouts per case. Both sides have the same 64-battle cap. The promoted policy evaluated two historical starts in each of 12 searches and deployed one exact elite and two adapted patterns. It won 31/48 against 32/48 for fresh search. It gained two wins on unconventional armies, lost two on infiltration and one on ranged, and tied on area. That single promotion demonstrates retrieval and mixed transfer. It does not establish a strategic win-rate improvement. The production promotion thresholds were left intact.

The [GA efficacy experiment](GA_EFFICACY.md) separately compares search implementations and fixed and random army generation. Its results cannot be attributed to historical retention.
