import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { validateEpochInWorker } from '../engine/aiWorkerClient';
import { campaignPolicy } from '../engine/optimization/intelligencePolicy';
import type { IntelligenceUpdate } from '../engine/optimization/intelligenceTypes';
import { battleIdentity } from '../engine/optimization/strategy';
import type { CampaignState, Difficulty } from '../engine/types';
import { canAdvanceEpoch, finishIntelligenceReview } from './progression';

export function useEpochIntelligence(
  campaign: CampaignState, selectedDifficulty: Difficulty, replaying: boolean, setCampaign: Dispatch<SetStateAction<CampaignState>>,
) {
  const [completed, setCompleted] = useState<{ key: string; update: IntelligenceUpdate }>();
  const completedRef = useRef<typeof completed>(undefined);
  const latest = useRef(campaign);
  latest.current = campaign;
  const provisional = campaign.screen !== 'TITLE' && !replaying && canAdvanceEpoch(campaign) && campaign.currentEpochLogs.length > 0;
  const pending = campaign.screen !== 'TITLE' && !replaying ? campaign.pendingIntelligenceEpoch : undefined;
  const sourceEpoch = provisional ? campaign.epoch : pending?.epoch;
  const difficulty = provisional ? selectedDifficulty : pending?.difficulty ?? selectedDifficulty;
  const sourceLogs = provisional ? campaign.currentEpochLogs : campaign.trainingHistory.filter((log) => log.epoch === sourceEpoch);
  const key = sourceEpoch !== undefined && sourceLogs.length
    ? `${sourceEpoch}/${difficulty}/${sourceLogs.map((log) => `${battleIdentity(log)}:${log.seed}`).join(',')}` : undefined;

  useEffect(() => {
    if (!key || sourceEpoch === undefined) return;
    if (completedRef.current?.key === key) {
      const { update } = completedRef.current;
      setCampaign((prev) => finishIntelligenceReview(prev, update));
      return;
    }
    const state = latest.current;
    const epochLogs = state.epoch === sourceEpoch ? state.currentEpochLogs : state.trainingHistory.filter((log) => log.epoch === sourceEpoch);
    const incumbent = campaignPolicy(state, difficulty);
    const controllers = epochLogs.at(-1)?.combatPolicy?.controllers;
    const controller = new AbortController();
    const publish = (update: IntelligenceUpdate) => {
      if (controller.signal.aborted) return;
      completedRef.current = { key, update };
      setCompleted(completedRef.current);
      setCampaign((prev) => finishIntelligenceReview(prev, update));
    };
    void validateEpochInWorker({
      sourceEpoch, epochLogs, history: state.trainingHistory, incumbent, memory: state.intelligence, difficulty, now: Date.now(),
      tacticalApplication: controllers ? { enabled: true, applyTo: {
        player: controllers.player === 'advanced', ai: controllers.ai === 'advanced',
      } } : undefined,
    }, controller.signal).then(publish, () => publish({
      sourceEpoch, sourceBattleIds: epochLogs.map(battleIdentity), policy: incumbent,
      candidateArchive: state.intelligence?.pendingStrategies ?? incumbent.archive, tacticalCandidates: state.intelligence?.pendingTactics ?? [],
      tacticalRevisions: state.intelligence?.tacticalRevisions ?? [], archiveEvaluated: 0, archiveValidated: 0, tacticalEvaluated: 0,
      decision: { status: 'unavailable', runtimeMs: 0, simulations: 0 },
    }));
    return () => controller.abort();
  }, [key, sourceEpoch, difficulty, setCampaign]);

  return { update: completed?.key === key ? completed?.update : undefined, pending: Boolean(key && completed?.key !== key) };
}
