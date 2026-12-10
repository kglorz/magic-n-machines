/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useEffect, useState } from 'react';
import JSZip from 'jszip';
import { Check, Download, FolderArchive, RotateCcw } from 'lucide-react';
import { approveFullSuiteToStorage, assetManager } from './shared/assets';
import {
  ANIM_STATE_META,
  BATTLER_UNITS,
  getUnitAnimFrameCount,
  make8DirectionSheet,
} from './engine/directionalSprites';
import { DirectionalInspector } from './components/DirectionalInspector';
import { GameUiStudio } from './components/GameUiStudio';
import { EnvironmentStudio } from './components/EnvironmentStudio';
import { ProjectileStudio } from './components/ProjectileStudio';
import { EffectsStudio } from './components/EffectsStudio';
import { SkillsStudio } from './components/SkillsStudio';
import { HexAutobattler } from './components/HexAutobattler';
import {
  PROJECTILES,
  PROJECTILE_ANIM_META,
  makeProjectile8DirectionSheet,
} from './engine/projectileSprites';
import { BOARD_EFFECTS, makeBoardEffectSheet } from './engine/boardEffects';
import { CALLOUT_EFFECTS, makeCalloutEffectSheet } from './engine/calloutEffects';
import { STATUS_EFFECTS, makeStatusEffectSheet } from './engine/statusEffects';
import { PARTICLE_EFFECTS, makeParticleEffectSheet } from './engine/particleEffects';
import {
  GAME_UI_PANELS,
  UI_SHEET_H,
  UI_SHEET_W,
  buildGameUiMetadata,
  makeGameUiPanelSheet,
} from './engine/gameUiSprites';
import {
  GAME_UI_BUTTONS,
  UI_BTN_SHEET_H,
  UI_BTN_SHEET_W,
  buildGameUiButtonMetadata,
  makeGameUiButtonSheet,
} from './engine/gameUiButtons';
import {
  GAME_UI_ICONS,
  UI_ICON_SHEET_H,
  UI_ICON_SHEET_W,
  buildGameUiIconMetadata,
  makeGameUiIconSheet,
} from './engine/gameUiIcons';
import {
  UI_SYN_SHEET_H,
  UI_SYN_SHEET_W,
  buildGameUiSynergyMetadata,
  getSynergyIcons,
  makeGameUiSynergySheet,
} from './engine/gameUiSynergy';
import {
  UI_FAC_SHEET_H,
  UI_FAC_SHEET_W,
  buildFactionEmblemMetadata,
  getFactionEmblemVariants,
  makeFactionEmblemSheet,
} from './engine/gameUiFactions';
import {
  UI_BENCH_H,
  UI_BENCH_W,
  buildGameUiBenchMetadata,
  getBenchSlots,
  makeGameUiBenchSheet,
  makeGameUiBenchStrip,
} from './engine/gameUiBench';
import {
  UI_DISCARD_SHEET_H,
  UI_DISCARD_SHEET_W,
  buildGameUiDiscardMetadata,
  getDiscardStates,
  makeGameUiDiscardOverlay,
  makeGameUiDiscardSheet,
} from './engine/gameUiDiscard';
import {
  GAME_UI_TOOLTIP_PIECES,
  UI_TOOLTIP_SHEET_H,
  UI_TOOLTIP_SHEET_W,
  buildGameUiTooltipMetadata,
  makeGameUiTooltipSheet,
} from './engine/gameUiTooltip';
import {
  GAME_UI_TITLE_LOGO_PARTS,
  UI_LOGO_H,
  UI_LOGO_W,
  buildGameUiTitleLogoMetadata,
  makeGameUiTitleLogo,
} from './engine/gameUiTitleLogo';
import {
  GAME_UI_SPLIT_LOGO_VARIANTS,
  UI_SPLIT_SHEET_H,
  UI_SPLIT_SHEET_W,
  buildGameUiSplitLogoMetadata,
  makeGameUiSplitLogoSheet,
} from './engine/gameUiSplitLogo';
import {
  GAME_UI_HIM_LOGO_VARIANTS,
  UI_HIM_SHEET_H,
  UI_HIM_SHEET_W,
  buildGameUiHimLogoMetadata,
  makeGameUiHimLogoSheet,
} from './engine/gameUiHimLogo';
import {
  GAME_UI_BANNERS,
  UI_BANNER_SHEET_H,
  UI_BANNER_SHEET_W,
  buildGameUiBannersMetadata,
  makeGameUiBannersSheet,
} from './engine/gameUiBanners';
import {
  GAME_UI_CURSORS,
  UI_CURSOR_SHEET_H,
  UI_CURSOR_SHEET_W,
  buildGameUiCursorMetadata,
  makeGameUiCursorSheet,
} from './engine/gameUiCursors';
import {
  ENV_CASTLE_TILES,
  ENV_SHEET_H,
  ENV_SHEET_W,
  buildCastleGroundsMetadata,
  makeCastleGroundsSheet,
} from './engine/environmentTiles';
import {
  ENV_CRASH_SITE_TILES,
  buildCrashSiteMetadata,
  makeCrashSiteSheet,
} from './engine/robotCrashSiteTiles';
import {
  ASH_SHEET_H,
  ASH_SHEET_W,
  ENV_ASHEN_CLEARING_TILES,
  buildAshenClearingMetadata,
  makeAshenClearingSheet,
} from './engine/ashenClearingTiles';
import {
  ENV_HEX_OVERLAY_TILES,
  OVERLAY_SHEET_H,
  OVERLAY_SHEET_W,
  buildHexOverlaysMetadata,
  makeHexOverlaysSheet,
} from './engine/hexOverlayTiles';
import {
  ENV_KEEP_PIECES,
  KEEP_PIECE_SIZE,
  KEEP_SHEET_H,
  KEEP_SHEET_W,
  buildKeepPiecesMetadata,
  makeKeepPiecesSheet,
} from './engine/castleKeepPieces';
import {
  CRASH_PIECE_SHEET_H,
  CRASH_PIECE_SHEET_W,
  CRASH_PIECE_SIZE,
  ENV_CRASH_PIECES,
  buildCrashPiecesMetadata,
  makeCrashPiecesSheet,
} from './engine/robotCrashPieces';
import {
  PORTAL_FRAME_SIZE,
  PORTAL_SHEET_H,
  PORTAL_SHEET_W,
  TIME_PORTAL_FRAMES,
  buildTimePortalMetadata,
  makeTimePortalSheet,
} from './engine/timePortalSprite';
import {
  ENV_TRAINING_TILES,
  TRAINING_SHEET_H,
  TRAINING_SHEET_W,
  TRAINING_TILE_SIZE,
  buildTrainingTilesMetadata,
  makeTrainingTilesSheet,
} from './engine/trainingGroundsTiles';
import { drawTargetDummyShadowCanvas } from './engine/targetDummySprites';
import { ExportFormat, canvasToPngBlob, canvasToSvgBlob } from './engine/svgExport';

type ActiveTab = 'units' | 'skills' | 'effects' | 'projectiles' | 'environment' | 'ui' | 'arena';

export function StudioApp() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('environment');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('svg');
  const [exporting, setExporting] = useState(false);
  const [approving, setApproving] = useState(false);
  const [bundlingAssets, setBundlingAssets] = useState(false);
  const [overrideCount, setOverrideCount] = useState(() => assetManager.getStorageOverrideCount());
  const [libraryMessage, setLibraryMessage] = useState<string | null>(null);

  useEffect(() => {
    void assetManager.init().then(() => {
      setOverrideCount(assetManager.getStorageOverrideCount());
    });
    return assetManager.subscribe(() => {
      setOverrideCount(assetManager.getStorageOverrideCount());
    });
  }, []);

  const handleApproveSuite = async () => {
    if (approving) return;
    setApproving(true);
    setLibraryMessage(null);
    try {
      const saved = await approveFullSuiteToStorage();
      setLibraryMessage(`Approved & synced ${saved} assets to Game Library`);
    } finally {
      setApproving(false);
    }
  };

  const handleExportBundleZip = async () => {
    if (bundlingAssets) return;
    setBundlingAssets(true);
    setLibraryMessage(null);
    try {
      const blob = await assetManager.exportSrcAssetsBundleZip();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'src-assets-bundle.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setLibraryMessage('Exported src/assets/ bundle ZIP');
    } finally {
      setBundlingAssets(false);
    }
  };

  const handleResetOverrides = async () => {
    await assetManager.resetSavedOverrides();
    setLibraryMessage('Cleared Studio overrides; using bundled src/assets/');
  };

  const handleExportZip = async () => {
    if (exporting) return;
    setExporting(true);
    try {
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
              canvasToSvgBlob(sheet, 1)
            );
          } else {
            const blob1x = await canvasToPngBlob(sheet, 1);
            const blob4x = await canvasToPngBlob(sheet, 4);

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
            folderSvg.file(`${unit.id}_shadow_100x100.svg`, canvasToSvgBlob(shadow, 1));
          } else {
            const [s1, s4] = await Promise.all([canvasToPngBlob(shadow, 1), canvasToPngBlob(shadow, 4)]);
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
              canvasToSvgBlob(sheet, 1)
            );
          } else {
            const blob1x = await canvasToPngBlob(sheet, 1);
            const blob4x = await canvasToPngBlob(sheet, 4);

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
            canvasToSvgBlob(sheet, 1)
          );
        } else {
          const blob1x = await canvasToPngBlob(sheet, 1);
          const blob4x = await canvasToPngBlob(sheet, 4);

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
            canvasToSvgBlob(sheet, 1)
          );
        } else {
          const blob1x = await canvasToPngBlob(sheet, 1);
          const blob4x = await canvasToPngBlob(sheet, 4);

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
            canvasToSvgBlob(sheet, 1)
          );
        } else {
          const blob1x = await canvasToPngBlob(sheet, 1);
          const blob4x = await canvasToPngBlob(sheet, 4);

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
            canvasToSvgBlob(sheet, 1)
          );
        } else {
          const blob1x = await canvasToPngBlob(sheet, 1);
          const blob4x = await canvasToPngBlob(sheet, 4);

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
          uiFolder.file('ui_panel_sheet_3x2_black.svg', canvasToSvgBlob(uiBlack, 1));
          uiFolder.file('ui_panel_sheet_3x2_transparent.svg', canvasToSvgBlob(uiTrans, 1));
          for (const panel of GAME_UI_PANELS) {
            uiFolder.file(
              `0${panel.index}_${panel.id}_48x48.svg`,
              canvasToSvgBlob(panel.drawFn(), 1)
            );
          }
        } else {
          const [b1, b4, t1, t4] = await Promise.all([
            canvasToPngBlob(uiBlack, 1),
            canvasToPngBlob(uiBlack, 4),
            canvasToPngBlob(uiTrans, 1),
            canvasToPngBlob(uiTrans, 4),
          ]);
          if (b1) uiFolder.file('ui_panel_sheet_3x2_black_1x.png', b1);
          if (b4) uiFolder.file('ui_panel_sheet_3x2_black_4x.png', b4);
          if (t1) uiFolder.file('ui_panel_sheet_3x2_transparent_1x.png', t1);
          if (t4) uiFolder.file('ui_panel_sheet_3x2_transparent_4x.png', t4);
          for (const panel of GAME_UI_PANELS) {
            const pCanvas = panel.drawFn();
            const [p1, p4] = await Promise.all([
              canvasToPngBlob(pCanvas, 1),
              canvasToPngBlob(pCanvas, 4),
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
            uiBtnFolder.file('ui_button_sheet_4x4_black.svg', canvasToSvgBlob(btnBlack, 1));
            uiBtnFolder.file('ui_button_sheet_4x4_transparent.svg', canvasToSvgBlob(btnTrans, 1));
            for (const btn of GAME_UI_BUTTONS) {
              const num = String(btn.index).padStart(2, '0');
              uiBtnFolder.file(
                `${num}_${btn.id}_${btn.width}x${btn.height}.svg`,
                canvasToSvgBlob(btn.drawFn(), 1)
              );
            }
          } else {
            const [b1, b4, t1, t4] = await Promise.all([
              canvasToPngBlob(btnBlack, 1),
              canvasToPngBlob(btnBlack, 4),
              canvasToPngBlob(btnTrans, 1),
              canvasToPngBlob(btnTrans, 4),
            ]);
            if (b1) uiBtnFolder.file('ui_button_sheet_4x4_black_1x.png', b1);
            if (b4) uiBtnFolder.file('ui_button_sheet_4x4_black_4x.png', b4);
            if (t1) uiBtnFolder.file('ui_button_sheet_4x4_transparent_1x.png', t1);
            if (t4) uiBtnFolder.file('ui_button_sheet_4x4_transparent_4x.png', t4);
            for (const btn of GAME_UI_BUTTONS) {
              const bCanvas = btn.drawFn();
              const [p1, p4] = await Promise.all([
                canvasToPngBlob(bCanvas, 1),
                canvasToPngBlob(bCanvas, 4),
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
            uiIconFolder.file('ui_badges_icons_sheet_black.svg', canvasToSvgBlob(icBlack, 1));
            uiIconFolder.file('ui_badges_icons_sheet_transparent.svg', canvasToSvgBlob(icTrans, 1));
            for (const ic of GAME_UI_ICONS) {
              const num = String(ic.index).padStart(2, '0');
              uiIconFolder.file(`${num}_${ic.id}_16x16.svg`, canvasToSvgBlob(ic.drawFn(), 1));
            }
          } else {
            const [b1, b4, t1, t4] = await Promise.all([
              canvasToPngBlob(icBlack, 1),
              canvasToPngBlob(icBlack, 4),
              canvasToPngBlob(icTrans, 1),
              canvasToPngBlob(icTrans, 4),
            ]);
            if (b1) uiIconFolder.file('ui_badges_icons_sheet_black_1x.png', b1);
            if (b4) uiIconFolder.file('ui_badges_icons_sheet_black_4x.png', b4);
            if (t1) uiIconFolder.file('ui_badges_icons_sheet_transparent_1x.png', t1);
            if (t4) uiIconFolder.file('ui_badges_icons_sheet_transparent_4x.png', t4);
            for (const ic of GAME_UI_ICONS) {
              const c = ic.drawFn();
              const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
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
                facFolder.file(`ui_synergy_${tag}_black.svg`, canvasToSvgBlob(sb, 1));
                facFolder.file(`ui_synergy_${tag}_transparent.svg`, canvasToSvgBlob(st, 1));
              } else {
                const [b1, b4, t1, t4] = await Promise.all([
                  canvasToPngBlob(sb, 1),
                  canvasToPngBlob(sb, 4),
                  canvasToPngBlob(st, 1),
                  canvasToPngBlob(st, 4),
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
                facFolder.file(`${num}_${ic.id}_24x24.svg`, canvasToSvgBlob(c, 1));
              } else {
                const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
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
              sub.file(`ui_faction_${tag}_black.svg`, canvasToSvgBlob(facBlack, 1));
              sub.file(`ui_faction_${tag}_transparent.svg`, canvasToSvgBlob(facTrans, 1));
              for (const v of facVariants) {
                sub.file(
                  `0${v.index}_${tag}_${v.id}_${v.width}x${v.height}.svg`,
                  canvasToSvgBlob(v.drawFn(), 1)
                );
              }
            } else {
              const [b1, b4, t1, t4] = await Promise.all([
                canvasToPngBlob(facBlack, 1),
                canvasToPngBlob(facBlack, 4),
                canvasToPngBlob(facTrans, 1),
                canvasToPngBlob(facTrans, 4),
              ]);
              if (b1) sub.file(`ui_faction_${tag}_black_1x.png`, b1);
              if (b4) sub.file(`ui_faction_${tag}_black_4x.png`, b4);
              if (t1) sub.file(`ui_faction_${tag}_transparent_1x.png`, t1);
              if (t4) sub.file(`ui_faction_${tag}_transparent_4x.png`, t4);
              for (const v of facVariants) {
                const c = v.drawFn();
                const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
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
                canvasToSvgBlob(bothBlack, 1)
              );
              facFolder.file(
                `ui_bench_${fac}_5slot_both_transparent.svg`,
                canvasToSvgBlob(bothTrans, 1)
              );
              for (const st of ['active', 'dim'] as const) {
                facFolder.file(
                  `ui_bench_${fac}_${st}_216x56_black.svg`,
                  canvasToSvgBlob(makeGameUiBenchStrip(st, 'black', fac), 1)
                );
                facFolder.file(
                  `ui_bench_${fac}_${st}_216x56_transparent.svg`,
                  canvasToSvgBlob(makeGameUiBenchStrip(st, 'transparent', fac), 1)
                );
              }
              for (const slot of facSlots) {
                facFolder.file(
                  `0${slot.index}_${slot.key}_40x48.svg`,
                  canvasToSvgBlob(slot.drawFn(), 1)
                );
              }
            } else {
              const [bb1, bb4, bt1, bt4] = await Promise.all([
                canvasToPngBlob(bothBlack, 1),
                canvasToPngBlob(bothBlack, 4),
                canvasToPngBlob(bothTrans, 1),
                canvasToPngBlob(bothTrans, 4),
              ]);
              if (bb1) facFolder.file(`ui_bench_${fac}_5slot_both_black_1x.png`, bb1);
              if (bb4) facFolder.file(`ui_bench_${fac}_5slot_both_black_4x.png`, bb4);
              if (bt1) facFolder.file(`ui_bench_${fac}_5slot_both_transparent_1x.png`, bt1);
              if (bt4) facFolder.file(`ui_bench_${fac}_5slot_both_transparent_4x.png`, bt4);
              for (const st of ['active', 'dim'] as const) {
                const sb = makeGameUiBenchStrip(st, 'black', fac);
                const strans = makeGameUiBenchStrip(st, 'transparent', fac);
                const [b1, b4, t1, t4] = await Promise.all([
                  canvasToPngBlob(sb, 1),
                  canvasToPngBlob(sb, 4),
                  canvasToPngBlob(strans, 1),
                  canvasToPngBlob(strans, 4),
                ]);
                if (b1) facFolder.file(`ui_bench_${fac}_${st}_216x56_black_1x.png`, b1);
                if (b4) facFolder.file(`ui_bench_${fac}_${st}_216x56_black_4x.png`, b4);
                if (t1) facFolder.file(`ui_bench_${fac}_${st}_216x56_transparent_1x.png`, t1);
                if (t4) facFolder.file(`ui_bench_${fac}_${st}_216x56_transparent_4x.png`, t4);
              }
              for (const slot of facSlots) {
                const c = slot.drawFn();
                const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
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
                  canvasToSvgBlob(dRowBlack, 1)
                );
                discardFolder.file(
                  `ui_discard_${fac}_3inrow_transparent.svg`,
                  canvasToSvgBlob(dRowTrans, 1)
                );
                for (const st of dStates) {
                  discardFolder.file(
                    `0${st.index}_${st.key}_216x56_black.svg`,
                    canvasToSvgBlob(makeGameUiDiscardOverlay(fac, st.state, 'black'), 1)
                  );
                  discardFolder.file(
                    `0${st.index}_${st.key}_216x56_transparent.svg`,
                    canvasToSvgBlob(makeGameUiDiscardOverlay(fac, st.state, 'transparent'), 1)
                  );
                }
              } else {
                const [db1, db4, dt1, dt4] = await Promise.all([
                  canvasToPngBlob(dRowBlack, 1),
                  canvasToPngBlob(dRowBlack, 4),
                  canvasToPngBlob(dRowTrans, 1),
                  canvasToPngBlob(dRowTrans, 4),
                ]);
                if (db1) discardFolder.file(`ui_discard_${fac}_3inrow_black_1x.png`, db1);
                if (db4) discardFolder.file(`ui_discard_${fac}_3inrow_black_4x.png`, db4);
                if (dt1) discardFolder.file(`ui_discard_${fac}_3inrow_transparent_1x.png`, dt1);
                if (dt4) discardFolder.file(`ui_discard_${fac}_3inrow_transparent_4x.png`, dt4);
                for (const st of dStates) {
                  const sb = makeGameUiDiscardOverlay(fac, st.state, 'black');
                  const strans = makeGameUiDiscardOverlay(fac, st.state, 'transparent');
                  const [p1, p4, t1, t4] = await Promise.all([
                    canvasToPngBlob(sb, 1),
                    canvasToPngBlob(sb, 4),
                    canvasToPngBlob(strans, 1),
                    canvasToPngBlob(strans, 4),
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
            uiTipFolder.file('ui_tooltip_pieces_black.svg', canvasToSvgBlob(tb, 1));
            uiTipFolder.file('ui_tooltip_pieces_transparent.svg', canvasToSvgBlob(tt, 1));
            for (const piece of GAME_UI_TOOLTIP_PIECES) {
              const num = String(piece.index).padStart(2, '0');
              uiTipFolder.file(
                `${num}_${piece.id}_${piece.width}x${piece.height}.svg`,
                canvasToSvgBlob(piece.drawFn(), 1)
              );
            }
          } else {
            const [b1, b4, t1, t4] = await Promise.all([
              canvasToPngBlob(tb, 1),
              canvasToPngBlob(tb, 4),
              canvasToPngBlob(tt, 1),
              canvasToPngBlob(tt, 4),
            ]);
            if (b1) uiTipFolder.file('ui_tooltip_pieces_black_1x.png', b1);
            if (b4) uiTipFolder.file('ui_tooltip_pieces_black_4x.png', b4);
            if (t1) uiTipFolder.file('ui_tooltip_pieces_transparent_1x.png', t1);
            if (t4) uiTipFolder.file('ui_tooltip_pieces_transparent_4x.png', t4);
            for (const piece of GAME_UI_TOOLTIP_PIECES) {
              const c = piece.drawFn();
              const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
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
            uiLogoFolder.file('title_logo_black.svg', canvasToSvgBlob(lb, 1));
            uiLogoFolder.file('title_logo_transparent.svg', canvasToSvgBlob(lt, 1));
            for (const part of GAME_UI_TITLE_LOGO_PARTS) {
              if (part.id === 'full_logo') continue;
              uiLogoFolder.file(
                `0${part.index}_${part.id}_black.svg`,
                canvasToSvgBlob(part.drawFn('black'), 1)
              );
              uiLogoFolder.file(
                `0${part.index}_${part.id}_transparent.svg`,
                canvasToSvgBlob(part.drawFn('transparent'), 1)
              );
            }
          } else {
            const [b1, b4, t1, t4] = await Promise.all([
              canvasToPngBlob(lb, 1),
              canvasToPngBlob(lb, 4),
              canvasToPngBlob(lt, 1),
              canvasToPngBlob(lt, 4),
            ]);
            if (b1) uiLogoFolder.file('title_logo_black_1x.png', b1);
            if (b4) uiLogoFolder.file('title_logo_black_4x.png', b4);
            if (t1) uiLogoFolder.file('title_logo_transparent_1x.png', t1);
            if (t4) uiLogoFolder.file('title_logo_transparent_4x.png', t4);
            for (const part of GAME_UI_TITLE_LOGO_PARTS) {
              if (part.id === 'full_logo') continue;
              const ct = part.drawFn('transparent');
              const [p1, p4] = await Promise.all([canvasToPngBlob(ct, 1), canvasToPngBlob(ct, 4)]);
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
            uiSplitFolder.file('ui_game_logo_icon_3sizes_black.svg', canvasToSvgBlob(sb, 1));
            uiSplitFolder.file('ui_game_logo_icon_3sizes_transparent.svg', canvasToSvgBlob(st, 1));
            for (const v of GAME_UI_SPLIT_LOGO_VARIANTS) {
              uiSplitFolder.file(
                `0${v.index}_game_logo_${v.width}x${v.height}.svg`,
                canvasToSvgBlob(v.drawFn(), 1)
              );
            }
          } else {
            const [b1, b4, t1, t4] = await Promise.all([
              canvasToPngBlob(sb, 1),
              canvasToPngBlob(sb, 4),
              canvasToPngBlob(st, 1),
              canvasToPngBlob(st, 4),
            ]);
            if (b1) uiSplitFolder.file('ui_game_logo_icon_3sizes_black_1x.png', b1);
            if (b4) uiSplitFolder.file('ui_game_logo_icon_3sizes_black_4x.png', b4);
            if (t1) uiSplitFolder.file('ui_game_logo_icon_3sizes_transparent_1x.png', t1);
            if (t4) uiSplitFolder.file('ui_game_logo_icon_3sizes_transparent_4x.png', t4);
            for (const v of GAME_UI_SPLIT_LOGO_VARIANTS) {
              const c = v.drawFn();
              const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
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
            uiHimFolder.file('ui_machine_square_logo_3inrow_black.svg', canvasToSvgBlob(hb, 1));
            uiHimFolder.file(
              'ui_machine_square_logo_3inrow_transparent.svg',
              canvasToSvgBlob(ht, 1)
            );
            for (const v of GAME_UI_HIM_LOGO_VARIANTS) {
              uiHimFolder.file(
                `0${v.index}_machine_square_${v.id}_${v.width}x${v.height}.svg`,
                canvasToSvgBlob(v.drawFn(), 1)
              );
            }
          } else {
            const [b1, b4, t1, t4] = await Promise.all([
              canvasToPngBlob(hb, 1),
              canvasToPngBlob(hb, 4),
              canvasToPngBlob(ht, 1),
              canvasToPngBlob(ht, 4),
            ]);
            if (b1) uiHimFolder.file('ui_machine_square_logo_3inrow_black_1x.png', b1);
            if (b4) uiHimFolder.file('ui_machine_square_logo_3inrow_black_4x.png', b4);
            if (t1) uiHimFolder.file('ui_machine_square_logo_3inrow_transparent_1x.png', t1);
            if (t4) uiHimFolder.file('ui_machine_square_logo_3inrow_transparent_4x.png', t4);
            for (const v of GAME_UI_HIM_LOGO_VARIANTS) {
              const c = v.drawFn();
              const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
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
            uiBannersFolder.file('ui_banners_4x1_black.svg', canvasToSvgBlob(bb, 1));
            uiBannersFolder.file('ui_banners_4x1_transparent.svg', canvasToSvgBlob(bt, 1));
            for (const b of GAME_UI_BANNERS) {
              uiBannersFolder.file(
                `0${b.index}_banner_${b.id}_${b.width}x${b.height}.svg`,
                canvasToSvgBlob(b.drawFn(), 1)
              );
            }
          } else {
            const [b1, b4, t1, t4] = await Promise.all([
              canvasToPngBlob(bb, 1),
              canvasToPngBlob(bb, 4),
              canvasToPngBlob(bt, 1),
              canvasToPngBlob(bt, 4),
            ]);
            if (b1) uiBannersFolder.file('ui_banners_4x1_black_1x.png', b1);
            if (b4) uiBannersFolder.file('ui_banners_4x1_black_4x.png', b4);
            if (t1) uiBannersFolder.file('ui_banners_4x1_transparent_1x.png', t1);
            if (t4) uiBannersFolder.file('ui_banners_4x1_transparent_4x.png', t4);
            for (const b of GAME_UI_BANNERS) {
              const c = b.drawFn();
              const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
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
            uiCursorsFolder.file('ui_cursors_3x2_black.svg', canvasToSvgBlob(cb, 1));
            uiCursorsFolder.file('ui_cursors_3x2_transparent.svg', canvasToSvgBlob(ct, 1));
            for (const cur of GAME_UI_CURSORS) {
              uiCursorsFolder.file(
                `0${cur.index}_cursor_${cur.id}_24x24.svg`,
                canvasToSvgBlob(cur.drawFn(), 1)
              );
            }
          } else {
            const [b1, b4, t1, t4] = await Promise.all([
              canvasToPngBlob(cb, 1),
              canvasToPngBlob(cb, 4),
              canvasToPngBlob(ct, 1),
              canvasToPngBlob(ct, 4),
            ]);
            if (b1) uiCursorsFolder.file('ui_cursors_3x2_black_1x.png', b1);
            if (b4) uiCursorsFolder.file('ui_cursors_3x2_black_4x.png', b4);
            if (t1) uiCursorsFolder.file('ui_cursors_3x2_transparent_1x.png', t1);
            if (t4) uiCursorsFolder.file('ui_cursors_3x2_transparent_4x.png', t4);
            for (const cur of GAME_UI_CURSORS) {
              const c = cur.drawFn();
              const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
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
          envFolder.file('castle_grounds_tileset_4x4_black.svg', canvasToSvgBlob(envBlack, 1));
          envFolder.file(
            'castle_grounds_tileset_4x4_transparent.svg',
            canvasToSvgBlob(envTrans, 1)
          );
          for (const tile of ENV_CASTLE_TILES) {
            const num = String(tile.index).padStart(2, '0');
            envFolder.file(`${num}_${tile.id}_48x48.svg`, canvasToSvgBlob(tile.drawFn(), 1));
          }
        } else {
          const [b1, b4, t1, t4] = await Promise.all([
            canvasToPngBlob(envBlack, 1),
            canvasToPngBlob(envBlack, 4),
            canvasToPngBlob(envTrans, 1),
            canvasToPngBlob(envTrans, 4),
          ]);
          if (b1) envFolder.file('castle_grounds_tileset_4x4_black_1x.png', b1);
          if (b4) envFolder.file('castle_grounds_tileset_4x4_black_4x.png', b4);
          if (t1) envFolder.file('castle_grounds_tileset_4x4_transparent_1x.png', t1);
          if (t4) envFolder.file('castle_grounds_tileset_4x4_transparent_4x.png', t4);
          for (const tile of ENV_CASTLE_TILES) {
            const c = tile.drawFn();
            const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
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
          crashFolder.file('robot_crash_site_tileset_4x4_black.svg', canvasToSvgBlob(crashBlack, 1));
          crashFolder.file(
            'robot_crash_site_tileset_4x4_transparent.svg',
            canvasToSvgBlob(crashTrans, 1)
          );
          for (const tile of ENV_CRASH_SITE_TILES) {
            const num = String(tile.index).padStart(2, '0');
            crashFolder.file(`${num}_${tile.id}_48x48.svg`, canvasToSvgBlob(tile.drawFn(), 1));
          }
        } else {
          const [b1, b4, t1, t4] = await Promise.all([
            canvasToPngBlob(crashBlack, 1),
            canvasToPngBlob(crashBlack, 4),
            canvasToPngBlob(crashTrans, 1),
            canvasToPngBlob(crashTrans, 4),
          ]);
          if (b1) crashFolder.file('robot_crash_site_tileset_4x4_black_1x.png', b1);
          if (b4) crashFolder.file('robot_crash_site_tileset_4x4_black_4x.png', b4);
          if (t1) crashFolder.file('robot_crash_site_tileset_4x4_transparent_1x.png', t1);
          if (t4) crashFolder.file('robot_crash_site_tileset_4x4_transparent_4x.png', t4);
          for (const tile of ENV_CRASH_SITE_TILES) {
            const c = tile.drawFn();
            const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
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
          ashenFolder.file('ashen_clearing_tileset_4x2_black.svg', canvasToSvgBlob(ashenBlack, 1));
          ashenFolder.file(
            'ashen_clearing_tileset_4x2_transparent.svg',
            canvasToSvgBlob(ashenTrans, 1)
          );
          for (const tile of ENV_ASHEN_CLEARING_TILES) {
            const num = String(tile.index).padStart(2, '0');
            ashenFolder.file(`${num}_${tile.id}_48x48.svg`, canvasToSvgBlob(tile.drawFn(), 1));
          }
        } else {
          const [b1, b4, t1, t4] = await Promise.all([
            canvasToPngBlob(ashenBlack, 1),
            canvasToPngBlob(ashenBlack, 4),
            canvasToPngBlob(ashenTrans, 1),
            canvasToPngBlob(ashenTrans, 4),
          ]);
          if (b1) ashenFolder.file('ashen_clearing_tileset_4x2_black_1x.png', b1);
          if (b4) ashenFolder.file('ashen_clearing_tileset_4x2_black_4x.png', b4);
          if (t1) ashenFolder.file('ashen_clearing_tileset_4x2_transparent_1x.png', t1);
          if (t4) ashenFolder.file('ashen_clearing_tileset_4x2_transparent_4x.png', t4);
          for (const tile of ENV_ASHEN_CLEARING_TILES) {
            const c = tile.drawFn();
            const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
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
          overlayFolder.file('hex_overlays_sheet_4x2_black.svg', canvasToSvgBlob(overlayBlack, 1));
          overlayFolder.file(
            'hex_overlays_sheet_4x2_transparent.svg',
            canvasToSvgBlob(overlayTrans, 1)
          );
          for (const tile of ENV_HEX_OVERLAY_TILES) {
            const num = String(tile.index).padStart(2, '0');
            overlayFolder.file(`${num}_${tile.id}_48x48.svg`, canvasToSvgBlob(tile.drawFn(), 1));
          }
        } else {
          const [b1, b4, t1, t4] = await Promise.all([
            canvasToPngBlob(overlayBlack, 1),
            canvasToPngBlob(overlayBlack, 4),
            canvasToPngBlob(overlayTrans, 1),
            canvasToPngBlob(overlayTrans, 4),
          ]);
          if (b1) overlayFolder.file('hex_overlays_sheet_4x2_black_1x.png', b1);
          if (b4) overlayFolder.file('hex_overlays_sheet_4x2_black_4x.png', b4);
          if (t1) overlayFolder.file('hex_overlays_sheet_4x2_transparent_1x.png', t1);
          if (t4) overlayFolder.file('hex_overlays_sheet_4x2_transparent_4x.png', t4);
          for (const tile of ENV_HEX_OVERLAY_TILES) {
            const c = tile.drawFn();
            const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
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
          keepFolder.file('castle_keep_wall_pieces_4x3_black.svg', canvasToSvgBlob(keepBlack, 1));
          keepFolder.file(
            'castle_keep_wall_pieces_4x3_transparent.svg',
            canvasToSvgBlob(keepTrans, 1)
          );
          for (const piece of ENV_KEEP_PIECES) {
            const num = String(piece.index).padStart(2, '0');
            keepFolder.file(
              `${num}_${piece.id}_${KEEP_PIECE_SIZE}x${KEEP_PIECE_SIZE}.svg`,
              canvasToSvgBlob(piece.drawFn(), 1)
            );
          }
        } else {
          const [b1, b4, t1, t4] = await Promise.all([
            canvasToPngBlob(keepBlack, 1),
            canvasToPngBlob(keepBlack, 4),
            canvasToPngBlob(keepTrans, 1),
            canvasToPngBlob(keepTrans, 4),
          ]);
          if (b1) keepFolder.file('castle_keep_wall_pieces_4x3_black_1x.png', b1);
          if (b4) keepFolder.file('castle_keep_wall_pieces_4x3_black_4x.png', b4);
          if (t1) keepFolder.file('castle_keep_wall_pieces_4x3_transparent_1x.png', t1);
          if (t4) keepFolder.file('castle_keep_wall_pieces_4x3_transparent_4x.png', t4);
          for (const piece of ENV_KEEP_PIECES) {
            const c = piece.drawFn();
            const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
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
          crashPiecesFolder.file('robot_crash_pieces_4x2_black.svg', canvasToSvgBlob(cpBlack, 1));
          crashPiecesFolder.file(
            'robot_crash_pieces_4x2_transparent.svg',
            canvasToSvgBlob(cpTrans, 1)
          );
          for (const piece of ENV_CRASH_PIECES) {
            const num = String(piece.index).padStart(2, '0');
            crashPiecesFolder.file(
              `${num}_${piece.id}_${CRASH_PIECE_SIZE}x${CRASH_PIECE_SIZE}.svg`,
              canvasToSvgBlob(piece.drawFn(), 1)
            );
          }
        } else {
          const [b1, b4, t1, t4] = await Promise.all([
            canvasToPngBlob(cpBlack, 1),
            canvasToPngBlob(cpBlack, 4),
            canvasToPngBlob(cpTrans, 1),
            canvasToPngBlob(cpTrans, 4),
          ]);
          if (b1) crashPiecesFolder.file('robot_crash_pieces_4x2_black_1x.png', b1);
          if (b4) crashPiecesFolder.file('robot_crash_pieces_4x2_black_4x.png', b4);
          if (t1) crashPiecesFolder.file('robot_crash_pieces_4x2_transparent_1x.png', t1);
          if (t4) crashPiecesFolder.file('robot_crash_pieces_4x2_transparent_4x.png', t4);
          for (const piece of ENV_CRASH_PIECES) {
            const c = piece.drawFn();
            const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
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
            canvasToSvgBlob(ptBlack, 1)
          );
          portalFolder.file(
            'half_broken_time_portal_8x1_transparent.svg',
            canvasToSvgBlob(ptTrans, 1)
          );
          for (const frame of TIME_PORTAL_FRAMES) {
            const num = String(frame.index).padStart(2, '0');
            portalFolder.file(
              `${num}_${frame.id}_${PORTAL_FRAME_SIZE}x${PORTAL_FRAME_SIZE}.svg`,
              canvasToSvgBlob(frame.drawFn(), 1)
            );
          }
        } else {
          const [b1, b4, t1, t4] = await Promise.all([
            canvasToPngBlob(ptBlack, 1),
            canvasToPngBlob(ptBlack, 4),
            canvasToPngBlob(ptTrans, 1),
            canvasToPngBlob(ptTrans, 4),
          ]);
          if (b1) portalFolder.file('half_broken_time_portal_8x1_black_1x.png', b1);
          if (b4) portalFolder.file('half_broken_time_portal_8x1_black_4x.png', b4);
          if (t1) portalFolder.file('half_broken_time_portal_8x1_transparent_1x.png', t1);
          if (t4) portalFolder.file('half_broken_time_portal_8x1_transparent_4x.png', t4);
          for (const frame of TIME_PORTAL_FRAMES) {
            const c = frame.drawFn();
            const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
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
          trainingFolder.file('training_tiles_sheet_4x1_black.svg', canvasToSvgBlob(trBlack, 1));
          trainingFolder.file('training_tiles_sheet_4x1_transparent.svg', canvasToSvgBlob(trTrans, 1));
          for (const tile of ENV_TRAINING_TILES) {
            const num = String(tile.index).padStart(2, '0');
            trainingFolder.file(
              `${num}_${tile.id}_${TRAINING_TILE_SIZE}x${TRAINING_TILE_SIZE}.svg`,
              canvasToSvgBlob(tile.drawFn(), 1)
            );
          }
        } else {
          const [b1, b4, t1, t4] = await Promise.all([
            canvasToPngBlob(trBlack, 1),
            canvasToPngBlob(trBlack, 4),
            canvasToPngBlob(trTrans, 1),
            canvasToPngBlob(trTrans, 4),
          ]);
          if (b1) trainingFolder.file('training_tiles_sheet_4x1_black_1x.png', b1);
          if (b4) trainingFolder.file('training_tiles_sheet_4x1_black_4x.png', b4);
          if (t1) trainingFolder.file('training_tiles_sheet_4x1_transparent_1x.png', t1);
          if (t4) trainingFolder.file('training_tiles_sheet_4x1_transparent_4x.png', t4);
          for (const tile of ENV_TRAINING_TILES) {
            const c = tile.drawFn();
            const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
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

      const archiveBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(archiveBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `autobattler-sprite-suite-${exportFormat}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="studio-app min-h-screen flex flex-col bg-[#12161f] text-[#e6ebf5]">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-10 z-40 bg-[#12161f]/95 backdrop-blur-xs border-b border-[#262e40]">
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <a
            href="#top"
              onClick={(e) => {
              e.preventDefault();
              setActiveTab('units');
            }}
            className="text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 flex items-center gap-2"
          >
            <span>AutoBattler Sprite Suite</span>
          </a>

          {/* Zone 2: Single-Line Navigation Links */}
          <nav
            aria-label="Primary Workspace Views"
            className="flex items-center gap-6 overflow-x-auto no-scrollbar"
          >
            {(
              [
                { id: 'units', label: 'Units' },
                { id: 'skills', label: 'Skills' },
                { id: 'effects', label: 'Effects' },
                { id: 'projectiles', label: 'Projectiles' },
                { id: 'environment', label: 'Environment' },
                { id: 'ui', label: 'Game UI' },
                { id: 'arena', label: 'Hex Arena' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'border-amber-400 text-white'
                      : 'border-transparent text-[#94a3b8] hover:text-white'
                  }`}
                >
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="shrink-0 flex items-center gap-2">
            <div
              role="group"
              aria-label="Export Format"
              className="flex items-center bg-[#181d29] border border-[#262e40] rounded-lg p-0.5 text-[11px]"
            >
              <button
                type="button"
                onClick={() => setExportFormat('svg')}
                className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  exportFormat === 'svg'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                SVG
              </button>
              <button
                type="button"
                onClick={() => setExportFormat('png')}
                className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  exportFormat === 'png'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'text-[#94a3b8] hover:text-white'
                }`}
              >
                PNG
              </button>
            </div>
            <button
              onClick={handleExportZip}
              disabled={exporting}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-xs font-semibold text-slate-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {exporting
                  ? `Packing ${exportFormat.toUpperCase()} ZIP...`
                  : `Export All (${exportFormat.toUpperCase()})`}
              </span>
            </button>
          </div>
        </div>

        {/* Shared Asset Pipeline Strip */}
        <div className="border-t border-[#1e2636] bg-[#0e121a]/90">
          <div className="max-w-[1440px] mx-auto px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3 text-[#94a3b8]">
              <span className="font-mono text-[11px] text-[#cbd5e1]">
                Shared Asset Library · Bundled <code className="text-emerald-300">src/assets/</code>
                {overrideCount > 0 ? ` + ${overrideCount} Studio override${overrideCount === 1 ? '' : 's'}` : ''}
              </span>
              {libraryMessage && (
                <span className="font-mono text-[11px] text-emerald-400">{libraryMessage}</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleApproveSuite}
                disabled={approving}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-sky-500/15 border border-sky-400/40 text-sky-300 hover:bg-sky-500/25 disabled:opacity-60 font-medium cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{approving ? 'Approving...' : 'Approve & Sync All to Game'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportBundleZip}
                disabled={bundlingAssets}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#181d29] border border-[#2c354a] text-[#cbd5e1] hover:text-white disabled:opacity-60 font-medium cursor-pointer"
              >
                <FolderArchive className="w-3.5 h-3.5" />
                <span>{bundlingAssets ? 'Packing Bundle...' : 'Export src/assets ZIP'}</span>
              </button>
              {overrideCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetOverrides}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#181d29] border border-rose-500/35 text-rose-300 hover:bg-rose-950/40 font-medium cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Overrides</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1">
        {activeTab === 'units' && <DirectionalInspector />}
        {activeTab === 'skills' && <SkillsStudio />}
        {activeTab === 'effects' && <EffectsStudio />}
        {activeTab === 'projectiles' && <ProjectileStudio />}
        {activeTab === 'environment' && <EnvironmentStudio />}
        {activeTab === 'ui' && <GameUiStudio />}
        {activeTab === 'arena' && <HexAutobattler />}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#262e40] py-5 px-6 text-xs text-[#64748b]">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>AutoBattler Sprite Suite</span>
          <span>8-Directional 10-Animation Engine · SVG &amp; 1× / 4× PNG ZIP Export</span>
        </div>
      </footer>
    </div>
  );
}

export default StudioApp;
