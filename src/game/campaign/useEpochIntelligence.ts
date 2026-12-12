import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { validateEpochInWorker } from '../engine/aiWorkerClient';
import { getDefaultPSOProfile } from '../engine/classes';
import { campaignPolicy } from '../engine/optimization/intelligencePolicy';
import type { IntelligenceUpdate } from '../engine/optimization/intelligenceTypes';
import { battleIdentity } from '../engine/optimization/strategy';
import { reportFrameworkError } from '../engine/framework/runtime';
import type { CampaignState, Difficulty } from '../engine/types';
import { canAdvanceEpoch, finishIntelligenceReview } from './progression';

export function useEpochIntelligence(
  campaign: CampaignState, selectedDifficulty: Difficulty, replaying: boolean, setCampaign: Dispatch<SetStateAction<CampaignState>>,
) {
  const [completed, setCompleted] = useState<{ key: string; update: IntelligenceUpdate }>();
  const latest = useRef(campaign);
  latest.current = campaign;
  const provisional = campaign.screen !== 'TITLE' && !replaying && canAdvanceEpoch(campaign) && campaign.currentEpochLogs.length > 0;
  const pending = campaign.screen !== 'TITLE' && !replaying ? campaign.pendingIntelligenceEpoch : undefined;
  const sourceEpoch = provisional ? campaign.epoch : pending?.epoch;
  const difficulty = provisional ? selectedDifficulty : pending?.difficulty ?? selectedDifficulty;
  const sourceLogs = provisional ? campaign.currentEpochLogs : campaign.trainingHistory.filter((log) => log.epoch === sourceEpoch);
  const key = sourceEpoch !== undefined && sourceLogs.length
    ? JSON.stringify([campaign.slotId, campaign.playerFaction, sourceEpoch, difficulty,
      campaign.intelligence?.policy.revision, sourceLogs.map(log => [battleIdentity(log), log.seed, log.recordedAt])])
    : undefined;

  // A completed worker and the advance click may queue updates in either order.
  useEffect(() => {
    if (pending && completed && completed.key === key) {
      setCampaign(prev => finishIntelligenceReview(prev, completed.update));
    }
  }, [pending, completed, key, setCampaign]);

  useEffect(() => {
    if (!key || sourceEpoch === undefined) return;
    if (completed?.key === key) return;
    const state = latest.current;
    const epochLogs = state.epoch === sourceEpoch ? state.currentEpochLogs : state.trainingHistory.filter((log) => log.epoch === sourceEpoch);
    const incumbent = campaignPolicy(state, difficulty);
    const controllers = epochLogs.at(-1)?.combatPolicy?.controllers;
    const controller = new AbortController();
    const publish = (update: IntelligenceUpdate) => {
      if (controller.signal.aborted) return;
      setCompleted({ key, update });
    };
    void validateEpochInWorker({
      sourceEpoch, epochLogs, history: state.trainingHistory.filter(log => log.epoch < sourceEpoch), incumbent, memory: state.intelligence, difficulty, now: Date.now(),
      tacticalProfile: state.sharedTactics?.incumbent ?? getDefaultPSOProfile(),
      tacticalApplication: controllers ? { enabled: true, applyTo: {
        player: controllers.player === 'advanced', ai: controllers.ai === 'advanced',
      } } : undefined,
    }, controller.signal).then(publish, error => {
      if (controller.signal.aborted) return;
      reportFrameworkError(error);
      publish({
        sourceEpoch, sourceBattleIds: epochLogs.map(battleIdentity), sourceSeeds: epochLogs.map(log => log.seed),
        baseRevision: incumbent.revision, policy: incumbent,
        candidateArchive: state.intelligence?.pendingStrategies ?? incumbent.archive, archiveEvaluated: 0, archiveValidated: 0,
        decision: { status: 'unavailable', runtimeMs: 0, simulations: 0 },
      });
    });
    return () => controller.abort();
  }, [key, sourceEpoch, difficulty, completed]);

  return { update: completed?.key === key ? completed?.update : undefined, pending: Boolean(key && completed?.key !== key) };
}
