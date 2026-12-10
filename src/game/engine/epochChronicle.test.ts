import assert from 'node:assert/strict';
import test from 'node:test';
import { COMBAT_RULES_VERSION, getDefaultPSOProfile } from './classes';
import { getChronicleYears, getEpochChampion, getEpochDistinction, getEpochTransmission, recordYearChronicle } from './epochChronicle';
import { BATTLEFIELD_CONFIG, deploymentHex } from './hex';
import { getHimQuote } from './narrative/HIMQuoteGenerator';
import { createEmptyNarrativeHistory } from './narrative/NarrativeHistory';
import { createInitialCampaignState, migrateCampaignState } from './persistence';
import { runBattleSimulation } from './simulator';
import type { Team, YearLog } from './types';

const playerFormation: YearLog['playerFormation'] = [
  { id: 'knight', classId: 'knight', tier: 3, ...deploymentHex('player', 0, 2) },
  { id: 'mage', classId: 'mage', tier: 3, ...deploymentHex('player', 0, 3) },
];
const aiFormation: YearLog['aiFormation'] = [
  { id: 'e403', classId: 'knight', tier: 1, ...deploymentHex('ai', 0, 3) },
];

function yearLog(year: number, winner: Team): YearLog {
  return {
    epoch: 3,
    year,
    winner,
    seed: 100 + year,
    playerFormation,
    aiFormation,
    playerWeights: getDefaultPSOProfile(),
    aiWeights: getDefaultPSOProfile(),
    durationMs: 6000,
    playerSurvivors: winner === 'player' ? 2 : 0,
    aiSurvivors: winner === 'ai' ? 1 : 0,
    playerRemainingHpPct: winner === 'player' ? 0.6 : 0,
    aiRemainingHpPct: winner === 'ai' ? 0.6 : 0,
    battlefieldVersion: BATTLEFIELD_CONFIG.version,
    formationBattlefieldVersion: BATTLEFIELD_CONFIG.version,
    rulesVersion: COMBAT_RULES_VERSION,
  };
}

test('chronicle distinctions use the actual sequence and require the supporting Year records', () => {
  const sequence = (...winners: Team[]) => winners.map((winner, i) => yearLog(i + 1, winner));
  assert.equal(getEpochDistinction(sequence('player', 'player', 'player'), 'player').title, 'Clean Sweep');
  assert.equal(getEpochDistinction(sequence('player', 'player', 'ai', 'ai', 'ai'), 'ai').title, 'Reverse Sweep');
  assert.equal(getEpochDistinction(sequence('ai', 'player', 'ai', 'player', 'player'), 'player').title, 'Overclock Decider');
  assert.equal(getEpochDistinction(sequence('ai', 'player', 'player', 'player'), 'player').title, 'Rally to Victory');
  assert.equal(getEpochDistinction([yearLog(2, 'ai'), yearLog(3, 'ai'), yearLog(4, 'ai')], 'ai').title, 'Standard Secured');
});

test('the strongest recorded MVP of the Epoch winner becomes its Champion', () => {
  const withMvp = (year: number, winner: Team, unitId: string, score: number): YearLog => ({
    ...yearLog(year, winner),
    chronicle: { enteredSuddenDeath: false, mvp: { unitId, score, title: 'Battle MVP', highlights: [] } },
  });
  const years = [withMvp(1, 'ai', 'e403', 90), withMvp(2, 'player', 'knight', 82), withMvp(3, 'player', 'mage', 75), withMvp(4, 'player', 'unknown', 100)];
  const champion = getEpochChampion(years, 'player');
  assert.equal(champion?.year, 2);
  assert.equal(champion?.unit.id, 'knight');
  assert.equal(getEpochChampion(years, null), null);
  assert.equal(getEpochChampion([yearLog(1, 'player')], 'player'), null);
});

test('the Year recap survives save migration and legacy backfill only uses a matching result with telemetry', () => {
  const previous = yearLog(1, 'player');
  const closing = yearLog(2, 'player');
  const result = runBattleSimulation({
    playerFormation, aiFormation, playerWeights: closing.playerWeights, aiWeights: closing.aiWeights,
    seed: closing.seed, isOverclock: false,
  });
  assert.equal(result.winner, 'player');
  const recap = recordYearChronicle(result);
  assert.ok(recap?.mvp);
  const state = createInitialCampaignState(true);
  state.currentEpochLogs = [{ ...closing, chronicle: recap }];
  const restored = migrateCampaignState(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(restored?.currentEpochLogs[0].chronicle, recap);
  assert.equal(restored?.currentEpochLogs[0].formationBattlefieldVersion, BATTLEFIELD_CONFIG.version);

  const legacyYears = [closing, previous];
  const chronicle = getChronicleYears(legacyYears, result);
  assert.deepEqual(chronicle.map((log) => log.year), [1, 2]);
  assert.equal(chronicle[0].chronicle, undefined);
  assert.deepEqual(chronicle[1].chronicle, recap);
  assert.equal(closing.chronicle, undefined);
  assert.equal(getChronicleYears(legacyYears, { ...result, seed: 999 })[1].chronicle, undefined);
  assert.equal(getChronicleYears(legacyYears, { ...result, telemetry: undefined })[1].chronicle, undefined);
});

test('legacy transmissions recover the matching historical quote without modifying narrative history', () => {
  const closing = yearLog(4, 'ai');
  const quoteId = 'quote_epoch_ai_win_var2';
  const history = createEmptyNarrativeHistory();
  history.recentBattles = [{
    battleKey: `e${closing.epoch}_y${closing.year}_s${closing.seed}`,
    epoch: closing.epoch,
    year: closing.year,
    winner: closing.winner,
    quoteId,
    strategicId: '',
    tacticalId: '',
    playerSignature: '',
    threatClasses: [],
  }];
  assert.equal(getEpochTransmission(closing, null, history, 'ai'), getHimQuote(quoteId)?.quote);
  assert.notEqual(getEpochTransmission(yearLog(3, 'ai'), null, history, 'ai'), getHimQuote(quoteId)?.quote);
  assert.equal(history.recentBattles.length, 1);
});
