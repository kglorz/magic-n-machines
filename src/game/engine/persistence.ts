import { CLASS_DEFS, COMBAT_RULES_VERSION, clonePSOProfile, getDefaultPSOProfile } from './classes';
import { supportsCombatPolicy } from './combat/controllerPolicy';
import { FINAL_CAMPAIGN_YEAR } from './economy';
import { axialToOffset, BATTLEFIELD_CONFIG, deploymentDepth, deploymentHex, getTeamHexes, hexDistance, hexKey, isHexInTeamZone } from './hex';
import { createEmptyNarrativeHistory, normalizeNarrativeHistory } from './narrative/NarrativeHistory';
import { newSharedTacticalMemory, recoverSharedTacticalMemory } from './optimization/sharedTacticalMemory';
import type { CampaignIntelligence, EliteStrategy, IntelligencePolicy } from './optimization/intelligenceTypes';
import {
  BalanceStats,
  BattleExplanation,
  BattleUnitState,
  CampaignState,
  ClassPSOProfile,
  GameSettings,
  HimIntelBlock,
  PlacedUnit,
  PlayerFaction,
  PSOResultPayload,
  SaveSlotId,
  SaveSlotSummary,
  Team,
  YearLog,
} from './types';

const SAVE_KEY = 'epoch_campaign_save_v1';
const SAVE_SLOTS_KEY = 'epoch_campaign_slots_v1';
const SETTINGS_KEY = 'epoch_settings_v1';

export const SAVE_SLOT_IDS: readonly SaveSlotId[] = [1, 2, 3];
export const MACHINE_UNLOCK_REQUIRED_EPOCH = 3;

export function getDefaultSettings(): GameSettings {
  return {
    difficulty: 'normal',
    animationSpeed: 1,
    colorBlindMode: false,
    showDamageNumbers: true,
    showCoordinates: false,
    showRangeOverlay: true,
    showFacingArcs: true,
    applySharedTacticsToPlayer: true,
    soundEnabled: false,
    masterVolume: .75,
    musicVolume: .48,
    effectsVolume: .8,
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

export function createInitialCampaignState(
  tutorialCompleted = false,
  playerFaction: PlayerFaction = 'magic',
  slotId?: SaveSlotId
): CampaignState {
  return {
    ...(slotId ? { slotId } : {}),
    sharedTactics: newSharedTacticalMemory(),
    playerFaction,
    battlefieldVersion: BATTLEFIELD_CONFIG.version,
    rulesVersion: COMBAT_RULES_VERSION,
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
    currentEpochLogs: [],
    trainingHistory: [],
    battleSeed: Math.floor(10000 + Math.random() * 900000),
    lastBattleResult: null,
    lastGaStats: null,
    lastPsoStats: null,
    lastExplanation: null,
    narrativeHistory: createEmptyNarrativeHistory(),
    balanceStats: createEmptyBalanceStats(),
    tutorialCompleted,
  };
}

function sanitizeCampaignForSave(state: CampaignState): CampaignState {
  return {
    ...state,
    playerFaction: state.playerFaction ?? 'magic',
    lastBattleResult: state.lastBattleResult
      ? { ...state.lastBattleResult, snapshots: undefined }
      : null,
  };
}

export function getCampaignClearedEpoch(campaign: CampaignState | null | undefined): number {
  if (!campaign) return 0;
  let cleared = Math.max(0, campaign.epoch - 1);
  const epochFinished =
    campaign.playerWins >= 3 ||
    campaign.aiWins >= 3 ||
    campaign.year >= FINAL_CAMPAIGN_YEAR;
  if (epochFinished && campaign.playerWins > campaign.aiWins) {
    cleared = Math.max(cleared, campaign.epoch);
  }
  return cleared;
}

export function hasClearedEpoch3(campaign: CampaignState | null | undefined): boolean {
  return getCampaignClearedEpoch(campaign) >= MACHINE_UNLOCK_REQUIRED_EPOCH;
}

export function createEmptySaveSlot(slotId: SaveSlotId): SaveSlotSummary {
  return {
    slotId,
    machineUnlocked: false,
    prologueWatched: false,
    highestEpochCleared: 0,
    lastPlayedFaction: null,
    lastPlayedAt: null,
    magic: null,
    machine: null,
  };
}

function createEmptySaveSlotMap(): Record<SaveSlotId, SaveSlotSummary> {
  return {
    1: createEmptySaveSlot(1),
    2: createEmptySaveSlot(2),
    3: createEmptySaveSlot(3),
  };
}

export function saveCampaignState(state: CampaignState): void {
  try {
    const sanitized = sanitizeCampaignForSave(state);
    localStorage.setItem(SAVE_KEY, JSON.stringify(sanitized));
    if (sanitized.slotId === 1 || sanitized.slotId === 2 || sanitized.slotId === 3) {
      saveCampaignToSlot(sanitized.slotId, sanitized);
    }
  } catch {
    // Ignore storage quota errors cleanly
  }
}

const LEGACY_BATTLEFIELD = { version: 1, columns: 7, playerFront: 2, aiFront: 5, depth: 3 };
const PREVIOUS_BATTLEFIELD = { version: 2, aiFront: 6, playerFront: 2, depth: 3 };
const V3_BATTLEFIELD = { version: 3, columns: 10, aiFront: 7, playerFront: 2, depth: 3 };
const V4_BATTLEFIELD = { version: 4, columns: 9, aiFront: 6, playerFront: 2, depth: 3 };

function supportsDeployment(version: number): boolean {
  return (
    version === LEGACY_BATTLEFIELD.version ||
    version === PREVIOUS_BATTLEFIELD.version ||
    version === V3_BATTLEFIELD.version ||
    version === V4_BATTLEFIELD.version ||
    version === BATTLEFIELD_CONFIG.version
  );
}

function archiveBattleUnit(unit: BattleUnitState & { overdriveTicks?: number }): BattleUnitState {
  const { overdriveTicks: _obsolete, ...stats } = unit;
  return stats;
}

function migrateFormation(units: readonly PlacedUnit[], team: Team, sourceVersion: number): PlacedUnit[] | null {
  const cells = getTeamHexes(team);
  if (!Array.isArray(units) || units.length > cells.length) return null;

  const migrated: PlacedUnit[] = [];
  const ids = new Set<string>();
  for (const unit of units) {
    if (!unit || typeof unit.id !== 'string' || !unit.id.trim() || ids.has(unit.id) || !Object.hasOwn(CLASS_DEFS, unit.classId) ||
        (unit.tier !== 1 && unit.tier !== 2 && unit.tier !== 3) ||
        !Number.isInteger(unit.q) || !Number.isInteger(unit.r)) return null;
    ids.add(unit.id);
    if (sourceVersion === LEGACY_BATTLEFIELD.version) {
      const { col, row } = axialToOffset(unit.q, unit.r);
      const depth = team === 'player' ? LEGACY_BATTLEFIELD.playerFront - row : row - LEGACY_BATTLEFIELD.aiFront;
      if (col < 0 || col >= LEGACY_BATTLEFIELD.columns || depth < 0 || depth >= LEGACY_BATTLEFIELD.depth) return null;
      migrated.push({ ...unit, ...deploymentHex(team, depth, col) });
    } else if (sourceVersion === PREVIOUS_BATTLEFIELD.version) {
      const { col, row } = axialToOffset(unit.q, unit.r);
      const depth = team === 'player' ? PREVIOUS_BATTLEFIELD.playerFront - col : col - PREVIOUS_BATTLEFIELD.aiFront;
      if (row < 0 || row >= BATTLEFIELD_CONFIG.rows || depth < 0 || depth >= PREVIOUS_BATTLEFIELD.depth) return null;
      migrated.push({ ...unit, ...deploymentHex(team, depth, row) });
    } else if (sourceVersion === V3_BATTLEFIELD.version) {
      const { col, row } = axialToOffset(unit.q, unit.r);
      const depth = team === 'player' ? V3_BATTLEFIELD.playerFront - col : col - V3_BATTLEFIELD.aiFront;
      if (row < 0 || row >= BATTLEFIELD_CONFIG.rows || depth < 0 || depth >= V3_BATTLEFIELD.depth) return null;
      migrated.push({ ...unit, ...deploymentHex(team, depth, row) });
    } else if (sourceVersion === V4_BATTLEFIELD.version) {
      const { col, row } = axialToOffset(unit.q, unit.r);
      const depth = team === 'player' ? V4_BATTLEFIELD.playerFront - col : col - V4_BATTLEFIELD.aiFront;
      if (row < 0 || row >= BATTLEFIELD_CONFIG.rows || depth < 0 || depth >= V4_BATTLEFIELD.depth) return null;
      migrated.push({ ...unit, ...deploymentHex(team, depth, row) });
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

export function disambiguateCrossTeamIds(
  playerFormation: readonly PlacedUnit[],
  aiFormation: readonly PlacedUnit[]
): PlacedUnit[] {
  const reservedIds = new Set(playerFormation.map((u) => u.id));
  const seenAiIds = new Set<string>();
  return aiFormation.map((unit) => {
    let nextId = unit.id;
    if (reservedIds.has(nextId) || seenAiIds.has(nextId)) {
      let suffix = 1;
      let candidate = `ai_migrated_${unit.id}`;
      while (reservedIds.has(candidate) || seenAiIds.has(candidate)) {
        suffix += 1;
        candidate = `ai_migrated_${unit.id}_${suffix}`;
      }
      nextId = candidate;
    }
    seenAiIds.add(nextId);
    return nextId === unit.id ? unit : { ...unit, id: nextId };
  });
}

type SavedYearLog = YearLog & { tacticalRevision?: unknown; tacticalValidationAttempted?: boolean };
type SavedIntelligencePolicy = IntelligencePolicy & { tacticalWeights?: ClassPSOProfile; tacticalProfileId?: string };
type SavedIntelligence = CampaignIntelligence & {
  policy: SavedIntelligencePolicy;
  previousPolicy?: SavedIntelligencePolicy;
  tacticalRevisions?: unknown;
  pendingTactics?: unknown;
};
type SavedCampaign = CampaignState & {
  lastBestAiWeights?: ClassPSOProfile;
  lastBestPlayerWeights?: ClassPSOProfile;
  intelligence?: SavedIntelligence;
};

function migrateIntelligence(saved?: SavedIntelligence): CampaignIntelligence | undefined {
  if (!saved?.policy) return undefined;
  const { tacticalRevisions, pendingTactics, policy, previousPolicy, pendingStrategies, lastUpdate, ...current } = saved;
  const migrateElite = ({ tacticalProfileId, ...entry }: EliteStrategy & { tacticalProfileId?: string }) => entry;
  const migratePolicy = ({ tacticalWeights, tacticalProfileId, ...entry }: SavedIntelligencePolicy) =>
    ({ ...entry, archive: (entry.archive ?? []).map(migrateElite) });
  const { tacticalEvaluated, ...review } = (lastUpdate ?? {}) as Partial<NonNullable<CampaignIntelligence['lastUpdate']>> &
    { tacticalEvaluated?: number };
  return {
    ...current, policy: migratePolicy(policy), previousPolicy: previousPolicy && migratePolicy(previousPolicy),
    pendingStrategies: (pendingStrategies ?? []).map(migrateElite),
    lastUpdate: lastUpdate ? review as CampaignIntelligence['lastUpdate'] : undefined,
  };
}

function migratePsoResult(saved: PSOResultPayload | null | undefined): PSOResultPayload | null {
  if (!saved?.shared || !saved.sharedMemory || !saved.sharedProfile) return null;
  const { shared, sharedMemory, sharedProfile, cacheHits, cacheMisses, battlesSimulated, elapsedMs, cutoffReason } = saved;
  return { shared, sharedMemory: recoverSharedTacticalMemory(sharedMemory), sharedProfile, cacheHits, cacheMisses,
    battlesSimulated, elapsedMs, cutoffReason };
}

function migrateExplanation(saved: BattleExplanation | null | undefined): BattleExplanation | null {
  if (!saved) return null;
  const { himReport, psoInsights, ...explanation } = saved;
  const oldReport = himReport as (Partial<NonNullable<BattleExplanation['himReport']>> & { enemyPso?: HimIntelBlock }) | undefined;
  const sharedPso = oldReport?.sharedPso ?? oldReport?.enemyPso;
  const { playerWeightChanges, ...insights } = (psoInsights ?? {}) as Partial<NonNullable<BattleExplanation['psoInsights']>> &
    { playerWeightChanges?: unknown };
  return {
    ...explanation,
    psoInsights: psoInsights ? insights as BattleExplanation['psoInsights'] : undefined,
    himReport: oldReport?.ga && sharedPso && oldReport.telemetry
      ? { ga: oldReport.ga, sharedPso, telemetry: oldReport.telemetry } : undefined,
  };
}

function migrateLog(log: SavedYearLog, saveVersion: number): YearLog {
  const { tacticalRevision, tacticalValidationAttempted, ...current } = log;
  const battlefieldVersion = log.battlefieldVersion ?? saveVersion;
  const source = log.formationBattlefieldVersion ?? battlefieldVersion;
  const next: YearLog = {
    ...current,
    battlefieldVersion,
    playerWeights: clonePSOProfile(log.playerWeights ?? getDefaultPSOProfile()),
    aiWeights: clonePSOProfile(log.aiWeights ?? getDefaultPSOProfile()),
  };
  if (!supportsDeployment(source)) return next;
  const player = migrateFormation(log.playerFormation, 'player', source);
  const ai = migrateFormation(log.aiFormation, 'ai', source);
  if (!player || !ai) return { ...next, formationBattlefieldVersion: undefined };
  const disambiguatedAi = disambiguateCrossTeamIds(player, ai);

  return {
    ...next,
    playerFormation: player,
    aiFormation: disambiguatedAi,
    formationBattlefieldVersion: BATTLEFIELD_CONFIG.version,
    originalDeployment: log.originalDeployment ?? (source !== BATTLEFIELD_CONFIG.version
      ? { playerFormation: log.playerFormation, aiFormation: log.aiFormation }
      : undefined),
  };
}

export function migrateCampaignState(parsed: SavedCampaign): CampaignState | null {
  const sourceVersion = parsed.battlefieldVersion ?? LEGACY_BATTLEFIELD.version;
  if (!supportsDeployment(sourceVersion)) return null;

  const legacy = sourceVersion !== BATTLEFIELD_CONFIG.version || parsed.rulesVersion !== COMBAT_RULES_VERSION;
  const incompatible: NonNullable<CampaignState['incompatibleDeployments']>['formations'] = {};
  const formations = {
    playerFormation: 'player',
    lastYearPlayerFormation: 'player',
    aiFormation: 'ai',
    lastKnownAiFormation: 'ai',
  } as const;
  const { lastBestAiWeights, lastBestPlayerWeights, intelligence, ...deployments } = parsed;
  for (const field of Object.keys(formations) as (keyof typeof formations)[]) {
    const units = parsed[field] ?? [];
    const migrated = migrateFormation(units, formations[field], sourceVersion);
    deployments[field] = migrated ?? [];
    if (migrated === null) incompatible[field] = units;
  }

  const untouchedLegacyStart = sourceVersion === LEGACY_BATTLEFIELD.version && parsed.epoch === 1 && parsed.year === 1 && parsed.phase === 'PLAN' &&
    !parsed.currentEpochLogs?.length && deployments.playerFormation.length > 0 &&
    deployments.playerFormation.every((unit) => unit.id.startsWith('p_init_')) &&
    deployments.aiFormation.every((unit) => unit.id.startsWith('ai_init_'));
  if (untouchedLegacyStart) {
    deployments.playerFormation = [];
    deployments.lastYearPlayerFormation = [];
    deployments.aiFormation = [];
    deployments.lastKnownAiFormation = [];
  } else {
    deployments.aiFormation = disambiguateCrossTeamIds(deployments.playerFormation, deployments.aiFormation);
    deployments.lastKnownAiFormation = disambiguateCrossTeamIds(
      deployments.lastYearPlayerFormation,
      deployments.lastKnownAiFormation
    );
  }

  const currentEpochLogs = (parsed.currentEpochLogs ?? []).map((log) => migrateLog(log, sourceVersion));
  const trainingHistory = (parsed.trainingHistory ?? []).map((log) => migrateLog(log, sourceVersion));
  const result = parsed.lastBattleResult;
  const archivedResult = result ? {
    ...result,
    battlefieldVersion: result.battlefieldVersion ?? sourceVersion,
    finalUnits: result.finalUnits.map(archiveBattleUnit),
    snapshots: undefined,
  } : null;
  let phase = parsed.phase;
  if (phase === 'AI_PREPARING' || phase === 'PSO_TUNING') phase = 'PLAN';
  if (phase === 'BATTLE') {
    if (currentEpochLogs.some((log) => log.year === parsed.year && log.seed === result?.seed)) phase = 'RESULT';
    else if (legacy || !supportsCombatPolicy(parsed.battleCombatPolicy) ||
      !deployments.playerFormation.length || !deployments.aiFormation.length) phase = 'PLAN';
  }

  return {
    ...deployments,
    sharedTactics: recoverSharedTacticalMemory(parsed.sharedTactics, legacy ? [] : [
      lastBestAiWeights ?? intelligence?.policy.tacticalWeights ?? parsed.aiWeights,
      lastBestPlayerWeights ?? parsed.playerWeights,
    ]),
    intelligence: migrateIntelligence(intelligence),
    playerFaction: parsed.playerFaction === 'machine' ? 'machine' : 'magic',
    battlefieldVersion: BATTLEFIELD_CONFIG.version,
    rulesVersion: COMBAT_RULES_VERSION,
    incompatibleDeployments: Object.keys(incompatible).length > 0
      ? { battlefieldVersion: sourceVersion, formations: incompatible }
      : parsed.incompatibleDeployments,
    phase,
    playerWeights: clonePSOProfile(parsed.playerWeights ?? getDefaultPSOProfile()),
    aiWeights: clonePSOProfile(parsed.aiWeights ?? getDefaultPSOProfile()),
    currentEpochLogs,
    trainingHistory,
    lastBattleResult: archivedResult,
    lastGaStats: legacy ? null : parsed.lastGaStats,
    lastPsoStats: legacy ? null : migratePsoResult(parsed.lastPsoStats),
    lastExplanation: legacy ? null : migrateExplanation(parsed.lastExplanation),
    narrativeHistory: normalizeNarrativeHistory(parsed.narrativeHistory),
    balanceStats: legacy ? createEmptyBalanceStats() : parsed.balanceStats,
  };
}

function parseMigratedCampaign(rawCampaign: unknown): CampaignState | null {
  if (!rawCampaign || typeof rawCampaign !== 'object') return null;
  const candidate = rawCampaign as CampaignState;
  if (typeof candidate.epoch !== 'number' || typeof candidate.year !== 'number') {
    return null;
  }
  return migrateCampaignState(candidate);
}

function writeSaveSlotsMap(slots: Record<SaveSlotId, SaveSlotSummary>): void {
  try {
    localStorage.setItem(SAVE_SLOTS_KEY, JSON.stringify(slots));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function loadSaveSlots(): Record<SaveSlotId, SaveSlotSummary> {
  const slots = createEmptySaveSlotMap();
  try {
    const rawSlots = localStorage.getItem(SAVE_SLOTS_KEY);
    if (rawSlots) {
      const parsed = JSON.parse(rawSlots) as Partial<Record<string, Partial<SaveSlotSummary>>>;
      for (const slotId of SAVE_SLOT_IDS) {
        const entry = parsed?.[String(slotId)];
        if (!entry) continue;
        const magic = parseMigratedCampaign(entry.magic);
        const machine = parseMigratedCampaign(entry.machine);
        const stampedMagic = magic ? { ...magic, slotId, playerFaction: 'magic' as const } : null;
        const stampedMachine = machine ? { ...machine, slotId, playerFaction: 'machine' as const } : null;
        const highestEpochCleared = Math.max(
          typeof entry.highestEpochCleared === 'number' ? entry.highestEpochCleared : 0,
          getCampaignClearedEpoch(stampedMagic),
          getCampaignClearedEpoch(stampedMachine)
        );
        const machineUnlocked = Boolean(entry.machineUnlocked) || highestEpochCleared >= MACHINE_UNLOCK_REQUIRED_EPOCH;
        const prologueWatched = Boolean(entry.prologueWatched || stampedMagic);
        const lastPlayedFaction: PlayerFaction | null =
          entry.lastPlayedFaction === 'machine' && stampedMachine
            ? 'machine'
            : entry.lastPlayedFaction === 'magic' && stampedMagic
              ? 'magic'
              : stampedMagic
                ? 'magic'
                : stampedMachine
                  ? 'machine'
                  : null;
        slots[slotId] = {
          slotId,
          machineUnlocked,
          prologueWatched,
          highestEpochCleared,
          lastPlayedFaction,
          lastPlayedAt: typeof entry.lastPlayedAt === 'number' ? entry.lastPlayedAt : null,
          magic: stampedMagic,
          machine: stampedMachine,
        };
      }
      return slots;
    }

    // Migrate pre-existing single-campaign save cleanly into Slot 1 on first load
    const legacyCampaign = loadCampaignState();
    if (legacyCampaign) {
      const faction: PlayerFaction = legacyCampaign.playerFaction === 'machine' ? 'machine' : 'magic';
      const stamped: CampaignState = { ...legacyCampaign, slotId: 1, playerFaction: faction };
      const highestEpochCleared = getCampaignClearedEpoch(stamped);
      slots[1] = {
        slotId: 1,
        machineUnlocked: highestEpochCleared >= MACHINE_UNLOCK_REQUIRED_EPOCH,
        prologueWatched: faction === 'magic',
        highestEpochCleared,
        lastPlayedFaction: faction,
        lastPlayedAt: Date.now(),
        magic: faction === 'magic' ? stamped : null,
        machine: faction === 'machine' ? stamped : null,
      };
      writeSaveSlotsMap(slots);
    }
  } catch {
    return createEmptySaveSlotMap();
  }
  return slots;
}

export function markSlotPrologueWatched(
  slotId: SaveSlotId
): Record<SaveSlotId, SaveSlotSummary> {
  const slots = loadSaveSlots();
  const prev = slots[slotId] ?? createEmptySaveSlot(slotId);
  slots[slotId] = {
    ...prev,
    prologueWatched: true,
  };
  writeSaveSlotsMap(slots);
  return slots;
}

export function saveCampaignToSlot(
  slotId: SaveSlotId,
  state: CampaignState
): Record<SaveSlotId, SaveSlotSummary> {
  const slots = loadSaveSlots();
  const prev = slots[slotId];
  const faction: PlayerFaction = state.playerFaction === 'machine' ? 'machine' : 'magic';
  const sanitized: CampaignState = {
    ...sanitizeCampaignForSave(state),
    slotId,
    playerFaction: faction,
  };
  const nextMagic = faction === 'magic' ? sanitized : prev.magic;
  const nextMachine = faction === 'machine' ? sanitized : prev.machine;
  const highestEpochCleared = Math.max(
    prev.highestEpochCleared,
    getCampaignClearedEpoch(nextMagic),
    getCampaignClearedEpoch(nextMachine)
  );
  slots[slotId] = {
    slotId,
    machineUnlocked: prev.machineUnlocked || highestEpochCleared >= MACHINE_UNLOCK_REQUIRED_EPOCH,
    prologueWatched: Boolean(prev.prologueWatched || nextMagic),
    highestEpochCleared,
    lastPlayedFaction: faction,
    lastPlayedAt: Date.now(),
    magic: nextMagic,
    machine: nextMachine,
  };
  writeSaveSlotsMap(slots);
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota errors
  }
  return slots;
}

export function clearSaveSlot(slotId: SaveSlotId): Record<SaveSlotId, SaveSlotSummary> {
  const slots = loadSaveSlots();
  slots[slotId] = createEmptySaveSlot(slotId);
  writeSaveSlotsMap(slots);
  try {
    const active = loadCampaignState();
    if (active?.slotId === slotId) {
      localStorage.removeItem(SAVE_KEY);
    }
  } catch {
    // Ignore
  }
  return slots;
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

function migrateSettings(saved: Partial<GameSettings> & { autoTunePlayer?: boolean }): GameSettings {
  const { autoTunePlayer, ...current } = saved;
  const defaults = getDefaultSettings();
  const merged = { ...defaults, ...current };
  merged.soundEnabled = current.soundEnabled === true;
  for (const key of ['masterVolume', 'musicVolume', 'effectsVolume'] as const) {
    const level = merged[key];
    merged[key] = Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : defaults[key];
  }
  merged.applySharedTacticsToPlayer = typeof current.applySharedTacticsToPlayer === 'boolean'
    ? current.applySharedTacticsToPlayer : autoTunePlayer !== false;
  if (merged.animationSpeed !== 1 && merged.animationSpeed !== 2) merged.animationSpeed = 2;
  return merged;
}

export function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return getDefaultSettings();
    return migrateSettings(JSON.parse(raw));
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
      settings: parsed.settings ? migrateSettings(parsed.settings) : undefined,
    };
  } catch {
    return null;
  }
}
