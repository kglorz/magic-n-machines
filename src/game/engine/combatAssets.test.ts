import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { AssetManager, GameAssetAdapter, sliceSpriteFrame, UNIT_ASSET_FOLDERS } from '../../shared/assets';
import { CLASS_DEFS, UNIT_CLASS_IDS } from './classes';
import { hexDistance, offsetToAxial } from './hex';
import { runBattleSimulation } from './simulator';
import type { BattleSnapshot, BattleUnitState, Team } from './types';

const TEAMS = ['player', 'ai'] as const;
const ANIMATIONS = ['idle', 'move', 'attack', 'hit', 'death', 'passive', 'super', 'lift', 'float', 'drop'] as const;

const assetRoot = fileURLToPath(new URL('../../assets/', import.meta.url));
const images: Record<string, string> = {};
const manifests: Record<string, Record<string, unknown>> = {};
for (const file of readdirSync(assetRoot, { recursive: true, withFileTypes: true })) {
  if (!file.isFile()) continue;
  const absolutePath = join(file.parentPath, file.name);
  const path = relative(assetRoot, absolutePath).split(sep).join('/');
  if (file.name === 'manifest.json') manifests[path] = JSON.parse(readFileSync(absolutePath, 'utf8'));
  if (/\.(png|webp|jpe?g)$/.test(path)) images[path] = pathToFileURL(absolutePath).href;
}
const assetManager = new AssetManager({ images, manifests });
const gameAssetAdapter = new GameAssetAdapter(assetManager);

test('all faction portraits resolve from their mapped unit folders without faction fallbacks', () => {
  for (const team of TEAMS) {
    for (const classId of UNIT_CLASS_IDS) {
      const folder = gameAssetAdapter.getUnitFolderSpec(team, classId);
      for (const variant of ['icon', 'bust', 'full_body'] as const) {
        const portrait = assetManager.resolveUnitPortrait(team, classId, variant);
        assert.ok(portrait?.staticMetadata, `${team}/${classId}/${variant}`);
        assert.equal(portrait.relativePath, `${folder.relativeDir}/portraits/${variant}.png`);
        assert.equal(portrait.usedFallback, false);
      }
    }
  }
  assert.equal(UNIT_ASSET_FOLDERS.machines.archer.displayName, '==>');
  assert.equal(CLASS_DEFS.archer.aiName, '==>');
});

test('approved branding, codex, H.I.M. and interface assets resolve centrally', () => {
  const masthead = assetManager.resolver.resolveBranding('title_logo');
  const machineEye = assetManager.resolver.resolveBranding('him_logo');
  const crashSite = assetManager.resolver.resolveBattlefield('robot_crash_site');
  const uiIcons = assetManager.resolver.resolveUi('icons');
  const humanitySynergies = assetManager.resolver.resolveUi('synergy_humanity');
  const machineSynergies = assetManager.resolver.resolveUi('synergy_machines');
  const animatedEye = assetManager.resolver.resolveBattlefield('time_portal_him_eyes');

  assert.equal(masthead?.staticMetadata?.width, 280);
  assert.equal(masthead?.staticMetadata?.height, 112);
  assert.equal(machineEye?.staticMetadata?.width, 112);
  assert.ok(crashSite?.staticMetadata?.atlas);
  assert.equal(uiIcons?.staticMetadata?.width, 186);
  assert.equal(humanitySynergies?.staticMetadata?.width, 156);
  assert.equal(machineSynergies?.staticMetadata?.width, 156);
  assert.equal(animatedEye?.staticMetadata?.atlas?.columns, 8);
});

test('each combatant resolves its approved directional sheets and combat assets', () => {
  const folders = {
    player: ['knight', 'barbarian', 'assassin', 'archer', 'mage'],
    ai: ['E-403', 'rzr', '.exe', 'eq_eq_gt', 'Z4P'],
  };
  for (const team of TEAMS) {
    for (const [index, classId] of UNIT_CLASS_IDS.entries()) {
      const folder = gameAssetAdapter.getUnitFolderSpec(team, classId);
      assert.equal(folder.folderName, folders[team][index]);
      for (const animation of ANIMATIONS) {
        const asset = assetManager.resolveUnitSprite(team, classId, animation);
        assert.ok(asset?.metadata && !asset.usedFallback, `${team}/${classId}/${animation}`);
        assert.equal(asset.relativePath, `${folder.relativeDir}/sprites/${animation}.png`);
        const { metadata } = asset;
        const spec = gameAssetAdapter.getUnitAnimationSpec(team, classId, animation);
        assert.equal(spec.frameCount, metadata.framesPerDirection);
        assert.equal(spec.fps, metadata.fps);
        const last = sliceSpriteFrame({} as HTMLImageElement, metadata, 'NW', spec.frameCount - 1);
        assert.ok(last.sx + last.sw <= metadata.width && last.sy + last.sh <= metadata.height);
      }
      const assets = gameAssetAdapter.getAbilityMapping(team, classId);
      assert.equal(Boolean(assets.projectileId), CLASS_DEFS[classId].range > 1);
      if (assets.projectileId) {
        for (const stage of ['launch', 'flight', 'impact'] as const) {
          assert.ok(assetManager.resolver.resolveCombatProjectile(assets.projectileId, stage)?.metadata);
        }
      }
      for (const id of [...Object.values(assets.passiveEffectIds ?? {}), ...Object.values(assets.superEffectIds ?? {})]) {
        assert.ok(assetManager.resolver.resolveCombatEffect(id)?.metadata, id);
      }
    }
    const rampAnimation = gameAssetAdapter.getUnitAnimationSpec(team, 'archer', 'passive');
    assert.equal(rampAnimation.frameCount, 8);
  }
  assert.equal(gameAssetAdapter.getUnitAnimationSpec('ai', 'assassin', 'super').frameCount, 8);
  assert.equal(gameAssetAdapter.getUnitAnimationSpec('player', 'assassin', 'super').frameCount, 12);
});

test('recorded attacks, casts, deaths, displacements and active fields match combat state', () => {
  const seen = new Set<string>();
  const formation = (prefix: string, col: number, rows: number[]) =>
    UNIT_CLASS_IDS.map((classId, i) => ({ id: `${prefix}${i}`, classId, tier: 3 as const, ...offsetToAxial(col, rows[i]) }));
  const west = formation('w', 2, [3, 2, 6, 5, 0]);
  const east = formation('e', 6, [0, 2, 1, 6, 5]);
  for (const seed of [1, 2, 6, 14, 17, 61]) {
    for (const [playerFormation, aiFormation] of [[west, east], [east, west]]) {
      const result = runBattleSimulation({ playerFormation, aiFormation, seed, isOverclock: true, recordSnapshots: true, recordLogs: true });
      assert.ok(result.snapshots);
      const snapshots: readonly BattleSnapshot[] = result.snapshots;
      const logsByTick = new Map<number, typeof result.logs>();
      for (const entry of result.logs) {
        let entries = logsByTick.get(entry.tick);
        if (!entries) {
          entries = [];
          logsByTick.set(entry.tick, entries);
        }
        entries.push(entry);
      }
      for (const [i, snapshot] of snapshots.entries()) {
        const previousUnits: ReadonlyMap<string, BattleUnitState> = new Map(snapshots[i - 1]?.units.map((unit) => [unit.id, unit]));
        for (const unit of snapshot.units) {
          const before = previousUnits.get(unit.id);
          if (unit.attackCount > (before?.attackCount ?? 0)) {
            seen.add(`${unit.team}:${unit.classId}:attack`);
            assert.equal(unit.attackCount, (before?.attackCount ?? 0) + 1);
            assert.ok(snapshot.effects.some((effect) =>
              effect.team === unit.team && effect.type === (unit.range > 1 ? 'projectile' : 'melee_swipe') &&
              effect.ttlTicks === effect.maxTtlTicks));
          }
          if (unit.activeCast) seen.add(`${unit.team}:${unit.classId}:${unit.activeCast.kind}`);
          if (before?.alive && !unit.alive) {
            seen.add(`${unit.team}:${unit.classId}:death`);
            assert.ok(logsByTick.get(snapshot.tick)?.some((entry) => entry.type === 'kill' && entry.targetId === unit.id));
          }
          if (unit.fieldSourceTeam) seen.add(`field:${unit.fieldSourceTeam}`);
        }

        for (const log of logsByTick.get(snapshot.tick) ?? []) {
          if (log.type === 'super' && log.sourceId) {
            const source = snapshot.units.find((unit) => unit.id === log.sourceId);
            assert.ok(source);
            seen.add(`${source.team}:${source.classId}:super`);
          }
          if (!log.message.includes('is knocked back') || !log.targetId) continue;
          const before = previousUnits.get(log.targetId);
          const after = snapshot.units.find((unit) => unit.id === log.targetId);
          assert.ok(before && after && (!after.alive || after.stunTicks > 0));
          if (hexDistance(before, after) === 1) seen.add(`knockback:${log.team}`);
        }
      }
      for (const unit of result.telemetry?.units ?? []) {
        if (unit.passiveActivations > 0) seen.add(`${unit.team}:${unit.classId}:passive`);
      }
    }
  }
  const requireCoverage = (team: Team) => {
    for (const classId of UNIT_CLASS_IDS) {
      for (const cue of ['attack', 'passive', 'super', 'death']) {
        assert.ok(seen.has(`${team}:${classId}:${cue}`), `${team}/${classId}/${cue}`);
      }
    }
    assert.ok(seen.has(`field:${team}`));
    assert.ok(seen.has(`knockback:${team}`));
  };
  TEAMS.forEach(requireCoverage);
});
