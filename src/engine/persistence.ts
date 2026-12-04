import { clonePSOProfile, getDefaultPSOProfile } from './classes';
import { getTeamHexes, hexKey, isHexInTeamZone } from './hex';
import {
  BalanceStats,
  CampaignState,
  GameSettings,
  PlacedUnit,
  Team,
} from './types';

const SAVE_KEY = 'epoch_campaign_save_v1';
const SETTINGS_KEY = 'epoch_settings_v1';

export function getDefaultSettings(): GameSettings {
  return {
    difficulty: 'normal',
    animationSpeed: 1,
    colorBlindMode: false,
    showDamageNumbers: true,
    showCoordinates: false,
    showRangeOverlay: true,
    showFacingArcs: false,
    autoTunePlayer: true,
    soundEnabled: false,
  };
}

export function createEmptyBalanceStats(): BalanceStats {
  return {
    totalAiCandidatesEvaluated: 0,
    classTopAppearanceCounts: { knight: 0, barbarian: 0, assassin: 0, archer: 0, mage: 0 },
    classWins: { knight: 0, barbarian: 0, assassin: 0, archer: 0, mage: 0 },
    classMatches: { knight: 0, barbarian: 0, assassin: 0, archer: 0, mage: 0 },
    classTierSum: { knight: 0, barbarian: 0, assassin: 0, archer: 0, mage: 0 },
    classDeployCount: { knight: 0, barbarian: 0, assassin: 0, archer: 0, mage: 0 },
  };
}

export function createInitialCampaignState(tutorialCompleted = false): CampaignState {
  return {
    screen: 'GAME',
    epoch: 1,
    year: 1,
    phase: 'PLAN',
    playerWins: 0,
    aiWins: 0,
    playerValorEarned: 0,
    aiValorEarned: 0,
    consecutiveLosses: 0,
    effectiveDifficultyDrop: false,
    playerFormation: [],
    lastYearPlayerFormation: [],
    aiFormation: [],
    lastKnownAiFormation: [],
    playerWeights: getDefaultPSOProfile(),
    aiWeights: getDefaultPSOProfile(),
    lastBestAiWeights: getDefaultPSOProfile(),
    lastBestPlayerWeights: getDefaultPSOProfile(),
    currentEpochLogs: [],
    trainingHistory: [],
    battleSeed: Math.floor(10000 + Math.random() * 900000),
    lastBattleResult: null,
    lastGaStats: null,
    lastPsoStats: null,
    lastExplanation: null,
    balanceStats: createEmptyBalanceStats(),
    tutorialCompleted,
  };
}

export function saveCampaignState(state: CampaignState): void {
  try {
    // Strip heavy snapshots from lastBattleResult before persisting
    const sanitized: CampaignState = {
      ...state,
      lastBattleResult: state.lastBattleResult
        ? { ...state.lastBattleResult, snapshots: undefined }
        : null,
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

function sanitizeFormationForZone(units: PlacedUnit[] | undefined, team: Team): PlacedUnit[] {
  if (!Array.isArray(units)) return [];
  const validHexes = getTeamHexes(team);
  const used = new Set<string>();
  const result: PlacedUnit[] = [];
  const needsRelocate: PlacedUnit[] = [];

  for (const u of units) {
    const k = hexKey(u.q, u.r);
    if (isHexInTeamZone(u.q, u.r, team) && !used.has(k)) {
      used.add(k);
      result.push(u);
    } else {
      needsRelocate.push(u);
    }
  }

  for (const u of needsRelocate) {
    const free = validHexes.find((h) => !used.has(hexKey(h.q, h.r)));
    if (free) {
      used.add(hexKey(free.q, free.r));
      result.push({ ...u, q: free.q, r: free.r });
    }
  }

  return result;
}

function migrateCampaignState(parsed: CampaignState): CampaignState {
  const playerFormation = sanitizeFormationForZone(parsed.playerFormation, 'player');
  const lastYearPlayerFormation = sanitizeFormationForZone(parsed.lastYearPlayerFormation, 'player');
  const aiFormation = sanitizeFormationForZone(parsed.aiFormation, 'ai');
  const lastKnownAiFormation = sanitizeFormationForZone(parsed.lastKnownAiFormation, 'ai');

  const isUntouchedLegacyYear1 =
    parsed.epoch === 1 &&
    parsed.year === 1 &&
    parsed.phase === 'PLAN' &&
    (!parsed.currentEpochLogs || parsed.currentEpochLogs.length === 0) &&
    playerFormation.length > 0 &&
    playerFormation.every((u) => u.id.startsWith('p_init_')) &&
    aiFormation.every((u) => u.id.startsWith('ai_init_'));

  if (isUntouchedLegacyYear1) {
    return {
      ...parsed,
      playerFormation: [],
      lastYearPlayerFormation: [],
      aiFormation: [],
      lastKnownAiFormation: [],
      playerWeights: clonePSOProfile(parsed.playerWeights ?? getDefaultPSOProfile()),
      aiWeights: clonePSOProfile(parsed.aiWeights ?? getDefaultPSOProfile()),
      lastBestAiWeights: clonePSOProfile(parsed.lastBestAiWeights ?? getDefaultPSOProfile()),
      lastBestPlayerWeights: clonePSOProfile(parsed.lastBestPlayerWeights ?? getDefaultPSOProfile()),
      currentEpochLogs: [],
      trainingHistory: (parsed.trainingHistory ?? []).map((log) => ({
        ...log,
        playerWeights: clonePSOProfile(log.playerWeights ?? getDefaultPSOProfile()),
        aiWeights: clonePSOProfile(log.aiWeights ?? getDefaultPSOProfile()),
      })),
    };
  }

  return {
    ...parsed,
    playerFormation,
    lastYearPlayerFormation,
    aiFormation,
    lastKnownAiFormation,
    playerWeights: clonePSOProfile(parsed.playerWeights ?? getDefaultPSOProfile()),
    aiWeights: clonePSOProfile(parsed.aiWeights ?? getDefaultPSOProfile()),
    lastBestAiWeights: clonePSOProfile(parsed.lastBestAiWeights ?? getDefaultPSOProfile()),
    lastBestPlayerWeights: clonePSOProfile(parsed.lastBestPlayerWeights ?? getDefaultPSOProfile()),
    currentEpochLogs: (parsed.currentEpochLogs ?? []).map((log) => ({
      ...log,
      playerWeights: clonePSOProfile(log.playerWeights ?? getDefaultPSOProfile()),
      aiWeights: clonePSOProfile(log.aiWeights ?? getDefaultPSOProfile()),
    })),
    trainingHistory: (parsed.trainingHistory ?? []).map((log) => ({
      ...log,
      playerWeights: clonePSOProfile(log.playerWeights ?? getDefaultPSOProfile()),
      aiWeights: clonePSOProfile(log.aiWeights ?? getDefaultPSOProfile()),
    })),
  };
}

export function loadCampaignState(): CampaignState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CampaignState;
    if (!parsed || typeof parsed.epoch !== 'number' || typeof parsed.year !== 'number') {
      return null;
    }
    return migrateCampaignState(parsed);
  } catch {
    return null;
  }
}

export function hasSavedCampaign(): boolean {
  return loadCampaignState() !== null;
}

export function clearSavedCampaign(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return getDefaultSettings();
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return { ...getDefaultSettings(), ...parsed };
  } catch {
    return getDefaultSettings();
  }
}

export function exportSaveJson(state: CampaignState, settings: GameSettings): string {
  const sanitized: CampaignState = {
    ...state,
    lastBattleResult: state.lastBattleResult
      ? { ...state.lastBattleResult, snapshots: undefined }
      : null,
  };
  return JSON.stringify({ version: 1, campaign: sanitized, settings }, null, 2);
}

export function importSaveJson(raw: string): { campaign: CampaignState; settings?: GameSettings } | null {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.campaign || typeof parsed.campaign.epoch !== 'number') {
      return null;
    }
    return {
      campaign: migrateCampaignState(parsed.campaign as CampaignState),
      settings: parsed.settings as GameSettings | undefined,
    };
  } catch {
    return null;
  }
}
