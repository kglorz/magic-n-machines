import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { getBenchSlots, UI_BENCH_H, UI_BENCH_W } from '../../engine/gameUiBench';
import { getDiscardStates } from '../../engine/gameUiDiscard';
import { getFactionEmblemVariants, UI_FAC_SHEET_H, UI_FAC_SHEET_W } from '../../engine/gameUiFactions';
import { GAME_UI_HIM_LOGO_VARIANTS, UI_HIM_SHEET_H, UI_HIM_SHEET_W } from '../../engine/gameUiHimLogo';
import {
  buildRankBadgeGrid,
  GAME_UI_ICONS,
  RANK_BADGE_ANIM_FRAMES,
  UI_ICON_SHEET_H,
  UI_ICON_SHEET_W,
} from '../../engine/gameUiIcons';
import { GAME_UI_BANNERS, UI_BANNER_SHEET_H, UI_BANNER_SHEET_W } from '../../engine/gameUiBanners';
import { GAME_UI_SPLIT_LOGO_VARIANTS, UI_SPLIT_SHEET_H, UI_SPLIT_SHEET_W } from '../../engine/gameUiSplitLogo';
import { getSynergyIcons, UI_SYN_SHEET_H, UI_SYN_SHEET_W } from '../../engine/gameUiSynergy';
import { PixelGrid } from '../../engine/pixel';
import { drawSimpleShieldGrid } from '../../engine/gameUiTooltip';
import { drawRedBarrierBubble } from '../../engine/spriteVfx';
import { getArcherSuperBowTipOffset } from '../../engine/archerSprites';
import { BOARD_EFFECT_BLUEPRINT } from '../../engine/boardEffects';
import {
  DEFAULT_ARENA_COORD_MAPPER,
  drawKnightPulse,
  getAssassinSuperPoseState,
  getAssassinSuperSequenceSpec,
  getKnightPulseFootprint,
} from '../components/arenaVisualEffects';
import {
  buildHourglassCountdownGrid,
  buildHourglassShatterGrid,
  buildHourglassSuddenDeathGrid,
  HOURGLASS_COUNTDOWN_CYCLE_MS,
  HOURGLASS_FRAME_COUNT,
  HOURGLASS_HUD_SIZE,
  HOURGLASS_SHATTER_FRAME_COUNT,
  HOURGLASS_SIZE,
  HOURGLASS_SUDDEN_DEATH_CYCLE_MS,
} from '../../engine/gameUiHourglass';
import {
  buildDiamondPipGrid,
  buildEpochBannerGrid,
  DIAMOND_PIP_SIZE,
  EPOCH_BANNER_BRACKET_W,
  EPOCH_BANNER_CORE_W,
  EPOCH_BANNER_H,
  EPOCH_BANNER_W,
} from '../../engine/gameUiEpochBanner';
import {
  buildFactionRoundNodesGrid,
  ROUND_NODES_H,
  ROUND_NODES_W,
} from '../../engine/gameUiRoundNodes';
import { ARENA_HEX_RADIUS, ARENA_UNIT_ANCHOR_Y, ARENA_UNIT_SPRITE_SCALE } from '../../engine/hexArenaBoard';
import { getStriderSuperMuzzleOffset } from '../../engine/striderSprites';
import { UNIT_ASSET_FOLDERS, type StaticImageMetadata } from '../../shared/assets/types';
import { mapStatusTagToIcon } from '../components/ApprovedAssetIcons';
import { formatBattleCountdown } from '../components/FloatingBattleControls';
import { battlefieldAtlasFrame, getBattlefieldTerrain, getBoardPixelBounds } from '../components/battlefieldArt';
import { computeBoardLayout } from '../components/battlefieldLayout';
import { CLASS_DEFS, UNIT_CLASS_IDS } from './classes';
import { axialToOffset, getAllHexes, getArcherBarrageRays, offsetToAxial } from './hex';

const ASSETS_ROOT = path.resolve(process.cwd(), 'src/assets');

function readManifest<T = Record<string, unknown>>(relPath: string): T {
  const full = path.join(ASSETS_ROOT, relPath);
  return JSON.parse(fs.readFileSync(full, 'utf8')) as T;
}

test('battlefield manifest atlases have valid frame geometry for all 10 approved sheets', () => {
  const manifest = readManifest<{ assets: Record<string, StaticImageMetadata & { file: string }> }>(
    'battlefield/manifest.json'
  );
  const expected = [
    'castle_grounds',
    'robot_crash_site',
    'ashen_clearing',
    'hex_overlays',
    'castle_keep_pieces',
    'robot_crash_pieces',
    'time_portal_dormant',
    'time_portal_active',
    'time_portal_activating',
    'time_portal_him_eyes',
  ];

  for (const key of expected) {
    const entry = manifest.assets[key];
    assert.ok(entry, `Missing battlefield manifest entry ${key}`);
    assert.ok(fs.existsSync(path.join(ASSETS_ROOT, 'battlefield', entry.file)), `Missing PNG ${entry.file}`);
    assert.ok(entry.atlas, `Missing atlas metadata for ${key}`);
    const { columns, rows } = entry.atlas;
    for (let cell = 0; cell < columns * rows; cell++) {
      const rect = battlefieldAtlasFrame(entry, cell);
      assert.ok(rect, `Null frame rect for ${key}[${cell}]`);
      assert.ok(rect.x >= 0 && rect.y >= 0);
      assert.ok(rect.x + rect.width <= entry.width, `${key}[${cell}] exceeds width`);
      assert.ok(rect.y + rect.height <= entry.height, `${key}[${cell}] exceeds height`);
    }
    assert.equal(battlefieldAtlasFrame(entry, columns * rows), null);
  }
});

test('all 70 battlefield hexes map to their biome ground atlas cleanly and preserve zone boundaries', () => {
  const hexes = getAllHexes();
  assert.equal(hexes.length, 70);
  for (const hex of hexes) {
    const { col } = axialToOffset(hex.q, hex.r);
    const { atlas, cell } = getBattlefieldTerrain(hex);
    if (col <= 2) assert.equal(atlas, 'castle_grounds');
    else if (col >= 7) assert.equal(atlas, 'robot_crash_site');
    else assert.equal(atlas, 'ashen_clearing');
    assert.ok(cell >= 0 && cell < 16);
  }

  const layout = computeBoardLayout(1000, 600);
  const bounds = getBoardPixelBounds(layout);
  assert.ok(bounds.boardLeft >= 0 && bounds.boardRight <= layout.width);
  assert.ok(bounds.boardTop >= 0 && bounds.boardBottom <= layout.height);
});

test('all Humanity and Machine portrait and sprite asset folders exist with exact folder mappings', () => {
  const expectedMachineFolders = {
    knight: 'E-403',
    barbarian: 'rzr',
    assassin: '.exe',
    archer: 'eq_eq_gt',
    mage: 'Z4P',
  };

  assert.equal(CLASS_DEFS.archer.aiName, '==>');
  assert.equal(UNIT_ASSET_FOLDERS.machines.archer.displayName, '==>');

  for (const classId of UNIT_CLASS_IDS) {
    for (const faction of ['humanity', 'machines'] as const) {
      const spec = UNIT_ASSET_FOLDERS[faction][classId];
      if (faction === 'machines') {
        assert.equal(spec.folderName, expectedMachineFolders[classId]);
      }
      for (const variant of ['icon', 'bust', 'full_body'] as const) {
        const portraitPath = path.join(ASSETS_ROOT, spec.relativeDir, 'portraits', `${variant}.png`);
        assert.ok(fs.existsSync(portraitPath), `Missing portrait: ${portraitPath}`);
      }
      for (const anim of ['idle', 'move', 'attack', 'hit', 'death', 'passive', 'super'] as const) {
        const spritePath = path.join(ASSETS_ROOT, spec.relativeDir, 'sprites', `${anim}.png`);
        assert.ok(fs.existsSync(spritePath), `Missing sprite: ${spritePath}`);
      }
    }
  }
});

test('approved branding, faction emblems, rank/status icons, and synergy sprite sheets stay within bounds', () => {
  const brandingManifest = readManifest<{ assets: Record<string, { file: string; width: number; height: number }> }>(
    'branding/manifest.json'
  );
  for (const [id, entry] of Object.entries(brandingManifest.assets)) {
    assert.ok(fs.existsSync(path.join(ASSETS_ROOT, 'branding', entry.file)), `Missing branding ${id}`);
  }
  assert.equal(brandingManifest.assets.title_logo.width, 280);
  assert.equal(brandingManifest.assets.title_logo.height, 112);

  for (const v of GAME_UI_SPLIT_LOGO_VARIANTS) {
    assert.ok(v.sheetX + v.width <= UI_SPLIT_SHEET_W && v.sheetY + v.height <= UI_SPLIT_SHEET_H);
  }
  for (const v of GAME_UI_HIM_LOGO_VARIANTS) {
    assert.ok(v.sheetX + v.width <= UI_HIM_SHEET_W && v.sheetY + v.height <= UI_HIM_SHEET_H);
  }
  for (const faction of ['arcane', 'void_eye'] as const) {
    for (const v of getFactionEmblemVariants(faction)) {
      assert.ok(v.sheetX + v.width <= UI_FAC_SHEET_W && v.sheetY + v.height <= UI_FAC_SHEET_H);
    }
  }
  for (const icon of GAME_UI_ICONS) {
    assert.ok(icon.sheetX + icon.width <= UI_ICON_SHEET_W && icon.sheetY + icon.height <= UI_ICON_SHEET_H);
  }
  for (const faction of ['humanity', 'machines'] as const) {
    for (const syn of getSynergyIcons(faction)) {
      assert.ok(syn.sheetX + syn.width <= UI_SYN_SHEET_W && syn.sheetY + syn.height <= UI_SYN_SHEET_H);
    }
  }
});

test('gameplay Mana requirements preserve transferred engine truth (5-5-4-6-7) and status mappings resolve', () => {
  assert.deepEqual(
    UNIT_CLASS_IDS.map((id) => CLASS_DEFS[id].energyCost),
    [5, 5, 4, 6, 7]
  );
  assert.equal(mapStatusTagToIcon('Shield 18 (4.0s)'), 'status_shield');
  assert.equal(mapStatusTagToIcon('Taunted (1.5s)'), 'status_taunt');
  assert.equal(mapStatusTagToIcon('Frozen (2.0s)'), 'status_frozen');
  assert.equal(mapStatusTagToIcon('Paralyzed (2.0s)'), 'status_electrified');
  assert.equal(mapStatusTagToIcon('Stunned (1.5s)'), 'status_stunned');
  assert.equal(mapStatusTagToIcon('Slowed -25% (1.0s)'), 'status_slowed');
  assert.equal(mapStatusTagToIcon('SPD +45%'), 'status_overdrive');
});

test('Sprite Studio Humanity camp bench and discard overlays align cleanly with game classes', () => {
  assert.equal(UI_BENCH_W, 216);
  assert.equal(UI_BENCH_H, 56);
  const activeSlots = getBenchSlots('humanity', 'active');
  const dimSlots = getBenchSlots('humanity', 'dim');
  assert.deepEqual(activeSlots.map((s) => s.id), ['knight', 'archer', 'mage', 'assassin', 'barbarian']);
  assert.deepEqual(dimSlots.map((s) => s.id), ['knight', 'archer', 'mage', 'assassin', 'barbarian']);
  assert.equal(activeSlots.length, UNIT_CLASS_IDS.length);
  for (const slot of activeSlots) {
    assert.ok(slot.stripX >= 0 && slot.stripX + slot.width <= UI_BENCH_W);
    assert.ok(slot.stripY >= 0 && slot.stripY + slot.height <= UI_BENCH_H);
  }
  assert.deepEqual(getDiscardStates('humanity').map((s) => s.state), ['normal', 'hover', 'refund']);
});

function gridHasHexColor(data: Uint8ClampedArray, hexStr: string): boolean {
  const n = parseInt(hexStr.replace('#', ''), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 0 && data[i] === r && data[i + 1] === g && data[i + 2] === b) {
      return true;
    }
  }
  return false;
}

test('round-win node pixel art renders gold sun-ray purple mana sockets for Humanity and spiked black red cores for Machines', () => {
  const hEmpty = buildFactionRoundNodesGrid('humanity', 0);
  const hWon3 = buildFactionRoundNodesGrid('humanity', 3);
  assert.equal(hEmpty.w, ROUND_NODES_W);
  assert.equal(hEmpty.h, ROUND_NODES_H);
  assert.ok(gridHasHexColor(hEmpty.data, '#E0B050'), 'Humanity node must have gold container');
  assert.ok(!gridHasHexColor(hEmpty.data, '#B8A0FF'), 'Humanity 0 wins must have no purple mana fill');
  assert.ok(gridHasHexColor(hWon3.data, '#B8A0FF'), 'Humanity 3 wins must fill with purple mana');

  const mEmpty = buildFactionRoundNodesGrid('machines', 0);
  const mWon3 = buildFactionRoundNodesGrid('machines', 3);
  assert.equal(mEmpty.w, ROUND_NODES_W);
  assert.equal(mEmpty.h, ROUND_NODES_H);
  assert.ok(gridHasHexColor(mEmpty.data, '#0E0D15'), 'Machines node must have black spiked container');
  assert.ok(!gridHasHexColor(mEmpty.data, '#FF2A3A'), 'Machines 0 wins must have no red fill');
  assert.ok(gridHasHexColor(mWon3.data, '#FF2A3A'), 'Machines 3 wins must fill with red');
});

test('Archer and ==> super 6-tile ray geometry and emitter offsets resolve for both T1 (3 rays) and T3 (5 rays)', () => {
  const origin = offsetToAxial(0, 3);
  const t1Rays = getArcherBarrageRays(origin, 0, undefined, 3);
  const t3Rays = getArcherBarrageRays(origin, 0, undefined, 5);
  assert.equal(t1Rays.length, 3);
  assert.equal(t3Rays.length, 5);

  const effSize = Math.round(ARENA_HEX_RADIUS * 5.3);
  const pxPerBp = effSize / BOARD_EFFECT_BLUEPRINT;
  for (const ray of [...t1Rays, ...t3Rays]) {
    const bpLen = (ray.length * ARENA_HEX_RADIUS) / pxPerBp;
    assert.ok(bpLen > 120, `6-tile super ray length in bp (${bpLen.toFixed(1)}) must span >= 120bp`);
  }

  const bowOff = getArcherSuperBowTipOffset('E', 7, ARENA_UNIT_SPRITE_SCALE, ARENA_UNIT_ANCHOR_Y);
  const striderOff = getStriderSuperMuzzleOffset('W', 6, ARENA_UNIT_SPRITE_SCALE, ARENA_UNIT_ANCHOR_Y);
  assert.ok(Number.isFinite(bowOff.dxPx) && Number.isFinite(bowOff.dyPx));
  assert.ok(Number.isFinite(striderOff.dxPx) && Number.isFinite(striderOff.dyPx));
  assert.ok(bowOff.dxPx > 0, 'East-facing Archer bow tip offset should extend rightward');
  assert.ok(striderOff.dxPx < 0, 'West-facing ==> railgun muzzle offset should extend leftward');
});

test('arcane-tech hourglass renders at both 32x32 and 24x24 native grids as a white icon with cream #F3E6C4 edges on a transparent background, visible golden #E2B76B sand, 4 shatter frames, and 3x crimson Sudden Death loop', () => {
  assert.equal(HOURGLASS_FRAME_COUNT, 12);
  assert.equal(HOURGLASS_SHATTER_FRAME_COUNT, 4);
  assert.equal(HOURGLASS_COUNTDOWN_CYCLE_MS, 2000);
  assert.equal(HOURGLASS_HUD_SIZE, 24);
  assert.equal(Math.round(HOURGLASS_SUDDEN_DEATH_CYCLE_MS * 3), HOURGLASS_COUNTDOWN_CYCLE_MS);

  for (const nativeSize of [HOURGLASS_SIZE, HOURGLASS_HUD_SIZE]) {
    for (let f = 0; f < HOURGLASS_FRAME_COUNT; f++) {
      const countdown = buildHourglassCountdownGrid(f, 0.72, nativeSize);
      assert.equal(countdown.w, nativeSize);
      assert.equal(countdown.h, nativeSize);
      assert.equal(countdown.data[3], 0, `Countdown ${nativeSize}px frame ${f} must have transparent background`);
      assert.ok(gridHasHexColor(countdown.data, '#FFFFFF'), `Countdown ${nativeSize}px frame ${f} needs white body`);
      assert.ok(gridHasHexColor(countdown.data, '#F3E6C4'), `Countdown ${nativeSize}px frame ${f} needs #F3E6C4 cream edges`);
      assert.ok(gridHasHexColor(countdown.data, '#14121D'), `Countdown ${nativeSize}px frame ${f} needs #14121D outline`);
      assert.ok(gridHasHexColor(countdown.data, '#E2B76B'), `Countdown ${nativeSize}px frame ${f} needs #E2B76B temporal sand`);

      const sd = buildHourglassSuddenDeathGrid(f, nativeSize);
      assert.equal(sd.w, nativeSize);
      assert.equal(sd.h, nativeSize);
      assert.equal(sd.data[3], 0, `Sudden Death ${nativeSize}px frame ${f} must have transparent background`);
      assert.ok(gridHasHexColor(sd.data, '#14121D'), `Sudden Death ${nativeSize}px frame ${f} needs #14121D outline`);
      assert.ok(gridHasHexColor(sd.data, '#FF3B30'), `Sudden Death ${nativeSize}px frame ${f} needs #FF3B30 crimson energy`);
      assert.ok(gridHasHexColor(sd.data, '#C85A17'), `Sudden Death ${nativeSize}px frame ${f} needs #C85A17 orange energy`);
    }

    for (let s = 0; s < HOURGLASS_SHATTER_FRAME_COUNT; s++) {
      const shatter = buildHourglassShatterGrid(s, nativeSize);
      assert.equal(shatter.w, nativeSize);
      assert.equal(shatter.h, nativeSize);
      assert.ok(gridHasHexColor(shatter.data, '#FF3B30'), `Shatter ${nativeSize}px frame ${s} needs #FF3B30 flash`);
    }
  }
});

test('split-theme 140px HUD banner bridges both crests with gold/brown/purple left, riveted steel + red LED right, and crisp outline', () => {
  assert.equal(EPOCH_BANNER_CORE_W, 140);
  assert.equal(EPOCH_BANNER_W, EPOCH_BANNER_CORE_W + EPOCH_BANNER_BRACKET_W * 2);

  const normal = buildEpochBannerGrid('normal');
  assert.equal(normal.w, EPOCH_BANNER_W);
  assert.equal(normal.h, EPOCH_BANNER_H);
  assert.ok(gridHasHexColor(normal.data, '#E2B76B'), 'Banner left half needs gold filigree trim');
  assert.ok(gridHasHexColor(normal.data, '#3B261C'), 'Banner left half needs warm dark-brown beveling');
  assert.ok(gridHasHexColor(normal.data, '#B8A0FF'), 'Banner left half needs purple accent matching Machines red LED');
  assert.ok(gridHasHexColor(normal.data, '#8A96A3'), 'Banner right half needs steel rivets');
  assert.ok(gridHasHexColor(normal.data, '#FF3B30'), 'Banner right half needs red LED accent');
  assert.ok(gridHasHexColor(normal.data, '#14121D'), 'Banner needs 1px #14121D outline');

  const shatter = buildEpochBannerGrid('shatter');
  assert.ok(gridHasHexColor(shatter.data, '#FFFFFF'), 'Shatter mode banner needs brief white flash highlights');

  const litPip = buildDiamondPipGrid(true);
  const darkPip = buildDiamondPipGrid(false);
  assert.equal(litPip.w, DIAMOND_PIP_SIZE);
  assert.equal(litPip.h, DIAMOND_PIP_SIZE);
  assert.ok(gridHasHexColor(litPip.data, '#E2B76B'), 'Lit diamond pip needs #E2B76B gold');
  assert.ok(!gridHasHexColor(darkPip.data, '#E2B76B'), 'Dark diamond pip must not be lit gold');
  assert.ok(gridHasHexColor(darkPip.data, '#282E38'), 'Dark diamond pip needs #282E38 steel fill');
});

test('upgraded 16x16 unit tier rank icons use #14121D outlines, distinct tier metals/energy palettes, and 4 animated Tier 3 frames', () => {
  const novice = buildRankBadgeGrid('rank_humanity_novice', 0);
  const elite = buildRankBadgeGrid('rank_humanity_elite', 0);
  const master0 = buildRankBadgeGrid('rank_humanity_master', 0);
  const master1 = buildRankBadgeGrid('rank_humanity_master', 1);

  assert.equal(novice.w, 16);
  assert.equal(novice.h, 16);
  assert.ok(gridHasHexColor(novice.data, '#14121D'));
  assert.ok(gridHasHexColor(novice.data, '#CD7F32'));
  assert.ok(gridHasHexColor(novice.data, '#E5A96C'));
  assert.ok(gridHasHexColor(novice.data, '#7A4419'));

  assert.ok(gridHasHexColor(elite.data, '#14121D'));
  assert.ok(gridHasHexColor(elite.data, '#D0DAE5'));
  assert.ok(gridHasHexColor(elite.data, '#8E9BAE'));
  assert.ok(gridHasHexColor(elite.data, '#4B5563'));

  assert.ok(gridHasHexColor(master0.data, '#14121D'));
  assert.ok(gridHasHexColor(master0.data, '#FFF2B2'));
  assert.ok(gridHasHexColor(master0.data, '#F5B041'));
  assert.ok(gridHasHexColor(master0.data, '#B9770E'));
  assert.equal(RANK_BADGE_ANIM_FRAMES, 4);
  assert.ok(
    Buffer.compare(Buffer.from(master0.data), Buffer.from(master1.data)) !== 0,
    'Tier 3 Humanity master shield flame aura must animate across frames'
  );

  const gen1 = buildRankBadgeGrid('rank_machine_gen1', 0);
  const gen2 = buildRankBadgeGrid('rank_machine_gen2', 0);
  const gen30 = buildRankBadgeGrid('rank_machine_gen3', 0);
  const gen31 = buildRankBadgeGrid('rank_machine_gen3', 1);

  assert.ok(gridHasHexColor(gen1.data, '#14121D'));
  assert.ok(gridHasHexColor(gen1.data, '#6C7A89'));
  assert.ok(gridHasHexColor(gen1.data, '#2CE8F5'));

  assert.ok(gridHasHexColor(gen2.data, '#14121D'));
  assert.ok(gridHasHexColor(gen2.data, '#D0DAE5'));
  assert.ok(gridHasHexColor(gen2.data, '#00F0FF'));

  assert.ok(gridHasHexColor(gen30.data, '#14121D'));
  assert.ok(gridHasHexColor(gen30.data, '#2B2638'));
  assert.ok(gridHasHexColor(gen30.data, '#FF2A54'));
  assert.ok(gridHasHexColor(gen30.data, '#FFF2B2'));
  assert.ok(gridHasHexColor(gen30.data, '#FF3B30'));
  assert.ok(
    Buffer.compare(Buffer.from(gen30.data), Buffer.from(gen31.data)) !== 0,
    'Tier 3 Machine overdrive microchip plasma arcs must animate across frames'
  );
});

test('battle timer countdown adds 1 decimal place once at <=10s and Sprite Studio banners sheet matches bounds', () => {
  assert.deepEqual(formatBattleCountdown(0), { text: '30', isDecimal: false, isZero: false });
  assert.deepEqual(formatBattleCountdown(19900), { text: '11', isDecimal: false, isZero: false });
  assert.deepEqual(formatBattleCountdown(20000), { text: '10.0', isDecimal: true, isZero: false });
  assert.deepEqual(formatBattleCountdown(20100), { text: '9.9', isDecimal: true, isZero: false });
  assert.deepEqual(formatBattleCountdown(29900), { text: '0.1', isDecimal: true, isZero: false });
  assert.deepEqual(formatBattleCountdown(30000), { text: '00', isDecimal: false, isZero: true });

  assert.deepEqual(
    GAME_UI_BANNERS.map((b) => b.id),
    ['victory', 'defeat', 'draw', 'epoch_complete']
  );
  for (const b of GAME_UI_BANNERS) {
    assert.ok(b.sheetX + b.width <= UI_BANNER_SHEET_W);
    assert.ok(b.sheetY + b.height <= UI_BANNER_SHEET_H);
  }
});

test('simple defense shield renders in blue and red without silver/gold trim and E-403 red barrier renders circular rim pixels', () => {
  const blueShield = drawSimpleShieldGrid('blue');
  const redShield = drawSimpleShieldGrid('red');
  assert.equal(blueShield.w, 12);
  assert.equal(blueShield.h, 12);
  assert.ok(gridHasHexColor(blueShield.data, '#3888FF'));
  assert.ok(gridHasHexColor(blueShield.data, '#8FC8FF'));
  assert.ok(!gridHasHexColor(blueShield.data, '#C8D0E4'), 'Blue shield should not use legacy silver trim');
  assert.ok(gridHasHexColor(redShield.data, '#EF4444'));
  assert.ok(gridHasHexColor(redShield.data, '#FCA5A5'));

  const grid = new PixelGrid(33, 33);
  drawRedBarrierBubble(grid, 16, 16, 12, 12, 0);
  const rightIdx = (16 * 33 + 28) * 4;
  const topIdx = (4 * 33 + 16) * 4;
  assert.ok(grid.data[rightIdx + 3] > 0 && grid.data[rightIdx] > 180, 'Expected red circular rim at (28, 16)');
  assert.ok(grid.data[topIdx + 3] > 0 && grid.data[topIdx] > 180, 'Expected red circular rim at (16, 4)');
});

test('Assassin and .exe Super sequences follow Sprite Studio dive, teleport, board VFX, and recovery steps without ground pulses', () => {
  const assaSpec = getAssassinSuperSequenceSpec('player');
  assert.equal(assaSpec.totalSteps, 12);
  assert.equal(assaSpec.tpStep, 5);
  assert.equal(assaSpec.vfxStartStep, 4);
  for (let s = 0; s < 12; s++) {
    const pose = getAssassinSuperPoseState('player', s);
    assert.equal(pose.atOrigin, s < 5);
    assert.equal(pose.animState, 'super');
    assert.equal(pose.animFrame, s);
    assert.equal(pose.showBoardEffect, s >= 4);
    assert.equal(pose.hitActive, s >= 6);
  }

  const exeSpec = getAssassinSuperSequenceSpec('ai');
  assert.equal(exeSpec.totalSteps, 10);
  assert.equal(exeSpec.tpStep, 3);
  assert.equal(exeSpec.vfxStartStep, 3);
  for (let s = 0; s < 10; s++) {
    const pose = getAssassinSuperPoseState('ai', s);
    assert.equal(pose.atOrigin, s < 3);
    assert.equal(pose.animState, s >= 8 ? 'idle' : 'super');
    assert.equal(pose.animFrame, s >= 8 ? s - 8 : s);
    assert.equal(pose.showBoardEffect, s >= 3);
    assert.equal(pose.hitActive, s >= 6);
  }

  const hexBoardSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/game/components/HexBoardCanvas.tsx'),
    'utf8'
  );
  const trainingSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/game/components/codex/TrainingGroundsCanvas.tsx'),
    'utf8'
  );
  assert.ok(
    hexBoardSrc.includes("eff.type === 'aoe_ring' && eff.classId === 'knight'"),
    'HexBoardCanvas must gate aoe_ring ground pulses to Knight/E-403 only'
  );
  assert.ok(
    trainingSrc.includes("eff.type === 'aoe_ring' && eff.classId === 'knight'"),
    'TrainingGroundsCanvas must gate aoe_ring ground pulses to Knight/E-403 only'
  );
  assert.ok(
    !hexBoardSrc.includes("color: 'orange'"),
    'HexBoardCanvas must not emit an orange ground hex pulse under Barbarian or RZR super'
  );
});

test('Knight and E-403 taunt pulses draw rich inner textures inside clipped hex-range outlines and stroke dark + faction outlines', () => {
  for (const team of ['player', 'ai'] as const) {
    const footprint = getKnightPulseFootprint(
      { q: 0, r: 0, type: 'taunt_ring', casterTier: 1 },
      DEFAULT_ARENA_COORD_MAPPER,
    );
    const strokesAfterRestore: Array<{ strokeStyle: string; lineWidth: number; ops: string[] }> = [];
    let clippedStrokes = 0;
    let clippedFillRects = 0;
    let clippedArcs = 0;
    let currentOps: string[] = [];
    let savedDepth = 0;
    let clipDepth: number | null = null;
    const mockCtx = {
      globalAlpha: 1,
      lineJoin: 'miter',
      lineCap: 'butt',
      strokeStyle: '#000000',
      fillStyle: '#000000',
      lineWidth: 1,
      save() { savedDepth += 1; },
      restore() {
        if (clipDepth === savedDepth) clipDepth = null;
        savedDepth -= 1;
      },
      clip() { clipDepth = savedDepth; },
      beginPath() { currentOps = []; },
      moveTo(x: number, y: number) { currentOps.push(`M:${x.toFixed(1)},${y.toFixed(1)}`); },
      lineTo(x: number, y: number) { currentOps.push(`L:${x.toFixed(1)},${y.toFixed(1)}`); },
      closePath() { currentOps.push('Z'); },
      arc(x: number, y: number, r: number) {
        if (clipDepth !== null) clippedArcs += 1;
        currentOps.push(`ARC:${x.toFixed(1)},${y.toFixed(1)},${r.toFixed(1)}`);
      },
      fill() {},
      fillRect() {
        if (clipDepth !== null) clippedFillRects += 1;
      },
      setLineDash() {},
      lineDashOffset: 0,
      createRadialGradient() {
        return { addColorStop() {} };
      },
      stroke() {
        if (clipDepth === null) {
          strokesAfterRestore.push({
            strokeStyle: String(mockCtx.strokeStyle),
            lineWidth: mockCtx.lineWidth,
            ops: [...currentOps],
          });
        } else {
          clippedStrokes += 1;
        }
      },
    };

    drawKnightPulse(mockCtx as unknown as CanvasRenderingContext2D, footprint, 0.35, team, 'taunt', 'area');
    const factionHex = team === 'player' ? '#48C7FF' : '#EF4444';
    assert.ok(
      strokesAfterRestore.some((s) => s.strokeStyle === '#101621' && s.ops.some((op) => op.startsWith('M:'))),
      `Expected dark contrast perimeter outline for ${team} taunt pulse`
    );
    assert.ok(
      strokesAfterRestore.some((s) => s.strokeStyle === factionHex && s.ops.some((op) => op.startsWith('M:'))),
      `Expected ${factionHex} perimeter outline for ${team} taunt pulse`
    );
    if (team === 'player') {
      assert.ok(clippedArcs >= 20, 'Expected Knight bubble pulse to draw concentric ripples, micro-bubbles, and glints');
      assert.ok(clippedStrokes >= 10, 'Expected Knight bubble pulse to stroke inner caustic rings and micro-bubble rims');
    } else {
      assert.ok(clippedFillRects >= 30, 'Expected E-403 holographic pulse to draw dense scan-bands, lattice, and glitch strips');
      assert.ok(clippedStrokes >= 6, 'Expected E-403 holographic pulse to stroke multi-ring arrays, spokes, and scanlines');
    }
  }
});

test('all 10 unit portrait icons match the crisp 32x32 head icons and are used in the Codex sidebar', () => {
  const headIconDir = path.resolve(process.cwd(), 'tools/asset-forge/workspace/head-icons');
  const iconMapping: Array<[string, string]> = [
    ['units/humanity/knight/portraits/icon.png', 'icon_knight_32.png'],
    ['units/humanity/barbarian/portraits/icon.png', 'icon_barbarian_32.png'],
    ['units/humanity/assassin/portraits/icon.png', 'icon_assassin_32.png'],
    ['units/humanity/archer/portraits/icon.png', 'icon_archer_32.png'],
    ['units/humanity/mage/portraits/icon.png', 'icon_mage_32.png'],
    ['units/machines/E-403/portraits/icon.png', 'icon_e403_32.png'],
    ['units/machines/rzr/portraits/icon.png', 'icon_rzr_32.png'],
    ['units/machines/.exe/portraits/icon.png', 'icon_exe_32.png'],
    ['units/machines/eq_eq_gt/portraits/icon.png', 'icon_strider_32.png'],
    ['units/machines/Z4P/portraits/icon.png', 'icon_z4p_32.png'],
  ];

  for (const [assetRel, sourceName] of iconMapping) {
    const deployed = fs.readFileSync(path.join(ASSETS_ROOT, assetRel));
    const generated = fs.readFileSync(path.join(headIconDir, sourceName));
    assert.equal(Buffer.compare(deployed, generated), 0, `${assetRel} should match ${sourceName}`);
  }

  const rosterSrc = fs.readFileSync(
    path.resolve(process.cwd(), 'src/game/components/codex/UnitRoster.tsx'),
    'utf8'
  );
  assert.ok(rosterSrc.includes('variant="icon"'), 'Codex sidebar must render unit icon portraits');
  assert.ok(rosterSrc.includes('size={32}'), 'Codex sidebar must render 32x32 icons at native 1:1 size');
});
