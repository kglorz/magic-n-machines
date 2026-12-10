import assert from 'node:assert/strict';
import test from 'node:test';
import { ABILITY_CAST_CONFIGS } from '../engine/casting';
import {
  CLASS_BALANCE,
  CLASS_DEFS,
  getArcherRamp,
  getArcherSuper,
  getAssassinStealthConfig,
  getKnightReflectionCoeff,
  getUnitStatsForTier,
  TIER_BONUSES,
  UNIT_CLASS_IDS,
} from '../engine/classes';
import { YEAR_SCHEDULE } from '../engine/economy';
import {
  CODEX_PRIMARY_TABS,
  ENGINE_ABILITY_CAST_ROWS,
  GLOSSARY_CATEGORIES,
  GLOSSARY_ENTRIES,
  MECHANICS_CHAPTERS,
  WORLD_CHRONICLE,
  WORLD_REGIONS,
  getUnitAbilitiesStructured,
  getUnitAvailableAnimations,
  getUnitTierBreakdown,
} from './codexData';

test('Codex primary navigation strictly contains exact 4 tabs', () => {
  assert.deepEqual(
    CODEX_PRIMARY_TABS.map((t) => t.id),
    ['units', 'glossary', 'mechanics', 'world']
  );
  assert.deepEqual(
    CODEX_PRIMARY_TABS.map((t) => t.label),
    ['Units', 'Glossary', 'Mechanics', 'World Map']
  );
});

test('All 10 faction-unit pairs return manifest animations matching actual metadata', () => {
  for (const team of ['player', 'ai'] as const) {
    for (const classId of UNIT_CLASS_IDS) {
      const anims = getUnitAvailableAnimations(team, classId);
      assert.ok(anims.length > 0, `${team}/${classId} should expose animations`);
      assert.ok(
        anims.some((a) => a.id === 'idle' || a.id === 'float'),
        `${team}/${classId} must have idle/float default loop`
      );
      for (const a of anims) {
        assert.ok(a.frameCount >= 1);
        assert.ok(a.fps >= 1);
      }
    }
  }

  // Verify specific manifest differences (.exe super 8 frames @ 8fps vs assassin super 12 @ 12fps)
  const exeSuper = getUnitAvailableAnimations('ai', 'assassin').find((a) => a.id === 'super');
  const assassinSuper = getUnitAvailableAnimations('player', 'assassin').find(
    (a) => a.id === 'super'
  );
  assert.ok(exeSuper && assassinSuper);
  assert.equal(exeSuper.frameCount, 8);
  assert.equal(exeSuper.fps, 8);
  assert.equal(assassinSuper.frameCount, 12);
  assert.equal(assassinSuper.fps, 12);
});

test('Unit tier breakdown matches authoritative engine stats across Tiers 1-3', () => {
  for (const team of ['player', 'ai'] as const) {
    for (const classId of UNIT_CLASS_IDS) {
      const breakdown = getUnitTierBreakdown(classId, team);
      assert.equal(breakdown.length, 3);
      for (const row of breakdown) {
        const expected = getUnitStatsForTier(classId, row.tier);
        assert.equal(row.stats.hp, expected.hp);
        assert.equal(row.stats.atk, expected.atk);
        assert.equal(row.stats.def, expected.def);
        assert.equal(row.stats.space, CLASS_DEFS[classId].space);
        assert.equal(row.valorTotal, TIER_BONUSES[row.tier].valorTotal);
      }
    }
  }
});

test('All 90 Codex abilities provide concise tier-specific cards and complete preview data', () => {
  let count = 0;
  for (const team of ['player', 'ai'] as const) {
    for (const classId of UNIT_CLASS_IDS) {
      const def = CLASS_DEFS[classId];
      const resource = team === 'player' ? 'Mana' : 'Energy';
      for (const tier of [1, 2, 3] as const) {
        const { basic, passive, super: ultimate } = getUnitAbilitiesStructured(classId, team, tier);
        assert.equal(basic.name, def.basicAttackName[team]);
        assert.equal(passive.name, def.passiveName[team]);
        assert.equal(ultimate.name, def.superName[team]);
        for (const ability of [basic, passive, ultimate]) {
          count += 1;
          const compactStats = ability.stats.filter((stat) => !stat.detailOnly);
          assert.ok(ability.icon && ability.summary && ability.activation && ability.enhancement);
          assert.ok(ability.compactSummary.split(/\s+/).length <= 20, ability.name);
          assert.ok(compactStats.length >= 3 && compactStats.length <= 6, ability.name);
          assert.equal(new Set(ability.stats.map(({ label }) => label)).size, ability.stats.length);
          assert.ok(ability.stats.every(({ label, value }) => label && String(value) && value !== 0));
        }
        assert.equal(basic.stats.find(({ label }) => label === 'Base ATK')?.value, getUnitStatsForTier(classId, tier).atk);
        assert.equal(ultimate.stats.find(({ label }) => label === resource)?.value, def.energyCost);
      }
    }
  }
  assert.equal(count, 90);
});

test('Codex stats use live balance and omit locked rows for both factions', () => {
  const b = CLASS_BALANCE;
  const percent = (value: number) => `${Math.round(value * 100)}%`;
  const rows = (ability: ReturnType<typeof getUnitAbilitiesStructured>['super']) =>
    Object.fromEntries(ability.stats.map(({ label, value }) => [label, value]));

  for (const team of ['player', 'ai'] as const) {
    for (const tier of [1, 2, 3] as const) {
      const hasTier2Passive = tier >= 2;
      const master = tier === 3;
      const knight = getUnitAbilitiesStructured('knight', team, tier);
      const barbarian = getUnitAbilitiesStructured('barbarian', team, tier);
      const assassin = getUnitAbilitiesStructured('assassin', team, tier);
      const archer = getUnitAbilitiesStructured('archer', team, tier);
      const mage = getUnitAbilitiesStructured('mage', team, tier);

      assert.equal(rows(knight.passive)['Taunt radius'], `${hasTier2Passive ? b.knightProvocationRadiusT2 : b.knightProvocationRadiusT1} hexes`);
      assert.match(knight.passive.synergies!.join(' '), new RegExp(`${b.vanguardManaHpThresholdT2} HP.+${b.vanguardManaHpThresholdT3} HP`));
      assert.equal(rows(knight.super).Reflection, percent(getKnightReflectionCoeff(tier)));
      assert.equal(rows(knight.super)['Ally shield'], master ? `${percent(b.knightAllyShieldPctT3)} HP` : undefined);
      assert.equal(rows(barbarian.super).Knockback, master ? `${b.barbarianKnockbackHexesT3} hex` : undefined);
      assert.equal(rows(barbarian.super).Stun, master ? `${b.barbarianStunSec}s` : undefined);
      const stealth = getAssassinStealthConfig(tier);
      assert.equal(rows(assassin.passive)[team === 'player' ? 'Opening stealth' : 'Opening cloak'], `${stealth.openingSec}s`);
      assert.equal(rows(assassin.passive)[team === 'player' ? 'Kill stealth' : 'Kill cloak'], `${stealth.killSec}s`);
      assert.equal(rows(assassin.passive)['Ambush damage'], hasTier2Passive ? `+${percent(stealth.ambushMultiplier - 1)}` : undefined);
      assert.equal(rows(assassin.super)[master ? 'Flat raw / clone' : 'Flat raw damage'], master ? b.assassinSuperRawT3 : b.assassinSuperRawT1);
      assert.equal(rows(assassin.super)['Missing HP'], `+${percent(b.assassinSuperMissingHpPct)}`);
      assert.equal(rows(assassin.super)['Max clones'], master ? b.assassinSuperMaxClones : undefined);
      assert.equal(rows(archer.passive)['Max stacks'], getArcherRamp(tier).maxStacks);
      assert.equal(rows(archer.super).Projectiles, getArcherSuper(tier).projectileCount);
      assert.equal(rows(mage.passive)['Secondary hexes'], hasTier2Passive ? b.mageSplashHexesT2 : b.mageSplashHexesT1);
      assert.equal(rows(mage.super)[team === 'player' ? 'Shatter raw' : 'Aftershock raw'], master ? b.mageSuperShatterBonus : undefined);
      assert.equal(rows(mage.super)['Field duration'], master ? `${b.mageFrostFieldSec}s` : undefined);
    }
  }
});

test('Glossary has exact 8 categories and valid cross-links', () => {
  assert.equal(GLOSSARY_CATEGORIES.length, 8);
  const categoryIds = new Set(GLOSSARY_CATEGORIES.map((c) => c.id));
  const termIds = new Set(GLOSSARY_ENTRIES.map((e) => e.id));

  for (const entry of GLOSSARY_ENTRIES) {
    assert.ok(categoryIds.has(entry.category), `Invalid category on ${entry.id}`);
    for (const rel of entry.relatedTerms ?? []) {
      assert.ok(termIds.has(rel), `Missing related term ${rel} referenced by ${entry.id}`);
    }
  }
});

test('Mechanics chapters cover exact 12 chapters and live casting/year tables', () => {
  assert.equal(MECHANICS_CHAPTERS.length, 12);
  assert.equal(ENGINE_ABILITY_CAST_ROWS.length, Object.values(ABILITY_CAST_CONFIGS).length);
  assert.equal(YEAR_SCHEDULE.length, 5);
});

test('World Map archive contains all 7 canon regions and 4 historical chronicle eras', () => {
  assert.equal(WORLD_REGIONS.length, 7);
  assert.equal(WORLD_CHRONICLE.length, 4);
});
