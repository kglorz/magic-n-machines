# Magic & Machines — H.I.M. Adaptive Intelligence Narrative Engine

## 1. Architecture Overview

The narrative intelligence system is isolated under `src/game/engine/narrative/` with strict separation between battlefield telemetry extraction, rule evaluation, candidate scoring, personality framing, quotation generation, and UI rendering:

| Module | Responsibility |
| --- | --- |
| `types.ts` | Shared types for observation IDs, availability states, evidence references, candidates, templates, and narrative history |
| `BattleObservationAnalyzer.ts` | Converts `BattleResult`, `BattleTelemetrySummary`, `BattleTacticalTelemetry`, formations, GA ablations/stats, PSO weights/stats, and campaign logs into a factual `BattleObservationReport` with explicit `'available' \| 'partial' \| 'unavailable'` evidence flags |
| `ObservationEvidenceEvaluator.ts` | Confidence clamping, availability checks (`isTelemetryAvailable`, `isTacticalTelemetryAvailable`, `isAblationAvailable`), and minimum confidence gate (`DEFAULT_MIN_CONFIDENCE = 0.55`) |
| `ObservationPriorityScorer.ts` | Deterministic weighted priority scorer (`0.40 * impact + 0.30 * confidence + 0.20 * relevance + 0.10 * novelty`) plus `selectDistinctStrategicAndTactical` concept-key deduplication |
| `HIMPersonalityEngine.ts` | Determines H.I.M.’s dialogue-only personality stage (`conqueror`, `observer`, `adversary`, `obsessive`, `intended_master`) from campaign win/loss history and streaks |
| `StrategicObservationEngine.ts` & `StrategicNarrativeTemplates.ts` | Evaluates 13 GA/formation-level strategic categories plus `strategic_baseline_record` fallback, incorporating persistent/resolved threat continuity |
| `TacticalObservationEngine.ts` & `TacticalNarrativeTemplates.ts` | Evaluates 15 PSO/battlefield micro-tactical categories plus `tactical_insufficient_evidence` fallback, enforcing taunt/CC/opportunity guards and valid PSO parameter mappings |
| `HIMQuoteGenerator.ts` | Selects overall first-person post-battle quote (`<= 20` words, plus compact variant) after strategic/tactical selection with magic/history guards and recency avoidance |
| `NarrativeHistory.ts` | Manages `NarrativeHistoryState` normalization, threat continuity (`persistent`/`new`/`resolved`), novelty decay scoring, and battleKey-idempotent history recording |
| `HIMNarrativeEngine.ts` | Orchestrates the full pipeline via `generateHimNarrative()` and provides `containsRawDiagnostics()` verification |

### Integration Points
- **Telemetry instrumentation (`src/game/engine/simulator.ts`)**: `BattleTacticalTelemetry` records forced-vs-free attacks, `.exe` execution opportunities and backline-vs-frontline dives, `==>`/`Z4P` kiting opportunities vs blocked lanes, `Rail Barrage` / `Searing Saws` / `Thunder Pillar` efficiency vs available enemy clusters, `Code: Block` unused shield expiration, AoE multi-hits taken, and unguarded backline deaths strictly inside `if (ctx.recordTelemetry)` blocks so `ctx.rng` and combat physics are untouched.
- **Explanation & Campaign State (`src/game/engine/explainer.ts`, `persistence.ts`, `GameApp.tsx`)**: `buildBattleExplanation()` runs `generateHimNarrative()` once on battle completion (`finalizeBattleResult`), populates `himQuote`, `himQuoteCompact`, `himReport.ga`, and `himReport.enemyPso`, and updates `CampaignState.narrativeHistory`. Replays (`Watch Again` / Year Log playback) never call `finalizeBattleResult` and `recordNarrativeHistoryEntry()` is idempotent by `battleKey`.
- **UI Rendering (`src/game/components/ResultPanel.tsx`)**: Renders the overall quotation alongside the GA Strategic Adaptation card (red accent) and PSO Tactical Recalibration card (violet accent) in the compact non-scrolling debrief panel. Technical metrics stay strictly inside the `Details` modal (`View H.I.M. technical details`).

---

## 2. Personality Stages (Dialogue-Only)

H.I.M.’s personality stage influences framing, tone, and template selection **without** modifying difficulty, unit stats, GA search, or PSO optimization:

1. **`conqueror` — The Conqueror**: Default opening confidence before humanity proves disruptive (early Machine victories without arcane disruption).
2. **`observer` — The Observer**: Triggered when humanity wins, fields Mages/magic, shifts doctrine substantially, or reaches Year 2+.
3. **`adversary` — The Adversary**: Triggered once humanity demonstrates sustained capability (`>= 2` wins, Epoch `>= 2` with `>= 5` total clashes, or late-epoch victories).
4. **`obsessive` — The Obsessive**: Triggered on a 3+ Humanity win streak, dominant player win ratio (`>= 4` wins), or repeated Sudden Death resistance.
5. **`intended_master` — The Intended Master**: Triggered in Epoch `>= 2–3` when Machines hold a clear or decisive historical lead over human resistance.

---

## 3. Evidence Sources & Missing Telemetry Handling

`BattleObservationAnalyzer` distinguishes missing evidence from `0`:
- `availability.battleResult`, `availability.telemetry`, `availability.tactical`, `availability.ablation`, `availability.ga`, `availability.pso`, and `availability.history` are tracked independently as `'available' | 'partial' | 'unavailable'`.
- Rules requiring `BattleTelemetrySummary` or `BattleTacticalTelemetry` are skipped when unavailable; `TacticalObservationEngine` falls back to `tactical_insufficient_evidence` (`"Pending investigation"`) rather than hallucinating missed kills or kiting errors.
- **Taunt / Lockout Guard**: When `attacksForcedByTaunt > freeTargetAttacks`, `missed_execution` and `inefficient_targeting` are suppressed so H.I.M. does not blame targeting weights for Knight taunt interception.
- **Honest PSO Mapping**: Only real implemented weights (`w_allyProtection`, `w_engagement`, `p_shield`, `w_cluster`, `w_nearest`, `p_cleave`, `w_execute`, `w_backline`, `p_shadowSlash`, `w_effectiveDamage`, `d_kite`, `p_volley`, `w_splash`, `p_freeze`) map to `Candidate adjustment`. Observations without a PSO parameter (e.g., `ineffective_positioning`, `excessive_clustering`) or Easy/non-PSO matches use `'Pending investigation'` (`responseStatus: 'investigate'`) or `'Recommended behavior'` (`responseStatus: 'retain'`).
- **Strict Zero-Diagnostics Rule**: Default GA/PSO report fields (`quote`, `compactQuote`, `statement`, `compactStatement`, labels, titles, objectives, adjustments) contain zero raw HP/damage numbers, percentages, win probabilities, or parameter decimals (verified by `containsRawDiagnostics`, which allows only Machine codenames `E-403` and `Z4P`).

---

## 4. Strategic & Tactical Rules Catalog

### Strategic Observation Rules (`StrategicObservationEngine.ts`)
1. `frontline_durability` — Knight shield absorption, ally protection, damage taken share, or counterfactual ablation.
2. `backline_dominance` — Archer damage share, kills, or counterfactual ablation.
3. `assassin_threats` — Assassin eliminations, damage share, or ablation threat.
4. `sustained_melee_pressure` — Barbarian brawl output, self-sustain healing, or ablation.
5. `magical_area_damage` — Mage damage share, crowd-control duration, supers, or ablation.
6. `synergy_dependency` — Level 2 synergies or multiple active class synergies.
7. `formation_predictability` — Repeated composition/placement vs recorded match logs.
8. `formation_diversity` — 3+ distinct player classes covering multiple engagement roles.
9. `tier_concentration` — Tier 3 investment or Tier 2+ concentration.
10. `deployment_vulnerability` — Exposed ranged units on front hexes or without frontline screening.
11. `strategic_adaptation` — Major composition shift across logs (`Jaccard < 0.6`), noting resolved threats when prior threat classes are dropped.
12. `endurance_advantage` — Sudden Death entry or extended normal combat (`>= 24s`).
13. `effective_machine_composition` — Clear or decisive Machine victory margin.
- **Fallback**: `strategic_baseline_record`.

### Tactical Observation Rules (`TacticalObservationEngine.ts`)
1. `missed_execution` — `.exe` skipped a reachable non-taunted lethal basic target (`w_execute`).
2. `failed_backline_engagement` — `.exe` struck only frontline while backline existed and taunt was non-dominant (`w_backline`).
3. `incomplete_eliminations` — High Machine damage with surviving enemies on player victory (`w_effectiveDamage`, `w_execute`).
4. `inefficient_targeting` — Non-taunted free targeting with excessive overkill or zero kills (`w_effectiveDamage` / `w_execute`).
5. `poor_kiting` — `==>`/`Z4P` missed open kite disengagements (`d_kite`).
6. `ineffective_positioning` — `==>`/`Z4P` pinned with zero retreat hexes (`Pending spacing investigation`, no PSO weight).
7. `excessive_clustering` — Multiple Machine units struck simultaneously by AoE (`Pending spacing investigation`, no PSO weight).
8. `ineffective_super_timing` — `Code: Block` expired largely unabsorbed (`p_shield`) or `Rail Barrage` fired into sparse targets when multi-target alignments existed (`p_volley`).
9. `ineffective_area_targeting` — `Thunder Pillar` (`w_splash`, `p_freeze`) or `Searing Saws` (`w_cluster`, `p_cleave`) hit fewer enemies than available clusters.
10. `inadequate_ally_protection` — Backline fell with `E-403` recording zero ally protection (`w_allyProtection`, `w_engagement`).
11. `effective_execution` — `.exe` achieved >=2 clean kills with zero missed executions (`retain`).
12. `effective_kiting` — `==>` kited cleanly without missed opportunities and dealt strong damage (`retain`).
13. `effective_defensive_behavior` — `E-403` intercepted taunted hits and protected allies/shields (`retain`).
14. `effective_area_damage` — `Z4P` delivered heavy CC/splash disruption (`retain`).
15. `effective_ability_timing` — Clean Machine win with >=2 impactful supers (`retain`).
- **Fallback**: `tactical_insufficient_evidence`.

---

## 5. Validation Results

### Passing Verification Runs (Current Codebase)
- `npx tsc --noEmit`: Passed with 0 errors.
- `npx tsx --test src/game/engine/narrative/himNarrativeEngine.test.ts`: **11 / 11 tests passed** (covering all 24 required scenarios: opening clashes, decisive/narrow margins, Sudden Death, repeated vs adapted formations, all 5 class cores, synergies, tactical successes/inefficiencies, taunt exclusion, PSO parameter vs pending-investigation mapping, missing telemetry fallback, confidence gating `< 0.55`, `0.40/0.30/0.20/0.10` priority & concept deduplication, quote repetition avoidance, 5-stage personality progression, replay idempotency, save migration without `narrativeHistory`, zero raw diagnostics check, and deterministic combat equivalence).
- `npx tsx --test src/game/engine/telemetryMvp.test.ts`: **8 / 8 tests passed**.
- `npx tsx --test src/game/engine/synergyOrder.test.ts`: **2 / 2 tests passed**.
- `npx tsx --test src/game/engine/assetIntegration.test.ts`: **12 / 12 tests passed**.

### Pre-Existing Baseline Issues (Outside Narrative Engine Scope)
Running unrelated legacy suites in the repository shows pre-existing upstream mismatches predating this implementation:
- `src/game/engine/battlefield.test.ts` (imports `simulator.vanish.test.ts` and `simulator.archer.test.ts`, which still assert older Knight HP / Sudden Death tick constants prior to commit `44a5d83`; `battlefield.test.ts` own subtests 42–58 passed 17/17).
- `src/game/engine/combatAssets.test.ts` (fails to import missing `getUnitAnimationCues` from `battlePlayback.ts`).

---

## 6. Representative Real Battle Outputs

The following outputs were captured directly from `runBattleSimulation()` + `buildBattleExplanation()` executions:

### Sample A — Epoch 1, Year 1 Opening Clash (`winner: 'ai'`, `stage: 'observer'`)
- **Overall Quote**: `"First contact confirms what I suspected: ancient flesh yields swiftly to deliberate machine design."`
- **GA Strategic Adaptation**:
  - Statement: `"My legions breached your armored Knights, yet their defensive endurance delayed the inevitable longer than acceptable."`
  - Observed strength: `Frontline durability`
  - Next objective: `Evaluate anti-tank formations`
- **PSO Tactical Recalibration**:
  - Statement: `"My units synchronized ability timing cleanly, converting energy surges into decisive tactical leverage."`
  - Observed success: `Effective ability timing`
  - Recommended behavior: `Retain current behavior`

### Sample B — Epoch 1, Year 2 Strategy Shift vs Archers (`winner: 'ai'`, `stage: 'observer'`, PSO active)
- **Overall Quote**: `"You altered your formation, yet my units dismantled the new doctrine regardless."`
- **GA Strategic Adaptation**:
  - Statement: `"My units overcame your resistance, though your Archers extracted an unacceptable toll before falling."`
  - Observed strength: `Backline dominance`
  - Next objective: `Evaluate gap-closer formations`
- **PSO Tactical Recalibration**:
  - Statement: `"My units converged too tightly in combat, allowing your area strikes to punish multiple droids simultaneously."`
  - Observed challenge: `Excessive clustering`
  - Pending investigation: `Pending spacing investigation`

### Sample C — Sudden Death Attrition & Persistent Knight Core (`winner: 'player'`, `enteredSuddenDeath: true`, `stage: 'obsessive'`, `isEpochFinished: true`)
- **Overall Quote**: `"You claim this epoch, yet your victory only exposes the deeper pattern I will dismantle next."`
- **GA Strategic Adaptation**:
  - Statement: `"Your reliance on armored defenders remains unchanged. My legions must break your Knight vanguard before your formation stabilizes."`
  - Observed threat: `Frontline durability`
  - Next objective: `Archive matchup for next Epoch`
- **PSO Tactical Recalibration**:
  - Statement: `"My E-403 units triggered Code: Block prematurely, letting protective barriers expire before absorbing incoming fire."`
  - Observed inefficiency: `Premature shield timing`
  - Pending investigation: `Investigate shield timing`
