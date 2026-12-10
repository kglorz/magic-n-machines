import JSZip from 'jszip';
import {
  ANIM_STATE_META,
  BATTLER_UNITS,
  getUnitAnimFrameCount,
  make8DirectionSheet,
} from '../../../src/engine/directionalSprites';
import {
  PROJECTILES,
  PROJECTILE_ANIM_META,
  makeProjectile8DirectionSheet,
} from '../../../src/engine/projectileSprites';
import { BOARD_EFFECTS, makeBoardEffectSheet } from '../../../src/engine/boardEffects';
import { CALLOUT_EFFECTS, makeCalloutEffectSheet } from '../../../src/engine/calloutEffects';
import { STATUS_EFFECTS, makeStatusEffectSheet } from '../../../src/engine/statusEffects';
import { PARTICLE_EFFECTS, makeParticleEffectSheet } from '../../../src/engine/particleEffects';
import {
  GAME_UI_PANELS,
  UI_SHEET_H,
  UI_SHEET_W,
  buildGameUiMetadata,
  makeGameUiPanelSheet,
} from '../../../src/engine/gameUiSprites';
import {
  GAME_UI_BUTTONS,
  UI_BTN_SHEET_H,
  UI_BTN_SHEET_W,
  buildGameUiButtonMetadata,
  makeGameUiButtonSheet,
} from '../../../src/engine/gameUiButtons';
import {
  GAME_UI_ICONS,
  UI_ICON_SHEET_H,
  UI_ICON_SHEET_W,
  buildGameUiIconMetadata,
  makeGameUiIconSheet,
} from '../../../src/engine/gameUiIcons';
import {
  UI_SYN_SHEET_H,
  UI_SYN_SHEET_W,
  buildGameUiSynergyMetadata,
  getSynergyIcons,
  makeGameUiSynergySheet,
} from '../../../src/engine/gameUiSynergy';
import {
  UI_FAC_SHEET_H,
  UI_FAC_SHEET_W,
  buildFactionEmblemMetadata,
  getFactionEmblemVariants,
  makeFactionEmblemSheet,
} from '../../../src/engine/gameUiFactions';
import {
  UI_BENCH_H,
  UI_BENCH_W,
  buildGameUiBenchMetadata,
  getBenchSlots,
  makeGameUiBenchSheet,
  makeGameUiBenchStrip,
} from '../../../src/engine/gameUiBench';
import {
  UI_DISCARD_SHEET_H,
  UI_DISCARD_SHEET_W,
  buildGameUiDiscardMetadata,
  getDiscardStates,
  makeGameUiDiscardOverlay,
  makeGameUiDiscardSheet,
} from '../../../src/engine/gameUiDiscard';
import {
  GAME_UI_TOOLTIP_PIECES,
  UI_TOOLTIP_SHEET_H,
  UI_TOOLTIP_SHEET_W,
  buildGameUiTooltipMetadata,
  makeGameUiTooltipSheet,
} from '../../../src/engine/gameUiTooltip';
import {
  GAME_UI_TITLE_LOGO_PARTS,
  UI_LOGO_H,
  UI_LOGO_W,
  buildGameUiTitleLogoMetadata,
  makeGameUiTitleLogo,
} from '../../../src/engine/gameUiTitleLogo';
import {
  GAME_UI_SPLIT_LOGO_VARIANTS,
  UI_SPLIT_SHEET_H,
  UI_SPLIT_SHEET_W,
  buildGameUiSplitLogoMetadata,
  makeGameUiSplitLogoSheet,
} from '../../../src/engine/gameUiSplitLogo';
import {
  GAME_UI_HIM_LOGO_VARIANTS,
  UI_HIM_SHEET_H,
  UI_HIM_SHEET_W,
  buildGameUiHimLogoMetadata,
  makeGameUiHimLogoSheet,
} from '../../../src/engine/gameUiHimLogo';
import {
  GAME_UI_BANNERS,
  UI_BANNER_SHEET_H,
  UI_BANNER_SHEET_W,
  buildGameUiBannersMetadata,
  makeGameUiBannersSheet,
} from '../../../src/engine/gameUiBanners';
import {
  GAME_UI_CURSORS,
  UI_CURSOR_SHEET_H,
  UI_CURSOR_SHEET_W,
  buildGameUiCursorMetadata,
  makeGameUiCursorSheet,
} from '../../../src/engine/gameUiCursors';
import {
  ENV_CASTLE_TILES,
  ENV_SHEET_H,
  ENV_SHEET_W,
  buildCastleGroundsMetadata,
  makeCastleGroundsSheet,
} from '../../../src/engine/environmentTiles';
import {
  ENV_CRASH_SITE_TILES,
  buildCrashSiteMetadata,
  makeCrashSiteSheet,
} from '../../../src/engine/robotCrashSiteTiles';
import {
  ASH_SHEET_H,
  ASH_SHEET_W,
  ENV_ASHEN_CLEARING_TILES,
  buildAshenClearingMetadata,
  makeAshenClearingSheet,
} from '../../../src/engine/ashenClearingTiles';
import {
  ENV_HEX_OVERLAY_TILES,
  OVERLAY_SHEET_H,
  OVERLAY_SHEET_W,
  buildHexOverlaysMetadata,
  makeHexOverlaysSheet,
} from '../../../src/engine/hexOverlayTiles';
import {
  ENV_KEEP_PIECES,
  KEEP_PIECE_SIZE,
  KEEP_SHEET_H,
  KEEP_SHEET_W,
  buildKeepPiecesMetadata,
  makeKeepPiecesSheet,
} from '../../../src/engine/castleKeepPieces';
import {
  CRASH_PIECE_SHEET_H,
  CRASH_PIECE_SHEET_W,
  CRASH_PIECE_SIZE,
  ENV_CRASH_PIECES,
  buildCrashPiecesMetadata,
  makeCrashPiecesSheet,
} from '../../../src/engine/robotCrashPieces';
import {
  PORTAL_FRAME_SIZE,
  PORTAL_SHEET_H,
  PORTAL_SHEET_W,
  TIME_PORTAL_FRAMES,
  buildTimePortalMetadata,
  makeTimePortalSheet,
} from '../../../src/engine/timePortalSprite';
import {
  ENV_TRAINING_TILES,
  TRAINING_SHEET_H,
  TRAINING_SHEET_W,
  TRAINING_TILE_SIZE,
  buildTrainingTilesMetadata,
  makeTrainingTilesSheet,
} from '../../../src/engine/trainingGroundsTiles';
import { drawTargetDummyShadowCanvas } from '../../../src/engine/targetDummySprites';
import { type ExportFormat, canvasToPngBlob as encodeCanvasPng, canvasToSvgString } from '../../../src/engine/svgExport';

import { writeFile } from 'node:fs/promises';
import { installProceduralCanvas } from '../processing/proceduralCanvas';

async function pngBytes(canvas: HTMLCanvasElement, scale = 1) {
  const png = await encodeCanvasPng(canvas, scale);
  return png ? Buffer.from(await png.arrayBuffer()) : null;
}

export async function exportProceduralSuite(exportFormat: ExportFormat, destination: string): Promise<void> {
  installProceduralCanvas();
  const svgText = canvasToSvgString;
  const zip = new JSZip();
  const isSvg = exportFormat === 'svg';
  const folderSvg = isSvg ? zip.folder('sheets_svg') : null;
  const folder1x = !isSvg ? zip.folder('sheets_1x') : null;
  const folder4x = !isSvg ? zip.folder('sheets_4x') : null;
  const projSvg = isSvg ? zip.folder('projectiles_svg') : null;
  const proj1x = !isSvg ? zip.folder('projectiles_1x') : null;
  const proj4x = !isSvg ? zip.folder('projectiles_4x') : null;
  const effectsSvg = isSvg ? zip.folder('effects_svg') : null;
  const effects1x = !isSvg ? zip.folder('effects_1x') : null;
  const effects4x = !isSvg ? zip.folder('effects_4x') : null;
  const statusSvg = isSvg ? zip.folder('status_svg') : null;
  const status1x = !isSvg ? zip.folder('status_1x') : null;
  const status4x = !isSvg ? zip.folder('status_4x') : null;
  const calloutsSvg = isSvg ? zip.folder('callouts_svg') : null;
  const callouts1x = !isSvg ? zip.folder('callouts_1x') : null;
  const callouts4x = !isSvg ? zip.folder('callouts_4x') : null;
  const particlesSvg = isSvg ? zip.folder('particles_svg') : null;
  const particles1x = !isSvg ? zip.folder('particles_1x') : null;
  const particles4x = !isSvg ? zip.folder('particles_4x') : null;

  const manifest: Array<{
    category:
      | 'unit'
      | 'projectile'
      | 'effect'
      | 'status'
      | 'callout'
      | 'particle'
      | 'ui'
      | 'environment';
    format: ExportFormat;
    id: string;
    name: string;
    animation: string;
    directions: string[];
    framesPerAnim: number;
    cellW: number;
    cellH: number;
  }> = [];

  for (const unit of BATTLER_UNITS) {
    for (const anim of ANIM_STATE_META) {
      const frameCount = getUnitAnimFrameCount(unit, anim.id);
      const sheet = make8DirectionSheet(unit, anim.id);
      if (isSvg && folderSvg) {
        folderSvg.file(
          `${unit.id}_${anim.id}_8dir_${frameCount}f.svg`,
          svgText(sheet, 1)
        );
      } else {
        const blob1x = await pngBytes(sheet, 1);
        const blob4x = await pngBytes(sheet, 4);

        if (blob1x && folder1x) {
          folder1x.file(`${unit.id}_${anim.id}_8dir_${frameCount}f_1x.png`, blob1x);
        }
        if (blob4x && folder4x) {
          folder4x.file(`${unit.id}_${anim.id}_8dir_${frameCount}f_4x.png`, blob4x);
        }
      }

      manifest.push({
        category: 'unit',
        format: exportFormat,
        id: unit.id,
        name: unit.name,
        animation: anim.id,
        directions: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
        framesPerAnim: frameCount,
        cellW: unit.cellW,
        cellH: unit.cellH,
      });
    }
    if (unit.id === 'target_dummy' || unit.id === 'target_dummy_angry') {
      const shadow = drawTargetDummyShadowCanvas();
      if (isSvg && folderSvg) {
        folderSvg.file(`${unit.id}_shadow_100x100.svg`, svgText(shadow, 1));
      } else {
        const [s1, s4] = await Promise.all([pngBytes(shadow, 1), pngBytes(shadow, 4)]);
        if (s1 && folder1x) folder1x.file(`${unit.id}_shadow_100x100_1x.png`, s1);
        if (s4 && folder4x) folder4x.file(`${unit.id}_shadow_100x100_4x.png`, s4);
      }
    }
  }

  for (const proj of PROJECTILES) {
    for (const phase of PROJECTILE_ANIM_META) {
      const sheet = makeProjectile8DirectionSheet(proj, phase.id);
      if (isSvg && projSvg) {
        projSvg.file(
          `${proj.id}_${phase.id}_8dir_${proj.framesPerAnim}f.svg`,
          svgText(sheet, 1)
        );
      } else {
        const blob1x = await pngBytes(sheet, 1);
        const blob4x = await pngBytes(sheet, 4);

        if (blob1x && proj1x) {
          proj1x.file(`${proj.id}_${phase.id}_8dir_${proj.framesPerAnim}f_1x.png`, blob1x);
        }
        if (blob4x && proj4x) {
          proj4x.file(`${proj.id}_${phase.id}_8dir_${proj.framesPerAnim}f_4x.png`, blob4x);
        }
      }

      manifest.push({
        category: 'projectile',
        format: exportFormat,
        id: proj.id,
        name: proj.name,
        animation: phase.id,
        directions: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
        framesPerAnim: proj.framesPerAnim,
        cellW: proj.cellW,
        cellH: proj.cellH,
      });
    }
  }

  for (const eff of BOARD_EFFECTS) {
    const sheet = makeBoardEffectSheet(eff, 'SE');
    if (isSvg && effectsSvg) {
      effectsSvg.file(
        `${eff.id}_SE_${eff.framesPerAnim}f.svg`,
        svgText(sheet, 1)
      );
    } else {
      const blob1x = await pngBytes(sheet, 1);
      const blob4x = await pngBytes(sheet, 4);

      if (blob1x && effects1x) {
        effects1x.file(`${eff.id}_SE_${eff.framesPerAnim}f_1x.png`, blob1x);
      }
      if (blob4x && effects4x) {
        effects4x.file(`${eff.id}_SE_${eff.framesPerAnim}f_4x.png`, blob4x);
      }
    }

    manifest.push({
      category: 'effect',
      format: exportFormat,
      id: eff.id,
      name: eff.name,
      animation: eff.abilityName,
      directions: ['SE'],
      framesPerAnim: eff.framesPerAnim,
      cellW: eff.cellW,
      cellH: eff.cellH,
    });
  }

  for (const status of STATUS_EFFECTS) {
    const sheet = makeStatusEffectSheet(status);
    if (isSvg && statusSvg) {
      statusSvg.file(
        `${status.id}_${status.framesPerAnim}f.svg`,
        svgText(sheet, 1)
      );
    } else {
      const blob1x = await pngBytes(sheet, 1);
      const blob4x = await pngBytes(sheet, 4);

      if (blob1x && status1x) {
        status1x.file(`${status.id}_${status.framesPerAnim}f_1x.png`, blob1x);
      }
      if (blob4x && status4x) {
        status4x.file(`${status.id}_${status.framesPerAnim}f_4x.png`, blob4x);
      }
    }

    manifest.push({
      category: 'status',
      format: exportFormat,
      id: status.id,
      name: status.name,
      animation: status.abilityName,
      directions: ['UNIT_OVERLAY'],
      framesPerAnim: status.framesPerAnim,
      cellW: status.cellW,
      cellH: status.cellH,
    });
  }

  for (const callout of CALLOUT_EFFECTS) {
    const sheet = makeCalloutEffectSheet(callout);
    if (isSvg && calloutsSvg) {
      calloutsSvg.file(
        `${callout.id}_${callout.framesPerAnim}f.svg`,
        svgText(sheet, 1)
      );
    } else {
      const blob1x = await pngBytes(sheet, 1);
      const blob4x = await pngBytes(sheet, 4);

      if (blob1x && callouts1x) {
        callouts1x.file(`${callout.id}_${callout.framesPerAnim}f_1x.png`, blob1x);
      }
      if (blob4x && callouts4x) {
        callouts4x.file(`${callout.id}_${callout.framesPerAnim}f_4x.png`, blob4x);
      }
    }

    manifest.push({
      category: 'callout',
      format: exportFormat,
      id: callout.id,
      name: callout.name,
      animation: callout.abilityName,
      directions: ['HEAD'],
      framesPerAnim: callout.framesPerAnim,
      cellW: callout.cellW,
      cellH: callout.cellH,
    });
  }

  for (const particle of PARTICLE_EFFECTS) {
    const sheet = makeParticleEffectSheet(particle);
    if (isSvg && particlesSvg) {
      particlesSvg.file(
        `${particle.id}_${particle.framesPerAnim}f.svg`,
        svgText(sheet, 1)
      );
    } else {
      const blob1x = await pngBytes(sheet, 1);
      const blob4x = await pngBytes(sheet, 4);

      if (blob1x && particles1x) {
        particles1x.file(`${particle.id}_${particle.framesPerAnim}f_1x.png`, blob1x);
      }
      if (blob4x && particles4x) {
        particles4x.file(`${particle.id}_${particle.framesPerAnim}f_4x.png`, blob4x);
      }
    }

    manifest.push({
      category: 'particle',
      format: exportFormat,
      id: particle.id,
      name: particle.name,
      animation: particle.abilityName,
      directions: ['AMBIENT_BOARD'],
      framesPerAnim: particle.framesPerAnim,
      cellW: particle.cellW,
      cellH: particle.cellH,
    });
  }

  const uiFolder = zip.folder('game_ui');
  if (uiFolder) {
    const uiBlack = makeGameUiPanelSheet('black');
    const uiTrans = makeGameUiPanelSheet('transparent');
    if (isSvg) {
      uiFolder.file('ui_panel_sheet_3x2_black.svg', svgText(uiBlack, 1));
      uiFolder.file('ui_panel_sheet_3x2_transparent.svg', svgText(uiTrans, 1));
      for (const panel of GAME_UI_PANELS) {
        uiFolder.file(
          `0${panel.index}_${panel.id}_48x48.svg`,
          svgText(panel.drawFn(), 1)
        );
      }
    } else {
      const [b1, b4, t1, t4] = await Promise.all([
        pngBytes(uiBlack, 1),
        pngBytes(uiBlack, 4),
        pngBytes(uiTrans, 1),
        pngBytes(uiTrans, 4),
      ]);
      if (b1) uiFolder.file('ui_panel_sheet_3x2_black_1x.png', b1);
      if (b4) uiFolder.file('ui_panel_sheet_3x2_black_4x.png', b4);
      if (t1) uiFolder.file('ui_panel_sheet_3x2_transparent_1x.png', t1);
      if (t4) uiFolder.file('ui_panel_sheet_3x2_transparent_4x.png', t4);
      for (const panel of GAME_UI_PANELS) {
        const pCanvas = panel.drawFn();
        const [p1, p4] = await Promise.all([
          pngBytes(pCanvas, 1),
          pngBytes(pCanvas, 4),
        ]);
        if (p1) uiFolder.file(`0${panel.index}_${panel.id}_48x48_1x.png`, p1);
        if (p4) uiFolder.file(`0${panel.index}_${panel.id}_48x48_4x.png`, p4);
      }
    }
    uiFolder.file('nine_slice_metadata.json', JSON.stringify(buildGameUiMetadata(), null, 2));
    manifest.push({
      category: 'ui',
      format: exportFormat,
      id: 'ui_panel_sheet_3x2',
      name: '9-Slice UI Panel Frames (6 frames, 3x2)',
      animation: 'static_9slice',
      directions: ['FRONT'],
      framesPerAnim: GAME_UI_PANELS.length,
      cellW: UI_SHEET_W,
      cellH: UI_SHEET_H,
    });

    const uiBtnFolder = uiFolder.folder('buttons');
    if (uiBtnFolder) {
      const btnBlack = makeGameUiButtonSheet('black');
      const btnTrans = makeGameUiButtonSheet('transparent');
      if (isSvg) {
        uiBtnFolder.file('ui_button_sheet_4x4_black.svg', svgText(btnBlack, 1));
        uiBtnFolder.file('ui_button_sheet_4x4_transparent.svg', svgText(btnTrans, 1));
        for (const btn of GAME_UI_BUTTONS) {
          const num = String(btn.index).padStart(2, '0');
          uiBtnFolder.file(
            `${num}_${btn.id}_${btn.width}x${btn.height}.svg`,
            svgText(btn.drawFn(), 1)
          );
        }
      } else {
        const [b1, b4, t1, t4] = await Promise.all([
          pngBytes(btnBlack, 1),
          pngBytes(btnBlack, 4),
          pngBytes(btnTrans, 1),
          pngBytes(btnTrans, 4),
        ]);
        if (b1) uiBtnFolder.file('ui_button_sheet_4x4_black_1x.png', b1);
        if (b4) uiBtnFolder.file('ui_button_sheet_4x4_black_4x.png', b4);
        if (t1) uiBtnFolder.file('ui_button_sheet_4x4_transparent_1x.png', t1);
        if (t4) uiBtnFolder.file('ui_button_sheet_4x4_transparent_4x.png', t4);
        for (const btn of GAME_UI_BUTTONS) {
          const bCanvas = btn.drawFn();
          const [p1, p4] = await Promise.all([
            pngBytes(bCanvas, 1),
            pngBytes(bCanvas, 4),
          ]);
          const num = String(btn.index).padStart(2, '0');
          if (p1) uiBtnFolder.file(`${num}_${btn.id}_${btn.width}x${btn.height}_1x.png`, p1);
          if (p4) uiBtnFolder.file(`${num}_${btn.id}_${btn.width}x${btn.height}_4x.png`, p4);
        }
      }
      uiBtnFolder.file(
        'button_nine_slice_metadata.json',
        JSON.stringify(buildGameUiButtonMetadata(), null, 2)
      );
      manifest.push({
        category: 'ui',
        format: exportFormat,
        id: 'ui_button_sheet_4x4',
        name: '9-Slice UI Button Frames (19 frames, 4x4)',
        animation: 'static_9slice',
        directions: ['FRONT'],
        framesPerAnim: GAME_UI_BUTTONS.length,
        cellW: UI_BTN_SHEET_W,
        cellH: UI_BTN_SHEET_H,
      });
    }

    const uiIconFolder = uiFolder.folder('badges_and_icons');
    if (uiIconFolder) {
      const icBlack = makeGameUiIconSheet('black');
      const icTrans = makeGameUiIconSheet('transparent');
      if (isSvg) {
        uiIconFolder.file('ui_badges_icons_sheet_black.svg', svgText(icBlack, 1));
        uiIconFolder.file('ui_badges_icons_sheet_transparent.svg', svgText(icTrans, 1));
        for (const ic of GAME_UI_ICONS) {
          const num = String(ic.index).padStart(2, '0');
          uiIconFolder.file(`${num}_${ic.id}_16x16.svg`, svgText(ic.drawFn(), 1));
        }
      } else {
        const [b1, b4, t1, t4] = await Promise.all([
          pngBytes(icBlack, 1),
          pngBytes(icBlack, 4),
          pngBytes(icTrans, 1),
          pngBytes(icTrans, 4),
        ]);
        if (b1) uiIconFolder.file('ui_badges_icons_sheet_black_1x.png', b1);
        if (b4) uiIconFolder.file('ui_badges_icons_sheet_black_4x.png', b4);
        if (t1) uiIconFolder.file('ui_badges_icons_sheet_transparent_1x.png', t1);
        if (t4) uiIconFolder.file('ui_badges_icons_sheet_transparent_4x.png', t4);
        for (const ic of GAME_UI_ICONS) {
          const c = ic.drawFn();
          const [p1, p4] = await Promise.all([pngBytes(c, 1), pngBytes(c, 4)]);
          const num = String(ic.index).padStart(2, '0');
          if (p1) uiIconFolder.file(`${num}_${ic.id}_16x16_1x.png`, p1);
          if (p4) uiIconFolder.file(`${num}_${ic.id}_16x16_4x.png`, p4);
        }
      }
      uiIconFolder.file(
        'badges_icons_metadata.json',
        JSON.stringify(buildGameUiIconMetadata(), null, 2)
      );
      manifest.push({
        category: 'ui',
        format: exportFormat,
        id: 'ui_badges_icons_sheet',
        name: 'Rank Badges (6) & Status Icons (16) · 16x16',
        animation: 'static_icons',
        directions: ['FRONT'],
        framesPerAnim: GAME_UI_ICONS.length,
        cellW: UI_ICON_SHEET_W,
        cellH: UI_ICON_SHEET_H,
      });
    }

    const uiSynFolder = uiFolder.folder('synergy_emblems');
    if (uiSynFolder) {
      for (const fac of ['humanity', 'machines'] as const) {
        const facFolder = uiSynFolder.folder(fac);
        if (!facFolder) continue;
        for (const tf of ['all', 'inactive', 'lv1', 'lv2'] as const) {
          const sb = makeGameUiSynergySheet('black', tf, fac);
          const st = makeGameUiSynergySheet('transparent', tf, fac);
          const tag = `${fac}_${tf === 'all' ? '5x3_all' : `5x1_${tf}`}`;
          if (isSvg) {
            facFolder.file(`ui_synergy_${tag}_black.svg`, svgText(sb, 1));
            facFolder.file(`ui_synergy_${tag}_transparent.svg`, svgText(st, 1));
          } else {
            const [b1, b4, t1, t4] = await Promise.all([
              pngBytes(sb, 1),
              pngBytes(sb, 4),
              pngBytes(st, 1),
              pngBytes(st, 4),
            ]);
            if (b1) facFolder.file(`ui_synergy_${tag}_black_1x.png`, b1);
            if (b4) facFolder.file(`ui_synergy_${tag}_black_4x.png`, b4);
            if (t1) facFolder.file(`ui_synergy_${tag}_transparent_1x.png`, t1);
            if (t4) facFolder.file(`ui_synergy_${tag}_transparent_4x.png`, t4);
          }
        }
        const facIcons = getSynergyIcons(fac);
        for (const ic of facIcons) {
          const c = ic.drawFn();
          const num = String(ic.index).padStart(2, '0');
          if (isSvg) {
            facFolder.file(`${num}_${ic.id}_24x24.svg`, svgText(c, 1));
          } else {
            const [p1, p4] = await Promise.all([pngBytes(c, 1), pngBytes(c, 4)]);
            if (p1) facFolder.file(`${num}_${ic.id}_24x24_1x.png`, p1);
            if (p4) facFolder.file(`${num}_${ic.id}_24x24_4x.png`, p4);
          }
        }
        facFolder.file(
          `synergy_${fac}_metadata.json`,
          JSON.stringify(buildGameUiSynergyMetadata('all', fac), null, 2)
        );
        manifest.push({
          category: 'ui',
          format: exportFormat,
          id: `ui_synergy_${fac}_sheet`,
          name: `Synergy Emblems · ${fac} (5 archetypes x 3 tiers) · 24x24`,
          animation: 'static_icons',
          directions: ['FRONT'],
          framesPerAnim: facIcons.length,
          cellW: UI_SYN_SHEET_W,
          cellH: UI_SYN_SHEET_H,
        });
      }
    }

    const uiFacFolder = uiFolder.folder('faction_emblems');
    if (uiFacFolder) {
      for (const fac of ['arcane', 'void_eye'] as const) {
        const sub = uiFacFolder.folder(fac);
        if (!sub) continue;
        const tag = fac === 'arcane' ? 'arcane_orb' : 'void_eye';
        const facBlack = makeFactionEmblemSheet('black', fac);
        const facTrans = makeFactionEmblemSheet('transparent', fac);
        const facVariants = getFactionEmblemVariants(fac);
        if (isSvg) {
          sub.file(`ui_faction_${tag}_black.svg`, svgText(facBlack, 1));
          sub.file(`ui_faction_${tag}_transparent.svg`, svgText(facTrans, 1));
          for (const v of facVariants) {
            sub.file(
              `0${v.index}_${tag}_${v.id}_${v.width}x${v.height}.svg`,
              svgText(v.drawFn(), 1)
            );
          }
        } else {
          const [b1, b4, t1, t4] = await Promise.all([
            pngBytes(facBlack, 1),
            pngBytes(facBlack, 4),
            pngBytes(facTrans, 1),
            pngBytes(facTrans, 4),
          ]);
          if (b1) sub.file(`ui_faction_${tag}_black_1x.png`, b1);
          if (b4) sub.file(`ui_faction_${tag}_black_4x.png`, b4);
          if (t1) sub.file(`ui_faction_${tag}_transparent_1x.png`, t1);
          if (t4) sub.file(`ui_faction_${tag}_transparent_4x.png`, t4);
          for (const v of facVariants) {
            const c = v.drawFn();
            const [p1, p4] = await Promise.all([pngBytes(c, 1), pngBytes(c, 4)]);
            if (p1) sub.file(`0${v.index}_${tag}_${v.id}_${v.width}x${v.height}_1x.png`, p1);
            if (p4) sub.file(`0${v.index}_${tag}_${v.id}_${v.width}x${v.height}_4x.png`, p4);
          }
        }
        sub.file(
          `faction_${tag}_metadata.json`,
          JSON.stringify(buildFactionEmblemMetadata(fac), null, 2)
        );
        manifest.push({
          category: 'ui',
          format: exportFormat,
          id: `ui_faction_${tag}`,
          name: `${fac === 'arcane' ? 'Arcane Orb' : 'Void-Eye'} Faction Emblem (32x32, 16x16, 64x64, 24x24)`,
          animation: 'static_icons',
          directions: ['FRONT'],
          framesPerAnim: facVariants.length,
          cellW: UI_FAC_SHEET_W,
          cellH: UI_FAC_SHEET_H,
        });
      }
    }

    const uiBenchFolder = uiFolder.folder('bench_strips');
    if (uiBenchFolder) {
      for (const fac of ['machines', 'humanity'] as const) {
        const facFolder = uiBenchFolder.folder(fac);
        if (!facFolder) continue;
        const bothBlack = makeGameUiBenchSheet('black', 'both', fac);
        const bothTrans = makeGameUiBenchSheet('transparent', 'both', fac);
        const facSlots = [
          ...getBenchSlots(fac, 'active'),
          ...getBenchSlots(fac, 'dim'),
        ];
        if (isSvg) {
          facFolder.file(
            `ui_bench_${fac}_5slot_both_black.svg`,
            svgText(bothBlack, 1)
          );
          facFolder.file(
            `ui_bench_${fac}_5slot_both_transparent.svg`,
            svgText(bothTrans, 1)
          );
          for (const st of ['active', 'dim'] as const) {
            facFolder.file(
              `ui_bench_${fac}_${st}_216x56_black.svg`,
              svgText(makeGameUiBenchStrip(st, 'black', fac), 1)
            );
            facFolder.file(
              `ui_bench_${fac}_${st}_216x56_transparent.svg`,
              svgText(makeGameUiBenchStrip(st, 'transparent', fac), 1)
            );
          }
          for (const slot of facSlots) {
            facFolder.file(
              `0${slot.index}_${slot.key}_40x48.svg`,
              svgText(slot.drawFn(), 1)
            );
          }
        } else {
          const [bb1, bb4, bt1, bt4] = await Promise.all([
            pngBytes(bothBlack, 1),
            pngBytes(bothBlack, 4),
            pngBytes(bothTrans, 1),
            pngBytes(bothTrans, 4),
          ]);
          if (bb1) facFolder.file(`ui_bench_${fac}_5slot_both_black_1x.png`, bb1);
          if (bb4) facFolder.file(`ui_bench_${fac}_5slot_both_black_4x.png`, bb4);
          if (bt1) facFolder.file(`ui_bench_${fac}_5slot_both_transparent_1x.png`, bt1);
          if (bt4) facFolder.file(`ui_bench_${fac}_5slot_both_transparent_4x.png`, bt4);
          for (const st of ['active', 'dim'] as const) {
            const sb = makeGameUiBenchStrip(st, 'black', fac);
            const strans = makeGameUiBenchStrip(st, 'transparent', fac);
            const [b1, b4, t1, t4] = await Promise.all([
              pngBytes(sb, 1),
              pngBytes(sb, 4),
              pngBytes(strans, 1),
              pngBytes(strans, 4),
            ]);
            if (b1) facFolder.file(`ui_bench_${fac}_${st}_216x56_black_1x.png`, b1);
            if (b4) facFolder.file(`ui_bench_${fac}_${st}_216x56_black_4x.png`, b4);
            if (t1) facFolder.file(`ui_bench_${fac}_${st}_216x56_transparent_1x.png`, t1);
            if (t4) facFolder.file(`ui_bench_${fac}_${st}_216x56_transparent_4x.png`, t4);
          }
          for (const slot of facSlots) {
            const c = slot.drawFn();
            const [p1, p4] = await Promise.all([pngBytes(c, 1), pngBytes(c, 4)]);
            if (p1) facFolder.file(`0${slot.index}_${slot.key}_40x48_1x.png`, p1);
            if (p4) facFolder.file(`0${slot.index}_${slot.key}_40x48_4x.png`, p4);
          }
        }
        facFolder.file(
          `bench_${fac}_metadata.json`,
          JSON.stringify(buildGameUiBenchMetadata('both', fac), null, 2)
        );
        manifest.push({
          category: 'ui',
          format: exportFormat,
          id: `ui_bench_${fac}_5slot_strip`,
          name: `5-Slot ${fac === 'machines' ? 'Machine Dock' : 'Camp'} Bench Strip (Active & Dim/Desaturated) · 216x56`,
          animation: 'static_ui',
          directions: ['FRONT'],
          framesPerAnim: 2,
          cellW: UI_BENCH_W,
          cellH: UI_BENCH_H,
        });

        const discardFolder = facFolder.folder('discard_overlay');
        if (discardFolder) {
          const dRowBlack = makeGameUiDiscardSheet('black', 'row', fac);
          const dRowTrans = makeGameUiDiscardSheet('transparent', 'row', fac);
          const dStates = getDiscardStates(fac);
          if (isSvg) {
            discardFolder.file(
              `ui_discard_${fac}_3inrow_black.svg`,
              svgText(dRowBlack, 1)
            );
            discardFolder.file(
              `ui_discard_${fac}_3inrow_transparent.svg`,
              svgText(dRowTrans, 1)
            );
            for (const st of dStates) {
              discardFolder.file(
                `0${st.index}_${st.key}_216x56_black.svg`,
                svgText(makeGameUiDiscardOverlay(fac, st.state, 'black'), 1)
              );
              discardFolder.file(
                `0${st.index}_${st.key}_216x56_transparent.svg`,
                svgText(makeGameUiDiscardOverlay(fac, st.state, 'transparent'), 1)
              );
            }
          } else {
            const [db1, db4, dt1, dt4] = await Promise.all([
              pngBytes(dRowBlack, 1),
              pngBytes(dRowBlack, 4),
              pngBytes(dRowTrans, 1),
              pngBytes(dRowTrans, 4),
            ]);
            if (db1) discardFolder.file(`ui_discard_${fac}_3inrow_black_1x.png`, db1);
            if (db4) discardFolder.file(`ui_discard_${fac}_3inrow_black_4x.png`, db4);
            if (dt1) discardFolder.file(`ui_discard_${fac}_3inrow_transparent_1x.png`, dt1);
            if (dt4) discardFolder.file(`ui_discard_${fac}_3inrow_transparent_4x.png`, dt4);
            for (const st of dStates) {
              const sb = makeGameUiDiscardOverlay(fac, st.state, 'black');
              const strans = makeGameUiDiscardOverlay(fac, st.state, 'transparent');
              const [p1, p4, t1, t4] = await Promise.all([
                pngBytes(sb, 1),
                pngBytes(sb, 4),
                pngBytes(strans, 1),
                pngBytes(strans, 4),
              ]);
              const prefix = `0${st.index}_${st.key}_216x56`;
              if (p1) discardFolder.file(`${prefix}_black_1x.png`, p1);
              if (p4) discardFolder.file(`${prefix}_black_4x.png`, p4);
              if (t1) discardFolder.file(`${prefix}_transparent_1x.png`, t1);
              if (t4) discardFolder.file(`${prefix}_transparent_4x.png`, t4);
            }
          }
          discardFolder.file(
            `discard_${fac}_metadata.json`,
            JSON.stringify(buildGameUiDiscardMetadata('row', fac), null, 2)
          );
          manifest.push({
            category: 'ui',
            format: exportFormat,
            id: `ui_discard_${fac}_3inrow`,
            name: `${fac === 'machines' ? 'Machines' : 'Humanity'} Discard Overlay (Normal, Hover, Refund) · 216x56`,
            animation: 'static_ui',
            directions: ['FRONT'],
            framesPerAnim: 3,
            cellW: UI_DISCARD_SHEET_W,
            cellH: UI_DISCARD_SHEET_H,
          });
        }
      }
    }

    const uiTipFolder = uiFolder.folder('tooltip_pieces');
    if (uiTipFolder) {
      const tb = makeGameUiTooltipSheet('black', 'all');
      const tt = makeGameUiTooltipSheet('transparent', 'all');
      if (isSvg) {
        uiTipFolder.file('ui_tooltip_pieces_black.svg', svgText(tb, 1));
        uiTipFolder.file('ui_tooltip_pieces_transparent.svg', svgText(tt, 1));
        for (const piece of GAME_UI_TOOLTIP_PIECES) {
          const num = String(piece.index).padStart(2, '0');
          uiTipFolder.file(
            `${num}_${piece.id}_${piece.width}x${piece.height}.svg`,
            svgText(piece.drawFn(), 1)
          );
        }
      } else {
        const [b1, b4, t1, t4] = await Promise.all([
          pngBytes(tb, 1),
          pngBytes(tb, 4),
          pngBytes(tt, 1),
          pngBytes(tt, 4),
        ]);
        if (b1) uiTipFolder.file('ui_tooltip_pieces_black_1x.png', b1);
        if (b4) uiTipFolder.file('ui_tooltip_pieces_black_4x.png', b4);
        if (t1) uiTipFolder.file('ui_tooltip_pieces_transparent_1x.png', t1);
        if (t4) uiTipFolder.file('ui_tooltip_pieces_transparent_4x.png', t4);
        for (const piece of GAME_UI_TOOLTIP_PIECES) {
          const c = piece.drawFn();
          const [p1, p4] = await Promise.all([pngBytes(c, 1), pngBytes(c, 4)]);
          const num = String(piece.index).padStart(2, '0');
          if (p1) uiTipFolder.file(`${num}_${piece.id}_${piece.width}x${piece.height}_1x.png`, p1);
          if (p4) uiTipFolder.file(`${num}_${piece.id}_${piece.width}x${piece.height}_4x.png`, p4);
        }
      }
      uiTipFolder.file(
        'tooltip_pieces_metadata.json',
        JSON.stringify(buildGameUiTooltipMetadata('all'), null, 2)
      );
      manifest.push({
        category: 'ui',
        format: exportFormat,
        id: 'ui_tooltip_pieces_sheet',
        name: 'Tooltip Pieces (9 Stat Icons 12x12, 3 Ability Rows 200x36, Divider, Arrow)',
        animation: 'static_ui',
        directions: ['FRONT'],
        framesPerAnim: GAME_UI_TOOLTIP_PIECES.length,
        cellW: UI_TOOLTIP_SHEET_W,
        cellH: UI_TOOLTIP_SHEET_H,
      });
    }

    const uiLogoFolder = uiFolder.folder('title_logo');
    if (uiLogoFolder) {
      const lb = makeGameUiTitleLogo('black');
      const lt = makeGameUiTitleLogo('transparent');
      if (isSvg) {
        uiLogoFolder.file('title_logo_black.svg', svgText(lb, 1));
        uiLogoFolder.file('title_logo_transparent.svg', svgText(lt, 1));
        for (const part of GAME_UI_TITLE_LOGO_PARTS) {
          if (part.id === 'full_logo') continue;
          uiLogoFolder.file(
            `0${part.index}_${part.id}_black.svg`,
            svgText(part.drawFn('black'), 1)
          );
          uiLogoFolder.file(
            `0${part.index}_${part.id}_transparent.svg`,
            svgText(part.drawFn('transparent'), 1)
          );
        }
      } else {
        const [b1, b4, t1, t4] = await Promise.all([
          pngBytes(lb, 1),
          pngBytes(lb, 4),
          pngBytes(lt, 1),
          pngBytes(lt, 4),
        ]);
        if (b1) uiLogoFolder.file('title_logo_black_1x.png', b1);
        if (b4) uiLogoFolder.file('title_logo_black_4x.png', b4);
        if (t1) uiLogoFolder.file('title_logo_transparent_1x.png', t1);
        if (t4) uiLogoFolder.file('title_logo_transparent_4x.png', t4);
        for (const part of GAME_UI_TITLE_LOGO_PARTS) {
          if (part.id === 'full_logo') continue;
          const ct = part.drawFn('transparent');
          const [p1, p4] = await Promise.all([pngBytes(ct, 1), pngBytes(ct, 4)]);
          if (p1) uiLogoFolder.file(`0${part.index}_${part.id}_transparent_1x.png`, p1);
          if (p4) uiLogoFolder.file(`0${part.index}_${part.id}_transparent_4x.png`, p4);
        }
      }
      uiLogoFolder.file(
        'title_logo_metadata.json',
        JSON.stringify(buildGameUiTitleLogoMetadata(), null, 2)
      );
      manifest.push({
        category: 'ui',
        format: exportFormat,
        id: 'ui_title_logo',
        name: 'Game Title Logo (MAGIC & / MACHINES)',
        animation: 'static_ui',
        directions: ['FRONT'],
        framesPerAnim: GAME_UI_TITLE_LOGO_PARTS.length,
        cellW: UI_LOGO_W,
        cellH: UI_LOGO_H,
      });
    }

    const uiSplitFolder = uiFolder.folder('game_logo_icon');
    if (uiSplitFolder) {
      const sb = makeGameUiSplitLogoSheet('black');
      const st = makeGameUiSplitLogoSheet('transparent');
      if (isSvg) {
        uiSplitFolder.file('ui_game_logo_icon_3sizes_black.svg', svgText(sb, 1));
        uiSplitFolder.file('ui_game_logo_icon_3sizes_transparent.svg', svgText(st, 1));
        for (const v of GAME_UI_SPLIT_LOGO_VARIANTS) {
          uiSplitFolder.file(
            `0${v.index}_game_logo_${v.width}x${v.height}.svg`,
            svgText(v.drawFn(), 1)
          );
        }
      } else {
        const [b1, b4, t1, t4] = await Promise.all([
          pngBytes(sb, 1),
          pngBytes(sb, 4),
          pngBytes(st, 1),
          pngBytes(st, 4),
        ]);
        if (b1) uiSplitFolder.file('ui_game_logo_icon_3sizes_black_1x.png', b1);
        if (b4) uiSplitFolder.file('ui_game_logo_icon_3sizes_black_4x.png', b4);
        if (t1) uiSplitFolder.file('ui_game_logo_icon_3sizes_transparent_1x.png', t1);
        if (t4) uiSplitFolder.file('ui_game_logo_icon_3sizes_transparent_4x.png', t4);
        for (const v of GAME_UI_SPLIT_LOGO_VARIANTS) {
          const c = v.drawFn();
          const [p1, p4] = await Promise.all([pngBytes(c, 1), pngBytes(c, 4)]);
          if (p1) uiSplitFolder.file(`0${v.index}_game_logo_${v.width}x${v.height}_1x.png`, p1);
          if (p4) uiSplitFolder.file(`0${v.index}_game_logo_${v.width}x${v.height}_4x.png`, p4);
        }
      }
      uiSplitFolder.file(
        'game_logo_icon_metadata.json',
        JSON.stringify(buildGameUiSplitLogoMetadata(), null, 2)
      );
      manifest.push({
        category: 'ui',
        format: exportFormat,
        id: 'ui_game_logo_icon_3sizes',
        name: 'Split Game Logo Icon (64x64, 32x32, 16x16)',
        animation: 'static_ui',
        directions: ['FRONT'],
        framesPerAnim: GAME_UI_SPLIT_LOGO_VARIANTS.length,
        cellW: UI_SPLIT_SHEET_W,
        cellH: UI_SPLIT_SHEET_H,
      });
    }

    const uiHimFolder = uiFolder.folder('machine_square_logo');
    if (uiHimFolder) {
      const hb = makeGameUiHimLogoSheet('black');
      const ht = makeGameUiHimLogoSheet('transparent');
      if (isSvg) {
        uiHimFolder.file('ui_machine_square_logo_3inrow_black.svg', svgText(hb, 1));
        uiHimFolder.file(
          'ui_machine_square_logo_3inrow_transparent.svg',
          svgText(ht, 1)
        );
        for (const v of GAME_UI_HIM_LOGO_VARIANTS) {
          uiHimFolder.file(
            `0${v.index}_machine_square_${v.id}_${v.width}x${v.height}.svg`,
            svgText(v.drawFn(), 1)
          );
        }
      } else {
        const [b1, b4, t1, t4] = await Promise.all([
          pngBytes(hb, 1),
          pngBytes(hb, 4),
          pngBytes(ht, 1),
          pngBytes(ht, 4),
        ]);
        if (b1) uiHimFolder.file('ui_machine_square_logo_3inrow_black_1x.png', b1);
        if (b4) uiHimFolder.file('ui_machine_square_logo_3inrow_black_4x.png', b4);
        if (t1) uiHimFolder.file('ui_machine_square_logo_3inrow_transparent_1x.png', t1);
        if (t4) uiHimFolder.file('ui_machine_square_logo_3inrow_transparent_4x.png', t4);
        for (const v of GAME_UI_HIM_LOGO_VARIANTS) {
          const c = v.drawFn();
          const [p1, p4] = await Promise.all([pngBytes(c, 1), pngBytes(c, 4)]);
          if (p1) {
            uiHimFolder.file(
              `0${v.index}_machine_square_${v.id}_${v.width}x${v.height}_1x.png`,
              p1
            );
          }
          if (p4) {
            uiHimFolder.file(
              `0${v.index}_machine_square_${v.id}_${v.width}x${v.height}_4x.png`,
              p4
            );
          }
        }
      }
      uiHimFolder.file(
        'machine_square_logo_metadata.json',
        JSON.stringify(buildGameUiHimLogoMetadata(), null, 2)
      );
      manifest.push({
        category: 'ui',
        format: exportFormat,
        id: 'ui_machine_square_logo_3inrow',
        name: 'Square Machine Faction Logo (32x32 Crest, 32x32 Void Square, 16x16 Tiny)',
        animation: 'static_ui',
        directions: ['FRONT'],
        framesPerAnim: GAME_UI_HIM_LOGO_VARIANTS.length,
        cellW: UI_HIM_SHEET_W,
        cellH: UI_HIM_SHEET_H,
      });
    }

    const uiBannersFolder = uiFolder.folder('wide_banners');
    if (uiBannersFolder) {
      const bb = makeGameUiBannersSheet('black');
      const bt = makeGameUiBannersSheet('transparent');
      if (isSvg) {
        uiBannersFolder.file('ui_banners_4x1_black.svg', svgText(bb, 1));
        uiBannersFolder.file('ui_banners_4x1_transparent.svg', svgText(bt, 1));
        for (const b of GAME_UI_BANNERS) {
          uiBannersFolder.file(
            `0${b.index}_banner_${b.id}_${b.width}x${b.height}.svg`,
            svgText(b.drawFn(), 1)
          );
        }
      } else {
        const [b1, b4, t1, t4] = await Promise.all([
          pngBytes(bb, 1),
          pngBytes(bb, 4),
          pngBytes(bt, 1),
          pngBytes(bt, 4),
        ]);
        if (b1) uiBannersFolder.file('ui_banners_4x1_black_1x.png', b1);
        if (b4) uiBannersFolder.file('ui_banners_4x1_black_4x.png', b4);
        if (t1) uiBannersFolder.file('ui_banners_4x1_transparent_1x.png', t1);
        if (t4) uiBannersFolder.file('ui_banners_4x1_transparent_4x.png', t4);
        for (const b of GAME_UI_BANNERS) {
          const c = b.drawFn();
          const [p1, p4] = await Promise.all([pngBytes(c, 1), pngBytes(c, 4)]);
          if (p1) {
            uiBannersFolder.file(`0${b.index}_banner_${b.id}_${b.width}x${b.height}_1x.png`, p1);
          }
          if (p4) {
            uiBannersFolder.file(`0${b.index}_banner_${b.id}_${b.width}x${b.height}_4x.png`, p4);
          }
        }
      }
      uiBannersFolder.file(
        'wide_banners_metadata.json',
        JSON.stringify(buildGameUiBannersMetadata(), null, 2)
      );
      manifest.push({
        category: 'ui',
        format: exportFormat,
        id: 'ui_banners_4x1',
        name: 'Wide Ribbon Banners (Victory, Defeat, Draw, Epoch Complete)',
        animation: 'static_ui',
        directions: ['FRONT'],
        framesPerAnim: GAME_UI_BANNERS.length,
        cellW: UI_BANNER_SHEET_W,
        cellH: UI_BANNER_SHEET_H,
      });
    }

    const uiCursorsFolder = uiFolder.folder('cursors');
    if (uiCursorsFolder) {
      const cb = makeGameUiCursorSheet('black');
      const ct = makeGameUiCursorSheet('transparent');
      if (isSvg) {
        uiCursorsFolder.file('ui_cursors_3x2_black.svg', svgText(cb, 1));
        uiCursorsFolder.file('ui_cursors_3x2_transparent.svg', svgText(ct, 1));
        for (const cur of GAME_UI_CURSORS) {
          uiCursorsFolder.file(
            `0${cur.index}_cursor_${cur.id}_24x24.svg`,
            svgText(cur.drawFn(), 1)
          );
        }
      } else {
        const [b1, b4, t1, t4] = await Promise.all([
          pngBytes(cb, 1),
          pngBytes(cb, 4),
          pngBytes(ct, 1),
          pngBytes(ct, 4),
        ]);
        if (b1) uiCursorsFolder.file('ui_cursors_3x2_black_1x.png', b1);
        if (b4) uiCursorsFolder.file('ui_cursors_3x2_black_4x.png', b4);
        if (t1) uiCursorsFolder.file('ui_cursors_3x2_transparent_1x.png', t1);
        if (t4) uiCursorsFolder.file('ui_cursors_3x2_transparent_4x.png', t4);
        for (const cur of GAME_UI_CURSORS) {
          const c = cur.drawFn();
          const [p1, p4] = await Promise.all([pngBytes(c, 1), pngBytes(c, 4)]);
          if (p1) uiCursorsFolder.file(`0${cur.index}_cursor_${cur.id}_24x24_1x.png`, p1);
          if (p4) uiCursorsFolder.file(`0${cur.index}_cursor_${cur.id}_24x24_4x.png`, p4);
        }
      }
      uiCursorsFolder.file(
        'cursors_metadata.json',
        JSON.stringify(buildGameUiCursorMetadata(), null, 2)
      );
      manifest.push({
        category: 'ui',
        format: exportFormat,
        id: 'ui_cursors_3x2',
        name: 'UI Cursors Sheet (Pointer, Hand, Grab, Carry Marker, Target, Disabled)',
        animation: 'static_ui',
        directions: ['FRONT'],
        framesPerAnim: GAME_UI_CURSORS.length,
        cellW: UI_CURSOR_SHEET_W,
        cellH: UI_CURSOR_SHEET_H,
      });
    }
  }

  const envFolder = zip.folder('environment/tilesets/castle_grounds');
  if (envFolder) {
    const envBlack = makeCastleGroundsSheet('black');
    const envTrans = makeCastleGroundsSheet('transparent');
    if (isSvg) {
      envFolder.file('castle_grounds_tileset_4x4_black.svg', svgText(envBlack, 1));
      envFolder.file(
        'castle_grounds_tileset_4x4_transparent.svg',
        svgText(envTrans, 1)
      );
      for (const tile of ENV_CASTLE_TILES) {
        const num = String(tile.index).padStart(2, '0');
        envFolder.file(`${num}_${tile.id}_48x48.svg`, svgText(tile.drawFn(), 1));
      }
    } else {
      const [b1, b4, t1, t4] = await Promise.all([
        pngBytes(envBlack, 1),
        pngBytes(envBlack, 4),
        pngBytes(envTrans, 1),
        pngBytes(envTrans, 4),
      ]);
      if (b1) envFolder.file('castle_grounds_tileset_4x4_black_1x.png', b1);
      if (b4) envFolder.file('castle_grounds_tileset_4x4_black_4x.png', b4);
      if (t1) envFolder.file('castle_grounds_tileset_4x4_transparent_1x.png', t1);
      if (t4) envFolder.file('castle_grounds_tileset_4x4_transparent_4x.png', t4);
      for (const tile of ENV_CASTLE_TILES) {
        const c = tile.drawFn();
        const [p1, p4] = await Promise.all([pngBytes(c, 1), pngBytes(c, 4)]);
        const num = String(tile.index).padStart(2, '0');
        if (p1) envFolder.file(`${num}_${tile.id}_48x48_1x.png`, p1);
        if (p4) envFolder.file(`${num}_${tile.id}_48x48_4x.png`, p4);
      }
    }
    envFolder.file(
      'castle_grounds_metadata.json',
      JSON.stringify(buildCastleGroundsMetadata(), null, 2)
    );
    manifest.push({
      category: 'environment',
      format: exportFormat,
      id: 'castle_grounds_tileset_4x4',
      name: 'Castle Grounds Hex Tileset (16 tiles, 4x4)',
      animation: 'static_tileset',
      directions: ['POINTY_TOP'],
      framesPerAnim: ENV_CASTLE_TILES.length,
      cellW: ENV_SHEET_W,
      cellH: ENV_SHEET_H,
    });
  }

  const crashFolder = zip.folder('environment/tilesets/robot_crash_site');
  if (crashFolder) {
    const crashBlack = makeCrashSiteSheet('black');
    const crashTrans = makeCrashSiteSheet('transparent');
    if (isSvg) {
      crashFolder.file('robot_crash_site_tileset_4x4_black.svg', svgText(crashBlack, 1));
      crashFolder.file(
        'robot_crash_site_tileset_4x4_transparent.svg',
        svgText(crashTrans, 1)
      );
      for (const tile of ENV_CRASH_SITE_TILES) {
        const num = String(tile.index).padStart(2, '0');
        crashFolder.file(`${num}_${tile.id}_48x48.svg`, svgText(tile.drawFn(), 1));
      }
    } else {
      const [b1, b4, t1, t4] = await Promise.all([
        pngBytes(crashBlack, 1),
        pngBytes(crashBlack, 4),
        pngBytes(crashTrans, 1),
        pngBytes(crashTrans, 4),
      ]);
      if (b1) crashFolder.file('robot_crash_site_tileset_4x4_black_1x.png', b1);
      if (b4) crashFolder.file('robot_crash_site_tileset_4x4_black_4x.png', b4);
      if (t1) crashFolder.file('robot_crash_site_tileset_4x4_transparent_1x.png', t1);
      if (t4) crashFolder.file('robot_crash_site_tileset_4x4_transparent_4x.png', t4);
      for (const tile of ENV_CRASH_SITE_TILES) {
        const c = tile.drawFn();
        const [p1, p4] = await Promise.all([pngBytes(c, 1), pngBytes(c, 4)]);
        const num = String(tile.index).padStart(2, '0');
        if (p1) crashFolder.file(`${num}_${tile.id}_48x48_1x.png`, p1);
        if (p4) crashFolder.file(`${num}_${tile.id}_48x48_4x.png`, p4);
      }
    }
    crashFolder.file(
      'robot_crash_site_metadata.json',
      JSON.stringify(buildCrashSiteMetadata(), null, 2)
    );
    manifest.push({
      category: 'environment',
      format: exportFormat,
      id: 'robot_crash_site_tileset_4x4',
      name: 'Robot Crash Site Hex Tileset (16 tiles, 4x4)',
      animation: 'static_tileset',
      directions: ['POINTY_TOP'],
      framesPerAnim: ENV_CRASH_SITE_TILES.length,
      cellW: ENV_SHEET_W,
      cellH: ENV_SHEET_H,
    });
  }

  const ashenFolder = zip.folder('environment/tilesets/ashen_clearing');
  if (ashenFolder) {
    const ashenBlack = makeAshenClearingSheet('black');
    const ashenTrans = makeAshenClearingSheet('transparent');
    if (isSvg) {
      ashenFolder.file('ashen_clearing_tileset_4x2_black.svg', svgText(ashenBlack, 1));
      ashenFolder.file(
        'ashen_clearing_tileset_4x2_transparent.svg',
        svgText(ashenTrans, 1)
      );
      for (const tile of ENV_ASHEN_CLEARING_TILES) {
        const num = String(tile.index).padStart(2, '0');
        ashenFolder.file(`${num}_${tile.id}_48x48.svg`, svgText(tile.drawFn(), 1));
      }
    } else {
      const [b1, b4, t1, t4] = await Promise.all([
        pngBytes(ashenBlack, 1),
        pngBytes(ashenBlack, 4),
        pngBytes(ashenTrans, 1),
        pngBytes(ashenTrans, 4),
      ]);
      if (b1) ashenFolder.file('ashen_clearing_tileset_4x2_black_1x.png', b1);
      if (b4) ashenFolder.file('ashen_clearing_tileset_4x2_black_4x.png', b4);
      if (t1) ashenFolder.file('ashen_clearing_tileset_4x2_transparent_1x.png', t1);
      if (t4) ashenFolder.file('ashen_clearing_tileset_4x2_transparent_4x.png', t4);
      for (const tile of ENV_ASHEN_CLEARING_TILES) {
        const c = tile.drawFn();
        const [p1, p4] = await Promise.all([pngBytes(c, 1), pngBytes(c, 4)]);
        const num = String(tile.index).padStart(2, '0');
        if (p1) ashenFolder.file(`${num}_${tile.id}_48x48_1x.png`, p1);
        if (p4) ashenFolder.file(`${num}_${tile.id}_48x48_4x.png`, p4);
      }
    }
    ashenFolder.file(
      'ashen_clearing_metadata.json',
      JSON.stringify(buildAshenClearingMetadata(), null, 2)
    );
    manifest.push({
      category: 'environment',
      format: exportFormat,
      id: 'ashen_clearing_tileset_4x2',
      name: 'Ashen Clearing Hex Tileset (8 tiles, 4x2)',
      animation: 'static_tileset',
      directions: ['POINTY_TOP'],
      framesPerAnim: ENV_ASHEN_CLEARING_TILES.length,
      cellW: ASH_SHEET_W,
      cellH: ASH_SHEET_H,
    });
  }

  const overlayFolder = zip.folder('environment/overlays/hex_overlays');
  if (overlayFolder) {
    const overlayBlack = makeHexOverlaysSheet('black');
    const overlayTrans = makeHexOverlaysSheet('transparent');
    if (isSvg) {
      overlayFolder.file('hex_overlays_sheet_4x2_black.svg', svgText(overlayBlack, 1));
      overlayFolder.file(
        'hex_overlays_sheet_4x2_transparent.svg',
        svgText(overlayTrans, 1)
      );
      for (const tile of ENV_HEX_OVERLAY_TILES) {
        const num = String(tile.index).padStart(2, '0');
        overlayFolder.file(`${num}_${tile.id}_48x48.svg`, svgText(tile.drawFn(), 1));
      }
    } else {
      const [b1, b4, t1, t4] = await Promise.all([
        pngBytes(overlayBlack, 1),
        pngBytes(overlayBlack, 4),
        pngBytes(overlayTrans, 1),
        pngBytes(overlayTrans, 4),
      ]);
      if (b1) overlayFolder.file('hex_overlays_sheet_4x2_black_1x.png', b1);
      if (b4) overlayFolder.file('hex_overlays_sheet_4x2_black_4x.png', b4);
      if (t1) overlayFolder.file('hex_overlays_sheet_4x2_transparent_1x.png', t1);
      if (t4) overlayFolder.file('hex_overlays_sheet_4x2_transparent_4x.png', t4);
      for (const tile of ENV_HEX_OVERLAY_TILES) {
        const c = tile.drawFn();
        const [p1, p4] = await Promise.all([pngBytes(c, 1), pngBytes(c, 4)]);
        const num = String(tile.index).padStart(2, '0');
        if (p1) overlayFolder.file(`${num}_${tile.id}_48x48_1x.png`, p1);
        if (p4) overlayFolder.file(`${num}_${tile.id}_48x48_4x.png`, p4);
      }
    }
    overlayFolder.file(
      'hex_overlays_metadata.json',
      JSON.stringify(buildHexOverlaysMetadata(), null, 2)
    );
    manifest.push({
      category: 'environment',
      format: exportFormat,
      id: 'hex_overlays_sheet_4x2',
      name: 'Hex Overlays Sheet (8 overlays, 4x2)',
      animation: 'static_overlays',
      directions: ['POINTY_TOP'],
      framesPerAnim: ENV_HEX_OVERLAY_TILES.length,
      cellW: OVERLAY_SHEET_W,
      cellH: OVERLAY_SHEET_H,
    });
  }

  const keepFolder = zip.folder('environment/pieces/castle_keep_wall');
  if (keepFolder) {
    const keepBlack = makeKeepPiecesSheet('black');
    const keepTrans = makeKeepPiecesSheet('transparent');
    if (isSvg) {
      keepFolder.file('castle_keep_wall_pieces_4x3_black.svg', svgText(keepBlack, 1));
      keepFolder.file(
        'castle_keep_wall_pieces_4x3_transparent.svg',
        svgText(keepTrans, 1)
      );
      for (const piece of ENV_KEEP_PIECES) {
        const num = String(piece.index).padStart(2, '0');
        keepFolder.file(
          `${num}_${piece.id}_${KEEP_PIECE_SIZE}x${KEEP_PIECE_SIZE}.svg`,
          svgText(piece.drawFn(), 1)
        );
      }
    } else {
      const [b1, b4, t1, t4] = await Promise.all([
        pngBytes(keepBlack, 1),
        pngBytes(keepBlack, 4),
        pngBytes(keepTrans, 1),
        pngBytes(keepTrans, 4),
      ]);
      if (b1) keepFolder.file('castle_keep_wall_pieces_4x3_black_1x.png', b1);
      if (b4) keepFolder.file('castle_keep_wall_pieces_4x3_black_4x.png', b4);
      if (t1) keepFolder.file('castle_keep_wall_pieces_4x3_transparent_1x.png', t1);
      if (t4) keepFolder.file('castle_keep_wall_pieces_4x3_transparent_4x.png', t4);
      for (const piece of ENV_KEEP_PIECES) {
        const c = piece.drawFn();
        const [p1, p4] = await Promise.all([pngBytes(c, 1), pngBytes(c, 4)]);
        const num = String(piece.index).padStart(2, '0');
        if (p1)
          keepFolder.file(`${num}_${piece.id}_${KEEP_PIECE_SIZE}x${KEEP_PIECE_SIZE}_1x.png`, p1);
        if (p4)
          keepFolder.file(`${num}_${piece.id}_${KEEP_PIECE_SIZE}x${KEEP_PIECE_SIZE}_4x.png`, p4);
      }
    }
    keepFolder.file(
      'castle_keep_wall_metadata.json',
      JSON.stringify(buildKeepPiecesMetadata(), null, 2)
    );
    manifest.push({
      category: 'environment',
      format: exportFormat,
      id: 'castle_keep_wall_pieces_4x3',
      name: 'Castle Keep Wall & Ground Connectors (12 pieces, 4x3)',
      animation: 'static_pieces',
      directions: ['BOARD_LEFT_EDGE'],
      framesPerAnim: ENV_KEEP_PIECES.length,
      cellW: KEEP_SHEET_W,
      cellH: KEEP_SHEET_H,
    });
  }

  const crashPiecesFolder = zip.folder('environment/pieces/robot_crash_pieces');
  if (crashPiecesFolder) {
    const cpBlack = makeCrashPiecesSheet('black');
    const cpTrans = makeCrashPiecesSheet('transparent');
    if (isSvg) {
      crashPiecesFolder.file('robot_crash_pieces_4x2_black.svg', svgText(cpBlack, 1));
      crashPiecesFolder.file(
        'robot_crash_pieces_4x2_transparent.svg',
        svgText(cpTrans, 1)
      );
      for (const piece of ENV_CRASH_PIECES) {
        const num = String(piece.index).padStart(2, '0');
        crashPiecesFolder.file(
          `${num}_${piece.id}_${CRASH_PIECE_SIZE}x${CRASH_PIECE_SIZE}.svg`,
          svgText(piece.drawFn(), 1)
        );
      }
    } else {
      const [b1, b4, t1, t4] = await Promise.all([
        pngBytes(cpBlack, 1),
        pngBytes(cpBlack, 4),
        pngBytes(cpTrans, 1),
        pngBytes(cpTrans, 4),
      ]);
      if (b1) crashPiecesFolder.file('robot_crash_pieces_4x2_black_1x.png', b1);
      if (b4) crashPiecesFolder.file('robot_crash_pieces_4x2_black_4x.png', b4);
      if (t1) crashPiecesFolder.file('robot_crash_pieces_4x2_transparent_1x.png', t1);
      if (t4) crashPiecesFolder.file('robot_crash_pieces_4x2_transparent_4x.png', t4);
      for (const piece of ENV_CRASH_PIECES) {
        const c = piece.drawFn();
        const [p1, p4] = await Promise.all([pngBytes(c, 1), pngBytes(c, 4)]);
        const num = String(piece.index).padStart(2, '0');
        if (p1)
          crashPiecesFolder.file(
            `${num}_${piece.id}_${CRASH_PIECE_SIZE}x${CRASH_PIECE_SIZE}_1x.png`,
            p1
          );
        if (p4)
          crashPiecesFolder.file(
            `${num}_${piece.id}_${CRASH_PIECE_SIZE}x${CRASH_PIECE_SIZE}_4x.png`,
            p4
          );
      }
    }
    crashPiecesFolder.file(
      'robot_crash_pieces_metadata.json',
      JSON.stringify(buildCrashPiecesMetadata(), null, 2)
    );
    manifest.push({
      category: 'environment',
      format: exportFormat,
      id: 'robot_crash_pieces_4x2',
      name: 'Robot Crash Site Pieces (8 pieces, 4x2)',
      animation: 'static_pieces',
      directions: ['BOARD_RIGHT_EDGE'],
      framesPerAnim: ENV_CRASH_PIECES.length,
      cellW: CRASH_PIECE_SHEET_W,
      cellH: CRASH_PIECE_SHEET_H,
    });
  }

  const portalFolder = zip.folder('environment/objects/half_broken_time_portal');
  if (portalFolder) {
    const ptBlack = makeTimePortalSheet('black');
    const ptTrans = makeTimePortalSheet('transparent');
    if (isSvg) {
      portalFolder.file(
        'half_broken_time_portal_8x1_black.svg',
        svgText(ptBlack, 1)
      );
      portalFolder.file(
        'half_broken_time_portal_8x1_transparent.svg',
        svgText(ptTrans, 1)
      );
      for (const frame of TIME_PORTAL_FRAMES) {
        const num = String(frame.index).padStart(2, '0');
        portalFolder.file(
          `${num}_${frame.id}_${PORTAL_FRAME_SIZE}x${PORTAL_FRAME_SIZE}.svg`,
          svgText(frame.drawFn(), 1)
        );
      }
    } else {
      const [b1, b4, t1, t4] = await Promise.all([
        pngBytes(ptBlack, 1),
        pngBytes(ptBlack, 4),
        pngBytes(ptTrans, 1),
        pngBytes(ptTrans, 4),
      ]);
      if (b1) portalFolder.file('half_broken_time_portal_8x1_black_1x.png', b1);
      if (b4) portalFolder.file('half_broken_time_portal_8x1_black_4x.png', b4);
      if (t1) portalFolder.file('half_broken_time_portal_8x1_transparent_1x.png', t1);
      if (t4) portalFolder.file('half_broken_time_portal_8x1_transparent_4x.png', t4);
      for (const frame of TIME_PORTAL_FRAMES) {
        const c = frame.drawFn();
        const [p1, p4] = await Promise.all([pngBytes(c, 1), pngBytes(c, 4)]);
        const num = String(frame.index).padStart(2, '0');
        if (p1)
          portalFolder.file(
            `${num}_${frame.id}_${PORTAL_FRAME_SIZE}x${PORTAL_FRAME_SIZE}_1x.png`,
            p1
          );
        if (p4)
          portalFolder.file(
            `${num}_${frame.id}_${PORTAL_FRAME_SIZE}x${PORTAL_FRAME_SIZE}_4x.png`,
            p4
          );
      }
    }
    portalFolder.file(
      'half_broken_time_portal_metadata.json',
      JSON.stringify(buildTimePortalMetadata(), null, 2)
    );
    manifest.push({
      category: 'environment',
      format: exportFormat,
      id: 'half_broken_time_portal_8x1',
      name: 'Half-Broken Time Portal (8 frames, dormant loop)',
      animation: 'dormant_loop',
      directions: ['CRASH_SITE_CENTER'],
      framesPerAnim: TIME_PORTAL_FRAMES.length,
      cellW: PORTAL_SHEET_W,
      cellH: PORTAL_SHEET_H,
    });
  }

  const trainingFolder = zip.folder('environment/tilesets/training_tiles');
  if (trainingFolder) {
    const trBlack = makeTrainingTilesSheet('black');
    const trTrans = makeTrainingTilesSheet('transparent');
    if (isSvg) {
      trainingFolder.file('training_tiles_sheet_4x1_black.svg', svgText(trBlack, 1));
      trainingFolder.file('training_tiles_sheet_4x1_transparent.svg', svgText(trTrans, 1));
      for (const tile of ENV_TRAINING_TILES) {
        const num = String(tile.index).padStart(2, '0');
        trainingFolder.file(
          `${num}_${tile.id}_${TRAINING_TILE_SIZE}x${TRAINING_TILE_SIZE}.svg`,
          svgText(tile.drawFn(), 1)
        );
      }
    } else {
      const [b1, b4, t1, t4] = await Promise.all([
        pngBytes(trBlack, 1),
        pngBytes(trBlack, 4),
        pngBytes(trTrans, 1),
        pngBytes(trTrans, 4),
      ]);
      if (b1) trainingFolder.file('training_tiles_sheet_4x1_black_1x.png', b1);
      if (b4) trainingFolder.file('training_tiles_sheet_4x1_black_4x.png', b4);
      if (t1) trainingFolder.file('training_tiles_sheet_4x1_transparent_1x.png', t1);
      if (t4) trainingFolder.file('training_tiles_sheet_4x1_transparent_4x.png', t4);
      for (const tile of ENV_TRAINING_TILES) {
        const c = tile.drawFn();
        const [p1, p4] = await Promise.all([pngBytes(c, 1), pngBytes(c, 4)]);
        const num = String(tile.index).padStart(2, '0');
        if (p1) trainingFolder.file(`${num}_${tile.id}_${TRAINING_TILE_SIZE}x${TRAINING_TILE_SIZE}_1x.png`, p1);
        if (p4) trainingFolder.file(`${num}_${tile.id}_${TRAINING_TILE_SIZE}x${TRAINING_TILE_SIZE}_4x.png`, p4);
      }
    }
    trainingFolder.file(
      'training_tiles_metadata.json',
      JSON.stringify(buildTrainingTilesMetadata(), null, 2)
    );
    manifest.push({
      category: 'environment',
      format: exportFormat,
      id: 'training_tiles_4x1',
      name: 'Training Grounds Hex Tiles (3 Plain Grass + 1 Training Tile, 4x1)',
      animation: 'static_tileset',
      directions: ['POINTY_TOP'],
      framesPerAnim: ENV_TRAINING_TILES.length,
      cellW: TRAINING_SHEET_W,
      cellH: TRAINING_SHEET_H,
    });
  }

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));

  const archive = await zip.generateAsync({ type: 'nodebuffer' });
  await writeFile(destination, archive, { flag: 'wx' });
}
