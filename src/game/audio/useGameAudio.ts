import { useEffect, useRef } from 'react';
import { computeTeamSynergyRanks } from '../engine/classes';
import { resolveTeamAssetFaction } from '../engine/factions';
import type { CampaignState, GameSettings, PlacedUnit } from '../engine/types';
import { audio, type Music } from './AudioManager';
import { battleCues, boardPan, type Playback } from './battleCues';

function placement(previous: PlacedUnit[], current: PlacedUnit[], faction: CampaignState['playerFaction']) {
  const side = resolveTeamAssetFaction('player', faction);
  const before = new Map(previous.map(u => [u.id, u]));
  const upgraded = current.find(u => u.tier > (before.get(u.id)?.tier ?? u.tier));
  const moved = current.find(u => {
    const old = before.get(u.id);
    return !old || u.q !== old.q || u.r !== old.r || u.classId !== old.classId;
  });
  if (upgraded) audio.play(`${side}.upgrade`, boardPan(upgraded, faction));
  else if (moved) audio.play(`${side}.deploy`, boardPan(moved, faction));
  else if (previous.length > current.length) audio.play('ui.back');
  const oldRanks = computeTeamSynergyRanks(previous);
  const ranks = computeTeamSynergyRanks(current);
  const tags = Object.keys(ranks) as (keyof typeof ranks)[];
  if (tags.some(key => (ranks[key] ?? 0) > (oldRanks[key] ?? 0))) {
    audio.play(`${side}.synergy`);
  }
}

export function useGameAudio(settings: GameSettings, campaign: CampaignState, prologue: boolean, playback: Playback | null) {
  const { screen, phase, playerFormation, playerFaction = 'magic' } = campaign;
  const scene: Music | null = prologue ? null : screen === 'TITLE' ? 'music.menu'
    : screen === 'EPOCH_SUMMARY' || phase === 'RESULT' ? 'music.result'
    : phase === 'BATTLE' ? 'music.combat' : 'music.preparation';

  useEffect(() => {
    window.addEventListener('pointerdown', audio.unlock, true);
    window.addEventListener('keydown', audio.unlock, true);
    window.addEventListener('click', audio.unlock, true);
    return () => {
      window.removeEventListener('pointerdown', audio.unlock, true);
      window.removeEventListener('keydown', audio.unlock, true);
      window.removeEventListener('click', audio.unlock, true);
      audio.dispose();
    };
  }, []);
  useEffect(() => { audio.configure(settings); }, [settings]);
  useEffect(() => { audio.scene(scene); }, [scene]);

  const formation = useRef<PlacedUnit[] | null>(null);
  useEffect(() => {
    const next = screen === 'GAME' && phase === 'PLAN' && !prologue ? playerFormation : null;
    if (settings.soundEnabled && next && formation.current && formation.current !== next) {
      placement(formation.current, next, playerFaction);
    }
    formation.current = next;
  }, [screen, phase, playerFormation, playerFaction, prologue, settings.soundEnabled]);

  const last = useRef<Playback | null>(null);
  useEffect(() => {
    const prev = last.current;
    last.current = scene === 'music.combat' && settings.soundEnabled ? playback : null;
    if (prev && (!last.current?.playing || last.current.battle !== prev.battle)) audio.stopEffects(true);
    if (!last.current) return;
    for (const { cue, pan } of battleCues(prev, last.current, playerFaction)) audio.play(cue, pan, true);
  }, [playback, scene, playerFaction, settings.soundEnabled]);
}
