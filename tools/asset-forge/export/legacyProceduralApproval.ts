import {
  ANIM_STATE_META,
  BATTLER_UNITS,
  getUnitAnimFrameCount,
  make8DirectionSheet,
  type UnitDef,
} from '../../../src/engine/directionalSprites';
import { PROJECTILES, PROJECTILE_ANIM_META, makeProjectile8DirectionSheet } from '../../../src/engine/projectileSprites';
import { BOARD_EFFECTS, makeBoardEffectSheet } from '../../../src/engine/boardEffects';
import { STATUS_EFFECTS, makeStatusEffectSheet } from '../../../src/engine/statusEffects';
import { CALLOUT_EFFECTS, makeCalloutEffectSheet } from '../../../src/engine/calloutEffects';
import { PARTICLE_EFFECTS, makeParticleEffectSheet } from '../../../src/engine/particleEffects';
import { makeCastleGroundsSheet } from '../../../src/engine/environmentTiles';
import { makeCrashSiteSheet } from '../../../src/engine/robotCrashSiteTiles';
import { makeAshenClearingSheet } from '../../../src/engine/ashenClearingTiles';
import { makeHexOverlaysSheet } from '../../../src/engine/hexOverlayTiles';
import { makeKeepPiecesSheet } from '../../../src/engine/castleKeepPieces';
import { makeCrashPiecesSheet } from '../../../src/engine/robotCrashPieces';
import { makeTimePortalStateSheet } from '../../../src/engine/timePortalSprite';
import { makeGameUiTitleLogo, makeTitleLogoPart } from '../../../src/engine/gameUiTitleLogo';
import { makeGameUiSplitLogoSheet } from '../../../src/engine/gameUiSplitLogo';
import { makeGameUiHimLogoSheet } from '../../../src/engine/gameUiHimLogo';
import { makeFactionEmblemSheet } from '../../../src/engine/gameUiFactions';
import { makeGameUiPanelSheet } from '../../../src/engine/gameUiSprites';
import { makeGameUiButtonSheet } from '../../../src/engine/gameUiButtons';
import { makeGameUiIconSheet } from '../../../src/engine/gameUiIcons';
import { makeGameUiSynergySheet } from '../../../src/engine/gameUiSynergy';
import { makeGameUiBenchSheet } from '../../../src/engine/gameUiBench';
import { makeGameUiDiscardSheet } from '../../../src/engine/gameUiDiscard';
import { makeGameUiTooltipSheet } from '../../../src/engine/gameUiTooltip';
import { makeGameUiBannersSheet } from '../../../src/engine/gameUiBanners';
import { makeGameUiCursorSheet } from '../../../src/engine/gameUiCursors';
import { assetAuthoring } from './legacyAssetAuthoring';
import { DEFAULT_DIRECTION_ORDER, type Direction8, type UnitClassKey } from '../../../src/shared/assets/types';

export const STUDIO_UNIT_MAPPING: Record<
  string,
  {
    relDir: string;
    faction: 'humanity' | 'machines' | 'npc';
    classId?: UnitClassKey;
  }
> = {
  knight: { relDir: 'units/humanity/knight', faction: 'humanity', classId: 'knight' },
  barbarian: { relDir: 'units/humanity/barbarian', faction: 'humanity', classId: 'barbarian' },
  assassin: { relDir: 'units/humanity/assassin', faction: 'humanity', classId: 'assassin' },
  archer: { relDir: 'units/humanity/archer', faction: 'humanity', classId: 'archer' },
  mage: { relDir: 'units/humanity/mage', faction: 'humanity', classId: 'mage' },
  e403: { relDir: 'units/machines/E-403', faction: 'machines', classId: 'knight' },
  rzr: { relDir: 'units/machines/rzr', faction: 'machines', classId: 'barbarian' },
  exe: { relDir: 'units/machines/.exe', faction: 'machines', classId: 'assassin' },
  strider: { relDir: 'units/machines/eq_eq_gt', faction: 'machines', classId: 'archer' },
  z4p: { relDir: 'units/machines/Z4P', faction: 'machines', classId: 'mage' },
  lex: { relDir: 'world/npcs/lex', faction: 'npc' },
  target_dummy: { relDir: 'units/neutral/target_dummy', faction: 'npc' },
};

export function createUnitPortraitCanvases(unit: UnitDef): {
  fullBody: HTMLCanvasElement;
  bust: HTMLCanvasElement;
  icon: HTMLCanvasElement;
} {
  const fullCanvas = unit.drawFn('SE', 'idle', 0);
  const w = fullCanvas.width;
  const h = fullCanvas.height;
  const fullCtx = fullCanvas.getContext('2d');
  let minX = w;
  let maxX = 0;
  let minY = h;
  let maxY = 0;

  if (fullCtx) {
    const imgData = fullCtx.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (imgData[(y * w + x) * 4 + 3] > 20) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  }
  if (maxX < minX) {
    minX = 0;
    maxX = w - 1;
    minY = 0;
    maxY = h - 1;
  }

  const contentW = Math.max(16, maxX - minX + 1);
  const contentH = Math.max(16, maxY - minY + 1);
  const centerX = Math.round((minX + maxX) / 2);

  const bust = document.createElement('canvas');
  bust.width = 64;
  bust.height = 64;
  const bustCrop = Math.max(44, Math.min(w, Math.round(Math.max(contentW, contentH * 0.72) + 8)));
  const bustSx = Math.max(0, Math.min(w - bustCrop, Math.round(centerX - bustCrop / 2)));
  const bustSy = Math.max(0, Math.min(h - bustCrop, Math.max(0, minY - 4)));
  const bCtx = bust.getContext('2d');
  if (bCtx) {
    bCtx.imageSmoothingEnabled = false;
    bCtx.drawImage(fullCanvas, bustSx, bustSy, bustCrop, bustCrop, 0, 0, 64, 64);
  }

  const icon = document.createElement('canvas');
  icon.width = 32;
  icon.height = 32;
  const iconCrop = Math.max(28, Math.min(w, Math.round(Math.max(contentW * 0.65, contentH * 0.45) + 4)));
  const iconSx = Math.max(0, Math.min(w - iconCrop, Math.round(centerX - iconCrop / 2)));
  const iconSy = Math.max(0, Math.min(h - iconCrop, Math.max(0, minY - 2)));
  const iCtx = icon.getContext('2d');
  if (iCtx) {
    iCtx.imageSmoothingEnabled = false;
    iCtx.drawImage(fullCanvas, iconSx, iconSy, iconCrop, iconCrop, 0, 0, 32, 32);
  }

  return { fullBody: fullCanvas, bust, icon };
}

export async function approveUnitToStorage(unit: UnitDef): Promise<number> {
  await assetAuthoring.init();
  const mapping = STUDIO_UNIT_MAPPING[unit.id];
  if (!mapping) return 0;

  let count = 0;
  for (const animMeta of ANIM_STATE_META) {
    const state = animMeta.id;
    const frameCount = getUnitAnimFrameCount(unit, state);
    const sheet = make8DirectionSheet(unit, state);
    const metadata = {
      width: sheet.width,
      height: sheet.height,
      rows: 8,
      columns: frameCount,
      framesPerDirection: frameCount,
      frameWidth: unit.cellW,
      frameHeight: unit.cellH,
      directions: [...DEFAULT_DIRECTION_ORDER],
      directionOrder: [...DEFAULT_DIRECTION_ORDER],
      fps: state === 'super' && frameCount === 12 ? 12 : 8,
      loop: state === 'idle' || state === 'passive' || state === 'float' || state === 'victory' || state === 'sit',
      anchor: { x: 0.5, y: 0.85 },
      padding: 0,
      spacing: 0,
    };
    if (mapping.faction !== 'npc' && mapping.classId) {
      await assetAuthoring.approveUnitSheet({
        faction: mapping.faction,
        classId: mapping.classId,
        animation: state,
        canvas: sheet,
        metadata,
      });
    } else {
      await assetAuthoring.replaceAssetFromCanvas(`${mapping.relDir}/sprites/${state}.png`, sheet, metadata);
    }
    count++;
  }

  const portraits = createUnitPortraitCanvases(unit);
  if (mapping.faction !== 'npc' && mapping.classId) {
    await assetAuthoring.approveUnitPortrait({
      faction: mapping.faction,
      classId: mapping.classId,
      variant: 'icon',
      canvas: portraits.icon,
    });
    await assetAuthoring.approveUnitPortrait({
      faction: mapping.faction,
      classId: mapping.classId,
      variant: 'bust',
      canvas: portraits.bust,
    });
    await assetAuthoring.approveUnitPortrait({
      faction: mapping.faction,
      classId: mapping.classId,
      variant: 'full_body',
      canvas: portraits.fullBody,
    });
  } else {
    await assetAuthoring.replaceAssetFromCanvas(`${mapping.relDir}/portraits/icon.png`, portraits.icon);
    await assetAuthoring.replaceAssetFromCanvas(`${mapping.relDir}/portraits/bust.png`, portraits.bust);
    await assetAuthoring.replaceAssetFromCanvas(`${mapping.relDir}/portraits/full_body.png`, portraits.fullBody);
  }
  count += 3;

  return count;
}

export async function approveFullSuiteToStorage(): Promise<number> {
  await assetAuthoring.init();
  let saved = 0;

  for (const unit of BATTLER_UNITS) {
    saved += await approveUnitToStorage(unit);
  }

  for (const proj of PROJECTILES) {
    for (const phase of PROJECTILE_ANIM_META) {
      const sheet = makeProjectile8DirectionSheet(proj, phase.id);
      await assetAuthoring.replaceAssetFromCanvas(`combat/projectiles/${proj.id}/${phase.id}.png`, sheet, {
        width: sheet.width,
        height: sheet.height,
        rows: 8,
        columns: proj.framesPerAnim,
        framesPerDirection: proj.framesPerAnim,
        frameWidth: proj.cellW,
        frameHeight: proj.cellH,
        directions: [...DEFAULT_DIRECTION_ORDER],
        directionOrder: [...DEFAULT_DIRECTION_ORDER],
        fps: 10,
        loop: phase.id === 'flight',
        anchor: { x: 0.5, y: 0.5 },
        padding: 0,
        spacing: 0,
      });
      saved++;
    }
  }

  for (const eff of BOARD_EFFECTS) {
    const sheet = makeBoardEffectSheet(eff, 'SE');
    await assetAuthoring.replaceAssetFromCanvas(`combat/effects/${eff.id}.png`, sheet, {
      width: sheet.width,
      height: sheet.height,
      rows: 1,
      columns: eff.framesPerAnim,
      framesPerDirection: eff.framesPerAnim,
      frameWidth: eff.cellW,
      frameHeight: eff.cellH,
      directions: ['SE'],
      directionOrder: ['SE'],
      fps: 12,
      loop: false,
      anchor: { x: 0.5, y: 0.5 },
      padding: 0,
      spacing: 0,
    });
    saved++;
  }

  for (const st of STATUS_EFFECTS) {
    const baseMeta = {
      width: st.cellW * st.framesPerAnim,
      height: st.cellH,
      rows: 1,
      columns: st.framesPerAnim,
      framesPerDirection: st.framesPerAnim,
      frameWidth: st.cellW,
      frameHeight: st.cellH,
      directions: ['SE'] as Direction8[],
      directionOrder: ['SE'] as Direction8[],
      fps: 8,
      loop: true,
      anchor: { x: 0.5, y: 0.85 },
      padding: 0,
      spacing: 0,
    };
    const combined = makeStatusEffectSheet(st);
    await assetAuthoring.replaceAssetFromCanvas(`combat/status/${st.id}.png`, combined, baseMeta);
    saved++;

    const bgSheet = document.createElement('canvas');
    bgSheet.width = baseMeta.width;
    bgSheet.height = baseMeta.height;
    const fgSheet = document.createElement('canvas');
    fgSheet.width = baseMeta.width;
    fgSheet.height = baseMeta.height;
    const bgCtx = bgSheet.getContext('2d');
    const fgCtx = fgSheet.getContext('2d');
    for (let f = 0; f < st.framesPerAnim; f++) {
      const layered = st.drawLayeredFn(f);
      bgCtx?.drawImage(layered.bg, f * st.cellW, 0);
      fgCtx?.drawImage(layered.fg, f * st.cellW, 0);
    }
    await assetAuthoring.replaceAssetFromCanvas(`combat/status/${st.id}_bg.png`, bgSheet, baseMeta);
    await assetAuthoring.replaceAssetFromCanvas(`combat/status/${st.id}_fg.png`, fgSheet, baseMeta);
    saved += 2;
  }

  for (const callout of CALLOUT_EFFECTS) {
    const sheet = makeCalloutEffectSheet(callout);
    await assetAuthoring.replaceAssetFromCanvas(`combat/callouts/${callout.id}.png`, sheet, {
      width: sheet.width,
      height: sheet.height,
      rows: 1,
      columns: callout.framesPerAnim,
      framesPerDirection: callout.framesPerAnim,
      frameWidth: callout.cellW,
      frameHeight: callout.cellH,
      directions: ['SE'] as Direction8[],
      directionOrder: ['SE'] as Direction8[],
      fps: 8,
      loop: true,
      anchor: callout.anchor,
      padding: 0,
      spacing: 0,
    });
    saved++;
  }

  for (const particle of PARTICLE_EFFECTS) {
    const sheet = makeParticleEffectSheet(particle);
    await assetAuthoring.replaceAssetFromCanvas(`combat/particles/${particle.id}.png`, sheet, {
      width: sheet.width,
      height: sheet.height,
      rows: 1,
      columns: particle.framesPerAnim,
      framesPerDirection: particle.framesPerAnim,
      frameWidth: particle.cellW,
      frameHeight: particle.cellH,
      directions: ['SE'] as Direction8[],
      directionOrder: ['SE'] as Direction8[],
      fps: 8,
      loop: true,
      anchor: { x: 0.5, y: 0.5 },
      padding: 0,
      spacing: 0,
    });
    saved++;
  }

  await assetAuthoring.replaceAssetFromCanvas('branding/title_logo.png', makeGameUiTitleLogo('transparent'));
  await assetAuthoring.replaceAssetFromCanvas('branding/title_logo_magic.png', makeTitleLogoPart('line1_magic_and', 'transparent'));
  await assetAuthoring.replaceAssetFromCanvas('branding/title_logo_machines.png', makeTitleLogoPart('line2_machines', 'transparent'));
  await assetAuthoring.replaceAssetFromCanvas('branding/split_logo.png', makeGameUiSplitLogoSheet('transparent'));
  await assetAuthoring.replaceAssetFromCanvas('branding/him_logo.png', makeGameUiHimLogoSheet('transparent'));
  await assetAuthoring.replaceAssetFromCanvas('factions/humanity_emblem.png', makeFactionEmblemSheet('transparent', 'arcane'));
  await assetAuthoring.replaceAssetFromCanvas('factions/machines_emblem.png', makeFactionEmblemSheet('transparent', 'void_eye'));
  saved += 7;

  const battlefieldAssets: Array<[string, HTMLCanvasElement]> = [
    ['battlefield/castle_grounds.png', makeCastleGroundsSheet('transparent')],
    ['battlefield/robot_crash_site.png', makeCrashSiteSheet('transparent')],
    ['battlefield/ashen_clearing.png', makeAshenClearingSheet('transparent')],
    ['battlefield/hex_overlays.png', makeHexOverlaysSheet('transparent')],
    ['battlefield/castle_keep_pieces.png', makeKeepPiecesSheet('transparent')],
    ['battlefield/robot_crash_pieces.png', makeCrashPiecesSheet('transparent')],
    ['battlefield/time_portal_dormant.png', makeTimePortalStateSheet('dormant', 'transparent')],
    ['battlefield/time_portal_active.png', makeTimePortalStateSheet('active', 'transparent')],
    ['battlefield/time_portal_activating.png', makeTimePortalStateSheet('activating', 'transparent')],
    ['battlefield/time_portal_him_eyes.png', makeTimePortalStateSheet('him_eyes', 'transparent')],
  ];
  for (const [rel, canvas] of battlefieldAssets) {
    await assetAuthoring.replaceAssetFromCanvas(rel, canvas);
    saved++;
  }

  const uiAssets: Array<[string, HTMLCanvasElement]> = [
    ['ui/panels.png', makeGameUiPanelSheet('transparent')],
    ['ui/buttons.png', makeGameUiButtonSheet('transparent')],
    ['ui/icons.png', makeGameUiIconSheet('transparent')],
    ['ui/synergy_humanity.png', makeGameUiSynergySheet('transparent', 'all', 'humanity')],
    ['ui/synergy_machines.png', makeGameUiSynergySheet('transparent', 'all', 'machines')],
    ['ui/bench_humanity.png', makeGameUiBenchSheet('transparent', 'both', 'humanity')],
    ['ui/bench_machines.png', makeGameUiBenchSheet('transparent', 'both', 'machines')],
    ['ui/discard_humanity.png', makeGameUiDiscardSheet('transparent', 'row', 'humanity')],
    ['ui/discard_machines.png', makeGameUiDiscardSheet('transparent', 'row', 'machines')],
    ['ui/tooltips.png', makeGameUiTooltipSheet('transparent', 'all')],
    ['ui/banners.png', makeGameUiBannersSheet('transparent')],
    ['ui/cursors.png', makeGameUiCursorSheet('transparent')],
  ];
  for (const [rel, canvas] of uiAssets) {
    await assetAuthoring.replaceAssetFromCanvas(rel, canvas);
    saved++;
  }

  return saved;
}
