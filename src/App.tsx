import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BattlePanel } from './components/BattlePanel';
import { EpochSummaryScreen } from './components/EpochSummaryScreen';
import { HexBoardCanvas, HoverUnitInfo } from './components/HexBoardCanvas';
import {
  BalanceReportModal,
  HelpModal,
  SettingsModal,
  TutorialOverlay,
} from './components/Modals';
import { OptimizationPanel } from './components/OptimizationPanel';
import {
  ArmyPrepActions, ArmyPrepHeading, ArmyPrepHud, LeftBenchPanel,
  PrepBoardFoot, PrepBoardHead, RightInspectorPanel,
} from './components/PlanningPanel';
import { ResultPanel } from './components/ResultPanel';
import { TitleScreen } from './components/TitleScreen';
import { TopHud } from './components/TopHud';
import { UnitTooltip } from './components/UnitTooltip';
import { formatUnitShortName, predictFirstTarget } from './components/targetingPreview';
import { runGAInWorker, runPSOInWorker } from './engine/aiWorkerClient';
import {
  CLASS_DEFS,
  COMBAT_RULES_VERSION,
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
import { BATTLEFIELD_CONFIG, GRID_COLS, GRID_ROWS, isHexInTeamZone } from './engine/hex';
import {
  clearSavedCampaign,
  createInitialCampaignState,
  exportSaveJson,
  importSaveJson,
  loadCampaignState,
  loadSettings,
  saveCampaignState,
  saveSettings,
} from './engine/persistence';
import { runBattleSimulation } from './engine/simulator';
import { playPlaceSound, playUpgradeSound, playVictorySound } from './engine/sound';
import {
  BalanceStats,
  BattleResult,
  BattleSnapshot,
  CampaignState,
  Difficulty,
  GAProgress,
  GameSettings,
  PSOProgress,
  PSOWeights,
  PlacedUnit,
  Tier,
  UnitClassId,
  YearLog,
} from './engine/types';

function dropDifficultyTier(d: Difficulty): Difficulty {
  if (d === 'hard') return 'normal';
  return 'easy';
}

export default function App() {
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [savedSnapshot, setSavedSnapshot] = useState<CampaignState | null>(() => loadCampaignState());
  const [campaign, setCampaign] = useState<CampaignState>(() => {
    const existing = loadCampaignState();
    const init = existing ?? createInitialCampaignState(false);
    return { ...init, screen: 'TITLE' };
  });

  // Planning Undo/Redo & Selection
  const [undoStack, setUndoStack] = useState<PlacedUnit[][]>([]);
  const [redoStack, setRedoStack] = useState<PlacedUnit[][]>([]);
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [armedBenchClass, setArmedBenchClass] = useState<UnitClassId | null>(null);
  const [showLastAiOverlay, setShowLastAiOverlay] = useState(true);
  // Pure UI layout & hover state
  const [hoverInfo, setHoverInfo] = useState<HoverUnitInfo | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [leftBenchCollapsed, setLeftBenchCollapsed] = useState(false);
  const [rightInspectorCollapsed, setRightInspectorCollapsed] = useState(false);

  // Worker Progress
  const [gaProgress, setGaProgress] = useState<GAProgress | null>(null);
  const [psoProgress, setPsoProgress] = useState<PSOProgress | null>(null);

  // Battle Playback & Replay
  const [activeBattle, setActiveBattle] = useState<BattleResult | null>(null);
  const [tickIndex, setTickIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [battleSpeed, setBattleSpeed] = useState<1 | 2 | 4>(() => settings.animationSpeed);
  const [isReplayMode, setIsReplayMode] = useState(false);
  const campaignBeforeReplay = useRef<CampaignState | null>(null);

  // Modals & Tutorial
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [balanceOpen, setBalanceOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [tutorialStep, setTutorialStep] = useState<number | null>(null);
  const [boardDragState, setBoardDragState] = useState<{
    unitId: string;
    overBench: boolean;
  } | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  // Persist settings
  const updateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveSettings(next);
      if (patch.animationSpeed) setBattleSpeed(patch.animationSpeed);
      return next;
    });
  }, []);

  // Sync data-theme attribute for Default vs Okabe-Ito palette
  useEffect(() => {
    document.documentElement.dataset.theme = settings.colorBlindMode ? 'colorblind' : 'default';
  }, [settings.colorBlindMode]);

  // Autosave campaign when in GAME or EPOCH_SUMMARY
  useEffect(() => {
    if (campaign.screen !== 'TITLE' && !isReplayMode) {
      saveCampaignState(campaign);
      setSavedSnapshot(campaign);
    }
  }, [campaign, isReplayMode]);

  const aiEvolutionSummary = useMemo(() => {
    if (campaign.lastKnownAiFormation.length === 0) return null;
    const summarize = (list: PlacedUnit[]) => {
      const counts: Record<string, number> = {};
      let tierSum = 0;
      for (const u of list) {
        counts[u.classId] = (counts[u.classId] ?? 0) + 1;
        tierSum += u.tier;
      }
      return { counts, tierSum };
    };

    let prevFormation: PlacedUnit[] | null = null;
    if (campaign.currentEpochLogs.length >= 2) {
      prevFormation = campaign.currentEpochLogs[campaign.currentEpochLogs.length - 2].aiFormation;
    } else if (campaign.trainingHistory.length > 0 && campaign.currentEpochLogs.length === 0) {
      prevFormation = campaign.trainingHistory[campaign.trainingHistory.length - 1].aiFormation;
    }

    if (!prevFormation) {
      const curText = (Object.keys(summarize(campaign.lastKnownAiFormation).counts) as UnitClassId[])
        .map((c) => `${summarize(campaign.lastKnownAiFormation).counts[c]}x ${CLASS_DEFS[c].aiName}`)
        .join(' · ');
      return `Last seen: ${curText}`;
    }

    const cur = summarize(campaign.lastKnownAiFormation);
    const prev = summarize(prevFormation);
    const changes: string[] = [];
    for (const c of Object.keys({ ...cur.counts, ...prev.counts }) as UnitClassId[]) {
      const diff = (cur.counts[c] ?? 0) - (prev.counts[c] ?? 0);
      if (diff > 0) changes.push(`+${diff} ${CLASS_DEFS[c].aiName}`);
      else if (diff < 0) changes.push(`${diff} ${CLASS_DEFS[c].aiName}`);
    }
    const tierDiff = cur.tierSum - prev.tierSum;
    if (tierDiff > 0) changes.push(`+${tierDiff} Tier`);
    return changes.length > 0
      ? changes.join(' · ')
      : `Repositioned (${campaign.lastKnownAiFormation.length} units)`;
  }, [campaign.lastKnownAiFormation, campaign.currentEpochLogs, campaign.trainingHistory, campaign.epoch]);

  const effectiveDifficulty: Difficulty = useMemo(() => {
    if (campaign.effectiveDifficultyDrop) {
      return dropDifficultyTier(settings.difficulty);
    }
    return settings.difficulty;
  }, [campaign.effectiveDifficultyDrop, settings.difficulty]);

  const spaceCap = getSpaceCapForYear(campaign.year);
  const usedSpace = getUsedSpace(campaign.playerFormation);
  const spaceLeft = spaceCap - usedSpace;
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

  const selectedAiUnit = useMemo(() => {
    if (!selectedUnitId || selectedPlacedUnit) return null;
    if (campaign.phase === 'PLAN' && showLastAiOverlay) {
      return campaign.lastKnownAiFormation.find((u) => u.id === selectedUnitId) ?? null;
    }
    if (campaign.phase === 'PSO_TUNING') {
      return campaign.aiFormation.find((u) => u.id === selectedUnitId) ?? null;
    }
    return null;
  }, [
    selectedUnitId,
    selectedPlacedUnit,
    campaign.phase,
    showLastAiOverlay,
    campaign.lastKnownAiFormation,
    campaign.aiFormation,
  ]);

  const planFirstTargetInfo = useMemo(() => {
    if (!selectedUnitId || campaign.phase !== 'PLAN' || !showLastAiOverlay) return null;
    if (campaign.lastKnownAiFormation.length === 0 || campaign.playerFormation.length === 0) {
      return null;
    }
    const pred = predictFirstTarget(
      selectedUnitId,
      campaign.playerFormation,
      campaign.lastKnownAiFormation,
      campaign.playerWeights,
      campaign.aiWeights
    );
    if (!pred) return null;
    return {
      targetName: formatUnitShortName(pred.targetClassId, pred.targetTeam, pred.targetTier),
      targetTeam: pred.targetTeam,
      targetCoords: `(${pred.targetQ},${pred.targetR})`,
      hasBlink: Boolean(pred.blinkTo),
    };
  }, [
    selectedUnitId,
    campaign.phase,
    showLastAiOverlay,
    campaign.playerFormation,
    campaign.lastKnownAiFormation,
    campaign.playerWeights,
    campaign.aiWeights,
  ]);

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
      const newUnit: PlacedUnit = {
        id: nextUnitId('p'),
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
    [campaign.phase, campaign.playerFormation, applyFormationChange, showToast, settings.soundEnabled]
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
    (unitId: string) => {
      if (campaign.phase !== 'PLAN') return;
      const target = campaign.playerFormation.find((u) => u.id === unitId);
      if (!target) return;
      const refund = TIER_BONUSES[target.tier].valorTotal;
      const next = campaign.playerFormation.filter((u) => u.id !== unitId);
      applyFormationChange(next);
      if (selectedUnitId === unitId) setSelectedUnitId(null);
      showToast(
        refund > 0
          ? `Recalled ${CLASS_DEFS[target.classId].playerName} T${target.tier} (+${refund} Valor refunded)`
          : `Recalled ${CLASS_DEFS[target.classId].playerName}`
      );
    },
    [campaign.phase, campaign.playerFormation, applyFormationChange, selectedUnitId, showToast]
  );

  const handleUpgradeUnit = useCallback(
    (unitId: string) => {
      if (campaign.phase !== 'PLAN') return;
      const target = campaign.playerFormation.find((u) => u.id === unitId);
      if (!target || target.tier >= 3) return;
      const cost = getUpgradeCostToNextTier(target.tier);
      if (availableValor < cost) {
        showToast(`Not enough Valor for Tier ${target.tier + 1} (needs ${cost}).`);
        return;
      }
      const nextTier = (target.tier + 1) as Tier;
      const next = campaign.playerFormation.map((u) =>
        u.id === unitId ? { ...u, tier: nextTier } : u
      );
      applyFormationChange(next);
      playUpgradeSound(settings.soundEnabled);
      showToast(`Upgraded ${CLASS_DEFS[target.classId].playerName} to Tier ${nextTier}`);
    },
    [campaign.phase, campaign.playerFormation, availableValor, applyFormationChange, showToast, settings.soundEnabled]
  );

  const handleAutoFill = useCallback(() => {
    if (campaign.phase !== 'PLAN') return;
    const filled = autoFillFormation(spaceCap, campaign.playerValorEarned, 'player');
    applyFormationChange(filled);
    setSelectedUnitId(null);
    showToast('Auto-filled balanced formation within Army Size and Valor.');
  }, [campaign.phase, spaceCap, campaign.playerValorEarned, applyFormationChange, showToast]);

  const handleCopyLastYear = useCallback(() => {
    if (campaign.phase !== 'PLAN' || campaign.lastYearPlayerFormation.length === 0) return;
    const copied = campaign.lastYearPlayerFormation.map((u) => ({
      ...u,
      id: nextUnitId('p'),
    }));
    applyFormationChange(copied);
    setSelectedUnitId(null);
    showToast("Copied last Year's formation.");
  }, [campaign.phase, campaign.lastYearPlayerFormation, applyFormationChange, showToast]);

  const handleClearBoard = useCallback(() => {
    if (campaign.phase !== 'PLAN') return;
    applyFormationChange([]);
    setSelectedUnitId(null);
  }, [campaign.phase, applyFormationChange]);

  const handleChangeManualWeight = useCallback(
    (cls: UnitClassId, key: keyof PSOWeights, value: number) => {
      setCampaign((prev) => ({
        ...prev,
        playerWeights: {
          ...prev.playerWeights,
          [cls]: {
            ...prev.playerWeights[cls],
            [key]: value,
          },
        },
      }));
    },
    []
  );

  // Finalize battle into RESULT phase
  const finalizeBattleResult = useCallback(
    (res: BattleResult, currentState: CampaignState, psoPayload?: typeof currentState.lastPsoStats) => {
      const playerWon = res.winner === 'player';
      const valorGain = currentState.year < 5 ? (playerWon ? 2 : 3) : 0;

      const explanation = buildBattleExplanation({
        epoch: currentState.epoch,
        year: currentState.year,
        playerFormation: currentState.playerFormation,
        aiFormation: currentState.aiFormation,
        playerWeights: currentState.playerWeights,
        aiWeights: currentState.aiWeights,
        currentEpochLogs: currentState.currentEpochLogs,
        trainingHistory: currentState.trainingHistory,
        isOverclock: currentState.year === 5,
        seed: res.seed,
        aiValidated: psoPayload ? psoPayload.aiValidated : false,
      });

      const yearLog: YearLog = {
        epoch: currentState.epoch,
        year: currentState.year,
        playerFormation: cloneFormation(currentState.playerFormation),
        aiFormation: cloneFormation(currentState.aiFormation),
        playerWeights: clonePSOProfile(currentState.playerWeights),
        aiWeights: clonePSOProfile(currentState.aiWeights),
        winner: res.winner,
        seed: res.seed,
        durationMs: res.durationMs,
        playerRemainingHpPct: res.playerRemainingHpPct,
        aiRemainingHpPct: res.aiRemainingHpPct,
        playerSurvivors: res.playerSurvivors,
        aiSurvivors: res.aiSurvivors,
        rulesVersion: COMBAT_RULES_VERSION,
        battlefieldVersion: BATTLEFIELD_CONFIG.version,
        formationBattlefieldVersion: BATTLEFIELD_CONFIG.version,
      };

      setCampaign((prev) => {
        const nextBalance = {
          ...prev.balanceStats,
          classWins: { ...prev.balanceStats.classWins },
          classMatches: { ...prev.balanceStats.classMatches },
          classTierSum: { ...prev.balanceStats.classTierSum },
          classDeployCount: { ...prev.balanceStats.classDeployCount },
        };

        for (const u of prev.aiFormation) {
          nextBalance.classMatches[u.classId] += 1;
          if (res.winner === 'ai') nextBalance.classWins[u.classId] += 1;
          nextBalance.classTierSum[u.classId] += u.tier;
          nextBalance.classDeployCount[u.classId] += 1;
        }
        for (const u of prev.playerFormation) {
          nextBalance.classMatches[u.classId] += 1;
          if (res.winner === 'player') nextBalance.classWins[u.classId] += 1;
          nextBalance.classTierSum[u.classId] += u.tier;
          nextBalance.classDeployCount[u.classId] += 1;
        }

        const nextConsecutiveLosses = playerWon ? 0 : prev.consecutiveLosses + 1;
        const dropNext = nextConsecutiveLosses >= 3;

        // Avoid duplicating yearLog if re-running same seed in Result
        const filteredLogs = prev.currentEpochLogs.filter((l) => l.year !== prev.year);
        const alreadyScoredThisYear = prev.currentEpochLogs.some((l) => l.year === prev.year);

        return {
          ...prev,
          phase: 'RESULT',
          playerWins: alreadyScoredThisYear ? prev.playerWins : prev.playerWins + (playerWon ? 1 : 0),
          aiWins: alreadyScoredThisYear ? prev.aiWins : prev.aiWins + (playerWon ? 0 : 1),
          playerValorEarned: alreadyScoredThisYear
            ? prev.playerValorEarned
            : prev.playerValorEarned + valorGain,
          aiValorEarned: alreadyScoredThisYear
            ? prev.aiValorEarned
            : prev.aiValorEarned + (currentState.year < 5 ? (playerWon ? 3 : 2) : 0),
          consecutiveLosses: nextConsecutiveLosses,
          effectiveDifficultyDrop: dropNext,
          lastKnownAiFormation: cloneFormation(prev.aiFormation),
          currentEpochLogs: [...filteredLogs, yearLog],
          lastBattleResult: res,
          lastExplanation: explanation,
          balanceStats: nextBalance,
        };
      });

      playVictorySound(settings.soundEnabled, playerWon);
    },
    [settings.soundEnabled]
  );

  // Start AI Preparing -> PSO Tuning -> Battle pipeline
  const handleStartYearPipeline = useCallback(async () => {
    if (campaign.phase !== 'PLAN' || validationIssues.length > 0) return;

    setSelectedUnitId(null);
    setArmedBenchClass(null);
    setIsReplayMode(false);

    // 1. AI PREPARING
    let chosenAiFormation: PlacedUnit[] = [];
    let gaStatsPayload = null as CampaignState['lastGaStats'];

    setCampaign((prev) => ({
      ...prev,
      phase: 'AI_PREPARING',
      lastYearPlayerFormation: cloneFormation(prev.playerFormation),
    }));

    const gaRes = await runGAInWorker(
      {
        epoch: campaign.epoch,
        year: campaign.year,
        spaceCap: getSpaceCapForYear(campaign.year),
        valorCap: campaign.aiValorEarned,
        difficulty: effectiveDifficulty,
        currentEpochLogs: campaign.currentEpochLogs,
        trainingHistory: campaign.trainingHistory,
        aiWeights: campaign.lastBestAiWeights,
        seed: campaign.battleSeed + campaign.epoch * 1000 + campaign.year * 77,
      },
      (progress) => setGaProgress(progress)
    );
    chosenAiFormation = gaRes.formation;
    gaStatsPayload = gaRes;

    // Update balance stats from GA
    setCampaign((prev) => {
      const nextBalance = {
        ...prev.balanceStats,
        classTopAppearanceCounts: { ...prev.balanceStats.classTopAppearanceCounts },
      };
      if (gaStatsPayload) {
        nextBalance.totalAiCandidatesEvaluated += gaStatsPayload.candidateCount;
        for (const k of Object.keys(gaStatsPayload.classAppearances) as UnitClassId[]) {
          nextBalance.classTopAppearanceCounts[k] += gaStatsPayload.classAppearances[k];
        }
      }
      return {
        ...prev,
        aiFormation: chosenAiFormation,
        lastGaStats: gaStatsPayload,
        balanceStats: nextBalance,
        phase: 'PSO_TUNING',
      };
    });

    // 2. PSO TUNING
    let nextAiWeights = getDefaultPSOProfile();
    let nextPlayerWeights = settings.autoTunePlayer
      ? getDefaultPSOProfile()
      : clonePSOProfile(campaign.playerWeights);
    let psoStatsPayload: CampaignState['lastPsoStats'] = null;

    if (effectiveDifficulty === 'easy') {
      setPsoProgress({
        stage: 'AI',
        iteration: 1,
        totalIterations: 1,
        bestFitness: 0.5,
        fitnessHistory: [0.5],
        battlesSimulated: 0,
        elapsedMs: 100,
        done: true,
      });
      await new Promise((r) => setTimeout(r, 350));
    } else {
      const psoRes = await runPSOInWorker(
        {
          playerFormation: campaign.playerFormation,
          aiFormation: chosenAiFormation,
          previousAiWeights: campaign.lastBestAiWeights,
          previousPlayerWeights: campaign.lastBestPlayerWeights,
          previousAiFormation: campaign.lastKnownAiFormation,
          previousPlayerFormation: [...campaign.trainingHistory, ...campaign.currentEpochLogs]
            .reverse().find((log) => log.formationBattlefieldVersion === BATTLEFIELD_CONFIG.version)?.playerFormation,
          epoch: campaign.epoch,
          year: campaign.year,
          autoTunePlayer: settings.autoTunePlayer,
          difficulty: effectiveDifficulty,
          isOverclock: campaign.year === 5,
          seed: campaign.battleSeed + campaign.year * 313,
        },
        (progress) => setPsoProgress(progress)
      );
      nextAiWeights = psoRes.aiWeights;
      nextPlayerWeights = psoRes.playerWeights;
      psoStatsPayload = psoRes;
    }

    // 3. Run full deterministic simulation with snapshots & transition to BATTLE playback
    const simResult = runBattleSimulation({
      playerFormation: campaign.playerFormation,
      aiFormation: chosenAiFormation,
      playerWeights: nextPlayerWeights,
      aiWeights: nextAiWeights,
      seed: campaign.battleSeed,
      isOverclock: campaign.year === 5,
      recordSnapshots: true,
      recordLogs: true,
    });

    setCampaign((prev) => ({
      ...prev,
      phase: 'BATTLE',
      aiFormation: chosenAiFormation,
      aiWeights: nextAiWeights,
      playerWeights: nextPlayerWeights,
      lastBestAiWeights: psoStatsPayload?.aiCampaignValidated
        ? psoStatsPayload.aiCampaignWeights
        : prev.lastBestAiWeights,
      lastBestPlayerWeights: psoStatsPayload?.playerCampaignValidated
        ? psoStatsPayload.playerCampaignWeights
        : prev.lastBestPlayerWeights,
      lastPsoStats: psoStatsPayload,
    }));

    setActiveBattle(simResult);
    setTickIndex(0);
    setIsPlaying(true);
  }, [
    campaign.phase,
    campaign.epoch,
    campaign.year,
    campaign.aiValorEarned,
    campaign.currentEpochLogs,
    campaign.trainingHistory,
    campaign.lastBestAiWeights,
    campaign.lastBestPlayerWeights,
    campaign.battleSeed,
    campaign.playerFormation,
    campaign.playerWeights,
    validationIssues.length,
    effectiveDifficulty,
    settings.autoTunePlayer,
  ]);

  // Battle playback loop (crisp 50ms base tick / speed, with a brief opening beat at tick 0)
  useEffect(() => {
    if (campaign.phase !== 'BATTLE' || !isPlaying || !activeBattle?.snapshots) return;

    const total = activeBattle.snapshots.length;
    if (tickIndex >= total - 1) {
      setIsPlaying(false);
      if (!isReplayMode) {
        finalizeBattleResult(activeBattle, campaign, campaign.lastPsoStats);
      }
      return;
    }

    const delayMs =
      tickIndex === 0
        ? Math.max(90, Math.round(320 / battleSpeed))
        : Math.max(12, Math.round(50 / battleSpeed));
    const id = window.setTimeout(() => {
      setTickIndex((prev) => Math.min(total - 1, prev + 1));
    }, delayMs);

    return () => window.clearTimeout(id);
  }, [
    campaign,
    isPlaying,
    activeBattle,
    tickIndex,
    battleSpeed,
    isReplayMode,
    finalizeBattleResult,
  ]);

  // Trigger result when playback hits last frame
  useEffect(() => {
    if (
      campaign.phase === 'BATTLE' &&
      !isReplayMode &&
      activeBattle?.snapshots &&
      tickIndex >= activeBattle.snapshots.length - 1 &&
      !isPlaying
    ) {
      // Wait slightly for final hit number readability or finalize immediately if reached via loop
    }
  }, [campaign.phase, isReplayMode, activeBattle, tickIndex, isPlaying]);

  // Auto-finalize when reaching the final tick during live playback
  const prevTickRef = useRef(0);
  useEffect(() => {
    const total = activeBattle?.snapshots?.length ?? 0;
    if (
      campaign.phase === 'BATTLE' &&
      !isReplayMode &&
      total > 0 &&
      tickIndex === total - 1 &&
      prevTickRef.current < total - 1
    ) {
      setIsPlaying(false);
      finalizeBattleResult(activeBattle!, campaign, campaign.lastPsoStats);
    }
    prevTickRef.current = tickIndex;
  }, [tickIndex, activeBattle, campaign, isReplayMode, finalizeBattleResult]);

  const handleSkipToResult = useCallback(() => {
    if (!activeBattle?.snapshots) return;
    setIsPlaying(false);
    setTickIndex(activeBattle.snapshots.length - 1);
    if (!isReplayMode) {
      finalizeBattleResult(activeBattle, campaign, campaign.lastPsoStats);
    }
  }, [activeBattle, isReplayMode, finalizeBattleResult, campaign]);

  const handleRestartBattle = useCallback(
    (newSeed?: number) => {
      const seedToUse = newSeed ?? campaign.battleSeed;
      const simResult = runBattleSimulation({
        playerFormation: campaign.playerFormation,
        aiFormation: campaign.aiFormation,
        playerWeights: campaign.playerWeights,
        aiWeights: campaign.aiWeights,
        seed: seedToUse,
        isOverclock: campaign.year === 5,
        recordSnapshots: true,
        recordLogs: true,
      });
      setCampaign((prev) => ({ ...prev, battleSeed: seedToUse, phase: 'BATTLE' }));
      setActiveBattle(simResult);
      setTickIndex(0);
      setIsPlaying(true);
    },
    [campaign.battleSeed, campaign.playerFormation, campaign.aiFormation, campaign.playerWeights, campaign.aiWeights, campaign.year]
  );

  const handleWatchAgain = useCallback(() => {
    if (campaign.lastBattleResult?.battlefieldVersion !== BATTLEFIELD_CONFIG.version) return;
    let sim = activeBattle;
    if (!sim || !sim.snapshots || sim.seed !== campaign.lastBattleResult.seed) {
      sim = runBattleSimulation({
        playerFormation: campaign.playerFormation,
        aiFormation: campaign.aiFormation,
        playerWeights: campaign.playerWeights,
        aiWeights: campaign.aiWeights,
        seed: campaign.lastBattleResult.seed,
        isOverclock: campaign.year === 5,
        recordSnapshots: true,
        recordLogs: true,
      });
      setActiveBattle(sim);
    }
    setIsReplayMode(true);
    setTickIndex(0);
    setIsPlaying(true);
    setCampaign((prev) => ({ ...prev, phase: 'BATTLE' }));
  }, [campaign, activeBattle]);

  const handleReplayYearLog = useCallback((log: YearLog) => {
    if (log.battlefieldVersion !== BATTLEFIELD_CONFIG.version ||
        log.formationBattlefieldVersion !== BATTLEFIELD_CONFIG.version ||
        log.rulesVersion !== COMBAT_RULES_VERSION) return;
    const sim = runBattleSimulation({
      playerFormation: log.playerFormation,
      aiFormation: log.aiFormation,
      playerWeights: log.playerWeights,
      aiWeights: log.aiWeights,
      seed: log.seed,
      isOverclock: log.year === 5,
      recordSnapshots: true,
      recordLogs: true,
    });
    setActiveBattle(sim);
    setTickIndex(0);
    setIsPlaying(true);
    setIsReplayMode(true);
    campaignBeforeReplay.current = campaign;
    setCampaign((prev) => ({
      ...prev,
      screen: 'GAME',
      phase: 'BATTLE',
      year: log.year,
      battleSeed: log.seed,
      playerFormation: cloneFormation(log.playerFormation),
      aiFormation: cloneFormation(log.aiFormation),
      playerWeights: log.playerWeights,
      aiWeights: log.aiWeights,
    }));
  }, [campaign]);

  const isEpochFinished = campaign.playerWins >= 3 || campaign.aiWins >= 3 || campaign.year >= 5;

  const handleNextYearOrEpoch = useCallback(() => {
    if (isEpochFinished) {
      setCampaign((prev) => ({ ...prev, screen: 'EPOCH_SUMMARY' }));
      return;
    }

    setUndoStack([]);
    setRedoStack([]);
    setSelectedUnitId(null);
    setIsReplayMode(false);
    setActiveBattle(null);
    setCampaign((prev) => ({
      ...prev,
      year: prev.year + 1,
      phase: 'PLAN',
      battleSeed: prev.battleSeed + 1013,
      lastBattleResult: null,
      lastExplanation: null,
    }));
  }, [isEpochFinished]);

  const handleRetryYear = useCallback(() => {
    setUndoStack([]);
    setRedoStack([]);
    setSelectedUnitId(null);
    setIsReplayMode(false);
    setActiveBattle(null);
    setCampaign((prev) => {
      // 1. Keep only completed logs from earlier years in this epoch (invalidating current year's match)
      const priorLogs = prev.currentEpochLogs.filter((l) => l.year < prev.year);

      // 2. Recompute prior player & AI wins strictly from previous completed years in this epoch
      const priorPlayerWins = priorLogs.filter((l) => l.winner === 'player').length;
      const priorAiWins = priorLogs.filter((l) => l.winner === 'ai').length;

      // 3. Recompute prior player & AI valor earned strictly from previous completed years in this epoch
      const priorPlayerValor = priorLogs.reduce(
        (sum, l) => sum + (l.year < 5 ? (l.winner === 'player' ? 2 : 3) : 0),
        0
      );
      const priorAiValor = priorLogs.reduce(
        (sum, l) => sum + (l.year < 5 ? (l.winner === 'player' ? 3 : 2) : 0),
        0
      );

      // 4. Revert balance stats if this match was recorded
      const nextBalance: BalanceStats = {
        totalAiCandidatesEvaluated: prev.balanceStats.totalAiCandidatesEvaluated,
        classTopAppearanceCounts: { ...prev.balanceStats.classTopAppearanceCounts },
        classWins: { ...prev.balanceStats.classWins },
        classMatches: { ...prev.balanceStats.classMatches },
        classTierSum: { ...prev.balanceStats.classTierSum },
        classDeployCount: { ...prev.balanceStats.classDeployCount },
      };

      if (prev.lastBattleResult) {
        const lastWinner = prev.lastBattleResult.winner;
        for (const u of prev.aiFormation) {
          nextBalance.classMatches[u.classId] = Math.max(0, nextBalance.classMatches[u.classId] - 1);
          if (lastWinner === 'ai') {
            nextBalance.classWins[u.classId] = Math.max(0, nextBalance.classWins[u.classId] - 1);
          }
          nextBalance.classTierSum[u.classId] = Math.max(0, nextBalance.classTierSum[u.classId] - u.tier);
          nextBalance.classDeployCount[u.classId] = Math.max(0, nextBalance.classDeployCount[u.classId] - 1);
        }
        for (const u of prev.playerFormation) {
          nextBalance.classMatches[u.classId] = Math.max(0, nextBalance.classMatches[u.classId] - 1);
          if (lastWinner === 'player') {
            nextBalance.classWins[u.classId] = Math.max(0, nextBalance.classWins[u.classId] - 1);
          }
          nextBalance.classTierSum[u.classId] = Math.max(0, nextBalance.classTierSum[u.classId] - u.tier);
          nextBalance.classDeployCount[u.classId] = Math.max(0, nextBalance.classDeployCount[u.classId] - 1);
        }
      }

      // 5. Recompute consecutive losses from prior logs in current epoch
      const priorConsecutiveLosses = priorLogs.reduce(
        (acc, l) => (l.winner === 'player' ? 0 : acc + 1),
        0
      );

      // 6. Ensure player's board formation does not exceed priorPlayerValor
      let sanitizedFormation = cloneFormation(prev.playerFormation);
      while (getInvestedValor(sanitizedFormation) > priorPlayerValor) {
        const upgraded = sanitizedFormation.filter((u) => u.tier > 1);
        if (upgraded.length === 0) break;
        const target = upgraded[upgraded.length - 1];
        target.tier = (target.tier - 1) as Tier;
      }

      const lastCompletedLog = priorLogs[priorLogs.length - 1] ?? null;

      return {
        ...prev,
        phase: 'PLAN',
        playerWins: priorPlayerWins,
        aiWins: priorAiWins,
        playerValorEarned: priorPlayerValor,
        aiValorEarned: priorAiValor,
        consecutiveLosses: priorConsecutiveLosses,
        effectiveDifficultyDrop: priorConsecutiveLosses >= 3,
        playerFormation: sanitizedFormation,
        lastYearPlayerFormation: lastCompletedLog ? cloneFormation(lastCompletedLog.playerFormation) : [],
        aiFormation: [],
        lastKnownAiFormation: lastCompletedLog ? cloneFormation(lastCompletedLog.aiFormation) : [],
        currentEpochLogs: priorLogs,
        battleSeed: prev.battleSeed + 1013,
        lastBattleResult: null,
        lastGaStats: null,
        lastPsoStats: null,
        lastExplanation: null,
        balanceStats: nextBalance,
      };
    });
    showToast(`Year ${campaign.year} reset. Outcomes and Valor earned this Year were discarded.`);
  }, [campaign.year, showToast]);

  const handleCommitAndAdvanceEpoch = useCallback(() => {
    setUndoStack([]);
    setRedoStack([]);
    setSelectedUnitId(null);
    setActiveBattle(null);
    setIsReplayMode(false);
    setCampaign((prev) => ({
      ...prev,
      screen: 'GAME',
      epoch: prev.epoch + 1,
      year: 1,
      phase: 'PLAN',
      playerWins: 0,
      aiWins: 0,
      playerValorEarned: 0,
      aiValorEarned: 0,
      playerFormation: [],
      lastYearPlayerFormation: [],
      aiFormation: [],
      lastKnownAiFormation: [],
      trainingHistory: [...prev.trainingHistory, ...prev.currentEpochLogs],
      currentEpochLogs: [],
      battleSeed: prev.battleSeed + 7919,
      lastBattleResult: null,
      lastGaStats: null,
      lastPsoStats: null,
      lastExplanation: null,
    }));
    showToast('Battle logs committed to AI training history.');
  }, [showToast]);

  const handleRetryCurrentEpoch = useCallback(() => {
    setUndoStack([]);
    setRedoStack([]);
    setSelectedUnitId(null);
    setActiveBattle(null);
    setIsReplayMode(false);
    setCampaign((prev) => ({
      ...prev,
      screen: 'GAME',
      year: 1,
      phase: 'PLAN',
      playerWins: 0,
      aiWins: 0,
      playerValorEarned: 0,
      aiValorEarned: 0,
      playerFormation: [],
      lastYearPlayerFormation: [],
      aiFormation: [],
      lastKnownAiFormation: [],
      currentEpochLogs: [],
      battleSeed: prev.battleSeed + 3571,
      lastBattleResult: null,
      lastExplanation: null,
    }));
  }, []);

  const handleNewGame = useCallback(() => {
    clearSavedCampaign();
    const fresh = createInitialCampaignState(campaign.tutorialCompleted);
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
  }, [campaign.tutorialCompleted]);

  const restoreCampaign = useCallback((saved: CampaignState) => {
    const safePhase =
      saved.phase === 'AI_PREPARING' || saved.phase === 'PSO_TUNING'
        ? 'PLAN'
        : saved.phase;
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
        playerWeights: saved.playerWeights,
        aiWeights: saved.aiWeights,
        seed: saved.battleSeed,
        isOverclock: saved.year === 5,
        recordSnapshots: true,
        recordLogs: true,
      });
      setActiveBattle(sim);
    } else {
      setActiveBattle(null);
    }
  }, []);

  const handleContinue = useCallback(() => {
    if (!savedSnapshot) return;
    restoreCampaign(savedSnapshot);
    if (savedSnapshot.incompatibleDeployments) showToast('An incompatible deployment was preserved in the save archive.');
  }, [savedSnapshot, restoreCampaign, showToast]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
        e.preventDefault();
        setHelpOpen((o) => !o);
        return;
      }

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

      if (e.key === ' ' && campaign.phase === 'BATTLE') {
        e.preventDefault();
        setIsPlaying((p) => !p);
        return;
      }

      if (campaign.phase === 'BATTLE') {
        if (e.key === '1') setBattleSpeed(1);
        if (e.key === '2') setBattleSpeed(2);
        if (e.key === '3') setBattleSpeed(4);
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
    selectedUnitId,
    validationIssues.length,
    handleUndo,
    handleRedo,
    handleRecallUnit,
    handleUpgradeUnit,
    handleStartYearPipeline,
    handleNextYearOrEpoch,
    handleRetryYear,
  ]);

  const currentBattleSnapshot: BattleSnapshot | null = useMemo(() => {
    if (!activeBattle?.snapshots || activeBattle.snapshots.length === 0) return null;
    const clamped = Math.min(tickIndex, activeBattle.snapshots.length - 1);
    return activeBattle.snapshots[clamped];
  }, [activeBattle, tickIndex]);

  const handleExportSave = () => {
    const json = exportSaveJson(campaign, settings);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `magic-and-machines-save-e${campaign.epoch}-y${campaign.year}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported save JSON.');
  };

  const handleImportSave = (raw: string) => {
    const parsed = importSaveJson(raw);
    if (!parsed) {
      showToast('Invalid save file.');
      return;
    }
    restoreCampaign(parsed.campaign);
    if (parsed.settings) updateSettings(parsed.settings);
    saveCampaignState(parsed.campaign);
    setSavedSnapshot(parsed.campaign);
    setSettingsOpen(false);
    showToast(parsed.campaign.incompatibleDeployments
      ? 'Save imported. An incompatible deployment was preserved in the save archive.'
      : `Imported save (Epoch ${parsed.campaign.epoch}, Year ${parsed.campaign.year}).`);
  };

  const handleResetSave = () => {
    clearSavedCampaign();
    setSavedSnapshot(null);
    setSettingsOpen(false);
    setCampaign({ ...createInitialCampaignState(false), screen: 'TITLE' });
    showToast('Save data cleared.');
  };

  const isPlanning = campaign.phase === 'PLAN';
  const navigationActions = {
    onGoTitle: () => setCampaign((previous) => ({ ...previous, screen: 'TITLE' })),
    onOpenSettings: () => setSettingsOpen(true),
    onOpenBalance: () => setBalanceOpen(true),
    onOpenHelp: () => setHelpOpen(true),
    onReplayTutorial: () => setTutorialStep(0),
  };

  return (
    <>
      {campaign.screen === 'TITLE' && (
        <TitleScreen
          savedCampaign={savedSnapshot}
          colorBlindMode={settings.colorBlindMode}
          difficulty={settings.difficulty}
          onNewGame={handleNewGame}
          onContinue={handleContinue}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenHelp={() => setHelpOpen(true)}
          onChangeDifficulty={(difficulty) => updateSettings({ difficulty })}
        />
      )}

      {campaign.screen === 'EPOCH_SUMMARY' && (
        <EpochSummaryScreen
          epoch={campaign.epoch}
          playerWins={campaign.playerWins}
          aiWins={campaign.aiWins}
          yearLogs={campaign.currentEpochLogs}
          trainingHistoryCount={campaign.trainingHistory.length}
          onReplayYearLog={handleReplayYearLog}
          onCommitAndAdvance={handleCommitAndAdvanceEpoch}
          onRetryEpoch={handleRetryCurrentEpoch}
        />
      )}

      {campaign.screen === 'GAME' && (
        <div className={`h-screen flex flex-col text-[var(--text-primary)] overflow-hidden ${isPlanning ? 'army-prep' : 'war-room-bg'}`}>
          {isPlanning ? (
            <ArmyPrepHud epoch={campaign.epoch} year={campaign.year} {...navigationActions} />
          ) : (
            <TopHud campaign={campaign} effectiveDifficulty={effectiveDifficulty} {...navigationActions} />
          )}

          <main className={`game-main flex-1 min-h-0 ${isPlanning ? 'prep-workspace' : 'game-main-battle p-3 gap-3'}`}>
            {isPlanning && <ArmyPrepHeading usedSpace={usedSpace} spaceCap={spaceCap} availableValor={availableValor} />}

            {/* Central Hex Battlefield Canvas */}
            <section className={`game-board min-w-0 relative overflow-hidden ${isPlanning ? 'prep-board prep-panel' : 'min-h-[320px] war-panel'}`}>
              {isPlanning ? (
                <PrepBoardHead
                  hexCount={GRID_ROWS * GRID_COLS}
                  lastAiCount={campaign.lastKnownAiFormation.length}
                  showLastAiOverlay={showLastAiOverlay}
                  aiEvolutionSummary={aiEvolutionSummary}
                  onToggleLastAiOverlay={() => setShowLastAiOverlay((visible) => !visible)}
                />
              ) : (
                <div className="board-topbar absolute z-10 inset-x-0 top-0 flex items-center justify-between px-3 py-1.5 pointer-events-none">
                  <span>{campaign.phase === 'BATTLE' ? 'LIVE BATTLE' : campaign.phase === 'RESULT' ? 'YEAR COMPLETE' : 'H.I.M. ANALYSIS'} <span className="text-[var(--text-muted)]">·</span> THE ASHEN CLEARING</span>
                  <span>FIELD 0{campaign.year} <span className="text-[var(--text-muted)]">·</span> EPOCH {String(campaign.epoch).padStart(2, '0')}</span>
                </div>
              )}
              <div className={isPlanning ? 'prep-board-surface' : 'h-full'}>
                <HexBoardCanvas
                  phase={campaign.phase}
                  playerFormation={campaign.playerFormation}
                  aiFormation={campaign.aiFormation}
                  lastKnownAiFormation={campaign.lastKnownAiFormation}
                  showLastAiOverlay={showLastAiOverlay}
                  battleSnapshot={currentBattleSnapshot}
                  selectedUnitId={selectedUnitId}
                  armedBenchClass={armedBenchClass}
                  warningUnitIds={warningUnitIds}
                  settings={settings}
                  playerWeights={campaign.playerWeights}
                  aiWeights={campaign.aiWeights}
                  onPlaceNewUnit={handlePlaceNewUnit}
                  onMoveUnit={handleMoveUnit}
                  onSelectUnit={setSelectedUnitId}
                  onRecallUnit={handleRecallUnit}
                  onHoverUnit={setHoverInfo}
                  onDragUnitStateChange={setBoardDragState}
                />
              </div>
              {isPlanning ? (
                <PrepBoardFoot settings={settings} onToggleSetting={(key) => updateSettings({ [key]: !settings[key] })} />
              ) : (
                <div className="board-bottombar absolute z-10 inset-x-0 bottom-0 flex items-center justify-between px-3 py-1.5 pointer-events-none">
                  <span><i className="board-status-dot" /> YOUR DEPLOYMENT ZONE</span>
                  <span>{campaign.playerFormation.length} UNITS DEPLOYED <span className="text-[var(--text-muted)]">·</span> {spaceLeft} SPACE LEFT</span>
                </div>
              )}
            </section>

            {isPlanning && (
              <LeftBenchPanel
                spaceLeft={spaceLeft}
                armedBenchClass={armedBenchClass}
                collapsed={leftBenchCollapsed}
                isDraggingBoardUnit={Boolean(boardDragState)}
                boardDragOverBench={Boolean(boardDragState?.overBench)}
                onToggleCollapse={() => setLeftBenchCollapsed((collapsed) => !collapsed)}
                onArmBenchClass={setArmedBenchClass}
                onHoverBench={setHoverInfo}
              />
            )}

            {/* Right Context Panel per Phase */}
            {isPlanning && (
              <RightInspectorPanel
                selectedUnit={selectedPlacedUnit}
                selectedAiUnit={selectedAiUnit}
                firstTargetInfo={planFirstTargetInfo}
                availableValor={availableValor}
                autoTunePlayer={settings.autoTunePlayer}
                playerWeights={campaign.playerWeights}
                isYear5Overclock={campaign.year === 5}
                collapsed={rightInspectorCollapsed}
                onToggleCollapse={() => setRightInspectorCollapsed((v) => !v)}
                onUpgradeUnit={handleUpgradeUnit}
                onRecallUnit={handleRecallUnit}
                onToggleAutoTune={(val) => updateSettings({ autoTunePlayer: val })}
                onChangeManualWeight={handleChangeManualWeight}
              />
            )}

            {(campaign.phase === 'AI_PREPARING' || campaign.phase === 'PSO_TUNING') && (
              <OptimizationPanel
                phase={campaign.phase}
                epoch={campaign.epoch}
                year={campaign.year}
                gaProgress={gaProgress}
                psoProgress={psoProgress}
              />
            )}

            {campaign.phase === 'BATTLE' && (
              <BattlePanel
                snapshot={currentBattleSnapshot}
                totalTicks={activeBattle?.snapshots?.length ?? 0}
                currentTickIndex={tickIndex}
                isPlaying={isPlaying}
                speed={battleSpeed}
                seed={campaign.battleSeed}
                isOverclock={campaign.year === 5}
                isReplayMode={isReplayMode}
                followedUnitId={selectedUnitId}
                logs={activeBattle?.logs ?? []}
                colorBlindMode={settings.colorBlindMode}
                playerWeights={campaign.playerWeights}
                aiWeights={campaign.aiWeights}
                onTogglePlay={() => setIsPlaying((p) => !p)}
                onChangeSpeed={setBattleSpeed}
                onStepTick={() => {
                  if (!isPlaying && activeBattle?.snapshots) {
                    setTickIndex((t) => Math.min(activeBattle.snapshots!.length - 1, t + 1));
                  }
                }}
                onSkipToResult={handleSkipToResult}
                onRestartBattle={handleRestartBattle}
                onScrubTick={(idx) => {
                  setIsPlaying(false);
                  setTickIndex(idx);
                }}
                onExitReplayToResult={
                  isReplayMode
                    ? () => {
                        setIsPlaying(false);
                        setIsReplayMode(false);
                        const original = campaignBeforeReplay.current;
                        campaignBeforeReplay.current = null;
                        setCampaign((p) => original ?? { ...p, phase: 'RESULT' });
                        setActiveBattle(null);
                      }
                    : undefined
                }
              />
            )}

            {campaign.phase === 'RESULT' && campaign.lastBattleResult && (
              <ResultPanel
                epoch={campaign.epoch}
                year={campaign.year}
                playerWins={campaign.playerWins}
                aiWins={campaign.aiWins}
                valorGainedThisYear={campaign.lastBattleResult.winner === 'player' ? 2 : 3}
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
          {isPlanning ? (
            <ArmyPrepActions
              canUndo={undoStack.length > 0}
              canRedo={redoStack.length > 0}
              hasLastYearFormation={campaign.lastYearPlayerFormation.length > 0}
              hasUnits={campaign.playerFormation.length > 0}
              spaceLeft={spaceLeft}
              validationIssues={validationIssues}
              onUndo={handleUndo}
              onRedo={handleRedo}
              onCopyLastYear={handleCopyLastYear}
              onAutoFill={handleAutoFill}
              onClearBoard={handleClearBoard}
              onReady={handleStartYearPipeline}
            />
          ) : (
            <footer className="game-footer flex items-center justify-between gap-4 px-4 py-1.5 text-[9px] font-mono uppercase tracking-wider">
              <button className="btn-ghost px-1 py-0.5" onClick={navigationActions.onGoTitle}>Esc&nbsp;&nbsp; Main menu</button>
              <span className="hidden sm:block">{campaign.phase === 'BATTLE' ? 'Space pause · 1× / 2× / 4× playback' : 'H.I.M. is learning from every year'}</span>
              <span className="text-[var(--text-muted)]">MAGIC&amp;MACHINES <span className="text-[var(--gold)]">·</span> DEV BUILD</span>
            </footer>
          )}
        </div>
      )}

      {/* Floating Tooltip & Toast */}
      <UnitTooltip info={hoverInfo} />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          style={{ zIndex: 'var(--z-toast)' }}
          className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-[var(--bg-elevated)] border border-[var(--border-luminous)] text-[var(--text-primary)] text-xs font-medium px-4 py-2 rounded-[var(--radius-md)] shadow-[var(--shadow-tooltip)] backdrop-blur-md"
        >
          {toast}
        </div>
      )}

      {/* Modals & Tutorial */}
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        effectiveDifficulty={effectiveDifficulty}
        antiFrustrationActive={campaign.effectiveDifficultyDrop}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={updateSettings}
        onExportSave={handleExportSave}
        onImportSave={handleImportSave}
        onResetSave={handleResetSave}
      />

      <BalanceReportModal
        open={balanceOpen}
        stats={campaign.balanceStats}
        colorBlindMode={settings.colorBlindMode}
        onClose={() => setBalanceOpen(false)}
      />

      <HelpModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        onStartTutorial={() => setTutorialStep(0)}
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
    </>
  );
}
