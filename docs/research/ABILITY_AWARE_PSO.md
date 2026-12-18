# Ability-aware shared tactics

Baseline commit `1431e0a621e65c6ceb4371d5ddcaced1966cd185`. Hub protocol `mnm-2026.12-v3`. This report separates controller quality, search quality and the effects of inherited weights.

**Main finding.** Under fresh seeds the new controller plus PSO won 78 of 88 standalone matches, compared with 70 for the previous PSO and 75 for basic combat. Default weights won 80 and random proposals won 78. The controller improved execution in this panel. The experiment does not establish an incremental benefit of PSO over fixed weights or random proposals. It also does not reproduce the size of the pilot deficit or the pilot's large GA advantage.

## Diagnosis and design

The initial pilot supplied by the requester had match rates of 56.25%, 96.88%, 44.79% and 98.96% respectively for basic, GA, PSO and hybrid. We preserved those results. The new study uses separate seeds and a smaller strategic search. It cannot identify the cause of each historical loss.

* In the first large comparison default advanced weights already lost 35 more battles than basic. Original PSO recovered five. The gap was present before any swarm proposal. Against a basic opponent the old advanced policy postponed Supers while at full Mana. The opportunity to earn further Mana on a basic attack was then lost. The pre-credit coordinated controller cast on 41.6% of counted full-Mana ready ticks against 78.7% for basic. This is a proxy for delay, including ticks with no legal cast.
* The old Archer accepted a preferred direction and used hit count and reflection exposure. Counting repeated rays independently could overvalue a dead target. Freeze counted controllable targets without subtracting overlapping lock time. Shield capacity alone could credit safe allies. Protection could cost a ready hit and duplicate an ally's intervention. These code paths existed. The ablations below distinguish measured effects from plausible explanations.
* The Hub scored candidates against another advanced controller while deploying against basic Humanity. Its particle trace exposed only Knight keys. It ranked by mean fitness alone while campaign search compared wins first. With two training trials a win normally dominates anyway. Aligning the opponent yielded a small gain on the confirmation panel. A post-Shadow Slash refresh also implicitly selected advanced targets on basic sides. The refresh now respects each combatant's controller. Archived Hub inspection selects the earlier behavior.
* No evidence showed an absence of evaluated swarm steps, a need for weaker promotion thresholds or an across-the-board advantage from more dimensions. The fresh fixed-weight and random results warrant further study of transfer from two-sided training to unseen opponents.

### Execution path

Campaign strategic search still selects only the Machine deployment. The optimizer projects **one** profile onto the union of deployed classes. The campaign applies it to both sides through `sharedBattleInputs` by default. A basic side still observes taunt, visibility, movement legality, attack and cast locks, resource rules, passives and intrinsic Super targeting. Only advanced sides use the extra utilities, interception and spacing preferences. No faction flag enters utility. The four Hub configurations keep basic Humanity during evaluation. Candidate trials evaluate both sides against a fixed reference. The Hub uses basic for that reference and normal campaign trials use advanced.

The TypeScript simulator powers the Hub and fallback. The existing C++ framework powers installed WebAssembly. The implementation extends each existing decision path. No extra production simulator, optimizer or asset pipeline was added. Both paths retain the original combat sequence, damage application, caps, timing and random draws for mechanics. A different selected action can change later draws. Forecasts consume no random numbers.

### Decisions, ability inventory and scales

The foundational target path bypasses advanced scoring. A visible taunter constrains the pool. The advanced path filters invisible direct targets, prioritizes legal Knight melee targets and checks path reachability for a distant preferred target. It compares attack, assistance and preparation for taunt, then resolves legal movement, attack and cast opportunities in the existing turn order. Movement may coexist with an attack. No full battle is run to score an action.

* **Common.** Retain pool-relative proximity, missing HP and threat in [0,1] with existing equal-pool defaults, plus current in-range target retention. These relative features can still move when a candidate disappears. Direct expected HP lost is divided by target max HP. The lethal probability integrates ordinary and critical outcomes after defense and shields. Enemy pressure scales Mana by attack interval divided by interval plus the longest remaining basic cooldown or disabling effect. At attack range the added score is `(.24 + .42 f) kill + .08 pressure + .25 direct`. Finishing weight f is execution for Assassin, effective damage for Archer and .5 otherwise. Individual probabilities and fractional opportunities are bounded. Target scores are additive rankings.
* **Knight / E-403.** Threats to fragile allies, zone coverage, engagement distance, reachable attack or taunt, danger and competing responders enter selection. Shield valuation uses missing capacity, actual prospective ally grant and nearby visible, enabled attackers. Committed attackers count fully and other in-range attackers at one quarter. Divide by potential grant and clamp to one. Self need retains an 80% floor. Existing shield, reflective protection, taunt and higher-tier ally targeting still resolve in combat.
* **Barbarian.** Adjacent visible clustering saturates after three additional bodies. Proximity competes with grouping for Cleave. Existing area and damage logic resolves the tier-specific hits. The next passive heal is limited to missing health and divided by maximum health. Remaining Frenzy is measured in attack intervals. Sustain and Frenzy add in-range value, so they cannot reorder two otherwise identical in-range victims.
* **Assassin / RZR.** Missing health, critical chance, Shadow Slash power, tier-three piercing and legal distinct clone landings inform execution. The existing clone reservation algorithm resolves collisions. Vanish remaining after travel and expected kill-stealth reset are capped to one attack interval. Invisibility favors ranged prey. A route longer than remaining stealth loses `(1 - uptime) (.15 + .1 mana) (1 - kill)`, where uptime is interval divided by interval plus travel delay beyond cooldown. This is a hex-distance estimate. Path legality remains authoritative.
* **Archer / Z4P.** Basic damage accounts for armor, critical chance and reflection. Ramp credits the impending stack against the tier cap. For an unforced ready Barrage, compare legal aim directions using actual rays, tier-specific damage and defense bypass. Consume projected shield and HP per ray, stop crediting eliminated bodies, subtract reflection risk and give .04 continuity to the preferred aim. Damage and shield absorbed are divided by victim max HP. Aiming adds weighted kills. The cast score clamps damage scaled by .7 to 1.3 minus .14 times risk. Hidden collateral is excluded from the estimate.
* **Mage / .EXE.** Effective direct and secondary damage, exposure to reflection and spacing compete with Freeze. Subtract existing stun, freeze and attack cooldown overlap from the tier and Dominion duration. Credit up to two prevented attack intervals, discount low Mana, give zero control value to lethal hits, and combine this with damage and area coverage. Native combat follows its existing chain route. TypeScript combat uses the existing directional splash targets. This inherited difference is important for interpreting cross-backend results.
* **Action costs.** The generic Super comparison subtracts the legal basic alternative and up to .10 for basic-lock time beyond one attack interval. Archer and clone planning use their own legal comparisons. In production the advanced threshold at full Mana is `.03 + .15 patience - (1 - patience) basicEnergyGain / maxEnergy`. The bounded wait and mandatory rules still apply. This accounts for the next forgone Mana increment without awarding a fitness bonus for casting.
* **Coordination.** Read announced targets of enabled allies in range within two ticks. Add .16 for a combined finish and subtract .16 for already covered damage when the actor has no guaranteed kill. Sequential occupancy, taunt and cast locks remain in force. A ready intervention costs .13 per step and .42 if it loses the current attack. Ordinary step cost is .085. Duplicate moving assistance costs another .25 without taunt coverage. A nonurgent return to the previous hex before two movement intervals elapse without an attack costs .28. Ranged spacing at full Mana and ready requires lower exposure. A blocked ranged unit can attack locally. These are soft constraints. Reversals are measured, never categorically forbidden.

### Particle inventory and sensitivity

Each current parameter defaults to .5 and is bounded to [0,1]. Most target preferences map to .2 through .8. Patience compares an available Super with a legal basic, spacing competes with exposure and readiness, and assistance competes with engagement and predicted duplication. Two eager protectors for the same ranged ally trigger the existing joint cap at the higher of .6 and the incumbent value. Legacy schema 2 stores 15 coordinates. Current schema 3 before and after has 19, with `4 × deployed classes − 1 if Knight present` in an ordinary search. Unrepresented classes retain their incumbent values.

The following one-coordinate sweeps use 50 training fixtures, the class present on the candidate side, a fixed basic opponent and otherwise default weights. Compare both bounds to the midpoint. A change means at least one per-unit count changed among basics, Supers, voluntary moves, switches and reversals. Flips count fixtures where either endpoint changed the winner. Mean absolute effect uses the fitness difference between endpoints.

| Class and key | Decision and interaction | Fixtures | Changed | Flips | Mean absolute effect |
|---|---|---:|---:|---:|---:|
| `archer.d_kite` | Spacing versus danger and attack range | 32 | 24 | 5 | 0.1946 |
| `archer.p_volley` | Barrage versus basic and wait limit | 32 | 28 | 2 | 0.0866 |
| `archer.w_assistance` | Intervene versus current attack, travel and duplicate coverage | 32 | 18 | 4 | 0.0889 |
| `archer.w_effectiveDamage` | Expected hit, finish and Barrage aim versus reflection | 32 | 24 | 2 | 0.0781 |
| `assassin.p_shadowSlash` | Slash or clones versus basic and wait limit | 24 | 6 | 0 | 0.0049 |
| `assassin.w_assistance` | Intervene versus current attack, travel and duplicate coverage | 24 | 6 | 1 | 0.0538 |
| `assassin.w_backline` | Ranged access versus stealth time and lethal hit | 24 | 15 | 8 | 0.3717 |
| `assassin.w_execute` | Execute and reset versus backline access | 24 | 9 | 3 | 0.1126 |
| `barbarian.p_cleave` | Area hit versus immediate basic | 22 | 21 | 2 | 0.1280 |
| `barbarian.w_assistance` | Intervene versus current attack, travel and duplicate coverage | 22 | 0 | 0 | 0.0000 |
| `barbarian.w_cluster` | Adjacent targets versus pursuit | 22 | 8 | 3 | 0.1774 |
| `barbarian.w_nearest` | Distance versus cluster value | 22 | 5 | 1 | 0.0588 |
| `knight.p_shield` | Shield gain versus a ready hit | 44 | 0 | 0 | 0.0000 |
| `knight.w_allyProtection` | Threatened allies, taunt reach and assistance versus engagement | 44 | 3 | 0 | 0.0020 |
| `knight.w_engagement` | Near targets versus intervention | 44 | 4 | 0 | 0.0017 |
| `mage.d_kite` | Spacing versus danger and attack range | 34 | 26 | 3 | 0.0544 |
| `mage.p_freeze` | Incremental control versus direct and secondary damage | 34 | 30 | 6 | 0.2213 |
| `mage.w_assistance` | Intervene versus current attack, travel and duplicate coverage | 34 | 13 | 3 | 0.0740 |
| `mage.w_splash` | Secondary damage versus proximity and reflection | 34 | 6 | 2 | 0.0400 |

Shield patience and Barbarian assistance produced no count or winner changes here. Sparse outcomes can make conditional correlations misleading. Knight engagement and Mage splash had r = .994 on 28 overlapping cases, but only four Knight fixtures changed counts in the entire panel. The aggregate files list all endpoint correlations with at least ten joint cases and absolute r of .7 or more. No coordinates were merged on that evidence. The reduced arm froze shield patience and assistance where the class had no other ranged ally on either team. It did not improve consistently across development and confirmation. Full search remains the default.

## Search and learning

The existing ring is retained. Production uses two to four particles at normal difficulty and up to five on hard, subject to capacity. There are five rounds including initialization on normal, seven on hard and three in compact mode. The time-bound path reserves roughly 30% of the primary window for validation, with separate maintenance time where configured. The deterministic path counts simulated battles. Cached equivalent trials consume no additional battles. Hub panel searches reserve 32 battles for validation. Wall time still matters to normal gameplay.

```text
project incumbent onto deployed class coordinates
rank distinct compatible alternatives by evidence minus context distance
seed with incumbent, relevant alternative, defaults, local perturbation,
    phased alternative and random fill, skipping duplicate vectors
for each round that fits
    decode each particle over the incumbent, applying competing protection caps
    simulate paired candidate-side trials against fixed references
    update personal best, global best and distinct shortlist by wins then fitness
    count completed advancements only after evaluated post-initialization rounds
    after first update, widen non-Hub training if two full panels still fit
        rescore all personal bests on the same wider panel
    after two stagnant rounds, restart the weakest once if another round fits
        otherwise stop on stagnation
    for each particle choose best personal record among left, self and right
        v = clip(inertia × v + 1.5 r1 (personal − x) + 1.5 r2 (neighbor − x), ±.2)
        x = clip(x + v, 0, 1)
    apply any pending restart around leader with zero velocity
validate top challengers against the unchanged incumbent
apply a passing match profile now
persist only with broader paired evidence, otherwise test local specialization
return profile, memory and diagnostics with termination reason
```

Inertia falls linearly from .86 toward .44. Initial velocities are within ±.14. The restart radius is .5. Experimental proposals include independent uniform draws, local perturbations within ±.2 of the incumbent and an antithetic initialization. The class-block variant rotates the active class per particle after the first advancement and anchors other coordinates to the leader. All proposals still receive complete-profile evaluations. None of these experimental variants replaced the ring.

Fitness remains a win indicator plus .15 times HP-ratio margin, .10 times the maximum surviving unit HP ratio margin and .05 times surviving fraction margin. All margins are signed and clamped to ±1 at the actual endpoint. No bonus rewards attacks, casting, movement, speed, time survived or telemetry.

Campaign validation normally uses the current matchup plus history or synthetic opposition and up to two challengers. A tied win count with a positive fitness delta can trigger additional mirrored comparisons when budget permits. General review uses four contexts. Reject inadequate paired samples, losses in either side's wins, side fitness loss above .16 or contextual loss above .28. Require .01 mean gain for match use and .02 for general promotion, normally eight general samples. Context-only validation can retain a specialist. The Hub uses its own panel with one challenger. No thresholds were relaxed.

Memory stores one general profile and at most four alternatives. Per-army descriptors now include five class fractions, deployment depth, row spread, mobility, health, reach, attack pressure against opposing armor, army size, tier-two and tier-three shares, melee health, unscreened ranged exposure, attack speed per Mana cost, Knight screening, enemy range gap and adjacency density. Weighted distance takes the lower of direct and swapped halves. Prior seven and 24 element descriptors remain readable. Retrieval requires a distinct active profile and distance below 1.1. Evidence combines sample-discounted fitness and win gain with bounded use credit. Retention also considers novelty and relevance. Up to two of the last 24 compatible encounters can inform campaign evaluation. No stat or weight grows with Epoch.

## Benchmark design and checkpoints

All results below use the TypeScript simulator. The independent study uses the same combat and shared optimizer functions as the Hub through a deterministic harness. This is a controlled component study with its own sampling design. Fixed deployments use the Hub's legal fixed army and the win-Valor schedule, three through seven units. Training uses a generated opposing formation with fresh variants for evaluation. Every deployed army is budget-checked. Internal validation can use the engine's own synthetic budgets. The same compact GA with basic controllers, no historical starts, identical seed and 64-battle ceiling supplies each GA pair. Thus PSO cannot change its deployment. The hybrid has a separate tactical budget. This design isolates execution on GA armies but cannot establish the full campaign GA effect.

Each large partition has two root runs, four Epochs, five Years, eleven built-in opponents, 40 searches per optimized arm and 440 evaluation battles per arm. Training switches after Epoch two from tank-heavy to protected backline in run zero and from protected backline to flank-oriented in run one. Only history arms carry validated tactical memory per Year across Epochs. Evaluation uses distinct formation and battle streams generated after search. Repeated strategies can generate identical layouts. All five Years are simulated even after a match is decided. Match and sweep counts stop at three wins or losses. The main table uses all Years for battle statistics. Checkpoint reuse, recurring opponents and shared seeds make individual battles dependent.

### Development

An exploratory 80-battle panel used one root, four Epochs, five Years and four opposing strategies. Basic won 57, original fixed 54, original PSO 59, random 57, local 54 and inherited-only 54. The pilot deficit was not uniform. A first all-range utility scored 48. Restricting the aggressive bonus to targets in range and evaluating Barrage angles recovered 55. Forcing opportunistic attacks during pursuit fell to 50. Limiting the fallback to blocked ranged action restored 55. Coordination held at 55. These rejected drafts are recorded here as development observations only.

After sensitivity testing, coordinated PSO won 58, reduced 55, class-block 57 and antithetic 58. Basic-reference validation scored 57 both with and without memory. The extra exploration did not establish a repeatable gain. The first large panel below exposed low cast utilization. Crediting the Mana lost at the cap lifted fixed weights to 64 on development. The second large partition was reserved for this revision. The first partition was used for development of the final revision.

### First large partition

| Controller or search | Match wins / 88 | Sweeps / 88 | Battle wins / 440 | Fitness | Search battles |
|---|---:|---:|---:|---:|---:|
| Basic | 77 | 49 | 348 | 0.8758 | 0 |
| Original fixed | 63 | 48 | 313 | 0.7835 | 0 |
| Original PSO | 64 | 46 | 318 | 0.7971 | 1914 |
| Ability-aware | 68 | 50 | 339 | 0.8560 | 1852 |
| Plus action costs | 68 | 51 | 337 | 0.8511 | 1902 |
| Plus coordination | 68 | 51 | 337 | 0.8512 | 1914 |
| Coordinated fixed | 68 | 49 | 335 | 0.8463 | 0 |
| Reduced | 71 | 50 | 341 | 0.8593 | 1912 |
| Class block | 67 | 52 | 337 | 0.8515 | 1786 |
| Basic-reference PSO | 70 | 49 | 340 | 0.8583 | 1942 |
| Uniform | 72 | 53 | 340 | 0.8592 | 1980 |
| Local | 68 | 50 | 337 | 0.8512 | 1986 |
| With memory | 71 | 48 | 337 | 0.8502 | 1976 |
| GA only | 44 | 19 | 229 | 0.5326 | 0 |
| Hybrid | 45 | 19 | 235 | 0.5494 | 1846 |

The ability, cost, coordinated, reduced and block arms use the original advanced reference for training. Uniform, local, basic-reference PSO and history use basic. Each evaluation holds Humanity basic. The refinements to cost and coordination did not increase net wins in this partition. The combined pre-credit approach still trailed basic.

### Fresh replication with full-Mana cost

| Controller or search | Match wins / 88 | Sweeps / 88 | Battle wins / 440 | Fitness | Search battles |
|---|---:|---:|---:|---:|---:|
| Basic | 75 | 47 | 340 | 0.8553 | 0 |
| Original PSO | 70 | 49 | 334 | 0.8397 | 1982 |
| Revised fixed | 80 | 52 | 369 | 0.9412 | 0 |
| Revised uniform | 78 | 53 | 366 | 0.9330 | 1946 |
| Revised PSO | 78 | 52 | 365 | 0.9296 | 1954 |
| Revised with memory | 78 | 52 | 365 | 0.9292 | 1966 |
| GA only | 52 | 21 | 249 | 0.5952 | 0 |
| Hybrid | 62 | 23 | 281 | 0.6857 | 2014 |

Standalone match wins rose from 85.23% to 88.64%, sweep rate from 53.41% to 59.09% and the full five-Year battle rate from 77.27% to 82.95%. With ordinary early termination the counts were 240/317 basic, 231/318 original and 248/312 revised. The revised arm won 179 and 186 of 220 battles by root run. The four extra wins of fixed weights over the search are a real limitation.

| Metric across all Years | Basic | Original PSO | Revised PSO | GA only | Hybrid |
|---|---:|---:|---:|---:|---:|
| HP margin | .220 | .219 | .269 | .072 | .117 |
| Mean survivor count difference | 2.09 | 2.09 | 2.53 | .86 | 1.43 |
| Basic attacks per living unit-second | .951 | .981 | .972 | .824 | .831 |
| Target in range on ready ticks | .413 | .426 | .425 | .346 | .335 |
| Supers per full-Mana ready tick | .773 | .452 | .587 | .754 | .516 |
| Fraction of living time without a new action | .923 | .921 | .924 | .923 | .918 |
| Moves per battle | 26.08 | 28.19 | 27.54 | 29.88 | 33.70 |
| Target changes per battle | 25.29 | 26.47 | 27.96 | 24.66 | 29.04 |
| Quick returns without a basic | .493 | .530 | .505 | .564 | .759 |
| Seconds | 18.00 | 19.33 | 18.40 | 17.16 | 17.36 |

Idle time includes cooldown, movement waits and incapacitation. It cannot establish avoidable inactivity. Quick returns include justified responses. Switches increased and the hybrid moved and reversed more. Archer kills increased from 987 to 1,101 and Assassin kills fell from 103 to 95 against basic. Mage control increased from 1,665 to 1,797 seconds, while Knight interceptions fell from 11,629 to 9,378. Class totals include exposure and survival differences. They do not isolate a causal interaction.

| Year | Fixed army size | All basic / 88 | All revised / 88 | Basic still playing | Revised still playing |
|---|---:|---:|---:|---:|---:|
| 1 | 3 | 68 | 72 | 68/88 | 72/88 |
| 2 | 4 | 71 | 72 | 71/88 | 72/88 |
| 3 | 5 | 60 | 67 | 60/88 | 67/88 |
| 4 | 6 | 77 | 80 | 31/37 | 29/34 |
| 5 | 7 | 64 | 74 | 10/16 | 8/14 |

The later-Year risk sets differ. Year five looks weaker under censoring even though the full panel gained ten wins. Army size, tier and Year effects overlap. They cannot measure learning.

Across 40 battles per opposing strategy, revised minus basic wins were +5 against Mage-heavy and dispersed, +4 against tank-heavy, aggressive melee and frontline-heavy, +2 against protected backline, +1 against Assassin-heavy and flank-oriented, zero against balanced and ranged-heavy, and −1 against clustered. Protected backline remained difficult at 18/40. Gains against Mage-heavy and aggressive melee came from strategies outside the immediate training rotations.

### Swarm, historical transfer and factorial results

The revised no-carry arm made 1,954 simulations over 40 searches. Every search completed two advancements, for 392 newly simulated updated particle evaluations, 552 distinct profiles summed over searches and .091 mean coordinate deviation. Uniform proposals achieved .202 deviation and 600 distinct profiles on 1,946 simulations. Local perturbations in confirmation did not beat the ring. There were 24 budget and 16 stagnation stops. Twenty-nine attempts received extended evidence. Of 68 match attempts, 17 passed, 44 missed the gain requirement and seven lost side wins. Three general reviews passed, twelve missed gain and two lost side wins. One of three contextual attempts passed. The no-carry arm discards subsequent memory but pays the review cost to keep the comparison fair.

With inheritance, first-evaluated mean fitness moved from .8179 to .8199. Simulations rose from 1,954 to 1,966, completed advancements stayed at 80 and there were two general promotions. Counting the fixed basic reference once after inheritance saved 36 simulations compared with the exploratory duplicated-reference run and retained the same number of wins. No distinct contextual warm start qualified in the replication. In confirmation two did. Revised wins by Epoch without carry were 92, 92, 90, 91 out of 110 and with carry were 92, 91, 90, 92. This does not demonstrate better reacquisition or adaptation after the switch. Reusing an incumbent alone is not evidence of learning.

For each root separately, compute the paired difference in match rate for enabling tactics on GA formations minus that difference on fixed formations. Average the two roots equally. The replication gained 3.41 percentage points standalone and 11.36 points with GA. Interaction estimates were +11.36 and +4.55 points by root, averaging +7.95 points. Sweep interactions were −2.27 and −4.55 points. Only two independent roots are available. There is no significance claim. The compact GA itself lost to the fixed deployment, so preservation of the pilot's strategic advantage remains unverified. Run more independent Hub campaigns at the intended strategic budget before drawing that conclusion.

## Reproduction and exports

Run from the root with Node 24, installed dependencies and PowerShell. Use an empty output directory for each rerun. The labels `improved` and `ga-improved` in the confirmation commands refer to the pre-credit checkpoint. Replication renames the two final `mana` arms in its summary.

```powershell
New-Item -ItemType Directory -Force build/tactics | Out-Null
node --import tsx tools/benchmarks/abilitySensitivity.ts build/tactics/sensitivity.json
node --import tsx tools/benchmarks/abilitySensitivity.ts build/tactics/sensitivity-mana.json mana
foreach ($arm in 'basic','original-fixed','original','ability','cost','coordinated','fixed','block','reduced','improved','random','local','history','ga-basic','ga-improved') {
  node --import tsx tools/benchmarks/abilityStudy.ts $arm "build/tactics/$arm-confirmation.json" confirmation 2
}
foreach ($arm in 'basic','original','mana-fixed','mana-random','mana','mana-history','ga-basic','ga-mana') {
  node --import tsx tools/benchmarks/abilityStudy.ts $arm "build/tactics/$arm-replication.json" replication 2
}
foreach ($part in 'confirmation','replication') {
  node tools/benchmarks/abilityReport.mjs build/tactics "build/tactics/$part.json" $part
}
node --import tsx tools/benchmarks/abilityStudy.ts mana build/tactics/extra-budget.json development 1 112
node --import tsx tools/benchmarks/abilityCost.ts
```

[Confirmation](ability-confirmation.json) and [replication](ability-replication.json) retain unfavorable arms, all-Year and censored results, paired factorial estimates, sensitivity and stage timings. Group triples give sample count, wins and mean fitness. At-risk pairs give count and wins. Class rows follow Knight, Barbarian, Assassin, Archer, Mage. Columns give actual damage, healing, shield absorption, intercepted hits, control milliseconds, kills, surviving milliseconds, passive activations and Supers. Raw rows, seeds and detailed validations remain in the local study directory. The report generator checks paired battle keys and search caps. Wall times are machine-dependent.

## Diagnostics and implementation map

Detailed action recording defaults off. Set `recordTacticalDecisions` in a development simulation to inspect each active unit's weights, target candidates, feature contributions, movement destination, intervention costs, commitment, basic and Super comparison when available, and action. `recordResearch` with telemetry enables aggregate counters without retaining these traces. A forced or sole target may bypass scoring. An action with movement and attack is classified by its terminal attack with the destination separately recorded. The study reads search keys, stage timings, diversity, warm starts, paired scores and rejection reasons. H.I.M. fallback statements require tested retention or a completed specialist evaluation. No battlefield UI was added.

* `src/game/engine/combat/abilityUtility.ts`, `tacticalController.ts`, `state.ts`, engine `simulator.ts` and `types.ts` implement forecasts, costs, coordination and opt-in diagnostics.
* `src/game/engine/optimization/sharedPso.ts`, `tacticalProfile.ts` and `sharedTacticalMemory.ts` implement context, search controls, qualified parameter names and diagnosis. `src/game/engine/narrative/{BattleObservationAnalyzer,TacticalObservationEngine,types}.ts` gate observations on evidence.
* `framework/include/mnm/magic_machines/{combat,targeting}.hpp` and `framework/src/magic_machines/{combat,targeting,shared_pso}.cpp` implement native decisions, shared ability constants and expanded descriptors. Experimental proposals and per-action research traces live on the TypeScript path.
* `src/research/core/{protocol,types}.ts`, `runner/{experimentRunner,prepare}.ts` and `ui/AnalyticsAndInspectorViews.tsx` version trials and preserve inspection of unversioned historical Hub rows. Save keys and schemas are unchanged. Campaign logs have no separate tactical revision marker, so resimulating old campaign seeds may yield different decisions.
* Regression coverage includes `abilityUtility.test.ts`, `sharedPso.test.ts`, `optimizer.test.ts`, `simulator.vanish.test.ts`, `battlefield.test.ts`, `combinedSearch.test.ts` and `epochLearning.test.ts`. The Epoch fixture exercises policy adoption and archived formation validation on separate real histories. Three prior trace fixtures explicitly use original scoring. Current behavior is covered separately.
* `tools/benchmarks/abilityStudy.ts`, `abilitySensitivity.ts`, `abilityCost.ts` and `abilityReport.mjs` provide isolated experiments. The testing guide links here. The principal removed behaviors are implicit advanced retargeting on basic sides, duplicate basic-reference comparisons, hit-count-only advanced Barrage scoring and Knight-only trace labels. No production files were deleted.

## Cost and verification

* The revised replication used 48.85 optimizer simulations per search on average compared with 49.55 for original and 48.65 for uniform. Mean measured stage times across all revised searches were 369 ms initialization, 907 ms updates, 567 ms match checks, 310 ms persistent checks and 33 ms local checks. Block projection took .034 ms per search in confirmation, excluding the simulations already charged to updates. The large studies ran concurrently with other jobs. Timings include scheduler contention and are unsuitable for choosing a gameplay deadline.
* No restart fit at the 64-battle cap. A separate 112-cap development check ran 1,922 simulations over 20 searches, reevaluated seven restarted particles in 1,326 ms total and improved the leader once. It won 63/80. This is limited evidence for retaining bounded recovery. It does not justify increasing the gameplay budget.
* The native C++20 PSO audit ran 20 cases with a 64-battle cap. Both single and threaded WebAssembly browser targets built using a workspace-local Emscripten 4.0.16 and CMake 3.31.12 in an isolated build directory. The regular production build succeeded with the repository's TypeScript fallback. The isolated browser ABI tests passed incremental combat and memory exchange. The combat and optimizer parity checks failed on both the original commit and this revision. The original first failures compared 432 versus 394 ticks and 88 versus 84 PSO battles. The new first failures compare 139.7 versus 129.6 remaining AI HP and 1.192203 versus 1.191921 GA generation fitness. Consequently these study results cannot be attributed to the native backend.
* `npm run lint` produced the same 31 pre-existing errors as the baseline, six in StudioApp, one in DirectionalInspector and 24 in studioBridge. These reference missing asset APIs. No asset interfaces were changed.
* The full `npm test` run passed 326 of 328 tests. Its two failures require a real WebAssembly backend and packed incremental frames in the normal app directory. The isolated WebAssembly checks above exercise those modules separately. All 102 focused tests passed after the final damage-prediction reuse change, including the fixed-clock GA regression. The browser parity assertions and production acceptance thresholds remain in place.
* [Combat records](ability-combat.json) retain the before and after hashes and timings from `npm run benchmark:combat`. The baseline median was 15.20 ms per battle. The revised medians were 20.17 and 18.32 ms, then 18.21 and 20.84 ms after sharing a predicted hit across class scoring and forecasts. Twelve of 16 battle hashes changed from baseline. All four revised runs produced the same combat hash and the same PSO result with 84 battles and four advancements. The adaptive wall-clock GA completed 38 battles before, 32 in both initial revised runs and 26 in both final runs. The comparison across that change flagged a different GA result. The final repeat comparison passed. The tactical changes cost more time on this benchmark. The observed variation rules out a claim of a speedup from reusing predictions.
* The microbenchmark measured 0.14 microseconds per direct forecast and 2.10 versus 2.17 microseconds per opening target query before the final prediction reuse. These are medians of seven warmed batches of 10,000 calls in one Year-five fixture. They exclude path decisions later in a battle, Barrage planning and validation.

## Interpretation and next work

The controller is the best-supported change. Standalone wins improved over basic and original PSO on the reserved streams, while weight search still trailed fixed defaults. The GA pairing also improved execution but used a weaker strategic baseline than the pilot. More independent runs should test the full Hub GA settings, paired default-weight challengers, specialist transfer after a strategy switch, and movement on protected and clustered backlines. Resolve the combat-backend differences before pooling native and TypeScript outcomes. In particular, reconciling the Mage's chain and directional splash behaviors requires an explicit gameplay decision. No balance change was made to force parity.

