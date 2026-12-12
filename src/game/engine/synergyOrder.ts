import { countSynergyContributors, type EligibleSynergyRank, type SynergyTag, type TeamSynergyRanks } from './classes';
import type { PlacedUnit } from './types';

export const DEFAULT_SYNERGY_ORDER: readonly SynergyTag[] = [
  'vanguard',
  'skirmisher',
  'precision',
  'artillery',
  'dominion',
];

export type SynergyLevel = 0 | 1 | 2;

export type SynergyCounts = Record<SynergyTag, number>;

export interface SynergyTrackEntry {
  lv1Seq: number | null;
  lv2Seq: number | null;
}

export interface SynergyFormationTrack {
  nextSeq: number;
  entries: Record<SynergyTag, SynergyTrackEntry>;
}

export function computeSynergyCounts(formation: readonly PlacedUnit[]): SynergyCounts {
  return {
    vanguard: 0,
    skirmisher: 0,
    precision: 0,
    artillery: 0,
    dominion: 0,
    ...countSynergyContributors(formation),
  };
}

export function getSynergyLevel(rank: EligibleSynergyRank | undefined): SynergyLevel {
  if (rank === 3) return 2;
  if (rank === 2) return 1;
  return 0;
}

export function getSynergyTier(level: SynergyLevel) {
  if (level === 2) return 'lv2';
  if (level === 1) return 'lv1';
  return 'inactive';
}

export function createInitialSynergyTrack(): SynergyFormationTrack {
  return {
    nextSeq: 1,
    entries: {
      vanguard: { lv1Seq: null, lv2Seq: null },
      skirmisher: { lv1Seq: null, lv2Seq: null },
      precision: { lv1Seq: null, lv2Seq: null },
      artillery: { lv1Seq: null, lv2Seq: null },
      dominion: { lv1Seq: null, lv2Seq: null },
    },
  };
}

export function advanceSynergyTrack(
  prevTrack: SynergyFormationTrack,
  ranks: TeamSynergyRanks
): SynergyFormationTrack {
  let nextSeq = prevTrack.nextSeq;
  let changed = false;
  const nextEntries = { ...prevTrack.entries };

  for (const id of DEFAULT_SYNERGY_ORDER) {
    const level = getSynergyLevel(ranks[id]);
    const prev = prevTrack.entries[id];
    let nextEntry = prev;

    if (level === 0) {
      if (prev.lv1Seq !== null || prev.lv2Seq !== null) {
        nextEntry = { lv1Seq: null, lv2Seq: null };
      }
    } else if (level === 1) {
      const lv1Seq = prev.lv1Seq ?? nextSeq++;
      if (lv1Seq !== prev.lv1Seq || prev.lv2Seq !== null) {
        nextEntry = { lv1Seq, lv2Seq: null };
      }
    } else {
      const lv1Seq = prev.lv1Seq ?? nextSeq++;
      const lv2Seq = prev.lv2Seq ?? nextSeq++;
      if (lv1Seq !== prev.lv1Seq || lv2Seq !== prev.lv2Seq) {
        nextEntry = { lv1Seq, lv2Seq };
      }
    }

    if (nextEntry !== prev) {
      changed = true;
      nextEntries[id] = nextEntry;
    }
  }

  if (!changed) return prevTrack;
  return {
    nextSeq,
    entries: nextEntries,
  };
}

export function getOrderedSynergies(
  ranks: TeamSynergyRanks,
  track: SynergyFormationTrack
): SynergyTag[] {
  return [...DEFAULT_SYNERGY_ORDER].sort((a, b) => {
    const lvlA = getSynergyLevel(ranks[a]);
    const lvlB = getSynergyLevel(ranks[b]);
    if (lvlA !== lvlB) return lvlB - lvlA;

    if (lvlA === 2) {
      const diff = (track.entries[a].lv2Seq ?? 0) - (track.entries[b].lv2Seq ?? 0);
      if (diff !== 0) return diff;
    } else if (lvlA === 1) {
      const diff = (track.entries[a].lv1Seq ?? 0) - (track.entries[b].lv1Seq ?? 0);
      if (diff !== 0) return diff;
    }

    return DEFAULT_SYNERGY_ORDER.indexOf(a) - DEFAULT_SYNERGY_ORDER.indexOf(b);
  });
}
