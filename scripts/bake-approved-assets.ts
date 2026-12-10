/**
 * Renders the existing procedural pixel art and manifests into a new staging directory.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodePng, installProceduralCanvas } from '../tools/asset-forge/processing/proceduralCanvas';

installProceduralCanvas();

function writePng(filePath: string, canvas: HTMLCanvasElement): { width: number; height: number } {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, encodePng(canvas));
  return { width: canvas.width, height: canvas.height };
}

function writeJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

// ---------------------------------------------------------------------------
// 3. Portrait Cropping Helpers (Preserving Exact Crisp Pixels, No Rescaling Blur)
// ---------------------------------------------------------------------------

function extractPortraitVariants(fullCanvas: HTMLCanvasElement): {
  fullBody: HTMLCanvasElement;
  bust: HTMLCanvasElement;
  icon: HTMLCanvasElement;
} {
  const w = fullCanvas.width;
  const h = fullCanvas.height;
  const pixels = fullCanvas.getContext('2d')!.getImageData(0, 0, w, h).data;

  // Find opaque bounding box of unit
  let minX = w;
  let maxX = -1;
  let minY = h;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (pixels[(y * w + x) * 4 + 3] > 20) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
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

  // Bust (64x64): upper-body & torso framed cleanly
  const bustSize = 64;
  const bustCropSize = Math.max(44, Math.min(w, Math.round(Math.max(contentW, contentH * 0.72) + 8)));
  const bustSx = Math.max(0, Math.min(w - bustCropSize, Math.round(centerX - bustCropSize / 2)));
  const bustSy = Math.max(0, Math.min(h - bustCropSize, Math.max(0, minY - 4)));
  const bust = document.createElement('canvas');
  bust.width = bustSize;
  bust.height = bustSize;
  const bCtx = bust.getContext('2d');
  if (bCtx) {
    bCtx.imageSmoothingEnabled = false;
    bCtx.drawImage(fullCanvas, bustSx, bustSy, bustCropSize, bustCropSize, 0, 0, bustSize, bustSize);
  }

  // Icon (32x32): head/emblem crop
  const iconSize = 32;
  const iconCropSize = Math.max(28, Math.min(w, Math.round(Math.max(contentW * 0.65, contentH * 0.45) + 4)));
  const iconSx = Math.max(0, Math.min(w - iconCropSize, Math.round(centerX - iconCropSize / 2)));
  const iconSy = Math.max(0, Math.min(h - iconCropSize, Math.max(0, minY - 2)));
  const icon = document.createElement('canvas');
  icon.width = iconSize;
  icon.height = iconSize;
  const iCtx = icon.getContext('2d');
  if (iCtx) {
    iCtx.imageSmoothingEnabled = false;
    iCtx.drawImage(fullCanvas, iconSx, iconSy, iconCropSize, iconCropSize, 0, 0, iconSize, iconSize);
  }

  return { fullBody: fullCanvas, bust, icon };
}

// ---------------------------------------------------------------------------
// 4. Main Bake Routine
// ---------------------------------------------------------------------------

async function main() {
  const output = process.argv[2];
  if (!output) throw new Error('Provide a new output directory for the procedural asset bake.');
  const ROOT = path.resolve(output);
  const bundledAssets = fileURLToPath(new URL('../src/assets/', import.meta.url));
  const relative = path.relative(bundledAssets, ROOT);
  if (relative === '' || (!path.isAbsolute(relative) && relative.split(path.sep)[0] !== '..')) {
    throw new Error('Bake to a staging directory outside the bundled game assets.');
  }
  fs.mkdirSync(path.dirname(ROOT), { recursive: true });
  fs.mkdirSync(ROOT);
  const DIRECTION_ORDER = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

  const {
    ANIM_STATE_META,
    BATTLER_UNITS,
    getUnitAnimFrameCount,
    make8DirectionSheet,
  } = await import('../src/engine/directionalSprites');
  const { PROJECTILES, makeProjectile8DirectionSheet } = await import('../src/engine/projectileSprites');
  const { BOARD_EFFECTS, makeBoardEffectSheet } = await import('../src/engine/boardEffects');
  const { STATUS_EFFECTS, makeStatusEffectSheet } = await import('../src/engine/statusEffects');
  const { CALLOUT_EFFECTS, makeCalloutEffectSheet } = await import('../src/engine/calloutEffects');
  const { PARTICLE_EFFECTS, makeParticleEffectSheet } = await import('../src/engine/particleEffects');
  const { makeCastleGroundsSheet } = await import('../src/engine/environmentTiles');
  const { makeCrashSiteSheet } = await import('../src/engine/robotCrashSiteTiles');
  const { makeAshenClearingSheet } = await import('../src/engine/ashenClearingTiles');
  const { makeHexOverlaysSheet } = await import('../src/engine/hexOverlayTiles');
  const { makeKeepPiecesSheet } = await import('../src/engine/castleKeepPieces');
  const { makeCrashPiecesSheet } = await import('../src/engine/robotCrashPieces');
  const { makeTimePortalStateSheet } = await import('../src/engine/timePortalSprite');
  const { makeGameUiTitleLogo, makeTitleLogoPart } = await import('../src/engine/gameUiTitleLogo');
  const { makeGameUiSplitLogoSheet } = await import('../src/engine/gameUiSplitLogo');
  const { makeGameUiHimLogoSheet } = await import('../src/engine/gameUiHimLogo');
  const { makeFactionEmblemSheet } = await import('../src/engine/gameUiFactions');
  const { makeGameUiPanelSheet } = await import('../src/engine/gameUiSprites');
  const { makeGameUiButtonSheet } = await import('../src/engine/gameUiButtons');
  const { makeGameUiIconSheet } = await import('../src/engine/gameUiIcons');
  const { makeGameUiSynergySheet } = await import('../src/engine/gameUiSynergy');
  const { makeGameUiBenchSheet } = await import('../src/engine/gameUiBench');
  const { makeGameUiDiscardSheet } = await import('../src/engine/gameUiDiscard');
  const { makeGameUiTooltipSheet } = await import('../src/engine/gameUiTooltip');
  const { makeGameUiBannersSheet } = await import('../src/engine/gameUiBanners');
  const { makeGameUiCursorSheet } = await import('../src/engine/gameUiCursors');
  const { PixelGrid, hex } = await import('../src/engine/pixel');

  // Exact Machine directory mapping (authoritative!)
  const UNIT_FOLDER_BY_ID: Record<string, { relDir: string; faction: 'humanity' | 'machines' | 'npc'; classId: string; displayName: string }> = {
    knight: { relDir: 'units/humanity/knight', faction: 'humanity', classId: 'knight', displayName: 'Knight' },
    barbarian: { relDir: 'units/humanity/barbarian', faction: 'humanity', classId: 'barbarian', displayName: 'Barbarian' },
    assassin: { relDir: 'units/humanity/assassin', faction: 'humanity', classId: 'assassin', displayName: 'Assassin' },
    archer: { relDir: 'units/humanity/archer', faction: 'humanity', classId: 'archer', displayName: 'Archer' },
    mage: { relDir: 'units/humanity/mage', faction: 'humanity', classId: 'mage', displayName: 'Mage' },
    e403: { relDir: 'units/machines/E-403', faction: 'machines', classId: 'knight', displayName: 'E-403' },
    rzr: { relDir: 'units/machines/rzr', faction: 'machines', classId: 'barbarian', displayName: 'rzr' },
    exe: { relDir: 'units/machines/.exe', faction: 'machines', classId: 'assassin', displayName: '.exe' },
    strider: { relDir: 'units/machines/eq_eq_gt', faction: 'machines', classId: 'archer', displayName: '==>' },
    z4p: { relDir: 'units/machines/Z4P', faction: 'machines', classId: 'mage', displayName: 'Z4P' },
    lex: { relDir: 'world/npcs/lex', faction: 'npc', classId: 'lex', displayName: 'Lex' },
  };


  // -------------------------------------------------------------------------
  // A. Units (Humanity, Machines including .exe & eq_eq_gt, plus NPC Lex)
  // -------------------------------------------------------------------------
  const unitRegistryEntries: Record<string, unknown> = {};

  for (const unit of BATTLER_UNITS) {
    const folderSpec = UNIT_FOLDER_BY_ID[unit.id];
    if (!folderSpec) continue;
    const unitRoot = path.join(ROOT, folderSpec.relDir);
    const animEntries: Record<string, unknown> = {};

    for (const animMeta of ANIM_STATE_META) {
      const state = animMeta.id;
      const frameCount = getUnitAnimFrameCount(unit, state);
      const sheet = make8DirectionSheet(unit, state);
      const relFile = `sprites/${state}.png`;
      const dims = writePng(path.join(unitRoot, relFile), sheet);

      animEntries[state] = {
        file: relFile,
        width: dims.width,
        height: dims.height,
        rows: DIRECTION_ORDER.length,
        columns: frameCount,
        framesPerDirection: frameCount,
        frameWidth: unit.cellW,
        frameHeight: unit.cellH,
        directions: [...DIRECTION_ORDER],
        directionOrder: [...DIRECTION_ORDER],
        fps: state === 'super' && frameCount === 12 ? 12 : 8,
        loop: state === 'idle' || state === 'passive' || state === 'float' || state === 'victory',
        anchor: { x: 0.5, y: 0.85 },
        padding: 0,
        spacing: 0,
      };
    }

    // Portraits generated from approved South idle frame 0
    const southIdle = unit.drawFn('S', 'idle', 0);
    const { fullBody, bust, icon } = extractPortraitVariants(southIdle);
    const fullDims = writePng(path.join(unitRoot, 'portraits/full_body.png'), fullBody);
    const bustDims = writePng(path.join(unitRoot, 'portraits/bust.png'), bust);
    const iconDims = writePng(path.join(unitRoot, 'portraits/icon.png'), icon);

    const unitManifest = {
      schemaVersion: 1,
      unitId: unit.id,
      classId: folderSpec.classId,
      faction: folderSpec.faction,
      displayName: folderSpec.displayName,
      folder: folderSpec.relDir,
      defaultFps: 8,
      cellWidth: unit.cellW,
      cellHeight: unit.cellH,
      directionOrder: [...DIRECTION_ORDER],
      portraits: {
        icon: { file: 'portraits/icon.png', width: iconDims.width, height: iconDims.height },
        bust: { file: 'portraits/bust.png', width: bustDims.width, height: bustDims.height },
        full_body: { file: 'portraits/full_body.png', width: fullDims.width, height: fullDims.height },
      },
      animations: animEntries,
    };

    writeJson(path.join(unitRoot, 'manifest.json'), unitManifest);
    unitRegistryEntries[`${folderSpec.faction}:${folderSpec.classId}`] = {
      unitId: unit.id,
      displayName: folderSpec.displayName,
      folder: folderSpec.relDir,
      manifestPath: `${folderSpec.relDir}/manifest.json`,
    };
  }

  // -------------------------------------------------------------------------
  // B. Branding & Factions
  // -------------------------------------------------------------------------
  const brandingDir = path.join(ROOT, 'branding');
  const titleDims = writePng(path.join(brandingDir, 'title_logo.png'), makeGameUiTitleLogo('transparent'));
  const line1Dims = writePng(path.join(brandingDir, 'title_logo_magic.png'), makeTitleLogoPart('line1_magic_and', 'transparent'));
  const line2Dims = writePng(path.join(brandingDir, 'title_logo_machines.png'), makeTitleLogoPart('line2_machines', 'transparent'));
  const splitDims = writePng(path.join(brandingDir, 'split_logo.png'), makeGameUiSplitLogoSheet('transparent'));
  const himDims = writePng(path.join(brandingDir, 'him_logo.png'), makeGameUiHimLogoSheet('transparent'));

  writeJson(path.join(brandingDir, 'manifest.json'), {
    schemaVersion: 1,
    assets: {
      title_logo: { file: 'title_logo.png', ...titleDims },
      title_logo_magic: { file: 'title_logo_magic.png', ...line1Dims },
      title_logo_machines: { file: 'title_logo_machines.png', ...line2Dims },
      split_logo: { file: 'split_logo.png', ...splitDims },
      him_logo: { file: 'him_logo.png', ...himDims },
    },
  });

  const factionsDir = path.join(ROOT, 'factions');
  const humEmblemDims = writePng(path.join(factionsDir, 'humanity_emblem.png'), makeFactionEmblemSheet('transparent', 'arcane'));
  const macEmblemDims = writePng(path.join(factionsDir, 'machines_emblem.png'), makeFactionEmblemSheet('transparent', 'void_eye'));
  writeJson(path.join(factionsDir, 'manifest.json'), {
    schemaVersion: 1,
    assets: {
      humanity_emblem: { file: 'humanity_emblem.png', ...humEmblemDims, columns: 4, rows: 1 },
      machines_emblem: { file: 'machines_emblem.png', ...macEmblemDims, columns: 4, rows: 1 },
    },
  });

  // -------------------------------------------------------------------------
  // C. Combat Projectiles, Board Effects, Statuses, Callouts, Particles
  // -------------------------------------------------------------------------
  const projStates = ['launch', 'flight', 'impact', 'deflect'] as const;
  const projManifest: Record<string, unknown> = {};
  for (const proj of PROJECTILES) {
    const stateEntries: Record<string, unknown> = {};
    for (const st of projStates) {
      const sheet = makeProjectile8DirectionSheet(proj, st);
      const rel = `${proj.id}/${st}.png`;
      const dims = writePng(path.join(ROOT, 'combat/projectiles', rel), sheet);
      stateEntries[st] = {
        file: rel,
        ...dims,
        rows: 8,
        columns: proj.framesPerAnim,
        framesPerDirection: proj.framesPerAnim,
        frameWidth: proj.cellW,
        frameHeight: proj.cellH,
        directionOrder: [...DIRECTION_ORDER],
        fps: st === 'flight' ? 12 : 10,
        loop: st === 'flight',
        anchor: { x: 0.5, y: 0.5 },
        padding: 0,
        spacing: 0,
      };
    }
    projManifest[proj.id] = {
      id: proj.id,
      name: proj.name,
      sourceUnit: proj.sourceUnit,
      states: stateEntries,
    };
  }
  writeJson(path.join(ROOT, 'combat/projectiles/manifest.json'), { schemaVersion: 1, projectiles: projManifest });

  const effectManifest: Record<string, unknown> = {};
  for (const eff of BOARD_EFFECTS) {
    const sheet = makeBoardEffectSheet(eff, 'SE');
    const rel = `${eff.id}.png`;
    const dims = writePng(path.join(ROOT, 'combat/effects', rel), sheet);
    effectManifest[eff.id] = {
      id: eff.id,
      file: rel,
      sourceUnitId: eff.sourceUnitId,
      effectKind: eff.effectKind,
      anchorMode: eff.anchorMode,
      spreadTier: eff.spreadTier ?? 1,
      ...dims,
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
    };
  }
  writeJson(path.join(ROOT, 'combat/effects/manifest.json'), { schemaVersion: 1, effects: effectManifest });

  const statusManifest: Record<string, unknown> = {};
  for (const st of STATUS_EFFECTS) {
    const combined = makeStatusEffectSheet(st);
    const combDims = writePng(path.join(ROOT, `combat/status/${st.id}.png`), combined);

    let bgRel: string | undefined;
    let fgRel: string | undefined;
    if (st.drawLayeredFn) {
      const bgSheet = document.createElement('canvas');
      bgSheet.width = st.cellW * st.framesPerAnim;
      bgSheet.height = st.cellH;
      const fgSheet = document.createElement('canvas');
      fgSheet.width = st.cellW * st.framesPerAnim;
      fgSheet.height = st.cellH;
      const bgCtx = bgSheet.getContext('2d');
      const fgCtx = fgSheet.getContext('2d');
      for (let f = 0; f < st.framesPerAnim; f++) {
        const layers = st.drawLayeredFn(f);
        bgCtx?.drawImage(layers.bg, f * st.cellW, 0);
        fgCtx?.drawImage(layers.fg, f * st.cellW, 0);
      }
      bgRel = `${st.id}_bg.png`;
      fgRel = `${st.id}_fg.png`;
      writePng(path.join(ROOT, 'combat/status', bgRel), bgSheet);
      writePng(path.join(ROOT, 'combat/status', fgRel), fgSheet);
    }

    statusManifest[st.id] = {
      id: st.id,
      effectKind: st.effectKind,
      file: `${st.id}.png`,
      bgFile: bgRel,
      fgFile: fgRel,
      ...combDims,
      rows: 1,
      columns: st.framesPerAnim,
      framesPerDirection: st.framesPerAnim,
      frameWidth: st.cellW,
      frameHeight: st.cellH,
      fps: 8,
      loop: true,
      anchor: { x: 0.5, y: 0.85 },
      padding: 0,
      spacing: 0,
    };
  }
  writeJson(path.join(ROOT, 'combat/status/manifest.json'), { schemaVersion: 1, statuses: statusManifest });

  const calloutManifest: Record<string, unknown> = {};
  for (const co of CALLOUT_EFFECTS) {
    const sheet = makeCalloutEffectSheet(co);
    const rel = `${co.id}.png`;
    const dims = writePng(path.join(ROOT, 'combat/callouts', rel), sheet);
    calloutManifest[co.id] = {
      id: co.id,
      effectKind: co.effectKind,
      file: rel,
      ...dims,
      rows: 1,
      columns: co.framesPerAnim,
      framesPerDirection: co.framesPerAnim,
      frameWidth: co.cellW,
      frameHeight: co.cellH,
      fps: 8,
      loop: true,
      anchor: co.anchor,
      padding: 0,
      spacing: 0,
    };
  }
  writeJson(path.join(ROOT, 'combat/callouts/manifest.json'), { schemaVersion: 1, callouts: calloutManifest });

  const particleManifest: Record<string, unknown> = {};
  for (const pt of PARTICLE_EFFECTS) {
    const sheet = makeParticleEffectSheet(pt);
    const rel = `${pt.id}.png`;
    const dims = writePng(path.join(ROOT, 'combat/particles', rel), sheet);
    particleManifest[pt.id] = {
      id: pt.id,
      effectKind: pt.effectKind,
      file: rel,
      ...dims,
      rows: 1,
      columns: pt.framesPerAnim,
      framesPerDirection: pt.framesPerAnim,
      frameWidth: pt.cellW,
      frameHeight: pt.cellH,
      fps: 8,
      loop: true,
      padding: 0,
      spacing: 0,
    };
  }
  writeJson(path.join(ROOT, 'combat/particles/manifest.json'), { schemaVersion: 1, particles: particleManifest });

  // -------------------------------------------------------------------------
  // D. Battlefield Tilesets & Props
  // -------------------------------------------------------------------------
  const hexAtlas4x4 = {
    columns: 4,
    rows: 4,
    cellWidth: 48,
    cellHeight: 48,
    padding: 8,
    spacing: 8,
    content: { x: 5, y: 2, width: 38, height: 44 },
  };
  const hexAtlas4x2 = {
    columns: 4,
    rows: 2,
    cellWidth: 48,
    cellHeight: 48,
    padding: 8,
    spacing: 8,
    content: { x: 5, y: 2, width: 38, height: 44 },
  };
  const portalAtlas8x1 = {
    columns: 8,
    rows: 1,
    cellWidth: 128,
    cellHeight: 128,
    padding: 0,
    spacing: 0,
  };
  const bfDir = path.join(ROOT, 'battlefield');
  const bfAssets: Record<string, unknown> = {
    castle_grounds: { file: 'castle_grounds.png', ...writePng(path.join(bfDir, 'castle_grounds.png'), makeCastleGroundsSheet('transparent')), atlas: hexAtlas4x4 },
    robot_crash_site: { file: 'robot_crash_site.png', ...writePng(path.join(bfDir, 'robot_crash_site.png'), makeCrashSiteSheet('transparent')), atlas: hexAtlas4x4 },
    ashen_clearing: { file: 'ashen_clearing.png', ...writePng(path.join(bfDir, 'ashen_clearing.png'), makeAshenClearingSheet('transparent')), atlas: hexAtlas4x2 },
    hex_overlays: { file: 'hex_overlays.png', ...writePng(path.join(bfDir, 'hex_overlays.png'), makeHexOverlaysSheet('transparent')), atlas: hexAtlas4x2 },
    castle_keep_pieces: {
      file: 'castle_keep_pieces.png',
      ...writePng(path.join(bfDir, 'castle_keep_pieces.png'), makeKeepPiecesSheet('transparent')),
      atlas: { columns: 4, rows: 3, cellWidth: 64, cellHeight: 64, padding: 8, spacing: 8 },
    },
    robot_crash_pieces: {
      file: 'robot_crash_pieces.png',
      ...writePng(path.join(bfDir, 'robot_crash_pieces.png'), makeCrashPiecesSheet('transparent')),
      atlas: { columns: 4, rows: 2, cellWidth: 64, cellHeight: 64, padding: 8, spacing: 8 },
    },
    time_portal_dormant: { file: 'time_portal_dormant.png', ...writePng(path.join(bfDir, 'time_portal_dormant.png'), makeTimePortalStateSheet('dormant', 'transparent')), atlas: portalAtlas8x1 },
    time_portal_active: { file: 'time_portal_active.png', ...writePng(path.join(bfDir, 'time_portal_active.png'), makeTimePortalStateSheet('active', 'transparent')), atlas: portalAtlas8x1 },
    time_portal_activating: { file: 'time_portal_activating.png', ...writePng(path.join(bfDir, 'time_portal_activating.png'), makeTimePortalStateSheet('activating', 'transparent')), atlas: portalAtlas8x1 },
    time_portal_him_eyes: { file: 'time_portal_him_eyes.png', ...writePng(path.join(bfDir, 'time_portal_him_eyes.png'), makeTimePortalStateSheet('him_eyes', 'transparent')), atlas: portalAtlas8x1 },
  };
  writeJson(path.join(bfDir, 'manifest.json'), { schemaVersion: 1, assets: bfAssets });

  // -------------------------------------------------------------------------
  // E. UI Sheets
  // -------------------------------------------------------------------------
  const uiDir = path.join(ROOT, 'ui');
  const uiAssets: Record<string, unknown> = {
    panels: { file: 'panels.png', ...writePng(path.join(uiDir, 'panels.png'), makeGameUiPanelSheet('transparent')) },
    buttons: { file: 'buttons.png', ...writePng(path.join(uiDir, 'buttons.png'), makeGameUiButtonSheet('transparent')) },
    icons: { file: 'icons.png', ...writePng(path.join(uiDir, 'icons.png'), makeGameUiIconSheet('transparent')) },
    synergy_humanity: { file: 'synergy_humanity.png', ...writePng(path.join(uiDir, 'synergy_humanity.png'), makeGameUiSynergySheet('transparent', 'all', 'humanity')) },
    synergy_machines: { file: 'synergy_machines.png', ...writePng(path.join(uiDir, 'synergy_machines.png'), makeGameUiSynergySheet('transparent', 'all', 'machines')) },
    bench_humanity: { file: 'bench_humanity.png', ...writePng(path.join(uiDir, 'bench_humanity.png'), makeGameUiBenchSheet('transparent', 'both', 'humanity')) },
    bench_machines: { file: 'bench_machines.png', ...writePng(path.join(uiDir, 'bench_machines.png'), makeGameUiBenchSheet('transparent', 'both', 'machines')) },
    discard_humanity: { file: 'discard_humanity.png', ...writePng(path.join(uiDir, 'discard_humanity.png'), makeGameUiDiscardSheet('transparent', 'row', 'humanity')) },
    discard_machines: { file: 'discard_machines.png', ...writePng(path.join(uiDir, 'discard_machines.png'), makeGameUiDiscardSheet('transparent', 'row', 'machines')) },
    tooltips: { file: 'tooltips.png', ...writePng(path.join(uiDir, 'tooltips.png'), makeGameUiTooltipSheet('transparent')) },
    banners: { file: 'banners.png', ...writePng(path.join(uiDir, 'banners.png'), makeGameUiBannersSheet('transparent')) },
    cursors: { file: 'cursors.png', ...writePng(path.join(uiDir, 'cursors.png'), makeGameUiCursorSheet('transparent')) },
  };
  writeJson(path.join(uiDir, 'manifest.json'), { schemaVersion: 1, assets: uiAssets });

  // -------------------------------------------------------------------------
  // F. Scaffold Future Asset Buckets (world, story, audio, fonts, placeholders)
  // -------------------------------------------------------------------------
  const phGrid = new PixelGrid(32, 32);
  const phOutline = hex('#1B1830');
  const phFill = hex('#3B3360');
  const phAccent = hex('#F2C28D');
  phGrid.rect(8, 8, 16, 16, phFill);
  phGrid.rect(8, 8, 16, 2, phOutline);
  phGrid.rect(8, 22, 16, 2, phOutline);
  phGrid.rect(8, 8, 2, 16, phOutline);
  phGrid.rect(22, 8, 2, 16, phOutline);
  phGrid.rect(14, 14, 4, 4, phAccent);
  const phDims = writePng(path.join(ROOT, 'placeholders/unit_fallback.png'), phGrid.toCanvas());
  writeJson(path.join(ROOT, 'placeholders/manifest.json'), {
    schemaVersion: 1,
    assets: { unit_fallback: { file: 'unit_fallback.png', ...phDims } },
  });
  writeJson(path.join(ROOT, 'world/manifest.json'), {
    schemaVersion: 1,
    npcs: { lex: 'world/npcs/lex/manifest.json' },
  });
  writeJson(path.join(ROOT, 'story/manifest.json'), { schemaVersion: 1, assets: {} });
  writeJson(path.join(ROOT, 'audio/manifest.json'), { schemaVersion: 1, assets: {} });
  writeJson(path.join(ROOT, 'fonts/manifest.json'), { schemaVersion: 1, assets: {} });

  // Root bundle manifest
  writeJson(path.join(ROOT, 'manifest.json'), {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    units: unitRegistryEntries,
    categories: [
      'branding',
      'factions',
      'units/humanity',
      'units/machines',
      'combat/projectiles',
      'combat/effects',
      'combat/status',
      'combat/callouts',
      'combat/particles',
      'battlefield',
      'world',
      'story',
      'ui',
      'audio',
      'fonts',
      'placeholders',
    ],
  });

  const bakedFiles = fs.readdirSync(ROOT, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile()).length;
  console.log(`Baked ${bakedFiles} approved asset files into ${ROOT}`);
}

main().catch((err) => {
  console.error('Asset baking failed:', err);
  process.exit(1);
});
