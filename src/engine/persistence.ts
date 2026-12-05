import { CLASS_DEFS, clonePSOProfile, getDefaultPSOProfile } from './classes';
import { axialToOffset, BATTLEFIELD_CONFIG, deploymentDepth, deploymentHex, getTeamHexes, hexDistance, hexKey, isHexInTeamZone } from './hex';
import {
  BalanceStats,
  CampaignState,
  GameSettings,
  PlacedUnit,
  Team,
  YearLog,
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
    battlefieldVersion: BATTLEFIELD_CONFIG.version,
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

const LEGACY_BATTLEFIELD = { version: 1, columns: 7, playerFront: 2, aiFront: 5, depth: 3 };

function migrateFormation(units: readonly PlacedUnit[], team: Team, sourceVersion: number): PlacedUnit[] | null {
  const cells = getTeamHexes(team);
  if (!Array.isArray(units) || units.length > cells.length) return null;

  const migrated: PlacedUnit[] = [];
  const ids = new Set<string>();
  for (const unit of units) {
    if (!unit || typeof unit.id !== 'string' || ids.has(unit.id) || !Object.hasOwn(CLASS_DEFS, unit.classId) ||
        (unit.tier !== 1 && unit.tier !== 2 && unit.tier !== 3) ||
        !Number.isInteger(unit.q) || !Number.isInteger(unit.r)) return null;
    ids.add(unit.id);
    if (sourceVersion === LEGACY_BATTLEFIELD.version) {
      const { col, row } = axialToOffset(unit.q, unit.r);
      const depth = team === 'player' ? LEGACY_BATTLEFIELD.playerFront - row : row - LEGACY_BATTLEFIELD.aiFront;
      if (col < 0 || col >= LEGACY_BATTLEFIELD.columns || depth < 0 || depth >= LEGACY_BATTLEFIELD.depth) return null;
      migrated.push({ ...unit, ...deploymentHex(team, depth, col) });
    } else {
      if (!isHexInTeamZone(unit.q, unit.r, team)) return null;
      migrated.push({ ...unit });
    }
  }

  const used = new Set<string>();
  const duplicates: PlacedUnit[] = [];
  for (const unit of migrated) {
    const key = hexKey(unit.q, unit.r);
    if (used.has(key)) duplicates.push(unit);
    else used.add(key);
  }

  for (const unit of duplicates) {
    const preferredDepth = deploymentDepth(team, unit);
    const free = cells.filter((hex) => !used.has(hexKey(hex.q, hex.r)));
    free.sort((a, b) =>
      Math.abs(deploymentDepth(team, a) - preferredDepth) - Math.abs(deploymentDepth(team, b) - preferredDepth) ||
      hexDistance(unit, a) - hexDistance(unit, b) || a.r - b.r || a.q - b.q
    );
    const spot = free[0];
    if (!spot) return null;
    Object.assign(unit, spot);
    used.add(hexKey(spot.q, spot.r));
  }
  return migrated;
}

function migrateLog(log: YearLog, saveVersion: number): YearLog {
  const battlefieldVersion = log.battlefieldVersion ?? saveVersion;
  const source = log.formationBattlefieldVersion ?? battlefieldVersion;
  const next: YearLog = {
    ...log,
    battlefieldVersion,
    playerWeights: clonePSOProfile(log.playerWeights ?? getDefaultPSOProfile()),
    aiWeights: clonePSOProfile(log.aiWeights ?? getDefaultPSOProfile()),
  };
  if (source !== LEGACY_BATTLEFIELD.version && source !== BATTLEFIELD_CONFIG.version) return next;
  const player = migrateFormation(log.playerFormation, 'player', source);
  const ai = migrateFormation(log.aiFormation, 'ai', source);
  if (!player || !ai) return { ...next, formationBattlefieldVersion: undefined };

  return {
    ...next,
    playerFormation: player,
    aiFormation: ai,
    formationBattlefieldVersion: BATTLEFIELD_CONFIG.version,
    originalDeployment: log.originalDeployment ?? (source === LEGACY_BATTLEFIELD.version
      ? { playerFormation: log.playerFormation, aiFormation: log.aiFormation }
      : undefined),
  };
}

export function migrateCampaignState(parsed: CampaignState): CampaignState | null {
  const sourceVersion = parsed.battlefieldVersion ?? LEGACY_BATTLEFIELD.version;
  if (sourceVersion !== LEGACY_BATTLEFIELD.version && sourceVersion !== BATTLEFIELD_CONFIG.version) return null;

  const legacy = sourceVersion !== BATTLEFIELD_CONFIG.version;
  const incompatible: NonNullable<CampaignState['incompatibleDeployments']>['formations'] = {};
  const formations = {
    playerFormation: 'player',
    lastYearPlayerFormation: 'player',
    aiFormation: 'ai',
    lastKnownAiFormation: 'ai',
  } as const;
  const deployments = { ...parsed };
  for (const field of Object.keys(formations) as (keyof typeof formations)[]) {
    const units = parsed[field] ?? [];
    const migrated = migrateFormation(units, formations[field], sourceVersion);
    deployments[field] = migrated ?? [];
    if (migrated === null) incompatible[field] = units;
  }

  const untouchedLegacyStart = legacy && parsed.epoch === 1 && parsed.year === 1 && parsed.phase === 'PLAN' &&
    !parsed.currentEpochLogs?.length && deployments.playerFormation.length > 0 &&
    deployments.playerFormation.every((unit) => unit.id.startsWith('p_init_')) &&
    deployments.aiFormation.every((unit) => unit.id.startsWith('ai_init_'));
  if (untouchedLegacyStart) {
    deployments.playerFormation = [];
    deployments.lastYearPlayerFormation = [];
    deployments.aiFormation = [];
    deployments.lastKnownAiFormation = [];
  }

  const currentEpochLogs = (parsed.currentEpochLogs ?? []).map((log) => migrateLog(log, sourceVersion));
  const trainingHistory = (parsed.trainingHistory ?? []).map((log) => migrateLog(log, sourceVersion));
  const result = parsed.lastBattleResult;
  const archivedResult = result ? {
    ...result,
    battlefieldVersion: result.battlefieldVersion ?? sourceVersion,
    snapshots: undefined,
  } : null;
  let phase = parsed.phase;
  if (phase === 'AI_PREPARING' || phase === 'PSO_TUNING') phase = 'PLAN';
  if (phase === 'BATTLE') {
    if (currentEpochLogs.some((log) => log.year === parsed.year && log.seed === result?.seed)) phase = 'RESULT';
    else if (legacy || !deployments.playerFormation.length || !deployments.aiFormation.length) phase = 'PLAN';
  }

  return {
    ...deployments,
    battlefieldVersion: BATTLEFIELD_CONFIG.version,
    incompatibleDeployments: Object.keys(incompatible).length > 0
      ? { battlefieldVersion: sourceVersion, formations: incompatible }
      : parsed.incompatibleDeployments,
    phase,
    playerWeights: clonePSOProfile(parsed.playerWeights ?? getDefaultPSOProfile()),
    aiWeights: clonePSOProfile(parsed.aiWeights ?? getDefaultPSOProfile()),
    lastBestAiWeights: clonePSOProfile(parsed.lastBestAiWeights ?? getDefaultPSOProfile()),
    lastBestPlayerWeights: clonePSOProfile(parsed.lastBestPlayerWeights ?? getDefaultPSOProfile()),
    currentEpochLogs,
    trainingHistory,
    lastBattleResult: archivedResult,
    lastGaStats: legacy ? null : parsed.lastGaStats,
    lastPsoStats: legacy ? null : parsed.lastPsoStats,
    lastExplanation: legacy ? null : parsed.lastExplanation,
    balanceStats: legacy ? createEmptyBalanceStats() : parsed.balanceStats,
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
  return JSON.stringify({ version: 2, campaign: sanitized, settings }, null, 2);
}

export function importSaveJson(raw: string): { campaign: CampaignState; settings?: GameSettings } | null {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.campaign || typeof parsed.campaign.epoch !== 'number') {
      return null;
    }
    const campaign = migrateCampaignState(parsed.campaign as CampaignState);
    if (!campaign) return null;
    return {
      campaign,
      settings: parsed.settings as GameSettings | undefined,
    };
  } catch {
    return null;
  }
}
