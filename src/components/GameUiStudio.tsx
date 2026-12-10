import React, { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Grid3X3,
  Image as ImageIcon,
  Layers,
  Maximize2,
  MousePointerClick,
} from 'lucide-react';
import {
  GAME_UI_PANELS,
  GAME_UI_SWATCHES,
  GameUiPanelDef,
  UI_PANEL_SIZE,
  UI_SHEET_GAP,
  UI_SHEET_H,
  UI_SHEET_MARGIN,
  UI_SHEET_W,
  UiSheetBgMode,
  buildGameUiMetadata,
  makeGameUiPanelSheet,
  renderStretchedNineSlice,
} from '../engine/gameUiSprites';
import {
  ButtonState,
  ButtonVariant,
  GAME_UI_BUTTONS,
  GAME_UI_BUTTON_SWATCHES,
  GameUiButtonDef,
  UI_BTN_SHEET_H,
  UI_BTN_SHEET_W,
  buildGameUiButtonMetadata,
  makeGameUiButtonSheet,
  renderStretchedButton,
} from '../engine/gameUiButtons';
import {
  GAME_UI_ICONS,
  GAME_UI_ICON_SWATCHES,
  UI_ICON_SHEET_H,
  UI_ICON_SHEET_W,
  buildGameUiIconMetadata,
  makeGameUiIconSheet,
} from '../engine/gameUiIcons';
import {
  SynergyFaction,
  SynergySheetFilter,
  UI_SYN_ROW_SHEET_H,
  UI_SYN_SHEET_H,
  UI_SYN_SHEET_W,
  buildGameUiSynergyMetadata,
  getSynergyIcons,
  getSynergySwatches,
  makeGameUiSynergySheet,
} from '../engine/gameUiSynergy';
import {
  FactionEmblemFaction,
  FactionEmblemVariantId,
  UI_FAC_SHEET_H,
  UI_FAC_SHEET_W,
  buildFactionEmblemMetadata,
  getFactionEmblemSwatches,
  getFactionEmblemVariants,
  makeFactionEmblemSheet,
} from '../engine/gameUiFactions';
import {
  BenchFaction,
  BenchSheetFilter,
  UI_BENCH_H,
  UI_BENCH_SHEET_H,
  UI_BENCH_SHEET_W,
  UI_BENCH_W,
  buildGameUiBenchMetadata,
  getBenchSlots,
  getBenchSwatches,
  makeGameUiBenchSheet,
  makeGameUiBenchStrip,
} from '../engine/gameUiBench';
import { extractPaletteColors } from '../engine/pixel';
import { canvasToPngBlob, canvasToSvgBlob, downloadBlob } from '../engine/svgExport';
import { DirectCanvas, downloadCanvasPng, downloadCanvasSvg } from './SpriteCanvas';
import {
  IconInspectorColumn,
  IconSelectorGrids,
  IconSheetCanvas,
  IconSheetExportButtons,
} from './GameUiIconsPanel';
import {
  SynergyInspectorColumn,
  SynergySelectorGrid,
  SynergySheetCanvas,
  SynergySheetExportButtons,
} from './GameUiSynergyPanel';
import {
  FactionInspectorColumn,
  FactionSelectorRow,
  FactionSheetCanvas,
  FactionSheetExportButtons,
} from './GameUiFactionsPanel';
import {
  BenchInspectorColumn,
  BenchSheetCanvas,
  BenchSheetExportButtons,
  BenchSlotSelectorGrid,
} from './GameUiBenchPanel';
import {
  buildGameUiDiscardMetadata,
  getDiscardStates,
  makeGameUiDiscardOverlay,
  makeGameUiDiscardSheet,
} from '../engine/gameUiDiscard';
import { GameUiDiscardSection } from './GameUiDiscardSection';
import {
  GAME_UI_TOOLTIP_PIECES,
  TOOLTIP_SWATCHES,
  TooltipSheetFilter,
  buildGameUiTooltipMetadata,
  getTooltipSheetDimensions,
  makeGameUiTooltipSheet,
} from '../engine/gameUiTooltip';
import {
  TooltipInspectorColumn,
  TooltipSelectorGrid,
  TooltipSheetCanvas,
  TooltipSheetExportButtons,
} from './GameUiTooltipPanel';
import {
  GAME_UI_TITLE_LOGO_PARTS,
  TITLE_LOGO_SWATCHES,
  TitleLogoPieceId,
  UI_LOGO_H,
  UI_LOGO_W,
  buildGameUiTitleLogoMetadata,
  makeGameUiTitleLogo,
} from '../engine/gameUiTitleLogo';
import {
  TitleLogoExportButtons,
  TitleLogoInspectorColumn,
  TitleLogoSelectorGrid,
  TitleLogoSheetCanvas,
} from './GameUiTitleLogoPanel';
import {
  GAME_UI_SPLIT_LOGO_VARIANTS,
  SPLIT_LOGO_SWATCHES,
  SplitLogoVariantId,
  UI_SPLIT_SHEET_H,
  UI_SPLIT_SHEET_W,
  buildGameUiSplitLogoMetadata,
  makeGameUiSplitLogoSheet,
} from '../engine/gameUiSplitLogo';
import {
  SplitLogoExportButtons,
  SplitLogoInspectorColumn,
  SplitLogoSelectorRow,
  SplitLogoSheetCanvas,
} from './GameUiSplitLogoPanel';
import {
  GAME_UI_HIM_LOGO_VARIANTS,
  HIM_LOGO_SWATCHES,
  HimLogoVariantId,
  UI_HIM_SHEET_H,
  UI_HIM_SHEET_W,
  buildGameUiHimLogoMetadata,
  makeGameUiHimLogoSheet,
} from '../engine/gameUiHimLogo';
import {
  HimLogoExportButtons,
  HimLogoInspectorColumn,
  HimLogoSelectorRow,
  HimLogoSheetCanvas,
} from './GameUiHimLogoPanel';
import {
  BANNER_SWATCHES,
  BannerId,
  GAME_UI_BANNERS,
  UI_BANNER_SHEET_H,
  UI_BANNER_SHEET_W,
  buildGameUiBannersMetadata,
  makeGameUiBannersSheet,
} from '../engine/gameUiBanners';
import {
  BannerExportButtons,
  BannerInspectorColumn,
  BannerSelectorList,
  BannerSheetCanvas,
} from './GameUiBannersPanel';
import {
  CursorId,
  GAME_UI_CURSORS,
  GAME_UI_CURSOR_SWATCHES,
  UI_CURSOR_SHEET_H,
  UI_CURSOR_SHEET_W,
  buildGameUiCursorMetadata,
  makeGameUiCursorSheet,
} from '../engine/gameUiCursors';
import {
  CursorInspectorColumn,
  CursorSelectorGrid,
  CursorSheetCanvas,
  CursorSheetExportButtons,
} from './GameUiCursorsPanel';

type UiSheetTab =
  | 'panels'
  | 'buttons'
  | 'icons'
  | 'synergy'
  | 'factions'
  | 'bench'
  | 'tooltip'
  | 'logo'
  | 'game_icon'
  | 'him_logo'
  | 'banners'
  | 'cursors';

const PANEL_STRETCH_PRESETS = [
  { label: 'Button', w: 128, h: 48 },
  { label: 'Tooltip', w: 136, h: 64 },
  { label: 'List', w: 140, h: 112 },
  { label: 'Card', w: 112, h: 128 },
  { label: 'Modal', w: 192, h: 120 },
] as const;

const BTN_STRETCH_PRESETS = [
  { label: 'Native', w: 64, h: 20 },
  { label: 'Menu', w: 108, h: 22 },
  { label: 'Wide', w: 148, h: 24 },
  { label: 'Tall', w: 120, h: 34 },
] as const;

/* -------------------------------------------------------------------------- */
/*  Panel Sheet Preview & Inspector Canvases                                  */
/* -------------------------------------------------------------------------- */

interface PanelSheetCanvasProps {
  sheet: HTMLCanvasElement;
  scale: number;
  showGuides: boolean;
  selectedId: string;
  onSelectPanel: (panel: GameUiPanelDef) => void;
}

const PanelSheetCanvas: React.FC<PanelSheetCanvasProps> = ({
  sheet,
  scale,
  showGuides,
  selectedId,
  onSelectPanel,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = sheet.width * scale;
  const h = sheet.height * scale;

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, 0, 0, w, h);

    if (showGuides) {
      for (const panel of GAME_UI_PANELS) {
        const ox = (UI_SHEET_MARGIN + panel.col * (UI_PANEL_SIZE + UI_SHEET_GAP)) * scale;
        const oy = (UI_SHEET_MARGIN + panel.row * (UI_PANEL_SIZE + UI_SHEET_GAP)) * scale;
        const pw = panel.width * scale;
        const ph = panel.height * scale;
        const { left, right, top, bottom, topNotchWidth } = panel.slice;

        ctx.save();
        ctx.strokeStyle =
          panel.id === selectedId ? 'rgba(242, 194, 141, 0.95)' : 'rgba(138, 132, 168, 0.45)';
        ctx.lineWidth = panel.id === selectedId ? 2 : 1;
        ctx.strokeRect(ox - 1, oy - 1, pw + 2, ph + 2);

        ctx.strokeStyle = 'rgba(46, 230, 208, 0.72)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);

        const lx = Math.round(ox + left * scale) + 0.5;
        const rx = Math.round(ox + (panel.width - right) * scale) + 0.5;
        const ty = Math.round(oy + top * scale) + 0.5;
        const by = Math.round(oy + (panel.height - bottom) * scale) + 0.5;

        ctx.beginPath();
        ctx.moveTo(lx, oy);
        ctx.lineTo(lx, oy + ph);
        ctx.moveTo(rx, oy);
        ctx.lineTo(rx, oy + ph);
        ctx.moveTo(ox, ty);
        ctx.lineTo(ox + pw, ty);
        ctx.moveTo(ox, by);
        ctx.lineTo(ox + pw, by);
        ctx.stroke();

        if (topNotchWidth) {
          const nStart = Math.floor((panel.width - topNotchWidth) / 2);
          const nx0 = Math.round(ox + nStart * scale) + 0.5;
          const nx1 = Math.round(ox + (nStart + topNotchWidth) * scale) + 0.5;
          ctx.strokeStyle = 'rgba(242, 194, 141, 0.85)';
          ctx.beginPath();
          ctx.moveTo(nx0, oy);
          ctx.lineTo(nx0, ty);
          ctx.moveTo(nx1, oy);
          ctx.lineTo(nx1, ty);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }, [sheet, scale, showGuides, selectedId, w, h]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * sheet.width;
    const py = ((e.clientY - rect.top) / rect.height) * sheet.height;

    for (const panel of GAME_UI_PANELS) {
      const ox = UI_SHEET_MARGIN + panel.col * (UI_PANEL_SIZE + UI_SHEET_GAP);
      const oy = UI_SHEET_MARGIN + panel.row * (UI_PANEL_SIZE + UI_SHEET_GAP);
      if (px >= ox - 4 && px <= ox + panel.width + 4 && py >= oy - 4 && py <= oy + panel.height + 4) {
        onSelectPanel(panel);
        return;
      }
    }
  };

  return (
    <canvas
      ref={canvasRef}
      width={w}
      height={h}
      onClick={handleClick}
      className="pixelated block max-w-full h-auto cursor-pointer"
    />
  );
};

/* -------------------------------------------------------------------------- */
/*  Button Sheet Preview & Interactive Live Button                            */
/* -------------------------------------------------------------------------- */

interface ButtonSheetCanvasProps {
  sheet: HTMLCanvasElement;
  scale: number;
  showGuides: boolean;
  selectedId: string;
  onSelectButton: (btn: GameUiButtonDef) => void;
}

const ButtonSheetCanvas: React.FC<ButtonSheetCanvasProps> = ({
  sheet,
  scale,
  showGuides,
  selectedId,
  onSelectButton,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = sheet.width * scale;
  const h = sheet.height * scale;

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet, 0, 0, w, h);

    if (showGuides) {
      for (const btn of GAME_UI_BUTTONS) {
        const ox = btn.sheetX * scale;
        const oy = btn.sheetY * scale;
        const bw = btn.width * scale;
        const bh = btn.height * scale;
        const { left, right, top, bottom } = btn.slice;

        ctx.save();
        ctx.strokeStyle =
          btn.id === selectedId ? 'rgba(242, 194, 141, 0.95)' : 'rgba(138, 132, 168, 0.45)';
        ctx.lineWidth = btn.id === selectedId ? 2 : 1;
        ctx.strokeRect(ox - 1, oy - 1, bw + 2, bh + 2);

        if (!btn.hasCloseCross) {
          ctx.strokeStyle = 'rgba(46, 230, 208, 0.72)';
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);

          const lx = Math.round(ox + left * scale) + 0.5;
          const rx = Math.round(ox + (btn.width - right) * scale) + 0.5;
          const ty = Math.round(oy + top * scale) + 0.5;
          const by = Math.round(oy + (btn.height - bottom) * scale) + 0.5;

          ctx.beginPath();
          ctx.moveTo(lx, oy);
          ctx.lineTo(lx, oy + bh);
          ctx.moveTo(rx, oy);
          ctx.lineTo(rx, oy + bh);
          ctx.moveTo(ox, ty);
          ctx.lineTo(ox + bw, ty);
          ctx.moveTo(ox, by);
          ctx.lineTo(ox + bw, by);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  }, [sheet, scale, showGuides, selectedId, w, h]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * sheet.width;
    const py = ((e.clientY - rect.top) / rect.height) * sheet.height;

    for (const btn of GAME_UI_BUTTONS) {
      if (
        px >= btn.sheetX - 4 &&
        px <= btn.sheetX + btn.width + 4 &&
        py >= btn.sheetY - 4 &&
        py <= btn.sheetY + btn.height + 4
      ) {
        onSelectButton(btn);
        return;
      }
    }
  };

  return (
    <canvas
      ref={canvasRef}
      width={w}
      height={h}
      onClick={handleClick}
      className="pixelated block max-w-full h-auto cursor-pointer"
    />
  );
};

interface InteractivePixelButtonProps {
  variant: ButtonVariant;
  nativeW: number;
  nativeH: number;
  scale?: number;
  disabled?: boolean;
  ariaLabel: string;
}

const InteractivePixelButton: React.FC<InteractivePixelButtonProps> = ({
  variant,
  nativeW,
  nativeH,
  scale = 2,
  disabled = false,
  ariaLabel,
}) => {
  const [hovered, setHovered] = useState(false);
  const [pressed, setPressed] = useState(false);

  const effectiveState: ButtonState =
    disabled && variant !== 'close'
      ? 'disabled'
      : pressed
        ? 'pressed'
        : hovered
          ? 'hover'
          : 'normal';

  const sprite = useMemo(() => {
    const def =
      GAME_UI_BUTTONS.find((b) => b.variant === variant && b.state === effectiveState) ??
      GAME_UI_BUTTONS.find((b) => b.variant === variant && b.state === 'normal')!;
    if (nativeW === def.width && nativeH === def.height) {
      return def.drawFn();
    }
    return renderStretchedButton(def, nativeW, nativeH);
  }, [variant, effectiveState, nativeW, nativeH]);

  return (
    <button
      type="button"
      aria-label={ariaLabel}
      disabled={disabled && variant !== 'close'}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setPressed(false);
      }}
      onMouseDown={() => setPressed(true)}
      onMouseUp={() => setPressed(false)}
      onBlur={() => {
        setHovered(false);
        setPressed(false);
      }}
      className={`p-0 bg-transparent border-0 select-none focus:outline-none ${
        disabled && variant !== 'close' ? 'cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      <DirectCanvas source={sprite} scale={scale} />
    </button>
  );
};

/* -------------------------------------------------------------------------- */
/*  Shared Zoom Inspector Canvas with Optional 9-Slice Guides                 */
/* -------------------------------------------------------------------------- */

interface ZoomSliceCanvasProps {
  source: HTMLCanvasElement;
  scale: number;
  slice: { left: number; right: number; top: number; bottom: number; topNotchWidth?: number };
  showGuides: boolean;
  hideInnerGuides?: boolean;
}

const ZoomSliceCanvas: React.FC<ZoomSliceCanvasProps> = ({
  source,
  scale,
  slice,
  showGuides,
  hideInnerGuides = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const w = source.width * scale;
  const h = source.height * scale;

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, 0, 0, w, h);

    if (showGuides && !hideInnerGuides) {
      const { left, right, top, bottom, topNotchWidth } = slice;
      ctx.save();
      ctx.strokeStyle = 'rgba(46, 230, 208, 0.85)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);

      const lx = Math.round(left * scale) + 0.5;
      const rx = Math.round((source.width - right) * scale) + 0.5;
      const ty = Math.round(top * scale) + 0.5;
      const by = Math.round((source.height - bottom) * scale) + 0.5;

      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, h);
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx, h);
      ctx.moveTo(0, ty);
      ctx.lineTo(w, ty);
      ctx.moveTo(0, by);
      ctx.lineTo(w, by);
      ctx.stroke();

      if (topNotchWidth) {
        const nStart = Math.floor((source.width - topNotchWidth) / 2);
        const nx0 = Math.round(nStart * scale) + 0.5;
        const nx1 = Math.round((nStart + topNotchWidth) * scale) + 0.5;
        ctx.strokeStyle = 'rgba(242, 194, 141, 0.9)';
        ctx.beginPath();
        ctx.moveTo(nx0, 0);
        ctx.lineTo(nx0, ty);
        ctx.moveTo(nx1, 0);
        ctx.lineTo(nx1, ty);
        ctx.stroke();
      }
      ctx.restore();
    }
  }, [source, scale, slice, showGuides, hideInnerGuides, w, h]);

  return (
    <canvas
      ref={canvasRef}
      width={w}
      height={h}
      className="pixelated block max-w-full h-auto"
    />
  );
};

/* -------------------------------------------------------------------------- */
/*  Main Game UI Studio Component                                             */
/* -------------------------------------------------------------------------- */

export const GameUiStudio: React.FC = () => {
  const [activeSheet, setActiveSheet] = useState<UiSheetTab>('bench');
  const [bgMode, setBgMode] = useState<UiSheetBgMode>('black');
  const [sheetZoom, setSheetZoom] = useState<2 | 3 | 4>(4);
  const [showGuides, setShowGuides] = useState<boolean>(false);
  const [showInspectorGuides, setShowInspectorGuides] = useState<boolean>(true);
  const [showRef, setShowRef] = useState<boolean>(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [packingZip, setPackingZip] = useState<boolean>(false);

  // Panels state
  const [selectedPanelId, setSelectedPanelId] = useState<string>(GAME_UI_PANELS[0].id);
  const [panelStretchW, setPanelStretchW] = useState<number>(140);
  const [panelStretchH, setPanelStretchH] = useState<number>(84);

  // Buttons state
  const [selectedBtnId, setSelectedBtnId] = useState<string>(GAME_UI_BUTTONS[0].id);
  const [btnStretchW, setBtnStretchW] = useState<number>(108);
  const [btnStretchH, setBtnStretchH] = useState<number>(22);
  const [benchDisabled, setBenchDisabled] = useState<boolean>(false);

  // Badges & Icons state
  const [selectedIconId, setSelectedIconId] = useState<string>(GAME_UI_ICONS[0].id);

  // Synergy Emblems state
  const [synergyFaction, setSynergyFaction] = useState<SynergyFaction>('humanity');
  const [synergyFilter, setSynergyFilter] = useState<SynergySheetFilter>('all');
  const [selectedSynergyId, setSelectedSynergyId] = useState<string>(
    getSynergyIcons('humanity').find((i) => i.tier === 'lv1')?.id ??
      getSynergyIcons('humanity')[0].id
  );

  // Faction Emblem state
  const [factionCrest, setFactionCrest] = useState<FactionEmblemFaction>('arcane');
  const [selectedFactionId, setSelectedFactionId] = useState<FactionEmblemVariantId>('badge_32');

  // Bench Strip state
  const [benchFaction, setBenchFaction] = useState<BenchFaction>('machines');
  const [benchFilter, setBenchFilter] = useState<BenchSheetFilter>('both');
  const [selectedBenchSlotKey, setSelectedBenchSlotKey] = useState<string>(
    getBenchSlots('machines', 'active')[0].key
  );

  // Tooltip Pieces state
  const [tooltipFilter, setTooltipFilter] = useState<TooltipSheetFilter>('all');
  const [selectedTooltipId, setSelectedTooltipId] = useState<string>(
    GAME_UI_TOOLTIP_PIECES[0].id
  );

  // Title Logo state
  const [selectedLogoPartId, setSelectedLogoPartId] = useState<TitleLogoPieceId>('full_logo');

  // Split Game Logo Icon state
  const [selectedSplitLogoId, setSelectedSplitLogoId] = useState<SplitLogoVariantId>('icon_64');

  // Alternative H.I.M. Logo state
  const [selectedHimLogoId, setSelectedHimLogoId] = useState<HimLogoVariantId>('badge_32');

  // Wide Banner Frames state
  const [selectedBannerId, setSelectedBannerId] = useState<BannerId>('victory');

  // UI Cursors state
  const [selectedCursorId, setSelectedCursorId] = useState<CursorId>('pointer');

  const selectedPanel = useMemo(
    () => GAME_UI_PANELS.find((p) => p.id === selectedPanelId) ?? GAME_UI_PANELS[0],
    [selectedPanelId]
  );

  const selectedBtn = useMemo(
    () => GAME_UI_BUTTONS.find((b) => b.id === selectedBtnId) ?? GAME_UI_BUTTONS[0],
    [selectedBtnId]
  );

  const selectedIcon = useMemo(
    () => GAME_UI_ICONS.find((i) => i.id === selectedIconId) ?? GAME_UI_ICONS[0],
    [selectedIconId]
  );

  const factionSynergyIcons = useMemo(
    () => getSynergyIcons(synergyFaction),
    [synergyFaction]
  );

  const selectedSynergy = useMemo(
    () =>
      factionSynergyIcons.find((i) => i.id === selectedSynergyId) ?? factionSynergyIcons[0],
    [factionSynergyIcons, selectedSynergyId]
  );

  const activeFactionVariants = useMemo(
    () => getFactionEmblemVariants(factionCrest),
    [factionCrest]
  );

  const selectedFactionVariant = useMemo(
    () =>
      activeFactionVariants.find((v) => v.id === selectedFactionId) ??
      activeFactionVariants[0],
    [activeFactionVariants, selectedFactionId]
  );

  const activeBenchSlots = useMemo(
    () => [...getBenchSlots(benchFaction, 'active'), ...getBenchSlots(benchFaction, 'dim')],
    [benchFaction]
  );

  const selectedBenchSlot = useMemo(
    () =>
      activeBenchSlots.find((s) => s.key === selectedBenchSlotKey) ?? activeBenchSlots[0],
    [activeBenchSlots, selectedBenchSlotKey]
  );

  const selectedTooltip = useMemo(
    () =>
      GAME_UI_TOOLTIP_PIECES.find((p) => p.id === selectedTooltipId) ??
      GAME_UI_TOOLTIP_PIECES[0],
    [selectedTooltipId]
  );

  const selectedLogoPart = useMemo(
    () =>
      GAME_UI_TITLE_LOGO_PARTS.find((p) => p.id === selectedLogoPartId) ??
      GAME_UI_TITLE_LOGO_PARTS[0],
    [selectedLogoPartId]
  );

  const selectedSplitLogo = useMemo(
    () =>
      GAME_UI_SPLIT_LOGO_VARIANTS.find((v) => v.id === selectedSplitLogoId) ??
      GAME_UI_SPLIT_LOGO_VARIANTS[0],
    [selectedSplitLogoId]
  );

  const selectedHimLogo = useMemo(
    () =>
      GAME_UI_HIM_LOGO_VARIANTS.find((v) => v.id === selectedHimLogoId) ??
      GAME_UI_HIM_LOGO_VARIANTS[0],
    [selectedHimLogoId]
  );

  const selectedBanner = useMemo(
    () => GAME_UI_BANNERS.find((b) => b.id === selectedBannerId) ?? GAME_UI_BANNERS[0],
    [selectedBannerId]
  );

  const selectedCursor = useMemo(
    () => GAME_UI_CURSORS.find((c) => c.id === selectedCursorId) ?? GAME_UI_CURSORS[0],
    [selectedCursorId]
  );

  // Sheets
  const panelSheetCanvas = useMemo(() => makeGameUiPanelSheet(bgMode), [bgMode]);
  const panelTransSheet = useMemo(() => makeGameUiPanelSheet('transparent'), []);
  const buttonSheetCanvas = useMemo(() => makeGameUiButtonSheet(bgMode), [bgMode]);
  const buttonTransSheet = useMemo(() => makeGameUiButtonSheet('transparent'), []);
  const iconSheetCanvas = useMemo(() => makeGameUiIconSheet(bgMode), [bgMode]);
  const iconTransSheet = useMemo(() => makeGameUiIconSheet('transparent'), []);
  const synergySheetCanvas = useMemo(
    () => makeGameUiSynergySheet(bgMode, synergyFilter, synergyFaction),
    [bgMode, synergyFilter, synergyFaction]
  );
  const synergyTransSheet = useMemo(
    () => makeGameUiSynergySheet('transparent', synergyFilter, synergyFaction),
    [synergyFilter, synergyFaction]
  );
  const factionSheetCanvas = useMemo(
    () => makeFactionEmblemSheet(bgMode, factionCrest),
    [bgMode, factionCrest]
  );
  const factionTransSheet = useMemo(
    () => makeFactionEmblemSheet('transparent', factionCrest),
    [factionCrest]
  );
  const benchSheetCanvas = useMemo(
    () => makeGameUiBenchSheet(bgMode, benchFilter, benchFaction),
    [bgMode, benchFilter, benchFaction]
  );
  const benchTransSheet = useMemo(
    () => makeGameUiBenchSheet('transparent', benchFilter, benchFaction),
    [benchFilter, benchFaction]
  );
  const tooltipSheetCanvas = useMemo(
    () => makeGameUiTooltipSheet(bgMode, tooltipFilter),
    [bgMode, tooltipFilter]
  );
  const tooltipTransSheet = useMemo(
    () => makeGameUiTooltipSheet('transparent', tooltipFilter),
    [tooltipFilter]
  );
  const logoSheetCanvas = useMemo(() => makeGameUiTitleLogo(bgMode), [bgMode]);
  const logoTransSheet = useMemo(() => makeGameUiTitleLogo('transparent'), []);
  const splitLogoSheetCanvas = useMemo(() => makeGameUiSplitLogoSheet(bgMode), [bgMode]);
  const splitLogoTransSheet = useMemo(() => makeGameUiSplitLogoSheet('transparent'), []);
  const himLogoSheetCanvas = useMemo(() => makeGameUiHimLogoSheet(bgMode), [bgMode]);
  const himLogoTransSheet = useMemo(() => makeGameUiHimLogoSheet('transparent'), []);
  const bannerSheetCanvas = useMemo(() => makeGameUiBannersSheet(bgMode), [bgMode]);
  const bannerTransSheet = useMemo(() => makeGameUiBannersSheet('transparent'), []);
  const cursorSheetCanvas = useMemo(() => makeGameUiCursorSheet(bgMode), [bgMode]);
  const cursorTransSheet = useMemo(() => makeGameUiCursorSheet('transparent'), []);

  const currentSheetCanvas =
    activeSheet === 'cursors'
      ? cursorSheetCanvas
      : activeSheet === 'banners'
        ? bannerSheetCanvas
        : activeSheet === 'him_logo'
          ? himLogoSheetCanvas
          : activeSheet === 'game_icon'
            ? splitLogoSheetCanvas
            : activeSheet === 'logo'
              ? logoSheetCanvas
              : activeSheet === 'tooltip'
                ? tooltipSheetCanvas
                : activeSheet === 'bench'
                  ? benchSheetCanvas
                  : activeSheet === 'factions'
                    ? factionSheetCanvas
                    : activeSheet === 'synergy'
                      ? synergySheetCanvas
                      : activeSheet === 'icons'
                        ? iconSheetCanvas
                        : activeSheet === 'buttons'
                          ? buttonSheetCanvas
                          : panelSheetCanvas;
  const currentTransSheet =
    activeSheet === 'cursors'
      ? cursorTransSheet
      : activeSheet === 'banners'
        ? bannerTransSheet
        : activeSheet === 'him_logo'
          ? himLogoTransSheet
          : activeSheet === 'game_icon'
            ? splitLogoTransSheet
            : activeSheet === 'logo'
              ? logoTransSheet
              : activeSheet === 'tooltip'
                ? tooltipTransSheet
                : activeSheet === 'bench'
                  ? benchTransSheet
                  : activeSheet === 'factions'
                    ? factionTransSheet
                    : activeSheet === 'synergy'
                      ? synergyTransSheet
                      : activeSheet === 'icons'
                        ? iconTransSheet
                        : activeSheet === 'buttons'
                          ? buttonTransSheet
                          : panelTransSheet;
  const currentSwatches =
    activeSheet === 'cursors'
      ? GAME_UI_CURSOR_SWATCHES
      : activeSheet === 'banners'
        ? BANNER_SWATCHES
        : activeSheet === 'him_logo'
          ? HIM_LOGO_SWATCHES
          : activeSheet === 'game_icon'
            ? SPLIT_LOGO_SWATCHES
            : activeSheet === 'logo'
              ? TITLE_LOGO_SWATCHES
              : activeSheet === 'tooltip'
                ? TOOLTIP_SWATCHES
                : activeSheet === 'bench'
                  ? getBenchSwatches(benchFaction)
                  : activeSheet === 'factions'
                    ? getFactionEmblemSwatches(factionCrest)
                    : activeSheet === 'synergy'
                      ? getSynergySwatches(synergyFaction)
                      : activeSheet === 'icons'
                        ? GAME_UI_ICON_SWATCHES
                        : activeSheet === 'buttons'
                          ? GAME_UI_BUTTON_SWATCHES
                          : GAME_UI_SWATCHES;

  const extractedColors = useMemo(
    () => extractPaletteColors(currentSheetCanvas),
    [currentSheetCanvas]
  );
  const assetColorCount = useMemo(
    () => extractPaletteColors(currentTransSheet).length,
    [currentTransSheet]
  );

  const stretchedPanelCanvas = useMemo(
    () => renderStretchedNineSlice(selectedPanel, panelStretchW, panelStretchH),
    [selectedPanel, panelStretchW, panelStretchH]
  );

  const isSelectedSquare = selectedBtn.width === selectedBtn.height;
  const stretchedBtnCanvas = useMemo(() => {
    const w = isSelectedSquare ? Math.max(20, Math.min(64, btnStretchW)) : btnStretchW;
    const h = isSelectedSquare ? w : btnStretchH;
    return renderStretchedButton(selectedBtn, w, h);
  }, [selectedBtn, isSelectedSquare, btnStretchW, btnStretchH]);

  const handleCopyHex = (hexVal: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(hexVal).catch(() => {});
    }
    setCopiedHex(hexVal);
    window.setTimeout(() => {
      setCopiedHex((prev) => (prev === hexVal ? null : prev));
    }, 1400);
  };

  const handleDownloadUiZip = async () => {
    if (packingZip) return;
    setPackingZip(true);
    try {
      const zip = new JSZip();

      // 1. Panel frames sheet + individuals
      const pFolder = zip.folder('panels');
      if (pFolder) {
        const pb = makeGameUiPanelSheet('black');
        const pt = makeGameUiPanelSheet('transparent');
        const [b1, b4, b8, t1, t4] = await Promise.all([
          canvasToPngBlob(pb, 1),
          canvasToPngBlob(pb, 4),
          canvasToPngBlob(pb, 8),
          canvasToPngBlob(pt, 1),
          canvasToPngBlob(pt, 4),
        ]);
        if (b1) pFolder.file('ui_panel_sheet_3x2_black_1x.png', b1);
        if (b4) pFolder.file('ui_panel_sheet_3x2_black_4x.png', b4);
        if (b8) pFolder.file('ui_panel_sheet_3x2_black_8x.png', b8);
        if (t1) pFolder.file('ui_panel_sheet_3x2_transparent_1x.png', t1);
        if (t4) pFolder.file('ui_panel_sheet_3x2_transparent_4x.png', t4);
        pFolder.file('ui_panel_sheet_3x2_black.svg', canvasToSvgBlob(pb, 1));
        pFolder.file('ui_panel_sheet_3x2_transparent.svg', canvasToSvgBlob(pt, 1));

        const f1 = pFolder.folder('individual_1x');
        const f4 = pFolder.folder('individual_4x');
        const fSvg = pFolder.folder('individual_svg');
        for (const panel of GAME_UI_PANELS) {
          const c = panel.drawFn();
          const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
          const prefix = `0${panel.index}_${panel.id}`;
          if (p1 && f1) f1.file(`${prefix}_48x48_1x.png`, p1);
          if (p4 && f4) f4.file(`${prefix}_48x48_4x.png`, p4);
          if (fSvg) fSvg.file(`${prefix}_48x48.svg`, canvasToSvgBlob(c, 1));
        }
        pFolder.file('nine_slice_metadata.json', JSON.stringify(buildGameUiMetadata(), null, 2));
      }

      // 2. Button frames sheet + individuals
      const bFolder = zip.folder('buttons');
      if (bFolder) {
        const bb = makeGameUiButtonSheet('black');
        const bt = makeGameUiButtonSheet('transparent');
        const [b1, b4, b8, t1, t4] = await Promise.all([
          canvasToPngBlob(bb, 1),
          canvasToPngBlob(bb, 4),
          canvasToPngBlob(bb, 8),
          canvasToPngBlob(bt, 1),
          canvasToPngBlob(bt, 4),
        ]);
        if (b1) bFolder.file('ui_button_sheet_4x4_black_1x.png', b1);
        if (b4) bFolder.file('ui_button_sheet_4x4_black_4x.png', b4);
        if (b8) bFolder.file('ui_button_sheet_4x4_black_8x.png', b8);
        if (t1) bFolder.file('ui_button_sheet_4x4_transparent_1x.png', t1);
        if (t4) bFolder.file('ui_button_sheet_4x4_transparent_4x.png', t4);
        bFolder.file('ui_button_sheet_4x4_black.svg', canvasToSvgBlob(bb, 1));
        bFolder.file('ui_button_sheet_4x4_transparent.svg', canvasToSvgBlob(bt, 1));

        const f1 = bFolder.folder('individual_1x');
        const f4 = bFolder.folder('individual_4x');
        const fSvg = bFolder.folder('individual_svg');
        for (const btn of GAME_UI_BUTTONS) {
          const c = btn.drawFn();
          const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
          const num = String(btn.index).padStart(2, '0');
          const prefix = `${num}_${btn.id}_${btn.width}x${btn.height}`;
          if (p1 && f1) f1.file(`${prefix}_1x.png`, p1);
          if (p4 && f4) f4.file(`${prefix}_4x.png`, p4);
          if (fSvg) fSvg.file(`${prefix}.svg`, canvasToSvgBlob(c, 1));
        }
        bFolder.file(
          'button_nine_slice_metadata.json',
          JSON.stringify(buildGameUiButtonMetadata(), null, 2)
        );
      }

      // 3. Rank badges & status icons sheet + individuals
      const iFolder = zip.folder('badges_and_icons');
      if (iFolder) {
        const ib = makeGameUiIconSheet('black');
        const it = makeGameUiIconSheet('transparent');
        const [b1, b4, b8, t1, t4] = await Promise.all([
          canvasToPngBlob(ib, 1),
          canvasToPngBlob(ib, 4),
          canvasToPngBlob(ib, 8),
          canvasToPngBlob(it, 1),
          canvasToPngBlob(it, 4),
        ]);
        if (b1) iFolder.file('ui_badges_icons_sheet_black_1x.png', b1);
        if (b4) iFolder.file('ui_badges_icons_sheet_black_4x.png', b4);
        if (b8) iFolder.file('ui_badges_icons_sheet_black_8x.png', b8);
        if (t1) iFolder.file('ui_badges_icons_sheet_transparent_1x.png', t1);
        if (t4) iFolder.file('ui_badges_icons_sheet_transparent_4x.png', t4);
        iFolder.file('ui_badges_icons_sheet_black.svg', canvasToSvgBlob(ib, 1));
        iFolder.file('ui_badges_icons_sheet_transparent.svg', canvasToSvgBlob(it, 1));

        const f1 = iFolder.folder('individual_1x');
        const f4 = iFolder.folder('individual_4x');
        const fSvg = iFolder.folder('individual_svg');
        for (const ic of GAME_UI_ICONS) {
          const c = ic.drawFn();
          const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
          const num = String(ic.index).padStart(2, '0');
          const prefix = `${num}_${ic.id}_16x16`;
          if (p1 && f1) f1.file(`${prefix}_1x.png`, p1);
          if (p4 && f4) f4.file(`${prefix}_4x.png`, p4);
          if (fSvg) fSvg.file(`${prefix}.svg`, canvasToSvgBlob(c, 1));
        }
        iFolder.file(
          'badges_icons_metadata.json',
          JSON.stringify(buildGameUiIconMetadata(), null, 2)
        );
      }

      // 4. Synergy emblem sheets (Humanity & Machines, 5x3 all + 5x1 per tier) + individuals
      const sFolder = zip.folder('synergy_emblems');
      if (sFolder) {
        for (const fac of ['humanity', 'machines'] as const) {
          const facFolder = sFolder.folder(fac);
          if (!facFolder) continue;
          for (const tf of ['all', 'inactive', 'lv1', 'lv2'] as const) {
            const sb = makeGameUiSynergySheet('black', tf, fac);
            const st = makeGameUiSynergySheet('transparent', tf, fac);
            const tag = `${fac}_${tf === 'all' ? '5x3_all' : `5x1_${tf}`}`;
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
            facFolder.file(`ui_synergy_${tag}_black.svg`, canvasToSvgBlob(sb, 1));
            facFolder.file(`ui_synergy_${tag}_transparent.svg`, canvasToSvgBlob(st, 1));
          }
          const f1 = facFolder.folder('individual_1x');
          const f4 = facFolder.folder('individual_4x');
          const fSvg = facFolder.folder('individual_svg');
          for (const ic of getSynergyIcons(fac)) {
            const c = ic.drawFn();
            const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
            const num = String(ic.index).padStart(2, '0');
            const prefix = `${num}_${ic.id}_24x24`;
            if (p1 && f1) f1.file(`${prefix}_1x.png`, p1);
            if (p4 && f4) f4.file(`${prefix}_4x.png`, p4);
            if (fSvg) fSvg.file(`${prefix}.svg`, canvasToSvgBlob(c, 1));
          }
          facFolder.file(
            `synergy_${fac}_metadata.json`,
            JSON.stringify(buildGameUiSynergyMetadata('all', fac), null, 2)
          );
        }
      }

      // 5. Faction Emblems (Arcane Orb & Void-Eye, 4 sizes in one row each) + individuals
      const fFolder = zip.folder('faction_emblems');
      if (fFolder) {
        for (const fac of ['arcane', 'void_eye'] as const) {
          const sub = fFolder.folder(fac);
          if (!sub) continue;
          const tag = fac === 'arcane' ? 'arcane_orb' : 'void_eye';
          const fb = makeFactionEmblemSheet('black', fac);
          const ft = makeFactionEmblemSheet('transparent', fac);
          const [b1, b4, b8, t1, t4] = await Promise.all([
            canvasToPngBlob(fb, 1),
            canvasToPngBlob(fb, 4),
            canvasToPngBlob(fb, 8),
            canvasToPngBlob(ft, 1),
            canvasToPngBlob(ft, 4),
          ]);
          if (b1) sub.file(`ui_faction_${tag}_black_1x.png`, b1);
          if (b4) sub.file(`ui_faction_${tag}_black_4x.png`, b4);
          if (b8) sub.file(`ui_faction_${tag}_black_8x.png`, b8);
          if (t1) sub.file(`ui_faction_${tag}_transparent_1x.png`, t1);
          if (t4) sub.file(`ui_faction_${tag}_transparent_4x.png`, t4);
          sub.file(`ui_faction_${tag}_black.svg`, canvasToSvgBlob(fb, 1));
          sub.file(`ui_faction_${tag}_transparent.svg`, canvasToSvgBlob(ft, 1));

          const f1 = sub.folder('individual_1x');
          const f4 = sub.folder('individual_4x');
          const fSvg = sub.folder('individual_svg');
          for (const v of getFactionEmblemVariants(fac)) {
            const c = v.drawFn();
            const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
            const prefix = `0${v.index}_${tag}_${v.id}_${v.width}x${v.height}`;
            if (p1 && f1) f1.file(`${prefix}_1x.png`, p1);
            if (p4 && f4) f4.file(`${prefix}_4x.png`, p4);
            if (fSvg) fSvg.file(`${prefix}.svg`, canvasToSvgBlob(c, 1));
          }
          sub.file(
            `faction_${tag}_metadata.json`,
            JSON.stringify(buildFactionEmblemMetadata(fac), null, 2)
          );
        }
      }

      // 6. 5-Slot Bench Strips (Machines Steel-Blue & Humanity Warm-Camp, 216x56 Active + Dim)
      const benchFolder = zip.folder('bench_strips');
      if (benchFolder) {
        for (const fac of ['machines', 'humanity'] as const) {
          const facFolder = benchFolder.folder(fac);
          if (!facFolder) continue;

          const bothBlack = makeGameUiBenchSheet('black', 'both', fac);
          const bothTrans = makeGameUiBenchSheet('transparent', 'both', fac);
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
          facFolder.file(`ui_bench_${fac}_5slot_both_black.svg`, canvasToSvgBlob(bothBlack, 1));
          facFolder.file(
            `ui_bench_${fac}_5slot_both_transparent.svg`,
            canvasToSvgBlob(bothTrans, 1)
          );

          for (const st of ['active', 'dim'] as const) {
            const sb = makeGameUiBenchStrip(st, 'black', fac);
            const strans = makeGameUiBenchStrip(st, 'transparent', fac);
            const [b1, b4, b8, t1, t4] = await Promise.all([
              canvasToPngBlob(sb, 1),
              canvasToPngBlob(sb, 4),
              canvasToPngBlob(sb, 8),
              canvasToPngBlob(strans, 1),
              canvasToPngBlob(strans, 4),
            ]);
            if (b1) facFolder.file(`ui_bench_${fac}_${st}_216x56_black_1x.png`, b1);
            if (b4) facFolder.file(`ui_bench_${fac}_${st}_216x56_black_4x.png`, b4);
            if (b8) facFolder.file(`ui_bench_${fac}_${st}_216x56_black_8x.png`, b8);
            if (t1) facFolder.file(`ui_bench_${fac}_${st}_216x56_transparent_1x.png`, t1);
            if (t4) facFolder.file(`ui_bench_${fac}_${st}_216x56_transparent_4x.png`, t4);
            facFolder.file(`ui_bench_${fac}_${st}_216x56_black.svg`, canvasToSvgBlob(sb, 1));
            facFolder.file(
              `ui_bench_${fac}_${st}_216x56_transparent.svg`,
              canvasToSvgBlob(strans, 1)
            );
          }

          const f1 = facFolder.folder('slots_1x');
          const f4 = facFolder.folder('slots_4x');
          const fSvg = facFolder.folder('slots_svg');
          const facSlots = [
            ...getBenchSlots(fac, 'active'),
            ...getBenchSlots(fac, 'dim'),
          ];
          for (const slot of facSlots) {
            const c = slot.drawFn();
            const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
            const prefix = `0${slot.index}_${slot.key}_40x48`;
            if (p1 && f1) f1.file(`${prefix}_1x.png`, p1);
            if (p4 && f4) f4.file(`${prefix}_4x.png`, p4);
            if (fSvg) fSvg.file(`${prefix}.svg`, canvasToSvgBlob(c, 1));
          }
          facFolder.file(
            `bench_${fac}_metadata.json`,
            JSON.stringify(buildGameUiBenchMetadata('both', fac), null, 2)
          );

          // Discard Overlay (3 states in a row: normal, hover, refund)
          const discardFolder = facFolder.folder('discard_overlay');
          if (discardFolder) {
            const dRowBlack = makeGameUiDiscardSheet('black', 'row', fac);
            const dRowTrans = makeGameUiDiscardSheet('transparent', 'row', fac);
            const [db1, db4, db8, dt1, dt4] = await Promise.all([
              canvasToPngBlob(dRowBlack, 1),
              canvasToPngBlob(dRowBlack, 4),
              canvasToPngBlob(dRowBlack, 8),
              canvasToPngBlob(dRowTrans, 1),
              canvasToPngBlob(dRowTrans, 4),
            ]);
            if (db1) discardFolder.file(`ui_discard_${fac}_3inrow_black_1x.png`, db1);
            if (db4) discardFolder.file(`ui_discard_${fac}_3inrow_black_4x.png`, db4);
            if (db8) discardFolder.file(`ui_discard_${fac}_3inrow_black_8x.png`, db8);
            if (dt1) discardFolder.file(`ui_discard_${fac}_3inrow_transparent_1x.png`, dt1);
            if (dt4) discardFolder.file(`ui_discard_${fac}_3inrow_transparent_4x.png`, dt4);
            discardFolder.file(
              `ui_discard_${fac}_3inrow_black.svg`,
              canvasToSvgBlob(dRowBlack, 1)
            );
            discardFolder.file(
              `ui_discard_${fac}_3inrow_transparent.svg`,
              canvasToSvgBlob(dRowTrans, 1)
            );

            for (const st of getDiscardStates(fac)) {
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
              discardFolder.file(`${prefix}_black.svg`, canvasToSvgBlob(sb, 1));
              discardFolder.file(`${prefix}_transparent.svg`, canvasToSvgBlob(strans, 1));
            }
            discardFolder.file(
              `discard_${fac}_metadata.json`,
              JSON.stringify(buildGameUiDiscardMetadata('row', fac), null, 2)
            );
          }
        }
      }

      // 7. Tooltip Pieces (12x12 stat icons, 200x36 ability row frames, 200x7 divider, 13x9 arrow)
      const tipFolder = zip.folder('tooltip_pieces');
      if (tipFolder) {
        const tb = makeGameUiTooltipSheet('black', 'all');
        const tt = makeGameUiTooltipSheet('transparent', 'all');
        const [b1, b4, b8, t1, t4] = await Promise.all([
          canvasToPngBlob(tb, 1),
          canvasToPngBlob(tb, 4),
          canvasToPngBlob(tb, 8),
          canvasToPngBlob(tt, 1),
          canvasToPngBlob(tt, 4),
        ]);
        if (b1) tipFolder.file('ui_tooltip_pieces_black_1x.png', b1);
        if (b4) tipFolder.file('ui_tooltip_pieces_black_4x.png', b4);
        if (b8) tipFolder.file('ui_tooltip_pieces_black_8x.png', b8);
        if (t1) tipFolder.file('ui_tooltip_pieces_transparent_1x.png', t1);
        if (t4) tipFolder.file('ui_tooltip_pieces_transparent_4x.png', t4);
        tipFolder.file('ui_tooltip_pieces_black.svg', canvasToSvgBlob(tb, 1));
        tipFolder.file('ui_tooltip_pieces_transparent.svg', canvasToSvgBlob(tt, 1));

        const f1 = tipFolder.folder('individual_1x');
        const f4 = tipFolder.folder('individual_4x');
        const fSvg = tipFolder.folder('individual_svg');
        for (const piece of GAME_UI_TOOLTIP_PIECES) {
          const c = piece.drawFn();
          const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
          const num = String(piece.index).padStart(2, '0');
          const prefix = `${num}_${piece.id}_${piece.width}x${piece.height}`;
          if (p1 && f1) f1.file(`${prefix}_1x.png`, p1);
          if (p4 && f4) f4.file(`${prefix}_4x.png`, p4);
          if (fSvg) fSvg.file(`${prefix}.svg`, canvasToSvgBlob(c, 1));
        }
        tipFolder.file(
          'tooltip_pieces_metadata.json',
          JSON.stringify(buildGameUiTooltipMetadata('all'), null, 2)
        );
      }

      // 8. Title Logo (MAGIC & / MACHINES)
      const logoFolder = zip.folder('title_logo');
      if (logoFolder) {
        const lb = makeGameUiTitleLogo('black');
        const lt = makeGameUiTitleLogo('transparent');
        const [b1, b4, b8, t1, t4] = await Promise.all([
          canvasToPngBlob(lb, 1),
          canvasToPngBlob(lb, 4),
          canvasToPngBlob(lb, 8),
          canvasToPngBlob(lt, 1),
          canvasToPngBlob(lt, 4),
        ]);
        if (b1) logoFolder.file('title_logo_black_1x.png', b1);
        if (b4) logoFolder.file('title_logo_black_4x.png', b4);
        if (b8) logoFolder.file('title_logo_black_8x.png', b8);
        if (t1) logoFolder.file('title_logo_transparent_1x.png', t1);
        if (t4) logoFolder.file('title_logo_transparent_4x.png', t4);
        logoFolder.file('title_logo_black.svg', canvasToSvgBlob(lb, 1));
        logoFolder.file('title_logo_transparent.svg', canvasToSvgBlob(lt, 1));

        for (const part of GAME_UI_TITLE_LOGO_PARTS) {
          if (part.id === 'full_logo') continue;
          const cb = part.drawFn('black');
          const ct = part.drawFn('transparent');
          const [p1, p4] = await Promise.all([canvasToPngBlob(ct, 1), canvasToPngBlob(ct, 4)]);
          if (p1) logoFolder.file(`0${part.index}_${part.id}_transparent_1x.png`, p1);
          if (p4) logoFolder.file(`0${part.index}_${part.id}_transparent_4x.png`, p4);
          logoFolder.file(`0${part.index}_${part.id}_black.svg`, canvasToSvgBlob(cb, 1));
          logoFolder.file(`0${part.index}_${part.id}_transparent.svg`, canvasToSvgBlob(ct, 1));
        }
        logoFolder.file(
          'title_logo_metadata.json',
          JSON.stringify(buildGameUiTitleLogoMetadata(), null, 2)
        );
      }

      // 9. Split Game Logo Icon (64x64, 32x32, 16x16)
      const splitFolder = zip.folder('game_logo_icon');
      if (splitFolder) {
        const sb = makeGameUiSplitLogoSheet('black');
        const st = makeGameUiSplitLogoSheet('transparent');
        const [b1, b4, b8, t1, t4] = await Promise.all([
          canvasToPngBlob(sb, 1),
          canvasToPngBlob(sb, 4),
          canvasToPngBlob(sb, 8),
          canvasToPngBlob(st, 1),
          canvasToPngBlob(st, 4),
        ]);
        if (b1) splitFolder.file('ui_game_logo_icon_3sizes_black_1x.png', b1);
        if (b4) splitFolder.file('ui_game_logo_icon_3sizes_black_4x.png', b4);
        if (b8) splitFolder.file('ui_game_logo_icon_3sizes_black_8x.png', b8);
        if (t1) splitFolder.file('ui_game_logo_icon_3sizes_transparent_1x.png', t1);
        if (t4) splitFolder.file('ui_game_logo_icon_3sizes_transparent_4x.png', t4);
        splitFolder.file('ui_game_logo_icon_3sizes_black.svg', canvasToSvgBlob(sb, 1));
        splitFolder.file('ui_game_logo_icon_3sizes_transparent.svg', canvasToSvgBlob(st, 1));

        for (const v of GAME_UI_SPLIT_LOGO_VARIANTS) {
          const c = v.drawFn();
          const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
          if (p1) splitFolder.file(`0${v.index}_game_logo_${v.width}x${v.height}_1x.png`, p1);
          if (p4) splitFolder.file(`0${v.index}_game_logo_${v.width}x${v.height}_4x.png`, p4);
          splitFolder.file(`0${v.index}_game_logo_${v.width}x${v.height}.svg`, canvasToSvgBlob(c, 1));
        }
        splitFolder.file(
          'game_logo_icon_metadata.json',
          JSON.stringify(buildGameUiSplitLogoMetadata(), null, 2)
        );
      }

      // 10. Square Machine Faction Logo (32x32 crest, 32x32 void square, 16x16 tiny)
      const himFolder = zip.folder('machine_square_logo');
      if (himFolder) {
        const hb = makeGameUiHimLogoSheet('black');
        const ht = makeGameUiHimLogoSheet('transparent');
        const [b1, b4, b8, t1, t4] = await Promise.all([
          canvasToPngBlob(hb, 1),
          canvasToPngBlob(hb, 4),
          canvasToPngBlob(hb, 8),
          canvasToPngBlob(ht, 1),
          canvasToPngBlob(ht, 4),
        ]);
        if (b1) himFolder.file('ui_machine_square_logo_3inrow_black_1x.png', b1);
        if (b4) himFolder.file('ui_machine_square_logo_3inrow_black_4x.png', b4);
        if (b8) himFolder.file('ui_machine_square_logo_3inrow_black_8x.png', b8);
        if (t1) himFolder.file('ui_machine_square_logo_3inrow_transparent_1x.png', t1);
        if (t4) himFolder.file('ui_machine_square_logo_3inrow_transparent_4x.png', t4);
        himFolder.file('ui_machine_square_logo_3inrow_black.svg', canvasToSvgBlob(hb, 1));
        himFolder.file('ui_machine_square_logo_3inrow_transparent.svg', canvasToSvgBlob(ht, 1));

        for (const v of GAME_UI_HIM_LOGO_VARIANTS) {
          const c = v.drawFn();
          const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
          if (p1) {
            himFolder.file(
              `0${v.index}_machine_square_${v.id}_${v.width}x${v.height}_1x.png`,
              p1
            );
          }
          if (p4) {
            himFolder.file(
              `0${v.index}_machine_square_${v.id}_${v.width}x${v.height}_4x.png`,
              p4
            );
          }
          himFolder.file(
            `0${v.index}_machine_square_${v.id}_${v.width}x${v.height}.svg`,
            canvasToSvgBlob(c, 1)
          );
        }
        himFolder.file(
          'machine_square_logo_metadata.json',
          JSON.stringify(buildGameUiHimLogoMetadata(), null, 2)
        );
      }

      // 11. Wide Ribbon Banners (160x40 x 4 stacked)
      const bannersFolder = zip.folder('wide_banners');
      if (bannersFolder) {
        const bb = makeGameUiBannersSheet('black');
        const bt = makeGameUiBannersSheet('transparent');
        const [b1, b4, b8, t1, t4] = await Promise.all([
          canvasToPngBlob(bb, 1),
          canvasToPngBlob(bb, 4),
          canvasToPngBlob(bb, 8),
          canvasToPngBlob(bt, 1),
          canvasToPngBlob(bt, 4),
        ]);
        if (b1) bannersFolder.file('ui_banners_4x1_black_1x.png', b1);
        if (b4) bannersFolder.file('ui_banners_4x1_black_4x.png', b4);
        if (b8) bannersFolder.file('ui_banners_4x1_black_8x.png', b8);
        if (t1) bannersFolder.file('ui_banners_4x1_transparent_1x.png', t1);
        if (t4) bannersFolder.file('ui_banners_4x1_transparent_4x.png', t4);
        bannersFolder.file('ui_banners_4x1_black.svg', canvasToSvgBlob(bb, 1));
        bannersFolder.file('ui_banners_4x1_transparent.svg', canvasToSvgBlob(bt, 1));

        for (const b of GAME_UI_BANNERS) {
          const c = b.drawFn();
          const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
          if (p1) bannersFolder.file(`0${b.index}_banner_${b.id}_${b.width}x${b.height}_1x.png`, p1);
          if (p4) bannersFolder.file(`0${b.index}_banner_${b.id}_${b.width}x${b.height}_4x.png`, p4);
          bannersFolder.file(
            `0${b.index}_banner_${b.id}_${b.width}x${b.height}.svg`,
            canvasToSvgBlob(c, 1)
          );
        }
        bannersFolder.file(
          'wide_banners_metadata.json',
          JSON.stringify(buildGameUiBannersMetadata(), null, 2)
        );
      }

      // 12. 6 UI Cursors (24x24, 3x2 sheet)
      const cursorsFolder = zip.folder('cursors');
      if (cursorsFolder) {
        const cb = makeGameUiCursorSheet('black');
        const ct = makeGameUiCursorSheet('transparent');
        const [b1, b4, b8, t1, t4] = await Promise.all([
          canvasToPngBlob(cb, 1),
          canvasToPngBlob(cb, 4),
          canvasToPngBlob(cb, 8),
          canvasToPngBlob(ct, 1),
          canvasToPngBlob(ct, 4),
        ]);
        if (b1) cursorsFolder.file('ui_cursors_3x2_black_1x.png', b1);
        if (b4) cursorsFolder.file('ui_cursors_3x2_black_4x.png', b4);
        if (b8) cursorsFolder.file('ui_cursors_3x2_black_8x.png', b8);
        if (t1) cursorsFolder.file('ui_cursors_3x2_transparent_1x.png', t1);
        if (t4) cursorsFolder.file('ui_cursors_3x2_transparent_4x.png', t4);
        cursorsFolder.file('ui_cursors_3x2_black.svg', canvasToSvgBlob(cb, 1));
        cursorsFolder.file('ui_cursors_3x2_transparent.svg', canvasToSvgBlob(ct, 1));

        const f1 = cursorsFolder.folder('individual_1x');
        const f4 = cursorsFolder.folder('individual_4x');
        const fSvg = cursorsFolder.folder('individual_svg');
        for (const cur of GAME_UI_CURSORS) {
          const c = cur.drawFn();
          const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
          const prefix = `0${cur.index}_cursor_${cur.id}_24x24`;
          if (p1 && f1) f1.file(`${prefix}_1x.png`, p1);
          if (p4 && f4) f4.file(`${prefix}_4x.png`, p4);
          if (fSvg) fSvg.file(`${prefix}.svg`, canvasToSvgBlob(c, 1));
        }
        cursorsFolder.file(
          'cursors_metadata.json',
          JSON.stringify(buildGameUiCursorMetadata(), null, 2)
        );
      }

      const blob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(blob, 'magic-and-machines-ui-kit.zip');
    } finally {
      setPackingZip(false);
    }
  };

  const bgContainerClass =
    bgMode === 'black' ? 'bg-black' : bgMode === 'night' ? 'bg-[#14102A]' : 'checker-bg';

  const buttonRowGroups = useMemo(
    () => [
      {
        title: 'Row 1 · Primary (Peach)',
        size: '64×20',
        items: GAME_UI_BUTTONS.filter((b) => b.variant === 'primary'),
      },
      {
        title: 'Row 2 · Secondary (Purple)',
        size: '64×20',
        items: GAME_UI_BUTTONS.filter((b) => b.variant === 'secondary'),
      },
      {
        title: 'Row 3 · Danger (Muted Red)',
        size: '64×20',
        items: GAME_UI_BUTTONS.filter((b) => b.variant === 'danger'),
      },
      {
        title: 'Row 4 · Square Icon & Close',
        size: '20×20',
        items: GAME_UI_BUTTONS.filter((b) => b.variant === 'icon' || b.variant === 'close'),
      },
    ],
    []
  );

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-7 space-y-6">
      {/* Studio Header + Sheet Switcher */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-[#F2C28D] uppercase tracking-wider mb-1">
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Calm Night UI Kit · Pixel-Art Sprite Sheets</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              {activeSheet === 'cursors'
                ? 'UI Cursors Sheet (6 Cursors)'
                : activeSheet === 'banners'
                  ? 'Outcome Ribbon Banners (4×1)'
                  : activeSheet === 'him_logo'
                    ? 'Square Machine Faction Logo'
                    : activeSheet === 'game_icon'
                      ? 'Split Game Logo Icon (3 Sizes)'
                      : activeSheet === 'logo'
                        ? 'Game Title Logo (MAGIC & / MACHINES)'
                        : activeSheet === 'tooltip'
                          ? 'Tooltip Pieces Sheet'
                          : activeSheet === 'bench'
                            ? benchFaction === 'machines'
                              ? 'Machine Dock Bench Strip (5 Slots)'
                              : 'Wooden Camp Bench Strip (5 Slots)'
                            : activeSheet === 'factions'
                              ? 'Faction Emblem Sheet'
                              : activeSheet === 'synergy'
                                ? 'Synergy Emblems Sheet'
                                : activeSheet === 'icons'
                                  ? 'Rank Badges & Status Icons'
                                  : activeSheet === 'buttons'
                                    ? 'Button Frames Sheet'
                                    : 'Panel Frames Sheet'}
            </h1>
            <p className="text-sm text-[#94a3b8] mt-1">
              {activeSheet === 'cursors' ? (
                <>
                  6 flat <span className="text-[#E8E0D0]">24×24</span> cursors in a{' '}
                  <span className="text-[#E8E0D0]">3×2</span> sheet (Pointer, Slanted Hand, Slanted
                  Grab, Carry Marker, Target, Disabled) · cream fill{' '}
                  <span className="font-mono text-xs text-[#E8E0D0]">#E8E0D0</span> + dark navy outline{' '}
                  <span className="font-mono text-xs text-[#c4bedd]">#1B1830</span>
                </>
              ) : activeSheet === 'banners' ? (
                <>
                  4 wide outcome banners (<span className="text-[#E8E0D0]">160×40</span> native) in a
                  4×1 sheet — Victory Gold, Defeat Crimson, Draw Slate, Epoch Complete Violet · outline{' '}
                  <span className="font-mono text-xs text-[#c4bedd]">#1B1830</span>
                </>
              ) : activeSheet === 'him_logo' ? (
                <>
                  Square Machine crest variants (<span className="text-[#E8E0D0]">32×32</span> crest,{' '}
                  <span className="text-[#E8E0D0]">32×32</span> void square,{' '}
                  <span className="text-[#E8E0D0]">16×16</span> mini) · crimson scan optic{' '}
                  <span className="font-mono text-xs text-[#FF6E7A]">#FF2A3A</span> · outline{' '}
                  <span className="font-mono text-xs text-[#c4bedd]">#1B1830</span>
                </>
              ) : activeSheet === 'game_icon' ? (
                <>
                  Split Arcane | Void-Eye app icon across 3 crisp scales (
                  <span className="text-[#E8E0D0]">64×64</span>,{' '}
                  <span className="text-[#E8E0D0]">32×32</span>,{' '}
                  <span className="text-[#E8E0D0]">16×16</span>) · outline{' '}
                  <span className="font-mono text-xs text-[#c4bedd]">#1B1830</span>
                </>
              ) : activeSheet === 'logo' ? (
                <>
                  256×88 chunky serif pixel wordmark (<span className="text-[#E8E0D0]">MAGIC &amp;</span>{' '}
                  peach-gold over <span className="text-[#E8E0D0]">MACHINES</span> ice-cyan) · split
                  layer exports &amp; dark navy outline{' '}
                  <span className="font-mono text-xs text-[#c4bedd]">#1B1830</span>
                </>
              ) : activeSheet === 'tooltip' ? (
                <>
                  9 stat icons (<span className="text-[#E8E0D0]">12×12</span>) · 3 empty{' '}
                  <span className="text-[#E8E0D0]">200×36</span> ability row frames (Silver, Green,
                  Gold tabs + <span className="text-[#E8E0D0]">24×24</span> slot) · divider &amp; down
                  arrow · outline <span className="font-mono text-xs text-[#c4bedd]">#1B1830</span> ·
                  zero text
                </>
              ) : activeSheet === 'bench' ? (
                benchFaction === 'machines' ? (
                  <>
                    5 empty steel-blue dock bays (<span className="text-[#E8E0D0]">216×56</span> strip ·
                    five <span className="text-[#E8E0D0]">40px</span> flat-top slots ·{' '}
                    <span className="font-mono text-xs text-[#2EE6D0]">#22303C</span> /{' '}
                    <span className="font-mono text-xs text-[#2C5258]">#2C5258</span>) · active &amp;
                    dim copies + unit placement sample
                  </>
                ) : (
                  <>
                    5 empty wooden camp pedestals (<span className="text-[#E8E0D0]">216×56</span> strip ·
                    five <span className="text-[#E8E0D0]">40px</span> flat-top slots ·{' '}
                    <span className="font-mono text-xs text-[#F2C28D]">#7C523D</span> /{' '}
                    <span className="font-mono text-xs text-[#52352A]">#52352A</span>) · active &amp;
                    dim copies + unit placement sample
                  </>
                )
              ) : activeSheet === 'factions' ? (
                <>
                  {factionCrest === 'arcane'
                    ? 'Arcane Orb Faction Crest'
                    : 'Void-Eye Faction Crest'}{' '}
                  in 4 sizes (<span className="text-[#E8E0D0]">32×32</span>,{' '}
                  <span className="text-[#E8E0D0]">16×16</span>,{' '}
                  <span className="text-[#E8E0D0]">64×64</span>{' '}
                  {factionCrest === 'arcane' ? 'runed' : 'plated'},{' '}
                  <span className="text-[#E8E0D0]">24×24</span>{' '}
                  {factionCrest === 'arcane' ? 'orb-only' : 'eye-only'}) · outline{' '}
                  <span className="font-mono text-xs text-[#c4bedd]">#1B1830</span> · zero text
                </>
              ) : activeSheet === 'synergy' ? (
                <>
                  5 synergy emblems (<span className="text-[#E8E0D0]">24×24</span> native) · 5 equal
                  cells in a row across 3 tiers (Inactive, Lv 1, Lv 2) · outline{' '}
                  <span className="font-mono text-xs text-[#c4bedd]">#1B1830</span>
                </>
              ) : activeSheet === 'icons' ? (
                <>
                  6 rank badges + 16 status icons (<span className="text-[#E8E0D0]">16×16</span>{' '}
                  native) · 6-in-a-row + <span className="text-[#E8E0D0]">8×2</span> grid · outline{' '}
                  <span className="font-mono text-xs text-[#c4bedd]">#1B1830</span> · zero text
                </>
              ) : activeSheet === 'buttons' ? (
                <>
                  19 flat front-facing pixel-art button frames (
                  <span className="text-[#E8E0D0]">64×20</span> wide &amp;{' '}
                  <span className="text-[#E8E0D0]">20×20</span> square) ·{' '}
                  <span className="text-[#E8E0D0]">4×4</span> layout · outline{' '}
                  <span className="font-mono text-xs text-[#c4bedd]">#1B1830</span> · zero text
                </>
              ) : (
                <>
                  6 flat front-facing <span className="text-[#E8E0D0]">48×48</span> pixel-art frames
                  in a <span className="text-[#E8E0D0]">3×2</span> sheet · outline{' '}
                  <span className="font-mono text-xs text-[#c4bedd]">#1B1830</span> · zero text
                </>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={handleDownloadUiZip}
            disabled={packingZip}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#F2C28D] hover:bg-[#f6d0a5] disabled:opacity-60 text-[#14102A] text-xs font-bold transition-colors cursor-pointer shrink-0 self-start sm:self-center"
          >
            <Download className="w-4 h-4" />
            <span>{packingZip ? 'Packing UI Kit...' : 'Download Full UI Kit (ZIP)'}</span>
          </button>
        </div>

        {/* Full-Width Wrapping Sub-sheet Segmented Switcher */}
        <div
          role="tablist"
          aria-label="Game UI Sprite Sheets"
          className="flex flex-wrap items-center gap-1 bg-[#181d29] border border-[#262e40] rounded-xl p-1.5 text-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSheet === 'panels'}
            onClick={() => {
              setActiveSheet('panels');
              setSheetZoom(3);
            }}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
              activeSheet === 'panels'
                ? 'bg-[#2A2347] text-[#F2C28D] border border-[#3B3360]'
                : 'text-[#94a3b8] hover:text-white border border-transparent'
            }`}
          >
            Panels <span className="font-mono text-[10px] opacity-75 ml-0.5">3×2</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSheet === 'buttons'}
            onClick={() => {
              setActiveSheet('buttons');
              setSheetZoom(3);
            }}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
              activeSheet === 'buttons'
                ? 'bg-[#2A2347] text-[#F2C28D] border border-[#3B3360]'
                : 'text-[#94a3b8] hover:text-white border border-transparent'
            }`}
          >
            Buttons <span className="font-mono text-[10px] opacity-75 ml-0.5">4×4</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSheet === 'icons'}
            onClick={() => {
              setActiveSheet('icons');
              setSheetZoom(4);
            }}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
              activeSheet === 'icons'
                ? 'bg-[#2A2347] text-[#F2C28D] border border-[#3B3360]'
                : 'text-[#94a3b8] hover:text-white border border-transparent'
            }`}
          >
            Badges &amp; Icons{' '}
            <span className="font-mono text-[10px] opacity-75 ml-0.5">16×16</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSheet === 'synergy'}
            onClick={() => {
              setActiveSheet('synergy');
              setSheetZoom(3);
            }}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
              activeSheet === 'synergy'
                ? 'bg-[#2A2347] text-[#F2C28D] border border-[#3B3360]'
                : 'text-[#94a3b8] hover:text-white border border-transparent'
            }`}
          >
            Synergies <span className="font-mono text-[10px] opacity-75 ml-0.5">24×24</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSheet === 'factions'}
            onClick={() => {
              setActiveSheet('factions');
              setSheetZoom(3);
            }}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
              activeSheet === 'factions'
                ? 'bg-[#211B3D] text-[#B8A0FF] border border-[#524782]'
                : 'text-[#94a3b8] hover:text-white border border-transparent'
            }`}
          >
            Faction <span className="font-mono text-[10px] opacity-75 ml-0.5">32·16·64·24</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSheet === 'bench'}
            onClick={() => {
              setActiveSheet('bench');
              setSheetZoom(3);
            }}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
              activeSheet === 'bench'
                ? 'bg-[#2A2347] text-[#F2C28D] border border-[#3B3360]'
                : 'text-[#94a3b8] hover:text-white border border-transparent'
            }`}
          >
            Bench <span className="font-mono text-[10px] opacity-75 ml-0.5">216×56</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSheet === 'tooltip'}
            onClick={() => {
              setActiveSheet('tooltip');
              setSheetZoom(3);
            }}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
              activeSheet === 'tooltip'
                ? 'bg-[#2A2347] text-[#F5C451] border border-[#3B3360]'
                : 'text-[#94a3b8] hover:text-white border border-transparent'
            }`}
          >
            Tooltip <span className="font-mono text-[10px] opacity-75 ml-0.5">12·200</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSheet === 'logo'}
            onClick={() => {
              setActiveSheet('logo');
              setSheetZoom(3);
            }}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
              activeSheet === 'logo'
                ? 'bg-[#2A2347] text-[#F2C28D] border border-[#3B3360]'
                : 'text-[#94a3b8] hover:text-white border border-transparent'
            }`}
          >
            Title Logo <span className="font-mono text-[10px] opacity-75 ml-0.5">256×88</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSheet === 'game_icon'}
            onClick={() => {
              setActiveSheet('game_icon');
              setSheetZoom(3);
            }}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
              activeSheet === 'game_icon'
                ? 'bg-[#2A2347] text-[#E0B050] border border-[#3B3360]'
                : 'text-[#94a3b8] hover:text-white border border-transparent'
            }`}
          >
            Game Icon <span className="font-mono text-[10px] opacity-75 ml-0.5">64·32·16</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSheet === 'him_logo'}
            onClick={() => {
              setActiveSheet('him_logo');
              setSheetZoom(4);
            }}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
              activeSheet === 'him_logo'
                ? 'bg-[#2A2347] text-[#FF6E7A] border border-[#FF2A3A]/60'
                : 'text-[#94a3b8] hover:text-white border border-transparent'
            }`}
          >
            Machine Square <span className="font-mono text-[10px] opacity-75 ml-0.5">32·32·16</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSheet === 'banners'}
            onClick={() => {
              setActiveSheet('banners');
              setSheetZoom(3);
            }}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
              activeSheet === 'banners'
                ? 'bg-[#2A2347] text-[#FFE588] border border-[#F5C451]/60'
                : 'text-[#94a3b8] hover:text-white border border-transparent'
            }`}
          >
            Banners <span className="font-mono text-[10px] opacity-75 ml-0.5">160×40</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSheet === 'cursors'}
            onClick={() => {
              setActiveSheet('cursors');
              setSheetZoom(4);
            }}
            className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
              activeSheet === 'cursors'
                ? 'bg-[#2A2347] text-[#E8E0D0] border border-[#E8E0D0]/60'
                : 'text-[#94a3b8] hover:text-white border border-transparent'
            }`}
          >
            Cursors <span className="font-mono text-[10px] opacity-75 ml-0.5">24×24</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Full Sheet Showcase + Selector */}
        <div className="lg:col-span-7 space-y-5">
          <section className="bg-[#181d29] border border-[#262e40] rounded-xl overflow-hidden">
            {/* Sheet Controls Toolbar */}
            <div className="px-4 py-3 border-b border-[#262e40] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-white">
                  {activeSheet === 'cursors'
                    ? '3×2 Cursors Sheet (Pointer / Hand / Grab / Carry / Target / Disabled)'
                    : activeSheet === 'banners'
                      ? 'Wide Outcome Banner Frames (Victory / Defeat / Draw / Epoch)'
                      : activeSheet === 'him_logo'
                        ? 'Square Machine Faction Logo (32×32 · 32×32 · 16×16)'
                        : activeSheet === 'game_icon'
                          ? 'Split Game Logo Icon (Arcane | Void Eye)'
                          : activeSheet === 'logo'
                            ? 'Game Title Logo (MAGIC & / MACHINES)'
                            : activeSheet === 'tooltip'
                              ? 'Tooltip Pieces Sheet'
                              : activeSheet === 'bench'
                                ? benchFaction === 'machines'
                                  ? 'Machine Dock Strips (Active & Dim)'
                                  : 'Wooden Camp Bench Strips (Active & Dim)'
                                : activeSheet === 'factions'
                                  ? factionCrest === 'arcane'
                                    ? 'Arcane Orb Faction Emblem Sheet'
                                    : 'Void-Eye Faction Emblem Sheet'
                                  : activeSheet === 'synergy'
                                    ? 'Synergy Emblems Sheet'
                                    : activeSheet === 'icons'
                                      ? 'Badges & Icons Sheet'
                                      : activeSheet === 'buttons'
                                        ? '4×4 Button Sheet'
                                        : '3×2 Panel Sheet'}
                </span>
                <span className="text-[11px] font-mono text-[#8A84A8]">
                  {activeSheet === 'cursors'
                    ? `${UI_CURSOR_SHEET_W}×${UI_CURSOR_SHEET_H}px native`
                    : activeSheet === 'banners'
                      ? `${UI_BANNER_SHEET_W}×${UI_BANNER_SHEET_H}px native`
                      : activeSheet === 'him_logo'
                        ? `${UI_HIM_SHEET_W}×${UI_HIM_SHEET_H}px native`
                        : activeSheet === 'game_icon'
                          ? `${UI_SPLIT_SHEET_W}×${UI_SPLIT_SHEET_H}px native`
                          : activeSheet === 'logo'
                            ? `${UI_LOGO_W}×${UI_LOGO_H}px native`
                            : activeSheet === 'tooltip'
                              ? (() => {
                                  const dims = getTooltipSheetDimensions(tooltipFilter);
                                  return `${dims.w}×${dims.h}px native`;
                                })()
                              : activeSheet === 'bench'
                                ? `${benchFilter === 'both' ? UI_BENCH_SHEET_W : UI_BENCH_W}×${benchFilter === 'both' ? UI_BENCH_SHEET_H : UI_BENCH_H}px native`
                                : activeSheet === 'factions'
                                  ? `${UI_FAC_SHEET_W}×${UI_FAC_SHEET_H}px native`
                                  : activeSheet === 'synergy'
                                    ? `${UI_SYN_SHEET_W}×${synergyFilter === 'all' ? UI_SYN_SHEET_H : UI_SYN_ROW_SHEET_H}px native`
                                    : activeSheet === 'icons'
                                      ? `${UI_ICON_SHEET_W}×${UI_ICON_SHEET_H}px native`
                                      : activeSheet === 'buttons'
                                        ? `${UI_BTN_SHEET_W}×${UI_BTN_SHEET_H}px native`
                                        : `${UI_SHEET_W}×${UI_SHEET_H}px native`}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeSheet === 'tooltip' && (
                  <div
                    role="group"
                    aria-label="Tooltip Sheet Filter"
                    className="flex items-center bg-[#12161f] border border-[#262e40] rounded-lg p-0.5 text-[11px]"
                  >
                    {(
                      [
                        { id: 'all', label: 'All Pieces' },
                        { id: 'stats', label: 'Stats (9×12px)' },
                        { id: 'abilities', label: 'Ability Rows' },
                        { id: 'chrome', label: 'Divider & Arrow' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTooltipFilter(opt.id)}
                        className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                          tooltipFilter === opt.id
                            ? 'bg-[#2A2347] text-[#F5C451] border border-[#3B3360]'
                            : 'text-[#94a3b8] hover:text-white border border-transparent'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                {activeSheet === 'bench' && (
                  <>
                    <div
                      role="group"
                      aria-label="Bench Faction"
                      className="flex items-center bg-[#12161f] border border-[#262e40] rounded-lg p-0.5 text-[11px]"
                    >
                      {(
                        [
                          { id: 'machines', label: 'Machines · Steel' },
                          { id: 'humanity', label: 'Humanity · Wood' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setBenchFaction(opt.id);
                            const match = getBenchSlots(
                              opt.id,
                              selectedBenchSlot.state
                            ).find((s) => s.index === selectedBenchSlot.index);
                            if (match) setSelectedBenchSlotKey(match.key);
                          }}
                          className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                            benchFaction === opt.id
                              ? opt.id === 'machines'
                                ? 'bg-[#22303C] text-[#2EE6D0] border border-[#2C5258]'
                                : 'bg-[#52352A] text-[#F2C28D] border border-[#AD7956]/70'
                              : 'text-[#94a3b8] hover:text-white border border-transparent'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div
                      role="group"
                      aria-label="Bench Strip View"
                      className="flex items-center bg-[#12161f] border border-[#262e40] rounded-lg p-0.5 text-[11px]"
                    >
                      {(
                        [
                          { id: 'both', label: 'Both Strips' },
                          { id: 'active', label: 'Active 216×56' },
                          { id: 'dim', label: 'Dim 216×56' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setBenchFilter(opt.id)}
                          className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                            benchFilter === opt.id
                              ? benchFaction === 'machines'
                                ? 'bg-[#22303C] text-[#2EE6D0] border border-[#2C5258]'
                                : 'bg-[#52352A] text-[#F2C28D] border border-[#AD7956]/70'
                              : 'text-[#94a3b8] hover:text-white border border-transparent'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {activeSheet === 'factions' && (
                  <div
                    role="group"
                    aria-label="Faction Crest"
                    className="flex items-center bg-[#12161f] border border-[#262e40] rounded-lg p-0.5 text-[11px]"
                  >
                    {(
                      [
                        { id: 'arcane', label: 'Arcane · Orb' },
                        { id: 'void_eye', label: 'Void · Crimson Eye' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFactionCrest(opt.id)}
                        className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                          factionCrest === opt.id
                            ? opt.id === 'arcane'
                              ? 'bg-[#211B3D] text-[#B8A0FF] border border-[#3B3360]'
                              : 'bg-[#251726] text-[#FF6E7A] border border-[#FF2A3A]/60'
                            : 'text-[#94a3b8] hover:text-white border border-transparent'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                {activeSheet === 'synergy' && (
                  <>
                    <div
                      role="group"
                      aria-label="Synergy Faction"
                      className="flex items-center bg-[#12161f] border border-[#262e40] rounded-lg p-0.5 text-[11px]"
                    >
                      {(
                        [
                          { id: 'machines', label: 'Machines · Teal' },
                          { id: 'humanity', label: 'Humanity · Gold' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setSynergyFaction(opt.id);
                            const match = getSynergyIcons(opt.id).find(
                              (ic) =>
                                ic.synergyId === selectedSynergy.synergyId &&
                                ic.tier === selectedSynergy.tier
                            );
                            if (match) setSelectedSynergyId(match.id);
                          }}
                          className={`px-2 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                            synergyFaction === opt.id
                              ? opt.id === 'machines'
                                ? 'bg-[#1C283C] text-[#2EE6D0] border border-[#188C84]'
                                : 'bg-[#2A2347] text-[#F2C28D] border border-[#3B3360]'
                              : 'text-[#94a3b8] hover:text-white border border-transparent'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div
                      role="group"
                      aria-label="Synergy Sheet Tier Filter"
                      className="flex items-center bg-[#12161f] border border-[#262e40] rounded-lg p-0.5 text-[11px]"
                    >
                      {(
                        [
                          { id: 'all', label: 'All 5×3' },
                          { id: 'inactive', label: 'Gray 5×1' },
                          { id: 'lv1', label: 'Lv 1 (5×1)' },
                          { id: 'lv2', label: 'Lv 2 (5×1)' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setSynergyFilter(opt.id);
                            if (opt.id !== 'all') {
                              const match = factionSynergyIcons.find(
                                (ic) =>
                                  ic.tier === opt.id &&
                                  ic.synergyId === selectedSynergy.synergyId
                              );
                              if (match) setSelectedSynergyId(match.id);
                            }
                          }}
                          className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                            synergyFilter === opt.id
                              ? synergyFaction === 'machines'
                                ? 'bg-[#1C283C] text-[#2EE6D0] border border-[#188C84]'
                                : 'bg-[#2A2347] text-[#F2C28D] border border-[#3B3360]'
                              : 'text-[#94a3b8] hover:text-white border border-transparent'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </>
                )}

                {/* Background Mode */}
                <div
                  role="group"
                  aria-label="Sheet Background"
                  className="flex items-center bg-[#12161f] border border-[#262e40] rounded-lg p-0.5 text-[11px]"
                >
                  {(
                    [
                      { id: 'black', label: 'Black #000' },
                      { id: 'transparent', label: 'Alpha' },
                      { id: 'night', label: 'Navy' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBgMode(opt.id)}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                        bgMode === opt.id
                          ? 'bg-[#2A2347] text-[#F2C28D] border border-[#3B3360]'
                          : 'text-[#94a3b8] hover:text-white border border-transparent'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Zoom */}
                <div
                  role="group"
                  aria-label="Sheet Zoom"
                  className="flex items-center bg-[#12161f] border border-[#262e40] rounded-lg p-0.5 text-[11px]"
                >
                  {([2, 3, 4] as const).map((z) => (
                    <button
                      key={z}
                      type="button"
                      onClick={() => setSheetZoom(z)}
                      className={`px-2 py-1 rounded-md font-mono font-semibold transition-colors cursor-pointer ${
                        sheetZoom === z
                          ? 'bg-[#262e40] text-white'
                          : 'text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      {z}×
                    </button>
                  ))}
                </div>

                {/* Guide Toggle */}
                <button
                  type="button"
                  onClick={() => setShowGuides((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                    showGuides
                      ? 'bg-[#2EE6D0]/15 border-[#2EE6D0]/50 text-[#2EE6D0]'
                      : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  <span>
                    {activeSheet === 'logo'
                      ? 'Line Boxes'
                      : activeSheet === 'bench'
                        ? 'Slot Guides'
                        : activeSheet === 'icons' ||
                            activeSheet === 'synergy' ||
                            activeSheet === 'factions' ||
                            activeSheet === 'tooltip' ||
                            activeSheet === 'game_icon' ||
                            activeSheet === 'him_logo' ||
                            activeSheet === 'banners' ||
                            activeSheet === 'cursors'
                          ? 'Cell Boxes'
                          : 'Slice Guides'}
                  </span>
                </button>
              </div>
            </div>

            {/* Canvas Stage */}
            <div
              className={`${bgContainerClass} p-6 flex items-center justify-center overflow-x-auto min-h-[340px]`}
            >
              {activeSheet === 'cursors' ? (
                <CursorSheetCanvas
                  sheet={cursorSheetCanvas}
                  scale={sheetZoom}
                  showGuides={showGuides}
                  selectedId={selectedCursor.id}
                  onSelectCursor={(c) => setSelectedCursorId(c.id)}
                />
              ) : activeSheet === 'banners' ? (
                <BannerSheetCanvas
                  sheet={bannerSheetCanvas}
                  scale={sheetZoom}
                  showGuides={showGuides}
                  selectedId={selectedBanner.id}
                  onSelectBanner={(b) => setSelectedBannerId(b.id)}
                />
              ) : activeSheet === 'him_logo' ? (
                <HimLogoSheetCanvas
                  sheet={himLogoSheetCanvas}
                  scale={sheetZoom}
                  showGuides={showGuides}
                  selectedId={selectedHimLogo.id}
                  onSelectVariant={(v) => setSelectedHimLogoId(v.id)}
                />
              ) : activeSheet === 'game_icon' ? (
                <SplitLogoSheetCanvas
                  sheet={splitLogoSheetCanvas}
                  scale={sheetZoom}
                  showGuides={showGuides}
                  selectedId={selectedSplitLogo.id}
                  onSelectVariant={(v) => setSelectedSplitLogoId(v.id)}
                />
              ) : activeSheet === 'logo' ? (
                <TitleLogoSheetCanvas
                  sheet={logoSheetCanvas}
                  scale={sheetZoom}
                  showGuides={showGuides}
                  selectedId={selectedLogoPart.id}
                  onSelectPart={setSelectedLogoPartId}
                />
              ) : activeSheet === 'tooltip' ? (
                <TooltipSheetCanvas
                  sheet={tooltipSheetCanvas}
                  scale={sheetZoom}
                  showGuides={showGuides}
                  filter={tooltipFilter}
                  selectedId={selectedTooltip.id}
                  onSelectPiece={(p) => setSelectedTooltipId(p.id)}
                />
              ) : activeSheet === 'bench' ? (
                <BenchSheetCanvas
                  sheet={benchSheetCanvas}
                  scale={sheetZoom}
                  showGuides={showGuides}
                  faction={benchFaction}
                  filter={benchFilter}
                  selectedKey={selectedBenchSlot.key}
                  onSelectSlot={(s) => setSelectedBenchSlotKey(s.key)}
                />
              ) : activeSheet === 'factions' ? (
                <FactionSheetCanvas
                  sheet={factionSheetCanvas}
                  scale={sheetZoom}
                  showGuides={showGuides}
                  faction={factionCrest}
                  selectedId={selectedFactionVariant.id}
                  onSelectVariant={(v) => setSelectedFactionId(v.id)}
                />
              ) : activeSheet === 'synergy' ? (
                <SynergySheetCanvas
                  sheet={synergySheetCanvas}
                  scale={sheetZoom}
                  showGuides={showGuides}
                  faction={synergyFaction}
                  tierFilter={synergyFilter}
                  selectedId={selectedSynergy.id}
                  onSelectIcon={(ic) => setSelectedSynergyId(ic.id)}
                />
              ) : activeSheet === 'icons' ? (
                <IconSheetCanvas
                  sheet={iconSheetCanvas}
                  scale={sheetZoom}
                  showGuides={showGuides}
                  selectedId={selectedIcon.id}
                  onSelectIcon={(ic) => setSelectedIconId(ic.id)}
                />
              ) : activeSheet === 'buttons' ? (
                <ButtonSheetCanvas
                  sheet={buttonSheetCanvas}
                  scale={sheetZoom}
                  showGuides={showGuides}
                  selectedId={selectedBtn.id}
                  onSelectButton={(b) => setSelectedBtnId(b.id)}
                />
              ) : (
                <PanelSheetCanvas
                  sheet={panelSheetCanvas}
                  scale={sheetZoom}
                  showGuides={showGuides}
                  selectedId={selectedPanel.id}
                  onSelectPanel={(p) => setSelectedPanelId(p.id)}
                />
              )}
            </div>

            {/* Sheet Export Bar */}
            <div className="px-4 py-3 border-t border-[#262e40] bg-[#141925] flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] text-[#94a3b8]">
                Click any{' '}
                {activeSheet === 'cursors'
                  ? 'cursor'
                  : activeSheet === 'banners'
                    ? 'ribbon banner'
                    : activeSheet === 'him_logo'
                      ? 'logo variant'
                      : activeSheet === 'game_icon'
                        ? 'size variant'
                        : activeSheet === 'logo'
                          ? 'wordmark line'
                          : activeSheet === 'tooltip'
                            ? 'tooltip piece'
                            : activeSheet === 'bench'
                              ? 'bench slot'
                              : activeSheet === 'factions'
                                ? 'variant'
                                : activeSheet === 'synergy'
                                  ? 'emblem'
                                  : activeSheet === 'icons'
                                    ? 'icon'
                                    : 'frame'}{' '}
                to inspect · exports never include guide overlays
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {activeSheet === 'cursors' ? (
                  <CursorSheetExportButtons sheet={cursorSheetCanvas} bgMode={bgMode} />
                ) : activeSheet === 'banners' ? (
                  <BannerExportButtons sheet={bannerSheetCanvas} bgMode={bgMode} />
                ) : activeSheet === 'him_logo' ? (
                  <HimLogoExportButtons sheet={himLogoSheetCanvas} bgMode={bgMode} />
                ) : activeSheet === 'game_icon' ? (
                  <SplitLogoExportButtons sheet={splitLogoSheetCanvas} bgMode={bgMode} />
                ) : activeSheet === 'logo' ? (
                  <TitleLogoExportButtons sheet={logoSheetCanvas} bgMode={bgMode} />
                ) : activeSheet === 'tooltip' ? (
                  <TooltipSheetExportButtons
                    sheet={tooltipSheetCanvas}
                    bgMode={bgMode}
                    filter={tooltipFilter}
                  />
                ) : activeSheet === 'bench' ? (
                  <BenchSheetExportButtons
                    sheet={benchSheetCanvas}
                    bgMode={bgMode}
                    faction={benchFaction}
                    filter={benchFilter}
                  />
                ) : activeSheet === 'factions' ? (
                  <FactionSheetExportButtons
                    sheet={factionSheetCanvas}
                    bgMode={bgMode}
                    faction={factionCrest}
                  />
                ) : activeSheet === 'synergy' ? (
                  <SynergySheetExportButtons
                    sheet={synergySheetCanvas}
                    bgMode={bgMode}
                    faction={synergyFaction}
                    tierFilter={synergyFilter}
                  />
                ) : activeSheet === 'icons' ? (
                  <IconSheetExportButtons sheet={iconSheetCanvas} bgMode={bgMode} />
                ) : activeSheet === 'buttons' ? (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCanvasPng(
                          buttonSheetCanvas,
                          `ui_buttons_4x4_${bgMode}_${UI_BTN_SHEET_W}x${UI_BTN_SHEET_H}_1x.png`,
                          1
                        )
                      }
                      className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
                    >
                      PNG 1×
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCanvasPng(
                          buttonSheetCanvas,
                          `ui_buttons_4x4_${bgMode}_${UI_BTN_SHEET_W * 4}x${UI_BTN_SHEET_H * 4}_4x.png`,
                          4
                        )
                      }
                      className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
                    >
                      PNG 4×
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCanvasPng(
                          buttonSheetCanvas,
                          `ui_buttons_4x4_${bgMode}_${UI_BTN_SHEET_W * 8}x${UI_BTN_SHEET_H * 8}_8x.png`,
                          8
                        )
                      }
                      className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
                    >
                      PNG 8×
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCanvasSvg(buttonSheetCanvas, `ui_buttons_4x4_${bgMode}.svg`, 1)
                      }
                      className="px-2.5 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 cursor-pointer transition-colors"
                    >
                      SVG
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadBlob(
                          new Blob([JSON.stringify(buildGameUiButtonMetadata(), null, 2)], {
                            type: 'application/json;charset=utf-8',
                          }),
                          'magic_and_machines_ui_buttons_9slice.json'
                        )
                      }
                      className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-[#cbd5e1] cursor-pointer transition-colors"
                    >
                      JSON
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCanvasPng(
                          panelSheetCanvas,
                          `ui_panels_3x2_${bgMode}_${UI_SHEET_W}x${UI_SHEET_H}_1x.png`,
                          1
                        )
                      }
                      className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
                    >
                      PNG 1×
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCanvasPng(
                          panelSheetCanvas,
                          `ui_panels_3x2_${bgMode}_${UI_SHEET_W * 4}x${UI_SHEET_H * 4}_4x.png`,
                          4
                        )
                      }
                      className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
                    >
                      PNG 4×
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCanvasPng(
                          panelSheetCanvas,
                          `ui_panels_3x2_${bgMode}_${UI_SHEET_W * 8}x${UI_SHEET_H * 8}_8x.png`,
                          8
                        )
                      }
                      className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
                    >
                      PNG 8×
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCanvasSvg(panelSheetCanvas, `ui_panels_3x2_${bgMode}.svg`, 1)
                      }
                      className="px-2.5 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 cursor-pointer transition-colors"
                    >
                      SVG
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        downloadBlob(
                          new Blob([JSON.stringify(buildGameUiMetadata(), null, 2)], {
                            type: 'application/json;charset=utf-8',
                          }),
                          'magic_and_machines_ui_panels_9slice.json'
                        )
                      }
                      className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-[#cbd5e1] cursor-pointer transition-colors"
                    >
                      JSON
                    </button>
                  </>
                )}
              </div>
            </div>
          </section>

          {/* Bottom-Left: Sheet-Specific Interactive Grid / Test Bench */}
          {activeSheet === 'cursors' ? (
            <CursorSelectorGrid
              selectedId={selectedCursor.id}
              onSelect={setSelectedCursorId}
            />
          ) : activeSheet === 'banners' ? (
            <BannerSelectorList
              selectedId={selectedBanner.id}
              onSelect={setSelectedBannerId}
            />
          ) : activeSheet === 'him_logo' ? (
            <HimLogoSelectorRow
              selectedId={selectedHimLogo.id}
              onSelect={setSelectedHimLogoId}
            />
          ) : activeSheet === 'game_icon' ? (
            <SplitLogoSelectorRow
              selectedId={selectedSplitLogo.id}
              onSelect={setSelectedSplitLogoId}
            />
          ) : activeSheet === 'logo' ? (
            <TitleLogoSelectorGrid
              selectedId={selectedLogoPart.id}
              onSelect={setSelectedLogoPartId}
            />
          ) : activeSheet === 'tooltip' ? (
            <TooltipSelectorGrid
              selectedId={selectedTooltip.id}
              onSelect={setSelectedTooltipId}
            />
          ) : activeSheet === 'bench' ? (
            <BenchSlotSelectorGrid
              faction={benchFaction}
              selectedKey={selectedBenchSlot.key}
              onSelect={setSelectedBenchSlotKey}
            />
          ) : activeSheet === 'factions' ? (
            <FactionSelectorRow
              faction={factionCrest}
              selectedId={selectedFactionVariant.id}
              onSelect={setSelectedFactionId}
            />
          ) : activeSheet === 'synergy' ? (
            <SynergySelectorGrid
              faction={synergyFaction}
              selectedId={selectedSynergy.id}
              onSelect={setSelectedSynergyId}
            />
          ) : activeSheet === 'icons' ? (
            <IconSelectorGrids selectedId={selectedIcon.id} onSelect={setSelectedIconId} />
          ) : activeSheet === 'buttons' ? (
            <>
              {/* Live Interactive Hover / Press Test Bench */}
              <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MousePointerClick className="w-4 h-4 text-[#F2C28D]" />
                    <span className="text-xs font-bold text-white">
                      Interactive State Test Bench
                    </span>
                    <span className="text-[11px] text-[#8A84A8]">
                      Hover &amp; hold click to feel the 1px press shift
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBenchDisabled((v) => !v)}
                    className={`px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                      benchDisabled
                        ? 'bg-[#4B475C]/40 border-[#8A84A8] text-[#E8E0D0]'
                        : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    {benchDisabled ? 'Disabled: ON' : 'Disabled: OFF'}
                  </button>
                </div>

                <div className="rounded-lg bg-[#14102A] border border-[#2A2347] p-5 flex flex-wrap items-center justify-center gap-4">
                  <InteractivePixelButton
                    variant="primary"
                    nativeW={84}
                    nativeH={20}
                    scale={2}
                    disabled={benchDisabled}
                    ariaLabel="Test primary peach button"
                  />
                  <InteractivePixelButton
                    variant="secondary"
                    nativeW={84}
                    nativeH={20}
                    scale={2}
                    disabled={benchDisabled}
                    ariaLabel="Test secondary purple button"
                  />
                  <InteractivePixelButton
                    variant="danger"
                    nativeW={84}
                    nativeH={20}
                    scale={2}
                    disabled={benchDisabled}
                    ariaLabel="Test danger muted red button"
                  />
                  <div className="h-7 w-px bg-[#2A2347] mx-1 hidden sm:block" />
                  <InteractivePixelButton
                    variant="icon"
                    nativeW={20}
                    nativeH={20}
                    scale={2}
                    disabled={benchDisabled}
                    ariaLabel="Test square icon button"
                  />
                  <InteractivePixelButton
                    variant="close"
                    nativeW={20}
                    nativeH={20}
                    scale={2}
                    ariaLabel="Test close button with X"
                  />
                </div>
              </section>

              {/* Row-by-Row Quick Selector */}
              <section className="space-y-3">
                {buttonRowGroups.map((group) => (
                  <div
                    key={group.title}
                    className="bg-[#181d29] border border-[#262e40] rounded-xl p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between text-[11px] px-1">
                      <span className="font-semibold text-[#E8E0D0]">{group.title}</span>
                      <span className="font-mono text-[#64748b]">{group.size}px</span>
                    </div>
                    <div
                      className={
                        group.items.length === 4
                          ? 'grid grid-cols-2 sm:grid-cols-4 gap-2'
                          : 'grid grid-cols-4 sm:grid-cols-7 gap-2'
                      }
                    >
                      {group.items.map((btn) => {
                        const active = btn.id === selectedBtn.id;
                        return (
                          <button
                            key={btn.id}
                            type="button"
                            onClick={() => setSelectedBtnId(btn.id)}
                            className={`p-2 rounded-lg border transition-colors cursor-pointer flex flex-col items-center gap-1.5 ${
                              active
                                ? 'bg-[#201b36] border-[#F2C28D] ring-1 ring-[#F2C28D]/40'
                                : 'bg-[#12161f] border-[#262e40] hover:border-[#3B3360]'
                            }`}
                          >
                            <div className="w-full py-2 rounded bg-[#14102A] flex items-center justify-center overflow-hidden">
                              <DirectCanvas
                                source={btn.drawFn()}
                                scale={btn.width === 64 ? 1.5 : 2}
                              />
                            </div>
                            <span
                              className={`text-[10px] font-medium capitalize truncate w-full text-center ${
                                active ? 'text-[#F2C28D]' : 'text-[#94a3b8]'
                              }`}
                            >
                              {btn.variant === 'close' ? `X ${btn.state}` : btn.state}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </section>
            </>
          ) : (
            <section className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {GAME_UI_PANELS.map((panel) => {
                const active = panel.id === selectedPanel.id;
                return (
                  <button
                    key={panel.id}
                    type="button"
                    onClick={() => setSelectedPanelId(panel.id)}
                    className={`text-left p-3 rounded-xl border transition-colors cursor-pointer flex flex-col items-center gap-2.5 ${
                      active
                        ? 'bg-[#201b36] border-[#F2C28D] ring-1 ring-[#F2C28D]/40'
                        : 'bg-[#181d29] border-[#262e40] hover:border-[#3B3360]'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between text-[11px]">
                      <span
                        className={`font-mono font-bold ${
                          active ? 'text-[#F2C28D]' : 'text-[#8A84A8]'
                        }`}
                      >
                        0{panel.index}
                      </span>
                      <span className="font-mono text-[10px] text-[#64748b]">48×48</span>
                    </div>
                    <div className="w-full py-2.5 rounded-lg bg-[#14102A] flex items-center justify-center">
                      <DirectCanvas source={panel.drawFn()} scale={1.5} />
                    </div>
                    <div className="w-full">
                      <div className="text-xs font-semibold text-white truncate">{panel.name}</div>
                      <div className="flex items-center justify-between mt-0.5 text-[10px] text-[#8A84A8] font-mono">
                        <span className="inline-flex items-center gap-1">
                          <span
                            className="w-2 h-2 inline-block border border-white/20"
                            style={{ backgroundColor: panel.fillHex }}
                          />
                          {panel.fillHex}
                        </span>
                        <span>
                          {panel.slice.left}/{panel.slice.top}px
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </section>
          )}
        </div>

        {/* Right: Selected Asset Zoom Inspector + Live 9-Slice Stretch Tester */}
        <div className="lg:col-span-5 space-y-5">
          {activeSheet === 'cursors' ? (
            <CursorInspectorColumn
              selectedCursor={selectedCursor}
              onSelectId={setSelectedCursorId}
            />
          ) : activeSheet === 'banners' ? (
            <BannerInspectorColumn
              selectedBanner={selectedBanner}
              onSelectId={setSelectedBannerId}
            />
          ) : activeSheet === 'him_logo' ? (
            <HimLogoInspectorColumn
              selectedVariant={selectedHimLogo}
              onSelectId={setSelectedHimLogoId}
            />
          ) : activeSheet === 'game_icon' ? (
            <SplitLogoInspectorColumn
              selectedVariant={selectedSplitLogo}
              onSelectId={setSelectedSplitLogoId}
            />
          ) : activeSheet === 'logo' ? (
            <TitleLogoInspectorColumn selectedPart={selectedLogoPart} />
          ) : activeSheet === 'tooltip' ? (
            <TooltipInspectorColumn selectedPiece={selectedTooltip} />
          ) : activeSheet === 'bench' ? (
            <BenchInspectorColumn
              selectedSlot={selectedBenchSlot}
              onSelectKey={setSelectedBenchSlotKey}
            />
          ) : activeSheet === 'factions' ? (
            <FactionInspectorColumn
              selectedVariant={selectedFactionVariant}
              onSelectId={setSelectedFactionId}
            />
          ) : activeSheet === 'synergy' ? (
            <SynergyInspectorColumn
              selectedIcon={selectedSynergy}
              onSelectId={setSelectedSynergyId}
            />
          ) : activeSheet === 'icons' ? (
            <IconInspectorColumn selectedIcon={selectedIcon} />
          ) : activeSheet === 'buttons' ? (
            <>
              {/* Selected Button Inspector */}
              <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-mono text-[#F2C28D] mb-0.5">
                      FRAME {String(selectedBtn.index).padStart(2, '0')} / {GAME_UI_BUTTONS.length}{' '}
                      · ({selectedBtn.sheetX}, {selectedBtn.sheetY}) · {selectedBtn.width}×
                      {selectedBtn.height}px
                    </div>
                    <h2 className="text-lg font-bold text-white">{selectedBtn.name}</h2>
                    <p className="text-xs text-[#94a3b8] mt-0.5">{selectedBtn.rowLabel}</p>
                  </div>
                  {!selectedBtn.hasCloseCross && (
                    <button
                      type="button"
                      onClick={() => setShowInspectorGuides((v) => !v)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors shrink-0 ${
                        showInspectorGuides
                          ? 'bg-[#2EE6D0]/15 border-[#2EE6D0]/45 text-[#2EE6D0]'
                          : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      <Grid3X3 className="w-3 h-3" />
                      <span>Cuts</span>
                    </button>
                  )}
                </div>

                <div className="rounded-lg bg-[#14102A] border border-[#2A2347] p-6 min-h-[150px] flex items-center justify-center">
                  <ZoomSliceCanvas
                    source={selectedBtn.drawFn()}
                    scale={selectedBtn.width === 64 ? 5 : 6}
                    slice={selectedBtn.slice}
                    showGuides={showInspectorGuides}
                    hideInnerGuides={!!selectedBtn.hasCloseCross}
                  />
                </div>

                <p className="text-xs text-[#cbd5e1] leading-relaxed">{selectedBtn.details}</p>

                {/* 9-Slice Inset Metrics */}
                <div className="grid grid-cols-4 gap-2 text-center">
                  {(
                    [
                      { label: 'Left', val: selectedBtn.slice.left },
                      { label: 'Right', val: selectedBtn.slice.right },
                      { label: 'Top', val: selectedBtn.slice.top },
                      { label: 'Bottom', val: selectedBtn.slice.bottom },
                    ] as const
                  ).map((inset) => (
                    <div
                      key={inset.label}
                      className="bg-[#12161f] border border-[#262e40] rounded-lg py-2"
                    >
                      <div className="text-[10px] uppercase tracking-wider text-[#64748b]">
                        {inset.label}
                      </div>
                      <div className="text-xs font-mono font-semibold text-[#2EE6D0] mt-0.5">
                        {inset.val}px
                      </div>
                    </div>
                  ))}
                </div>

                {selectedBtn.state === 'pressed' && (
                  <div className="text-[11px] text-[#F2C28D] bg-[#2A2347]/50 border border-[#3B3360] rounded-lg px-3 py-2">
                    Top row (<span className="font-mono">y = 0</span>) is left empty so swapping
                    Normal → Pressed at the same anchor shifts the button down 1 exact pixel.
                  </div>
                )}

                {/* Single Button Export */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      downloadCanvasPng(
                        selectedBtn.drawFn(),
                        `${selectedBtn.id}_${selectedBtn.width}x${selectedBtn.height}_1x.png`,
                        1
                      )
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>1× PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCanvasPng(
                        selectedBtn.drawFn(),
                        `${selectedBtn.id}_${selectedBtn.width}x${selectedBtn.height}_4x.png`,
                        4
                      )
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>4× PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCanvasSvg(
                        selectedBtn.drawFn(),
                        `${selectedBtn.id}_${selectedBtn.width}x${selectedBtn.height}.svg`,
                        1
                      )
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-semibold text-emerald-300 cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>SVG</span>
                  </button>
                </div>
              </section>

              {/* Live 9-Slice Button Stretch Tester */}
              <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Maximize2 className="w-4 h-4 text-[#F2C28D]" />
                    <h3 className="text-sm font-bold text-white">Live 9-Slice Stretch Test</h3>
                  </div>
                  <span className="text-[11px] font-mono text-[#8A84A8]">
                    {stretchedBtnCanvas.width}×{stretchedBtnCanvas.height}px (2× view)
                  </span>
                </div>

                {!isSelectedSquare && (
                  <div className="flex flex-wrap gap-1.5">
                    {BTN_STRETCH_PRESETS.map((preset) => {
                      const isActive = btnStretchW === preset.w && btnStretchH === preset.h;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setBtnStretchW(preset.w);
                            setBtnStretchH(preset.h);
                          }}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                            isActive
                              ? 'bg-[#2A2347] border-[#F2C28D] text-[#F2C28D]'
                              : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                          }`}
                        >
                          {preset.label}{' '}
                          <span className="font-mono text-[10px] opacity-75">
                            {preset.w}×{preset.h}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="rounded-lg bg-[#14102A] border border-[#2A2347] p-5 min-h-[120px] flex items-center justify-center overflow-x-auto">
                  <DirectCanvas
                    source={stretchedBtnCanvas}
                    scale={2}
                    className="max-w-full h-auto"
                  />
                </div>

                {isSelectedSquare ? (
                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#94a3b8]">Square Size</span>
                      <span className="font-mono text-white">
                        {stretchedBtnCanvas.width}×{stretchedBtnCanvas.height}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={56}
                      step={2}
                      value={Math.max(20, Math.min(56, btnStretchW))}
                      onChange={(e) => setBtnStretchW(Number(e.target.value))}
                      className="w-full accent-[#F2C28D] cursor-pointer"
                    />
                  </label>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#94a3b8]">Width</span>
                        <span className="font-mono text-white">{btnStretchW}px</span>
                      </div>
                      <input
                        type="range"
                        min={40}
                        max={196}
                        step={2}
                        value={btnStretchW}
                        onChange={(e) => setBtnStretchW(Number(e.target.value))}
                        className="w-full accent-[#F2C28D] cursor-pointer"
                      />
                    </label>
                    <label className="block space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#94a3b8]">Height</span>
                        <span className="font-mono text-white">{btnStretchH}px</span>
                      </div>
                      <input
                        type="range"
                        min={16}
                        max={48}
                        step={2}
                        value={btnStretchH}
                        onChange={(e) => setBtnStretchH(Number(e.target.value))}
                        className="w-full accent-[#F2C28D] cursor-pointer"
                      />
                    </label>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      downloadCanvasPng(
                        stretchedBtnCanvas,
                        `${selectedBtn.id}_${stretchedBtnCanvas.width}x${stretchedBtnCanvas.height}_1x.png`,
                        1
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      Export {stretchedBtnCanvas.width}×{stretchedBtnCanvas.height} PNG
                    </span>
                  </button>
                </div>
              </section>
            </>
          ) : (
            <>
              {/* Selected Panel Inspector */}
              <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-mono text-[#F2C28D] mb-0.5">
                      FRAME 0{selectedPanel.index} / 06 · ROW {selectedPanel.row + 1}, COL{' '}
                      {selectedPanel.col + 1}
                    </div>
                    <h2 className="text-lg font-bold text-white">{selectedPanel.name}</h2>
                    <p className="text-xs text-[#94a3b8] mt-0.5">{selectedPanel.usage}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowInspectorGuides((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors shrink-0 ${
                      showInspectorGuides
                        ? 'bg-[#2EE6D0]/15 border-[#2EE6D0]/45 text-[#2EE6D0]'
                        : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    <Grid3X3 className="w-3 h-3" />
                    <span>Cuts</span>
                  </button>
                </div>

                <div className="rounded-lg bg-[#14102A] border border-[#2A2347] p-5 flex items-center justify-center">
                  <ZoomSliceCanvas
                    source={selectedPanel.drawFn()}
                    scale={4}
                    slice={selectedPanel.slice}
                    showGuides={showInspectorGuides}
                  />
                </div>

                <p className="text-xs text-[#cbd5e1] leading-relaxed">{selectedPanel.details}</p>

                <div className="grid grid-cols-4 gap-2 text-center">
                  {(
                    [
                      { label: 'Left', val: selectedPanel.slice.left },
                      { label: 'Right', val: selectedPanel.slice.right },
                      { label: 'Top', val: selectedPanel.slice.top },
                      { label: 'Bottom', val: selectedPanel.slice.bottom },
                    ] as const
                  ).map((inset) => (
                    <div
                      key={inset.label}
                      className="bg-[#12161f] border border-[#262e40] rounded-lg py-2"
                    >
                      <div className="text-[10px] uppercase tracking-wider text-[#64748b]">
                        {inset.label}
                      </div>
                      <div className="text-xs font-mono font-semibold text-[#2EE6D0] mt-0.5">
                        {inset.val}px
                      </div>
                    </div>
                  ))}
                </div>

                {selectedPanel.slice.topNotchWidth && (
                  <div className="text-[11px] text-[#F2C28D] bg-[#2A2347]/50 border border-[#3B3360] rounded-lg px-3 py-2">
                    Centered top notch ({selectedPanel.slice.topNotchWidth}px wide) stays locked at
                    native size while the left &amp; right top edges stretch cleanly.
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      downloadCanvasPng(
                        selectedPanel.drawFn(),
                        `0${selectedPanel.index}_${selectedPanel.id}_48x48_1x.png`,
                        1
                      )
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>1× PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCanvasPng(
                        selectedPanel.drawFn(),
                        `0${selectedPanel.index}_${selectedPanel.id}_48x48_4x.png`,
                        4
                      )
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>4× PNG</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCanvasSvg(
                        selectedPanel.drawFn(),
                        `0${selectedPanel.index}_${selectedPanel.id}_48x48.svg`,
                        1
                      )
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-semibold text-emerald-300 cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>SVG</span>
                  </button>
                </div>
              </section>

              {/* Live 9-Slice Panel Stretch Tester */}
              <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Maximize2 className="w-4 h-4 text-[#F2C28D]" />
                    <h3 className="text-sm font-bold text-white">Live 9-Slice Stretch Test</h3>
                  </div>
                  <span className="text-[11px] font-mono text-[#8A84A8]">
                    {panelStretchW}×{panelStretchH}px (2× view)
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {PANEL_STRETCH_PRESETS.map((preset) => {
                    const isActive = panelStretchW === preset.w && panelStretchH === preset.h;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setPanelStretchW(preset.w);
                          setPanelStretchH(preset.h);
                        }}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#2A2347] border-[#F2C28D] text-[#F2C28D]'
                            : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                        }`}
                      >
                        {preset.label}{' '}
                        <span className="font-mono text-[10px] opacity-75">
                          {preset.w}×{preset.h}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="rounded-lg bg-[#14102A] border border-[#2A2347] p-4 min-h-[210px] flex items-center justify-center overflow-x-auto">
                  <DirectCanvas
                    source={stretchedPanelCanvas}
                    scale={2}
                    className="max-w-full h-auto"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#94a3b8]">Width</span>
                      <span className="font-mono text-white">{panelStretchW}px</span>
                    </div>
                    <input
                      type="range"
                      min={64}
                      max={220}
                      step={2}
                      value={panelStretchW}
                      onChange={(e) => setPanelStretchW(Number(e.target.value))}
                      className="w-full accent-[#F2C28D] cursor-pointer"
                    />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#94a3b8]">Height</span>
                      <span className="font-mono text-white">{panelStretchH}px</span>
                    </div>
                    <input
                      type="range"
                      min={48}
                      max={140}
                      step={2}
                      value={panelStretchH}
                      onChange={(e) => setPanelStretchH(Number(e.target.value))}
                      className="w-full accent-[#F2C28D] cursor-pointer"
                    />
                  </label>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      downloadCanvasPng(
                        stretchedPanelCanvas,
                        `${selectedPanel.id}_${panelStretchW}x${panelStretchH}_1x.png`,
                        1
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-white cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      Export {panelStretchW}×{panelStretchH} PNG
                    </span>
                  </button>
                </div>
              </section>
            </>
          )}

          {/* Optional Collapsible Menu Mood Reference */}
          <section className="bg-[#181d29] border border-[#262e40] rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowRef((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-xs font-medium text-[#cbd5e1] hover:text-white cursor-pointer transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <ImageIcon className="w-3.5 h-3.5 text-[#8A84A8]" />
                <span>Main Menu Style Reference</span>
              </span>
              {showRef ? (
                <ChevronUp className="w-4 h-4 text-[#8A84A8]" />
              ) : (
                <ChevronDown className="w-4 h-4 text-[#8A84A8]" />
              )}
            </button>
            {showRef && (
              <div className="px-4 pb-4">
                <img
                  src="/assets/aistudio/image_f9e94587.png"
                  alt="MAGIC& MACHINES calm night main menu reference"
                  referrerPolicy="no-referrer"
                  className="w-full rounded-lg border border-[#262e40] pixelated block"
                />
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Sheet Palette Bar */}
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">
              Flat Sheet Palette (
              {activeSheet === 'cursors'
                ? 'UI Cursors'
                : activeSheet === 'banners'
                  ? 'Wide Banners'
                  : activeSheet === 'him_logo'
                    ? 'Machine Square Logo'
                    : activeSheet === 'game_icon'
                      ? 'Split Game Icon'
                      : activeSheet === 'logo'
                        ? 'Title Logo'
                        : activeSheet === 'tooltip'
                          ? 'Tooltip Pieces'
                          : activeSheet === 'bench'
                            ? `Bench Strip · ${benchFaction === 'machines' ? 'Machines' : 'Humanity'}`
                            : activeSheet === 'factions'
                              ? 'Faction Emblem'
                              : activeSheet === 'synergy'
                                ? 'Synergies'
                                : activeSheet === 'icons'
                                  ? 'Badges & Icons'
                                  : activeSheet === 'buttons'
                                    ? 'Buttons'
                                    : 'Panels'}
              )
            </h3>
            <p className="text-xs text-[#94a3b8]">
              Strict hard-edge flat shades with zero gradients or anti-aliasing · click any swatch
              to copy
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-mono">
            <span className="px-2.5 py-1 rounded-md bg-[#14102A] border border-[#3B3360] text-[#E8E0D0]">
              {assetColorCount} asset colors
            </span>
            <span
              className={`px-2.5 py-1 rounded-md border ${
                extractedColors.length <= 16
                  ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/40 text-rose-300'
              }`}
            >
              {extractedColors.length} / 16 sheet colors
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
          {currentSwatches.map((swatch) => {
            const copied = copiedHex === swatch.hex;
            return (
              <button
                key={`${swatch.name}-${swatch.hex}`}
                type="button"
                onClick={() => handleCopyHex(swatch.hex)}
                className="flex items-center gap-2.5 p-2 rounded-lg bg-[#12161f] hover:bg-[#1a2030] border border-[#262e40] text-left transition-colors cursor-pointer group"
              >
                <span
                  className="w-7 h-7 rounded-sm shrink-0 border border-white/15"
                  style={{ backgroundColor: swatch.hex }}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold text-white truncate flex items-center justify-between gap-1">
                    <span className="truncate">{swatch.name}</span>
                    {copied ? (
                      <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                    ) : (
                      <Copy className="w-3 h-3 text-[#64748b] opacity-0 group-hover:opacity-100 shrink-0" />
                    )}
                  </div>
                  <div className="text-[10px] font-mono text-[#8A84A8]">
                    {copied ? 'Copied' : swatch.hex}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {activeSheet === 'bench' && (
        <GameUiDiscardSection
          faction={benchFaction}
          bgMode={bgMode}
          showGuides={showGuides}
          onToggleGuides={() => setShowGuides((v) => !v)}
        />
      )}
    </div>
  );
};
