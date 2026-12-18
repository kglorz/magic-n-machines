import { CLASS_BALANCE } from '../classes';

export const MAX_TICKS = Math.round((CLASS_BALANCE.maxBattleSec * 1000) / CLASS_BALANCE.tickMs);
export const SUDDEN_DEATH_HARD_CAP = MAX_TICKS + Math.ceil(1200 / CLASS_BALANCE.suddenDeathDamagePerTick);
export const OVERCLOCK_TICKS = Math.round((CLASS_BALANCE.overclockIntervalSec * 1000) / CLASS_BALANCE.tickMs);
export const SUPER_WAIT_TICKS = Math.round((CLASS_BALANCE.superWaitFallbackSec * 1000) / CLASS_BALANCE.tickMs);
export const TICKS_PER_SECOND = 1000 / CLASS_BALANCE.tickMs;
