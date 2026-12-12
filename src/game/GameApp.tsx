import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import '../styles/campaignSummary.css';
import { canReplayBattle, getPlaybackEndIndex, getPlaybackSnapshot } from './components/battlePlayback';
import { getArenaHexAtPointer } from './components/battlefieldLayout';
import { EpochSummaryScreen } from './components/EpochSummaryScreen';
import {
  FloatingBattleDock,
  FloatingCornerActions,
  TopCenterEpochHud,
} from './components/FloatingBattleControls';
import { HexBoardCanvas, HoverUnitInfo } from './components/HexBoardCanvas';
import {
  ConfirmHomeModal,
  ConfirmRestartModal,
  SettingsModal,
  TutorialOverlay,
} from './components/Modals';
import { ResultPanel } from './components/ResultPanel';
import { SynergyColumn } from './components/SynergyColumn';
import { ArmyPresetId, TarotPrepFooter } from './components/TarotPrepFooter';
import type { BenchDiscardEvent } from './components/SpriteBench';
import { TitleScreen } from './components/TitleScreen';
import { UnitTooltip } from './components/UnitTooltip';
import { ValorRefundOverlay, type CurrencyFlightBurst } from './components/ValorRefundOverlay';
import { preloadScreenAssets } from './components/unitSprites';
import { ARENA_CANVAS_H, ARENA_CANVAS_W, gameAxialToArenaPixel } from '../engine/hexArenaBoard';
import { registerPixelButtonCssVars } from './engine/pixelButtonSprites';
import { registerPixelPanelCssVars } from './engine/pixelPanelSprites';
import { runGAInWorker, runPSOInWorker } from './engine/aiWorkerClient';
import { CAMPAIGN_CONTROLLERS, replayControllers } from './engine/combat/controllerPolicy';
import {
  TIER_BONUSES,
  clonePSOProfile,
  getDefaultPSOProfile,
} from './engine/classes';
import {
  autoFillFormation,
  cloneFormation,
  getInvestedValor,
  getSpaceCapForYear,
  getUpgradeCostToNextTier,
  getUsedSpace,
  nextUnitId,
  validateFormation,
} from './engine/economy';
import { buildBattleExplanation } from './engine/explainer';
import {
  getArenaLayoutForFaction,
  getClassNameForSide,
  getFactionCurrencyLabel,
  getTierNameForSide,
} from './engine/factions';
import { getEpochWinner } from './engine/epochChronicle';
import { advanceEpoch, advanceYear, applyBattleOutcome, canAdvanceEpoch, createYearLog, isEpochComplete, retryEpoch, retryYear } from './campaign/progression';
import { useEpochIntelligence } from './campaign/useEpochIntelligence';
import { applyGAPolicy, applyPSOPolicy, campaignPolicy } from './engine/optimization/intelligencePolicy';
import { legalDeployment } from './engine/optimization/strategy';
import { BATTLEFIELD_CONFIG, isHexInTeamZone, offsetToAxial } from './engine/hex';
import {
  clearSaveSlot,
  createInitialCampaignState,
  loadCampaignState,
  loadSaveSlots,
  loadSettings,
  markSlotPrologueWatched,
  saveCampaignState,
  saveCampaignToSlot,
  saveSettings,
} from './engine/persistence';
import { runBattleSimulation } from './engine/simulator';
import { playEpochChronicleSound, playPlaceSound, playUpgradeSound, playVictorySound } from './engine/sound';
import {
  BattleResult,
  BattleSnapshot,
  CampaignState,
  DamageMeterEntry,
  Difficulty,
  GameSettings,
  PlacedUnit,
  PlayerFaction,
  SaveSlotId,
  SaveSlotSummary,
  Tier,
  UnitClassId,
  YearLog,
} from './engine/types';

registerPixelButtonCssVars();
registerPixelPanelCssVars();

const CodexScreen = lazy(async () => {
  const { CodexScreen } = await import('./components/codex/CodexScreen');
  return { default: CodexScreen };
});

const ProloguePlayer = lazy(async () => {
  const { ProloguePlayer } = await import('./prologue/ProloguePlayer');
  return { default: ProloguePlayer };
});

type PrologueSessionState =
  | { mode: 'manual' }
  | { mode: 'first_play'; slotId: SaveSlotId; pendingCampaign: CampaignState }
  | null;

function dropDifficultyTier(d: Difficulty): Difficulty {
  if (d === 'hard') return 'normal';
  return 'easy';
}

export function GameApp() {
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [saveSlots, setSaveSlots] = useState<Record<SaveSlotId, SaveSlotSummary>>(() => loadSaveSlots());
  const [savedSnapshot, setSavedSnapshot] = useState<CampaignState | null>(() => loadCampaignState());
  const [campaign, setCampaign] = useState<CampaignState>(() => {
    const existing = loadCampaignState();
    const init = existing ?? createInitialCampaignState(false);
    return { ...init, screen: 'TITLE' };
  });
  const playerFaction: PlayerFaction = campaign.playerFaction ?? 'magic';
  const arenaLayout = getArenaLayoutForFaction(playerFaction);
  const currencyLabel = getFactionCurrencyLabel(playerFaction);

  // Planning Undo/Redo & Selection
  const [undoStack, setUndoStack] = useState<PlacedUnit[][]>([]);
  const [redoStack, setRedoStack] = useState<PlacedUnit[][]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [armedBenchClass, setArmedBenchClass] = useState<UnitClassId | null>(null);
  const [benchDragPointerId, setBenchDragPointerId] = useState<number | null>(null);
  // Pure UI hover tooltip state
  const [hoverInfo, setHoverInfo] = useState<HoverUnitInfo | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Portal Analysis & Battle Intro Coordination
  const [analysisWorkerDone, setAnalysisWorkerDone] = useState(false);
  const [battleIntroDone, setBattleIntroDone] = useState(true);
  const portalAnalysisResolverRef = useRef<(() => void) | null>(null);
  const pipelineRunIdRef = useRef(0);
  const pipelineAbortRef = useRef<AbortController | null>(null);

  // Battle Playback & Replay
  const [activeBattle, setActiveBattle] = useState<BattleResult | null>(null);
  const [tickIndex, setTickIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [victoryCelebration, setVictoryCelebration] = useState(false);
  const [revealChronicle, setRevealChronicle] = useState(false);
  const [battleSpeed, setBattleSpeed] = useState<0.5 | 1 | 2>(() =>
    settings.animationSpeed === 2 ? 2 : 1
  );
  const [isReplayMode, setIsReplayMode] = useState(false);
  const campaignBeforeReplay = useRef<CampaignState | null>(null);
  const [chronicleReplayYear, setChronicleReplayYear] = useState<number>();

  // Modals, Damage Meter & Tutorial
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [damageMeterOpen, setDamageMeterOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState<boolean | null>(null);
  const [restartConfirmOpen, setRestartConfirmOpen] = useState(false);
  const [homeConfirmOpen, setHomeConfirmOpen] = useState(false);
  const [tutorialStep, setTutorialStep] = useState<number | null>(null);
  const [prologueSession, setPrologueSession] = useState<PrologueSessionState>(null);
  const prologueSessionRef = useRef<PrologueSessionState>(null);
  prologueSessionRef.current = prologueSession;
  const [boardDragState, setBoardDragState] = useState<{
    unitId: string;
    overBench: boolean;
  } | null>(null);
  const [benchDiscardEvent, setBenchDiscardEvent] = useState<BenchDiscardEvent | null>(null);
  const discardSeqRef = useRef(0);
  const [currencyBursts, setCurrencyBursts] = useState<CurrencyFlightBurst[]>([]);
  const [valorPulseKey, setValorPulseKey] = useState(0);
  const burstSeqRef = useRef(0);

  useEffect(() => {
    if (campaign.screen !== 'GAME' || campaign.phase !== 'PLAN') {
      setBenchDiscardEvent(null);
      setBoardDragState(null);
      setCurrencyBursts([]);
      setValorPulseKey(0);
    }
  }, [campaign.screen, campaign.phase]);

  const handleBenchDiscardComplete = useCallback((key: number) => {
    setBenchDiscardEvent((prev) => (prev?.key === key ? null : prev));
  }, []);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  useEffect(() => () => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
  }, []);

  const spawnCurrencyFlight = useCallback(
    (
      unit: PlacedUnit,
      count: number,
      origin?: { source: 'bench_drop'; clientX: number; clientY: number }
    ) => {
      if (count <= 0 || typeof document === 'undefined') return;
      const counterEl = document.querySelector<HTMLElement>(
        '[data-valor-counter="true"]'
      );
      if (!counterEl) return;
      const targetRect = counterEl.getBoundingClientRect();
      const targetX = targetRect.left + targetRect.width / 2;
      const targetY = targetRect.top + targetRect.height / 2;

      let startX = targetX;
      let startY = targetY;

      if (origin?.source === 'bench_drop') {
        startX = origin.clientX;
        startY = origin.clientY;
      } else {
        const boardCanvas = document.querySelector<HTMLCanvasElement>(
          '[data-tutorial-target="board-canvas"] canvas'
        );
        if (boardCanvas) {
          const rect = boardCanvas.getBoundingClientRect();
          const arenaPt = gameAxialToArenaPixel(unit.q, unit.r, arenaLayout);
          const canvasW = Math.max(1, boardCanvas.width || ARENA_CANVAS_W);
          const canvasH = Math.max(1, boardCanvas.height || ARENA_CANVAS_H);
          startX = rect.left + (arenaPt.x / canvasW) * rect.width;
          startY = rect.top + (arenaPt.y / canvasH) * rect.height;
        }
      }

      const id = ++burstSeqRef.current;
      setCurrencyBursts((prev) => [
        ...prev,
        {
          id,
          kind: playerFaction === 'machine' ? 'chips' : 'valor',
          startX,
          startY,
          targetX,
          targetY,
          count,
        },
      ]);
    },
    [arenaLayout, playerFaction]
  );

  const clearHoverImmediately = useCallback(() => {
    setHoverInfo(null);
  }, []);

  const handleHoverUnit = useCallback((next: HoverUnitInfo | null) => {
    setHoverInfo(next);
  }, []);

  useEffect(() => {
    clearHoverImmediately();
    if (campaign.phase !== 'BATTLE') {
      setRestartConfirmOpen(false);
    }
  }, [campaign.phase, clearHoverImmediately]);

  useEffect(() => {
    if (boardDragState || settingsOpen || helpOpen || restartConfirmOpen || homeConfirmOpen) {
      clearHoverImmediately();
    }
  }, [
    boardDragState,
    settingsOpen,
    helpOpen,
    restartConfirmOpen,
    homeConfirmOpen,
    clearHoverImmediately,
  ]);

  useEffect(() => {
    const onDragStart = () => clearHoverImmediately();
    const onBlur = () => clearHoverImmediately();
    const onDocPointerLeave = () => clearHoverImmediately();
    window.addEventListener('dragstart', onDragStart, true);
    window.addEventListener('blur', onBlur);
    document.addEventListener('pointerleave', onDocPointerLeave);
    return () => {
      window.removeEventListener('dragstart', onDragStart, true);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('pointerleave', onDocPointerLeave);
    };
  }, [clearHoverImmediately]);

  useEffect(() => {
    if (campaign.screen !== 'GAME') {
      clearHoverImmediately();
      setRestartConfirmOpen(false);
      setHomeConfirmOpen(false);
      setCurrencyBursts([]);
      setVictoryCelebration(false);
      pipelineRunIdRef.current += 1;
      pipelineAbortRef.current?.abort();
      portalAnalysisResolverRef.current?.();
      portalAnalysisResolverRef.current = null;
    }
  }, [campaign.screen, clearHoverImmediately]);

  useEffect(() => () => pipelineAbortRef.current?.abort(), []);

  useEffect(() => {
    if (campaign.phase !== 'PLAN') {
      setCurrencyBursts([]);
    }
  }, [campaign.phase]);

  const waitForPortalAnalysisDone = useCallback(() => {
    return new Promise<void>((resolve) => {
      portalAnalysisResolverRef.current?.();
      portalAnalysisResolverRef.current = resolve;
    });
  }, []);

  const handlePortalAnalysisComplete = useCallback(() => {
    const resolve = portalAnalysisResolverRef.current;
    portalAnalysisResolverRef.current = null;
    resolve?.();
  }, []);

  const handleBattleIntroComplete = useCallback(() => {
    setBattleIntroDone(true);
  }, []);

  // Persist settings
  const updateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next: GameSettings = { ...prev, ...patch };
      if (next.animationSpeed !== 1 && next.animationSpeed !== 2) {
        next.animationSpeed = 2;
      }
      saveSettings(next);
      if (patch.animationSpeed) {
        setBattleSpeed(next.animationSpeed);
      }
      return next;
    });
  }, []);

  // Color-blind theme attribute is scoped directly to the .mm-app wrapper below.

  // Autosave campaign when in GAME or EPOCH_SUMMARY
  useEffect(() => {
    if (campaign.screen !== 'TITLE' && !isReplayMode) {
      saveCampaignState(campaign);
      setSavedSnapshot(campaign);
    }
  }, [campaign, isReplayMode]);

  useEffect(() => {
    if (campaign.screen === 'TITLE') {
      setSaveSlots(loadSaveSlots());
      setSavedSnapshot(loadCampaignState());
    }
  }, [campaign.screen]);

  // Selective screen-based preloading (never load unused studio/audio/heavy sheets upfront)
  useEffect(() => {
    if (campaign.screen === 'TITLE') {
      void preloadScreenAssets('TITLE');
    } else if (campaign.phase === 'BATTLE' || campaign.phase === 'RESULT') {
      void preloadScreenAssets('BATTLE');
    } else {
      void preloadScreenAssets('PLAN');
    }
  }, [campaign.screen, campaign.phase]);

  const effectiveDifficulty: Difficulty = useMemo(() => {
    if (campaign.effectiveDifficultyDrop) {
      return dropDifficultyTier(settings.difficulty);
    }
    return settings.difficulty;
  }, [campaign.effectiveDifficultyDrop, settings.difficulty]);
  const { update: intelligenceUpdate, pending: intelligencePending } = useEpochIntelligence(campaign, settings.difficulty, isReplayMode, setCampaign);

  const spaceCap = getSpaceCapForYear(campaign.year);
  const usedSpace = getUsedSpace(campaign.playerFormation);
  const investedValor = getInvestedValor(campaign.playerFormation);
  const availableValor = campaign.playerValorEarned - investedValor;

  const validationIssues = useMemo(
    () =>
      validateFormation(
        campaign.playerFormation,
        'player',
        spaceCap,
        campaign.playerValorEarned
      ),
    [campaign.playerFormation, spaceCap, campaign.playerValorEarned]
  );

  const warningUnitIds = useMemo(() => {
    const ids = new Set<string>();
    for (const iss of validationIssues) {
      if (iss.code === 'OVER_SPACE' || iss.code === 'OVER_VALOR') continue;
      for (const id of iss.unitIds) ids.add(id);
    }
    return ids;
  }, [validationIssues]);

  const selectedPlacedUnit = useMemo(
    () => campaign.playerFormation.find((u) => u.id === selectedUnitId) ?? null,
    [campaign.playerFormation, selectedUnitId]
  );

  // Planning mutation helper with Undo/Redo support
  const applyFormationChange = useCallback((nextFormation: PlacedUnit[]) => {
    setCampaign((prev) => {
      setUndoStack((u) => [...u.slice(-29), cloneFormation(prev.playerFormation)]);
      setRedoStack([]);
      return {
        ...prev,
        playerFormation: nextFormation,
      };
    });
  }, []);

  const handleUndo = useCallback(() => {
    if (campaign.phase !== 'PLAN' || undoStack.length === 0) return;
    const prevForm = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, cloneFormation(campaign.playerFormation)]);
    setCampaign((c) => ({ ...c, playerFormation: prevForm }));
  }, [campaign.phase, campaign.playerFormation, undoStack]);

  const handleRedo = useCallback(() => {
    if (campaign.phase !== 'PLAN' || redoStack.length === 0) return;
    const nextForm = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, cloneFormation(campaign.playerFormation)]);
    setCampaign((c) => ({ ...c, playerFormation: nextForm }));
  }, [campaign.phase, campaign.playerFormation, redoStack]);

  const handlePlaceNewUnit = useCallback(
    (classId: UnitClassId, q: number, r: number) => {
      if (campaign.phase !== 'PLAN') return;
      if (!isHexInTeamZone(q, r, 'player')) {
        showToast('Units cannot be placed in the Neutral Zone or AI Zone.');
        return;
      }
      const occupant = campaign.playerFormation.find((u) => u.q === q && u.r === r);
      if (occupant) {
        showToast('Hex is already occupied.');
        return;
      }
      const existingIds = new Set([
        ...campaign.playerFormation.map((u) => u.id),
        ...campaign.aiFormation.map((u) => u.id),
        ...campaign.lastKnownAiFormation.map((u) => u.id),
      ]);
      const newUnit: PlacedUnit = {
        id: nextUnitId('p', existingIds),
        classId,
        tier: 1,
        q,
        r,
      };
      applyFormationChange([...campaign.playerFormation, newUnit]);
      setSelectedUnitId(newUnit.id);
      setArmedBenchClass(null);
      playPlaceSound(settings.soundEnabled);
    },
    [campaign.phase, campaign.playerFormation, campaign.aiFormation, campaign.lastKnownAiFormation, applyFormationChange, showToast, settings.soundEnabled]
  );

  const handleBenchDrop = useCallback(
    (classId: UnitClassId, clientX: number, clientY: number) => {
      const hex = getArenaHexAtPointer(clientX, clientY, arenaLayout);
      if (hex) handlePlaceNewUnit(classId, hex.q, hex.r);
    },
    [handlePlaceNewUnit, arenaLayout]
  );

  const handleMoveUnit = useCallback(
    (unitId: string, q: number, r: number) => {
      if (campaign.phase !== 'PLAN') return;
      if (!isHexInTeamZone(q, r, 'player')) return;
      const occupant = campaign.playerFormation.find((u) => u.q === q && u.r === r && u.id !== unitId);
      const moving = campaign.playerFormation.find((u) => u.id === unitId);
      if (!moving) return;

      let next: PlacedUnit[];
      if (occupant) {
        // Swap positions cleanly
        next = campaign.playerFormation.map((u) => {
          if (u.id === unitId) return { ...u, q, r };
          if (u.id === occupant.id) return { ...u, q: moving.q, r: moving.r };
          return u;
        });
      } else {
        next = campaign.playerFormation.map((u) => (u.id === unitId ? { ...u, q, r } : u));
      }
      applyFormationChange(next);
      playPlaceSound(settings.soundEnabled);
    },
    [campaign.phase, campaign.playerFormation, applyFormationChange, settings.soundEnabled]
  );

  const handleRecallUnit = useCallback(
    (
      unitId: string,
      discardOrigin?: { source: 'bench_drop'; clientX: number; clientY: number }
    ) => {
      if (campaign.phase !== 'PLAN') return;
      const target = campaign.playerFormation.find((u) => u.id === unitId);
      if (!target) return;
      if (discardOrigin?.source === 'bench_drop') {
        setBenchDiscardEvent({
          key: ++discardSeqRef.current,
          classId: target.classId,
          clientX: discardOrigin.clientX,
          clientY: discardOrigin.clientY,
        });
      }
      const refund = TIER_BONUSES[target.tier].valorTotal;
      if (refund > 0) {
        spawnCurrencyFlight(target, refund, discardOrigin);
      }
      const next = campaign.playerFormation.filter((u) => u.id !== unitId);
      applyFormationChange(next);
      if (selectedUnitId === unitId) setSelectedUnitId(null);
      const tierName = getTierNameForSide(target.tier, 'player', playerFaction);
      const unitName = getClassNameForSide(target.classId, 'player', playerFaction);
      showToast(
        refund > 0
          ? `Recalled ${tierName} ${unitName} (+${refund} ${currencyLabel} refunded)`
          : `Recalled ${unitName}`
      );
    },
    [
      campaign.phase,
      campaign.playerFormation,
      playerFaction,
      currencyLabel,
      applyFormationChange,
      selectedUnitId,
      showToast,
      spawnCurrencyFlight,
    ]
  );

  const handleUpgradeUnit = useCallback(
    (unitId: string) => {
      if (campaign.phase !== 'PLAN') return;
      const target = campaign.playerFormation.find((u) => u.id === unitId);
      if (!target || target.tier >= 3) return;
      const nextTier = (target.tier + 1) as Tier;
      const nextTierName = getTierNameForSide(nextTier, 'player', playerFaction);
      const unitName = getClassNameForSide(target.classId, 'player', playerFaction);
      const cost = getUpgradeCostToNextTier(target.tier);
      if (availableValor < cost) {
        showToast(`Not enough ${currencyLabel} for ${nextTierName} (needs ${cost}).`);
        return;
      }
      const next = campaign.playerFormation.map((u) =>
        u.id === unitId ? { ...u, tier: nextTier } : u
      );
      applyFormationChange(next);
      playUpgradeSound(settings.soundEnabled);
      showToast(`Upgraded ${unitName} to ${nextTierName}`);
    },
    [campaign.phase, campaign.playerFormation, playerFaction, currencyLabel, availableValor, applyFormationChange, showToast, settings.soundEnabled]
  );

  const handleAutoFill = useCallback(() => {
    if (campaign.phase !== 'PLAN') return;
    const filled = autoFillFormation(spaceCap, campaign.playerValorEarned, 'player');
    applyFormationChange(filled);
    setSelectedUnitId(null);
    showToast(`Auto-filled balanced formation within Army Size and ${currencyLabel}.`);
  }, [campaign.phase, spaceCap, campaign.playerValorEarned, currencyLabel, applyFormationChange, showToast]);

  const handleCopyLastYear = useCallback(() => {
    if (campaign.phase !== 'PLAN' || campaign.lastYearPlayerFormation.length === 0) return;
    const usedIds = new Set([
      ...campaign.aiFormation.map((u) => u.id),
      ...campaign.lastKnownAiFormation.map((u) => u.id),
    ]);
    const copied = campaign.lastYearPlayerFormation.map((u) => {
      const id = nextUnitId('p', usedIds);
      usedIds.add(id);
      return {
        ...u,
        id,
      };
    });
    applyFormationChange(copied);
    setSelectedUnitId(null);
    showToast("Copied last Year's formation.");
  }, [campaign.phase, campaign.lastYearPlayerFormation, campaign.aiFormation, campaign.lastKnownAiFormation, applyFormationChange, showToast]);

  const handleClearBoard = useCallback(() => {
    if (campaign.phase !== 'PLAN') return;
    for (const unit of campaign.playerFormation) {
      const refund = TIER_BONUSES[unit.tier].valorTotal;
      if (refund > 0) {
        spawnCurrencyFlight(unit, refund);
      }
    }
    applyFormationChange([]);
    setSelectedUnitId(null);
  }, [campaign.phase, campaign.playerFormation, applyFormationChange, spawnCurrencyFlight]);

  const handleSelectPreset = useCallback(
    (preset: ArmyPresetId) => {
      if (campaign.phase !== 'PLAN') return;
      if (preset === 'auto') {
        handleAutoFill();
        return;
      }
      if (preset === 'last_year') {
        handleCopyLastYear();
        return;
      }

      const slots: Array<{ col: number; row: number; classId: UnitClassId }> =
        preset === 'vanguard'
          ? [
              { col: 2, row: 3, classId: 'knight' },
              { col: 2, row: 1, classId: 'barbarian' },
              { col: 0, row: 3, classId: 'archer' },
              { col: 2, row: 5, classId: 'knight' },
              { col: 1, row: 2, classId: 'barbarian' },
              { col: 0, row: 5, classId: 'mage' },
              { col: 1, row: 4, classId: 'knight' },
            ]
          : [
              { col: 2, row: 3, classId: 'knight' },
              { col: 0, row: 2, classId: 'mage' },
              { col: 0, row: 4, classId: 'archer' },
              { col: 2, row: 1, classId: 'knight' },
              { col: 0, row: 1, classId: 'mage' },
              { col: 0, row: 5, classId: 'archer' },
              { col: 1, row: 3, classId: 'barbarian' },
            ];

      const usedIds = new Set([
        ...campaign.aiFormation.map((u) => u.id),
        ...campaign.lastKnownAiFormation.map((u) => u.id),
      ]);
      const formation: PlacedUnit[] = slots.slice(0, spaceCap).map((slot) => {
        const { q, r } = offsetToAxial(slot.col, slot.row);
        const id = nextUnitId('p', usedIds);
        usedIds.add(id);
        return {
          id,
          classId: slot.classId,
          tier: 1,
          q,
          r,
        };
      });

      applyFormationChange(formation);
      setSelectedUnitId(null);
      setArmedBenchClass(null);
      playPlaceSound(settings.soundEnabled);
      showToast(
        preset === 'vanguard'
          ? 'Applied Iron Vanguard preset.'
          : 'Applied Arcane Volley preset.'
      );
    },
    [
      campaign.phase,
      campaign.aiFormation,
      campaign.lastKnownAiFormation,
      spaceCap,
      applyFormationChange,
      handleAutoFill,
      handleCopyLastYear,
      settings.soundEnabled,
      showToast,
    ]
  );

  // Finalize battle into RESULT phase
  const finalizeBattleResult = useCallback(
    (res: BattleResult, currentState: CampaignState, psoPayload?: typeof currentState.lastPsoStats) => {
      const playerWon = res.winner === 'player';

      const alreadyScored = currentState.currentEpochLogs.some((l) => l.year === currentState.year);
      const nextPWins = alreadyScored ? currentState.playerWins : currentState.playerWins + (playerWon ? 1 : 0);
      const nextAWins = alreadyScored ? currentState.aiWins : currentState.aiWins + (playerWon ? 0 : 1);
      const isEpochDone = isEpochComplete(currentState.year, nextPWins, nextAWins);
      const explanation = buildBattleExplanation({
        epoch: currentState.epoch,
        year: currentState.year,
        playerFormation: currentState.playerFormation,
        aiFormation: currentState.aiFormation,
        playerWeights: currentState.playerWeights,
        aiWeights: currentState.aiWeights,
        previousAiWeights: currentState.lastBestAiWeights,
        previousPlayerWeights: currentState.lastBestPlayerWeights,
        playerPsoEnabled: settings.autoTunePlayer,
        currentEpochLogs: currentState.currentEpochLogs,
        trainingHistory: currentState.trainingHistory,
        isOverclock: currentState.year === 5,
        seed: res.seed,
        aiValidated: psoPayload ? psoPayload.aiValidated : false,
        gaStats: currentState.lastGaStats,
        psoStats: psoPayload ?? currentState.lastPsoStats,
        telemetry: res.telemetry ?? null,
        battleResult: res,
        difficulty: effectiveDifficulty,
        narrativeHistory: currentState.narrativeHistory,
        winner: res.winner,
        isEpochFinished: isEpochDone,
        playerFaction: currentState.playerFaction ?? 'magic',
      });

      const yearLog = createYearLog(currentState, res);
      setCampaign((prev) => applyBattleOutcome(prev, yearLog, res, explanation));

      playVictorySound(settings.soundEnabled, playerWon);
    },
    [settings.soundEnabled, settings.autoTunePlayer, effectiveDifficulty]
  );

  // Start AI Preparing -> PSO Tuning -> Battle pipeline
  const handleStartYearPipeline = useCallback(async () => {
    if (campaign.phase !== 'PLAN' || validationIssues.length > 0 || pipelineAbortRef.current) return;

    setSelectedUnitId(null);
    setArmedBenchClass(null);
    setIsReplayMode(false);
    setBattleSpeed((prev) => (prev === 0.5 ? settings.animationSpeed : prev));
    setVictoryCelebration(false);
    const runId = ++pipelineRunIdRef.current;
    const controller = new AbortController();
    pipelineAbortRef.current = controller;
    const policy = campaignPolicy(campaign, settings.difficulty);
    const active = () => !controller.signal.aborted && pipelineRunIdRef.current === runId;
    const capacity = getSpaceCapForYear(campaign.year);
    const fallbackFormation = () => autoFillFormation(capacity, campaign.aiValorEarned, 'ai');

    try {
      // 1. AI PREPARING (H.I.M. eye GA analysis inside the Time Portal)
      setAnalysisWorkerDone(false);
      const gaAnimPromise = waitForPortalAnalysisDone();
      setCampaign((prev) => ({
        ...prev,
        phase: 'AI_PREPARING',
        lastYearPlayerFormation: cloneFormation(prev.playerFormation),
      }));

      const gaRes = await runGAInWorker(
        {
          ...applyGAPolicy(policy, campaign.trainingHistory),
          controllers: CAMPAIGN_CONTROLLERS,
          epoch: campaign.epoch,
          year: campaign.year,
          spaceCap: capacity,
          valorCap: campaign.aiValorEarned,
          difficulty: effectiveDifficulty,
          currentEpochLogs: campaign.currentEpochLogs,
          observedHistory: campaign.trainingHistory,
          opponentValorCap: campaign.playerValorEarned,
          seed: campaign.battleSeed + campaign.epoch * 1000 + campaign.year * 77,
        },
        () => {}, controller.signal
      ).catch(() => null);
      if (!active()) return;

      const scoredFormation = gaRes && legalDeployment(gaRes.formation, 'ai', capacity, campaign.aiValorEarned);
      const chosenAiFormation = scoredFormation ? gaRes.formation : fallbackFormation();
      setAnalysisWorkerDone(true);
      await gaAnimPromise;
      if (!active()) return;

      // 2. PSO TUNING (H.I.M. eye PSO analysis inside the Time Portal)
      setAnalysisWorkerDone(false);
      const psoAnimPromise = waitForPortalAnalysisDone();

      setCampaign((prev) => ({
        ...prev,
        aiFormation: chosenAiFormation,
        lastGaStats: scoredFormation ? gaRes : null,
        phase: 'PSO_TUNING',
      }));

      let nextAiWeights = effectiveDifficulty === 'easy' ? getDefaultPSOProfile() : policy.tacticalWeights;
      let nextPlayerWeights = settings.autoTunePlayer
        ? getDefaultPSOProfile()
        : clonePSOProfile(campaign.playerWeights);
      let psoStatsPayload: CampaignState['lastPsoStats'] = null;

      if (effectiveDifficulty !== 'easy') {
        const psoRes = await runPSOInWorker(
          {
            ...applyPSOPolicy(policy),
            controllers: CAMPAIGN_CONTROLLERS,
            playerFormation: campaign.playerFormation,
            aiFormation: chosenAiFormation,
            previousPlayerWeights: campaign.lastBestPlayerWeights,
            previousAiFormation: campaign.lastKnownAiFormation,
            previousPlayerFormation: [...campaign.trainingHistory, ...campaign.currentEpochLogs]
              .reverse()
              .find((log) => log.formationBattlefieldVersion === BATTLEFIELD_CONFIG.version)?.playerFormation,
            epoch: campaign.epoch,
            year: campaign.year,
            autoTunePlayer: settings.autoTunePlayer,
            difficulty: effectiveDifficulty,
            isOverclock: campaign.year === 5,
            seed: campaign.battleSeed + campaign.year * 313,
            campaignValidation: effectiveDifficulty === settings.difficulty ? {
              budgetMs: 850,
              revision: campaign.intelligence?.tacticalRevisions[0]?.revision ?? 0,
              previousProfileId: policy.tacticalProfileId,
              timestamp: Date.now(),
            } : undefined,
          },
          () => {}, controller.signal
        ).catch(() => null);
        if (!active()) return;
        if (psoRes) {
          nextAiWeights = psoRes.aiWeights;
          nextPlayerWeights = psoRes.playerWeights;
        }
        psoStatsPayload = psoRes;
      }

      setAnalysisWorkerDone(true);
      await psoAnimPromise;
      if (!active()) return;

      // 3. Run full deterministic simulation with snapshots & transition to BATTLE deployment intro
      const simResult = runBattleSimulation({
        playerFormation: campaign.playerFormation,
        aiFormation: chosenAiFormation,
        controllers: CAMPAIGN_CONTROLLERS,
        playerWeights: nextPlayerWeights,
        aiWeights: nextAiWeights,
        seed: campaign.battleSeed,
        isOverclock: campaign.year === 5,
        recordSnapshots: true,
        recordLogs: true,
        playerFaction,
      });

      setBattleIntroDone(false);
      setCampaign((prev) => ({
        ...prev,
        phase: 'BATTLE',
        aiFormation: chosenAiFormation,
        battleCombatPolicy: simResult.combatPolicy,
        aiWeights: nextAiWeights,
        playerWeights: nextPlayerWeights,
        lastPsoStats: psoStatsPayload,
      }));

      setActiveBattle(simResult);
      setTickIndex(0);
      setIsPlaying(true);
    } finally {
      if (pipelineAbortRef.current === controller) pipelineAbortRef.current = null;
    }
  }, [
    campaign,
    validationIssues.length,
    effectiveDifficulty,
    settings.autoTunePlayer,
    settings.difficulty,
    waitForPortalAnalysisDone,
  ]);

  const playbackEndIndex = activeBattle?.snapshots
    ? getPlaybackEndIndex(activeBattle.snapshots, window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    : -1;

  // Playback may finish a visual effect after the last combat snapshot.
  useEffect(() => {
    if (campaign.phase !== 'BATTLE' || !isPlaying || !activeBattle?.snapshots) return;
    if (!battleIntroDone && tickIndex === 0) return;

    if (tickIndex >= playbackEndIndex) {
      setIsPlaying(false);
      if (!isReplayMode) {
        const finalSnap = getPlaybackSnapshot(activeBattle.snapshots, playbackEndIndex);
        const hasWinnerSurvivors =
          finalSnap?.units.some((u) => u.alive && u.team === activeBattle.winner) ?? false;
        const reduced =
          typeof window !== 'undefined' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (hasWinnerSurvivors && !reduced) {
          setVictoryCelebration(true);
        } else {
          finalizeBattleResult(activeBattle, campaign, campaign.lastPsoStats);
        }
      }
      return;
    }

    const delayMs =
      tickIndex === 0
        ? Math.max(80, Math.round(220 / battleSpeed))
        : Math.max(12, Math.round(50 / battleSpeed));
    const id = window.setTimeout(() => {
      setTickIndex((prev) => Math.min(playbackEndIndex, prev + 1));
    }, delayMs);

    return () => window.clearTimeout(id);
  }, [
    campaign,
    isPlaying,
    battleIntroDone,
    activeBattle,
    tickIndex,
    playbackEndIndex,
    battleSpeed,
    isReplayMode,
    finalizeBattleResult,
  ]);

  // Hold for 1.5s on the unobstructed battlefield so surviving winners play their victory animation before results appear.
  useEffect(() => {
    if (!victoryCelebration || campaign.phase !== 'BATTLE' || !activeBattle || isReplayMode) return;
    const id = window.setTimeout(() => {
      setVictoryCelebration(false);
      finalizeBattleResult(activeBattle, campaign, campaign.lastPsoStats);
    }, 1500);
    return () => window.clearTimeout(id);
  }, [victoryCelebration, campaign, activeBattle, isReplayMode, finalizeBattleResult]);

  const handleSkipToResult = useCallback(() => {
    if (!activeBattle?.snapshots) return;
    setVictoryCelebration(false);
    setBattleIntroDone(true);
    setIsPlaying(false);
    setTickIndex(playbackEndIndex);
    if (!isReplayMode) {
      finalizeBattleResult(activeBattle, campaign, campaign.lastPsoStats);
    }
  }, [activeBattle, playbackEndIndex, isReplayMode, finalizeBattleResult, campaign]);

  const handleRestartBattle = useCallback(
    (newSeed?: number) => {
      const seedToUse = newSeed ?? campaign.battleSeed;
      const simResult = runBattleSimulation({
        playerFormation: campaign.playerFormation,
        aiFormation: campaign.aiFormation,
        controllers: replayControllers(campaign.battleCombatPolicy),
        playerWeights: campaign.playerWeights,
        aiWeights: campaign.aiWeights,
        seed: seedToUse,
        isOverclock: campaign.year === 5,
        recordSnapshots: true,
        recordLogs: true,
        playerFaction,
      });
      setVictoryCelebration(false);
      setBattleIntroDone(false);
      setCampaign((prev) => ({ ...prev, battleSeed: seedToUse, phase: 'BATTLE' }));
      setActiveBattle(simResult);
      setTickIndex(0);
      setIsPlaying(true);
    },
    [campaign.battleSeed, campaign.battleCombatPolicy, campaign.playerFormation, campaign.aiFormation, campaign.playerWeights, campaign.aiWeights, campaign.year, playerFaction]
  );

  const handleWatchAgain = useCallback(() => {
    if (!campaign.lastBattleResult || !canReplayBattle(campaign.lastBattleResult)) return;
    let sim = activeBattle;
    if (!sim?.snapshots || !canReplayBattle(sim) || sim.seed !== campaign.lastBattleResult.seed) {
      sim = runBattleSimulation({
        playerFormation: campaign.playerFormation,
        aiFormation: campaign.aiFormation,
        controllers: replayControllers(campaign.lastBattleResult.combatPolicy),
        playerWeights: campaign.playerWeights,
        aiWeights: campaign.aiWeights,
        seed: campaign.lastBattleResult.seed,
        isOverclock: campaign.year === 5,
        recordSnapshots: true,
        recordLogs: true,
        playerFaction,
      });
      setActiveBattle(sim);
    }
    setVictoryCelebration(false);
    setIsReplayMode(true);
    setBattleIntroDone(false);
    setTickIndex(0);
    setIsPlaying(true);
    setCampaign((prev) => ({ ...prev, phase: 'BATTLE' }));
  }, [campaign, activeBattle, playerFaction]);

  const handleReplayYearLog = useCallback((log: YearLog) => {
    if (!canReplayBattle(log) || log.formationBattlefieldVersion !== BATTLEFIELD_CONFIG.version) return;
    const sim = runBattleSimulation({
      playerFormation: log.playerFormation,
      aiFormation: log.aiFormation,
      controllers: replayControllers(log.combatPolicy),
      playerWeights: log.playerWeights,
      aiWeights: log.aiWeights,
      seed: log.seed,
      isOverclock: log.year === 5,
      recordSnapshots: true,
      recordLogs: true,
      playerFaction: log.playerFaction ?? playerFaction,
    });
    setActiveBattle(sim);
    setRevealChronicle(false);
    setVictoryCelebration(false);
    setBattleIntroDone(false);
    setTickIndex(0);
    setIsPlaying(true);
    setIsReplayMode(true);
    campaignBeforeReplay.current = campaign;
    setChronicleReplayYear(log.year);
    setCampaign((prev) => ({
      ...prev,
      screen: 'GAME',
      phase: 'BATTLE',
      year: log.year,
      battleSeed: log.seed,
      playerFormation: cloneFormation(log.playerFormation),
      aiFormation: cloneFormation(log.aiFormation),
      battleCombatPolicy: log.combatPolicy,
      playerWeights: log.playerWeights,
      aiWeights: log.aiWeights,
    }));
  }, [campaign]);

  const isEpochFinished = isEpochComplete(campaign.year, campaign.playerWins, campaign.aiWins);
  const epochAdvanceUnlocked = canAdvanceEpoch(campaign);

  const handleNextYearOrEpoch = useCallback(() => {
    setVictoryCelebration(false);
    if (isEpochFinished) {
      setChronicleReplayYear(undefined);
      setRevealChronicle(true);
      playEpochChronicleSound(settings.soundEnabled, getEpochWinner(campaign.playerWins, campaign.aiWins));
      setCampaign((prev) => ({ ...prev, screen: 'EPOCH_SUMMARY' }));
      return;
    }

    setBenchDiscardEvent(null);
    setBoardDragState(null);
    setCurrencyBursts([]);
    setValorPulseKey(0);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedUnitId(null);
    setIsReplayMode(false);
    setActiveBattle(null);
    setCampaign(advanceYear);
  }, [isEpochFinished, settings.soundEnabled, campaign.playerWins, campaign.aiWins]);

  const handleRetryYear = useCallback(() => {
    pipelineAbortRef.current?.abort();
    portalAnalysisResolverRef.current?.();
    setVictoryCelebration(false);
    setBenchDiscardEvent(null);
    setBoardDragState(null);
    setCurrencyBursts([]);
    setValorPulseKey(0);
    setIsPlaying(false);
    setBattleIntroDone(true);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedUnitId(null);
    setIsReplayMode(false);
    setActiveBattle(null);
    setCampaign(retryYear);
    showToast(`Year ${campaign.year} reset. Outcomes and ${currencyLabel} earned this Year were discarded.`);
  }, [campaign.year, currencyLabel, showToast]);

  const handleCommitAndAdvanceEpoch = useCallback(() => {
    if (!epochAdvanceUnlocked) return;

    setVictoryCelebration(false);
    setBenchDiscardEvent(null);
    setBoardDragState(null);
    setCurrencyBursts([]);
    setValorPulseKey(0);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedUnitId(null);
    setActiveBattle(null);
    setIsReplayMode(false);
    setCampaign((prev) => advanceEpoch(prev, intelligenceUpdate, intelligencePending ? settings.difficulty : undefined));
    showToast('Battle logs committed to AI training history.');
  }, [epochAdvanceUnlocked, intelligenceUpdate, intelligencePending, settings.difficulty, showToast]);

  const handleRetryCurrentEpoch = useCallback(() => {
    setVictoryCelebration(false);
    setBenchDiscardEvent(null);
    setBoardDragState(null);
    setCurrencyBursts([]);
    setValorPulseKey(0);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedUnitId(null);
    setActiveBattle(null);
    setIsReplayMode(false);
    setCampaign(retryEpoch);
  }, []);

  const restoreCampaign = useCallback((saved: CampaignState) => {
    const safePhase =
      saved.phase === 'AI_PREPARING' || saved.phase === 'PSO_TUNING'
        ? 'PLAN'
        : saved.phase;
    setVictoryCelebration(false);
    setRevealChronicle(false);
    setChronicleReplayYear(undefined);
    setBenchDiscardEvent(null);
    setBoardDragState(null);
    setCurrencyBursts([]);
    setValorPulseKey(0);
    setCampaign({ ...saved, screen: saved.screen === 'EPOCH_SUMMARY' ? 'EPOCH_SUMMARY' : 'GAME', phase: safePhase });
    campaignBeforeReplay.current = null;
    setUndoStack([]);
    setRedoStack([]);
    setSelectedUnitId(null);
    setArmedBenchClass(null);
    setHoverInfo(null);
    setIsReplayMode(false);
    setTickIndex(0);
    setIsPlaying(false);
    if (safePhase === 'BATTLE') {
      const sim = runBattleSimulation({
        playerFormation: saved.playerFormation,
        aiFormation: saved.aiFormation,
        controllers: replayControllers(saved.battleCombatPolicy),
        playerWeights: saved.playerWeights,
        aiWeights: saved.aiWeights,
        seed: saved.battleSeed,
        isOverclock: saved.year === 5,
        recordSnapshots: true,
        recordLogs: true,
        playerFaction: saved.playerFaction ?? 'magic',
      });
      setActiveBattle(sim);
    } else {
      setActiveBattle(null);
    }
  }, []);

  const enterFreshCampaign = useCallback((fresh: CampaignState, slotId: SaveSlotId) => {
    const nextSlots = saveCampaignToSlot(slotId, fresh);
    setSaveSlots(nextSlots);
    setSavedSnapshot(fresh);
    setVictoryCelebration(false);
    setBenchDiscardEvent(null);
    setBoardDragState(null);
    setCurrencyBursts([]);
    setValorPulseKey(0);
    setUndoStack([]);
    setRedoStack([]);
    setSelectedUnitId(null);
    setArmedBenchClass(null);
    setActiveBattle(null);
    setIsReplayMode(false);
    setCampaign(fresh);
    if (!fresh.tutorialCompleted) {
      setTutorialStep(0);
    }
  }, []);

  const handleCompletePrologue = useCallback(() => {
    const current = prologueSessionRef.current;
    if (!current) return;
    prologueSessionRef.current = null;
    setPrologueSession(null);
    if (current.mode === 'first_play') {
      markSlotPrologueWatched(current.slotId);
      enterFreshCampaign(current.pendingCampaign, current.slotId);
    }
  }, [enterFreshCampaign]);

  const handleSelectSlotFaction = useCallback(
    (slotId: SaveSlotId, faction: PlayerFaction, startFresh = false) => {
      const slots = loadSaveSlots();
      const slot = slots[slotId];
      if (faction === 'machine' && !slot?.machineUnlocked) {
        showToast('Clear Epoch 3 in this slot to unlock Machine command.');
        return;
      }

      const existing = !startFresh ? slot?.[faction] : null;
      if (existing) {
        const nextSaved: CampaignState = { ...existing, slotId, playerFaction: faction };
        const nextSlots = saveCampaignToSlot(slotId, nextSaved);
        setSaveSlots(nextSlots);
        setSavedSnapshot(nextSaved);
        restoreCampaign(nextSaved);
        if (nextSaved.incompatibleDeployments) {
          showToast('An incompatible deployment was preserved in the save archive.');
        }
        return;
      }

      const fresh = createInitialCampaignState(campaign.tutorialCompleted, faction, slotId);
      if (faction === 'magic' && !slot?.prologueWatched) {
        setPrologueSession({
          mode: 'first_play',
          slotId,
          pendingCampaign: fresh,
        });
        return;
      }

      enterFreshCampaign(fresh, slotId);
    },
    [campaign.tutorialCompleted, enterFreshCampaign, restoreCampaign, showToast]
  );

  const handleClearSlot = useCallback(
    (slotId: SaveSlotId) => {
      const nextSlots = clearSaveSlot(slotId);
      setSaveSlots(nextSlots);
      setSavedSnapshot(loadCampaignState());
      showToast(`Cleared Save Slot ${slotId}.`);
    },
    [showToast]
  );

  const handleContinue = useCallback(() => {
    if (!savedSnapshot) return;
    restoreCampaign(savedSnapshot);
    if (savedSnapshot.incompatibleDeployments) showToast('An incompatible deployment was preserved in the save archive.');
  }, [savedSnapshot, restoreCampaign, showToast]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.target instanceof Element && e.target.closest('dialog[open]')) return;

      if (prologueSession) return;

      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        if (settingsOpen || restartConfirmOpen || homeConfirmOpen) return;
        e.preventDefault();
        setHelpOpen((o) => !o);
        return;
      }

      if (helpOpen || settingsOpen || restartConfirmOpen || homeConfirmOpen) return;

      if (campaign.screen !== 'GAME') return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
        return;
      }

      if (e.key === ' ' && campaign.phase === 'BATTLE' && isReplayMode) {
        e.preventDefault();
        setIsPlaying((p) => !p);
        return;
      }

      if (campaign.phase === 'BATTLE') {
        if (e.key === '0' && isReplayMode) setBattleSpeed(0.5);
        if (e.key === '1') setBattleSpeed(1);
        if (e.key === '2') setBattleSpeed(2);
      }

      if (campaign.phase === 'PLAN') {
        if ((e.key === 'r' || e.key === 'R' || e.key === 'Delete' || e.key === 'Backspace') && selectedUnitId) {
          e.preventDefault();
          handleRecallUnit(selectedUnitId);
        } else if ((e.key === 'u' || e.key === 'U') && selectedUnitId) {
          e.preventDefault();
          handleUpgradeUnit(selectedUnitId);
        } else if ((e.key === 'n' || e.key === 'N') && validationIssues.length === 0) {
          e.preventDefault();
          handleStartYearPipeline();
        }
      } else if (campaign.phase === 'RESULT') {
        if (e.key === 'n' || e.key === 'N') {
          e.preventDefault();
          handleNextYearOrEpoch();
        } else if (e.key === 'r' || e.key === 'R') {
          e.preventDefault();
          handleRetryYear();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    campaign.screen,
    campaign.phase,
    isReplayMode,
    selectedUnitId,
    validationIssues.length,
    handleUndo,
    handleRedo,
    handleRecallUnit,
    handleUpgradeUnit,
    handleStartYearPipeline,
    handleNextYearOrEpoch,
    handleRetryYear,
    helpOpen,
    settingsOpen,
    restartConfirmOpen,
    homeConfirmOpen,
    prologueSession,
  ]);

  const currentBattleSnapshot: BattleSnapshot | null = useMemo(() => {
    return activeBattle?.snapshots ? getPlaybackSnapshot(activeBattle.snapshots, tickIndex) : null;
  }, [activeBattle, tickIndex]);

  const lastCompletedYearLog = useMemo(() => {
    const prior = campaign.currentEpochLogs.filter((l) => l.year < campaign.year);
    if (prior.length === 0) return null;
    return [...prior].sort((a, b) => b.year - a.year)[0] ?? null;
  }, [campaign.currentEpochLogs, campaign.year]);

  const lastYearDamageEntries = useMemo<DamageMeterEntry[]>(() => {
    if (campaign.year <= 1 || !lastCompletedYearLog) return [];
    if (lastCompletedYearLog.unitDamage && lastCompletedYearLog.unitDamage.length > 0) {
      return [...lastCompletedYearLog.unitDamage]
        .sort((a, b) => b.damageDealt - a.damageDealt || a.id.localeCompare(b.id))
        .slice(0, 5);
    }
    if (canReplayBattle(lastCompletedYearLog)) {
      const sim = runBattleSimulation({
        playerFormation: lastCompletedYearLog.playerFormation,
        aiFormation: lastCompletedYearLog.aiFormation,
        controllers: replayControllers(lastCompletedYearLog.combatPolicy),
        playerWeights: lastCompletedYearLog.playerWeights,
        aiWeights: lastCompletedYearLog.aiWeights,
        seed: lastCompletedYearLog.seed,
        isOverclock: lastCompletedYearLog.year === 5,
        recordSnapshots: false,
        recordLogs: false,
        recordTelemetry: false,
        playerFaction: lastCompletedYearLog.playerFaction ?? playerFaction,
      });
      return sim.finalUnits
        .map((u) => ({
          id: u.id,
          team: u.team,
          classId: u.classId,
          tier: u.tier,
          damageDealt: u.damageDealt,
        }))
        .sort((a, b) => b.damageDealt - a.damageDealt || a.id.localeCompare(b.id))
        .slice(0, 5);
    }
    return [];
  }, [campaign.year, lastCompletedYearLog, playerFaction]);

  const damageMeterState = useMemo(() => {
    if (campaign.phase === 'BATTLE') {
      const units = currentBattleSnapshot?.units ?? activeBattle?.finalUnits ?? [];
      const entries: DamageMeterEntry[] = units
        .map((u) => ({
          id: u.id,
          team: u.team,
          classId: u.classId,
          tier: u.tier,
          damageDealt: u.damageDealt,
        }))
        .sort((a, b) => b.damageDealt - a.damageDealt || a.id.localeCompare(b.id))
        .slice(0, 5);
      return {
        title: 'Total Damage',
        entries,
        emptyLabel: 'No Damage Recorded',
      };
    }

    if (campaign.phase === 'RESULT') {
      const units = campaign.lastBattleResult?.finalUnits ?? [];
      const entries: DamageMeterEntry[] = units
        .map((u) => ({
          id: u.id,
          team: u.team,
          classId: u.classId,
          tier: u.tier,
          damageDealt: u.damageDealt,
        }))
        .sort((a, b) => b.damageDealt - a.damageDealt || a.id.localeCompare(b.id))
        .slice(0, 5);
      return {
        title: 'Total Damage',
        entries,
        emptyLabel: 'No Battle Record Yet',
      };
    }

    return {
      title: "Last Year's Battle Record",
      entries: lastYearDamageEntries,
      emptyLabel: 'No Battle Record Yet',
    };
  }, [
    campaign.phase,
    campaign.lastBattleResult,
    currentBattleSnapshot,
    activeBattle,
    lastYearDamageEntries,
  ]);

  const isPlanning = campaign.phase === 'PLAN';
  const navigationActions = {
    onGoTitle: () => setHomeConfirmOpen(true),
    onOpenSettings: () => setSettingsOpen(true),
    onToggleDamageMeter: () => setDamageMeterOpen((open) => !open),
    onOpenHelp: () => setHelpOpen(true),
  };

  return (
    <div
      data-theme={settings.colorBlindMode ? 'colorblind' : 'default'}
      className="mm-app flex-1 min-h-0 flex flex-col overflow-hidden text-[var(--text-primary)]"
    >
      {campaign.screen === 'TITLE' && (
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <TitleScreen
            savedCampaign={savedSnapshot}
            saveSlots={saveSlots}
            colorBlindMode={settings.colorBlindMode}
            difficulty={settings.difficulty}
            onSelectSlotFaction={handleSelectSlotFaction}
            onClearSlot={handleClearSlot}
            onContinue={handleContinue}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenHelp={() => setHelpOpen(true)}
            onWatchPrologue={() => setPrologueSession({ mode: 'manual' })}
            onChangeDifficulty={(difficulty) => updateSettings({ difficulty })}
          />
        </div>
      )}

      {campaign.screen === 'EPOCH_SUMMARY' && (
        <div className="flex-1 min-h-0 overflow-y-auto">
          <EpochSummaryScreen
            campaign={campaign}
            colorBlindMode={settings.colorBlindMode}
            reveal={revealChronicle}
            initialYear={chronicleReplayYear}
            onHome={() => setHomeConfirmOpen(true)}
            onReplayYearLog={handleReplayYearLog}
            onCommitAndAdvance={handleCommitAndAdvanceEpoch}
            onRetryEpoch={handleRetryCurrentEpoch}
          />
        </div>
      )}

      {campaign.screen === 'GAME' && (
        <div
          className={`h-full min-h-0 flex flex-col relative overflow-hidden text-[var(--text-primary)] ${
            isPlanning ? 'army-prep' : 'war-room-bg'
          }`}
        >
          <main
            className={`game-stage flex-1 min-h-0 flex flex-col relative overflow-hidden ${
              isPlanning ? 'game-stage-prep' : 'game-stage-battle'
            }`}
          >
            {/* Unobtrusive Floating Corner Actions */}
            <FloatingCornerActions
              phase={campaign.phase}
              isReplayMode={isReplayMode}
              canRetryBattle={!campaignBeforeReplay.current}
              damageMeterOpen={damageMeterOpen}
              battleSpeed={battleSpeed === 0.5 ? 1 : battleSpeed}
              onChangeBattleSpeed={setBattleSpeed}
              onRetryBattle={() => setRestartConfirmOpen(true)}
              {...navigationActions}
            />

            {/* Top-Center Faction Crests (64px), 3 Round-Win Nodes, Split Banner & Battle Hourglass */}
            <TopCenterEpochHud
              phase={campaign.phase}
              epoch={campaign.epoch}
              year={campaign.year}
              playerWins={campaign.playerWins}
              aiWins={campaign.aiWins}
              playerFaction={playerFaction}
              effectiveDifficulty={effectiveDifficulty}
              selectedDifficulty={settings.difficulty}
              battleElapsedMs={currentBattleSnapshot?.elapsedMs ?? 0}
              sandRatio={
                campaign.phase === 'BATTLE'
                  ? Math.max(0, Math.min(1, 1 - (currentBattleSnapshot?.elapsedMs ?? 0) / 30000))
                  : 1
              }
              isSuddenDeath={
                campaign.phase === 'BATTLE'
                  ? Boolean(currentBattleSnapshot?.isSuddenDeath)
                  : false
              }
            />

            {/* Middle-Left Vertical Synergy Column & Total Damage Bar */}
            <SynergyColumn
              playerFormation={campaign.playerFormation}
              playerFaction={playerFaction}
              disabled={Boolean(boardDragState)}
              damageMeter={{
                open: damageMeterOpen,
                title: damageMeterState.title,
                entries: damageMeterState.entries,
                emptyLabel: damageMeterState.emptyLabel,
                colorBlindMode: settings.colorBlindMode,
              }}
            />

            {/* Enlarged Floating-Island Hex Battlefield */}
            <section className="game-board-stage flex-1 min-h-0 w-full relative overflow-hidden pt-[72px]">
              <HexBoardCanvas
                phase={campaign.phase}
                playerFaction={playerFaction}
                playerFormation={campaign.playerFormation}
                aiFormation={campaign.aiFormation}
                lastKnownAiFormation={campaign.lastKnownAiFormation}
                showLastAiOverlay={true}
                battleSnapshot={currentBattleSnapshot}
                selectedUnitId={selectedUnitId}
                armedBenchClass={armedBenchClass}
                benchDragPointerId={benchDragPointerId}
                warningUnitIds={warningUnitIds}
                settings={settings}
                playerWeights={campaign.playerWeights}
                controllers={campaign.phase === 'BATTLE' ? replayControllers(activeBattle?.combatPolicy) : CAMPAIGN_CONTROLLERS}
                aiWeights={campaign.aiWeights}
                analysisWorkerDone={analysisWorkerDone}
                battleSpeed={battleSpeed}
                battlePlaying={isPlaying}
                victoryCelebrating={
                  victoryCelebration ||
                  (isReplayMode && !isPlaying && playbackEndIndex >= 0 && tickIndex >= playbackEndIndex)
                }
                battleWinner={activeBattle?.winner ?? campaign.lastBattleResult?.winner ?? null}
                onPortalAnalysisComplete={handlePortalAnalysisComplete}
                onBattleIntroComplete={handleBattleIntroComplete}
                onPlaceNewUnit={handlePlaceNewUnit}
                onMoveUnit={handleMoveUnit}
                onSelectUnit={setSelectedUnitId}
                onRecallUnit={handleRecallUnit}
                onHoverUnit={handleHoverUnit}
                onDragUnitStateChange={setBoardDragState}
              />
            </section>

            {/* Centered Tarot Table Footer during Army Prep */}
            {isPlanning && (
              <TarotPrepFooter
                playerFaction={playerFaction}
                spaceCap={spaceCap}
                usedSpace={usedSpace}
                availableValor={availableValor}
                armedBenchClass={armedBenchClass}
                selectedUnit={selectedPlacedUnit}
                isDraggingBoardUnit={Boolean(boardDragState)}
                boardDragOverBench={Boolean(boardDragState?.overBench)}
                discardEvent={benchDiscardEvent}
                onDiscardComplete={handleBenchDiscardComplete}
                planToast={toast}
                valorPulseKey={valorPulseKey}
                hasLastYearFormation={campaign.lastYearPlayerFormation.length > 0}
                hasUnits={campaign.playerFormation.length > 0}
                validationIssues={validationIssues}
                onArmBenchClass={setArmedBenchClass}
                onBenchDragPointerChange={setBenchDragPointerId}
                onBenchDrop={handleBenchDrop}
                onHoverBench={handleHoverUnit}
                onSelectPreset={handleSelectPreset}
                onClearBoard={handleClearBoard}
                onUpgradeUnit={handleUpgradeUnit}
                onReady={handleStartYearPipeline}
              />
            )}

            {/* Compact Floating Playback Dock during Replay */}
            {campaign.phase === 'BATTLE' && isReplayMode && !victoryCelebration && (
              <FloatingBattleDock
                totalTicks={activeBattle?.snapshots?.length ?? 0}
                currentTickIndex={Math.min(tickIndex, (activeBattle?.snapshots?.length ?? 1) - 1)}
                isPlaying={isPlaying}
                speed={battleSpeed}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onChangeSpeed={setBattleSpeed}
                onStepTick={() => {
                  if (!isPlaying && activeBattle?.snapshots) {
                    setBattleIntroDone(true);
                    setTickIndex((t) => Math.min(playbackEndIndex, t + 1));
                  }
                }}
                onSkipToResult={handleSkipToResult}
                onRestartBattle={handleRestartBattle}
                onScrubTick={(idx) => {
                  setBattleIntroDone(true);
                  setIsPlaying(false);
                  setTickIndex(idx);
                }}
                onExitReplayToResult={() => {
                  setBattleIntroDone(true);
                  setIsPlaying(false);
                  setIsReplayMode(false);
                  setBattleSpeed((prev) => (prev === 0.5 ? settings.animationSpeed : prev));
                  const original = campaignBeforeReplay.current;
                  campaignBeforeReplay.current = null;
                  setCampaign((p) => original ?? { ...p, phase: 'RESULT' });
                  setActiveBattle(null);
                }}
              />
            )}

            {/* Floating Result Overlay */}
            {campaign.phase === 'RESULT' && campaign.lastBattleResult && (
              <ResultPanel
                epoch={campaign.epoch}
                year={campaign.year}
                playerWins={campaign.playerWins}
                aiWins={campaign.aiWins}
                playerFaction={playerFaction}
                result={campaign.lastBattleResult}
                explanation={campaign.lastExplanation}
                gaStats={campaign.lastGaStats}
                psoStats={campaign.lastPsoStats}
                isEpochFinished={isEpochFinished}
                onWatchAgain={handleWatchAgain}
                onNextStep={handleNextYearOrEpoch}
                onRetryYear={handleRetryYear}
              />
            )}
          </main>
        </div>
      )}

      {/* Floating Tooltip & Toast */}
      <UnitTooltip
        playerFaction={playerFaction}
        formation={hoverInfo?.team === 'ai'
          ? (isPlanning ? campaign.lastKnownAiFormation : campaign.aiFormation)
          : campaign.playerFormation}
        info={(() => {
          if (!hoverInfo) return null;
          if (
            (campaign.phase === 'BATTLE' || campaign.phase === 'RESULT') &&
            currentBattleSnapshot &&
            hoverInfo.unitId
          ) {
            const synced = currentBattleSnapshot.units.find(
              (u) => u.id === hoverInfo.unitId && u.alive
            );
            if (!synced) return null;
            return {
              ...hoverInfo,
              q: synced.q,
              r: synced.r,
              tier: synced.tier,
              hp: synced.hp,
              maxHp: synced.maxHp,
              shield: synced.shield,
              energy: synced.energy,
              maxEnergy: synced.maxEnergy,
              liveUnit: synced,
              allLiveUnits: currentBattleSnapshot.units,
            };
          }
          return hoverInfo;
        })()}
      />

      {toast && !(campaign.screen === 'GAME' && isPlanning) && (
        <div
          role="status"
          aria-live="polite"
          style={{ zIndex: 'var(--z-toast)' }}
          className="mm-toast fixed bottom-4 left-1/2 -translate-x-1/2 text-[var(--fi-text-primary)] text-xs font-medium px-4 py-1.5"
        >
          {toast}
        </div>
      )}

      <ValorRefundOverlay
        bursts={currencyBursts}
        onTokenArrive={() => setValorPulseKey((k) => k + 1)}
        onBurstComplete={(id) =>
          setCurrencyBursts((prev) => prev.filter((burst) => burst.id !== id))
        }
      />

      {/* Modals & Tutorial */}
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={updateSettings}
        onStartTutorial={
          campaign.screen === 'GAME' && campaign.phase === 'PLAN'
            ? () => setTutorialStep(0)
            : undefined
        }
      />

      {helpOpen !== null && (
        <Suspense fallback={null}>
          <CodexScreen
            open={helpOpen}
            onClose={() => setHelpOpen(false)}
            soundEnabled={settings.soundEnabled}
            onWatchPrologue={() => setPrologueSession({ mode: 'manual' })}
            onStartTutorial={
              campaign.screen === 'GAME' && campaign.phase === 'PLAN'
                ? () => setTutorialStep(0)
                : undefined
            }
          />
        </Suspense>
      )}

      {prologueSession && (
        <Suspense
          fallback={
            <div
              className="fixed inset-0 bg-[#05070B]"
              style={{ zIndex: 'calc(var(--z-modal) + 20)' }}
            />
          }
        >
          <ProloguePlayer
            initialSoundEnabled={settings.soundEnabled}
            onToggleSoundSetting={(enabled) => updateSettings({ soundEnabled: enabled })}
            onComplete={handleCompletePrologue}
          />
        </Suspense>
      )}

      <ConfirmRestartModal
        open={restartConfirmOpen}
        epoch={campaign.epoch}
        year={campaign.year}
        onCancel={() => setRestartConfirmOpen(false)}
        onConfirm={() => {
          setRestartConfirmOpen(false);
          handleRetryYear();
        }}
      />

      <ConfirmHomeModal
        open={homeConfirmOpen}
        inLiveBattle={campaign.phase === 'BATTLE' && !isReplayMode}
        onCancel={() => setHomeConfirmOpen(false)}
        onConfirm={() => {
          setHomeConfirmOpen(false);
          setIsPlaying(false);
          setIsReplayMode(false);
          const original = campaignBeforeReplay.current;
          campaignBeforeReplay.current = null;
          setActiveBattle(null);
          setCampaign((previous) => ({ ...(original ?? previous), screen: 'TITLE' }));
        }}
      />

      <TutorialOverlay
        step={tutorialStep}
        onNext={() => {
          if (tutorialStep === null) return;
          if (tutorialStep >= 5) {
            setTutorialStep(null);
            setCampaign((p) => ({ ...p, tutorialCompleted: true }));
          } else {
            setTutorialStep(tutorialStep + 1);
          }
        }}
        onPrev={() => setTutorialStep((s) => (s && s > 0 ? s - 1 : 0))}
        onSkip={() => {
          setTutorialStep(null);
          setCampaign((p) => ({ ...p, tutorialCompleted: true }));
        }}
      />
    </div>
  );
}

export default GameApp;
