import { CLASS_BALANCE, SYNERGY_BONUSES, type SynergyTag } from '../engine/classes';

const percent = (value: number) => Math.round(value * 100);

export interface SynergyTooltipMeta {
  id: SynergyTag;
  name: string;
  contributors: string;
  lv1Effect: string;
  lv2Effect: string;
}

export const SYNERGY_TOOLTIP_META: Record<SynergyTag, SynergyTooltipMeta> = {
  vanguard: {
    id: 'vanguard',
    name: 'Vanguard',
    contributors: 'Knight · Barbarian / E-403 · rzr',
    lv1Effect: `2+ units: Eligible Knights, Barbarians, E-403 & rzr gain 1 Mana/Energy per ${CLASS_BALANCE.vanguardManaHpThresholdT2} actual HP lost.`,
    lv2Effect: `3+ units with both classes: Eligible Knights, Barbarians, E-403 & rzr gain 1 Mana/Energy per ${CLASS_BALANCE.vanguardManaHpThresholdT3} actual HP lost.`,
  },
  skirmisher: {
    id: 'skirmisher',
    name: 'Skirmisher',
    contributors: 'Barbarian · Assassin',
    lv1Effect: `2+ units: +${percent(SYNERGY_BONUSES.skirmisher[2])}% movement speed for Barbarians & Assassins.`,
    lv2Effect: `3+ units with both classes: +${percent(SYNERGY_BONUSES.skirmisher[3])}% movement speed for Barbarians & Assassins.`,
  },
  precision: {
    id: 'precision',
    name: 'Precision',
    contributors: 'Assassin · Archer',
    lv1Effect: `2+ units: +${percent(SYNERGY_BONUSES.precision[2])}% critical chance for Assassins & Archers.`,
    lv2Effect: `3+ units with both classes: +${percent(SYNERGY_BONUSES.precision[3])}% critical chance for Assassins & Archers.`,
  },
  artillery: {
    id: 'artillery',
    name: 'Artillery',
    contributors: 'Archer · Mage',
    lv1Effect: `2+ units: +${percent(SYNERGY_BONUSES.artillery[2])}% attack speed for Archers & Mages.`,
    lv2Effect: `3+ units with both classes: +${percent(SYNERGY_BONUSES.artillery[3])}% attack speed for Archers & Mages.`,
  },
  dominion: {
    id: 'dominion',
    name: 'Dominion',
    contributors: 'Mage · Knight',
    lv1Effect: `2+ units: +${percent(CLASS_BALANCE.dominionDurationPctT2)}% CC duration for Mages & Knights (max ${CLASS_BALANCE.maxHardCcSec}s).`,
    lv2Effect: `3+ units with both classes: +${percent(CLASS_BALANCE.dominionDurationPctT3)}% CC duration for Mages & Knights (max ${CLASS_BALANCE.maxHardCcSec}s).`,
  },
};
