import React, { useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  ArrowLeftRight,
  Check,
  Copy,
  Download,
  Eye,
  Grid3X3,
  Hexagon,
  Layers,
  Pause,
  Play,
  Users,
} from 'lucide-react';
import { BATTLER_UNITS } from '../engine/directionalSprites';
import {
  ENV_CASTLE_TILES,
  ENV_COLS,
  ENV_PALETTE_SWATCHES,
  ENV_ROWS,
  ENV_SHEET_H,
  ENV_SHEET_W,
  ENV_TILE_SIZE,
  EnvPaletteSwatch,
  EnvSheetBgMode,
  EnvTileDef,
  buildCastleGroundsMetadata,
  makeCastleGroundsSheet,
} from '../engine/environmentTiles';
import {
  ASH_COLS,
  ASH_PALETTE_SWATCHES,
  ASH_ROWS,
  ASH_SHEET_H,
  ASH_SHEET_W,
  ENV_ASHEN_CLEARING_TILES,
  buildAshenClearingMetadata,
  makeAshenClearingSheet,
} from '../engine/ashenClearingTiles';
import {
  ENV_HEX_OVERLAY_TILES,
  OVERLAY_COLS,
  OVERLAY_PALETTE_SWATCHES,
  OVERLAY_ROWS,
  OVERLAY_SHEET_H,
  OVERLAY_SHEET_W,
  buildHexOverlaysMetadata,
  makeHexOverlaysSheet,
} from '../engine/hexOverlayTiles';
import {
  ENV_KEEP_PIECES,
  GATEHOUSE_FRAMES,
  GATEHOUSE_SHEET_H,
  GATEHOUSE_SHEET_W,
  GatehouseAnimMode,
  KEEP_COLS,
  KEEP_PALETTE_SWATCHES,
  KEEP_PIECE_SIZE,
  KEEP_ROWS,
  KEEP_SHEET_H,
  KEEP_SHEET_W,
  KeepJointOpenings,
  buildGatehouseMetadata,
  buildKeepPiecesMetadata,
  drawGatehouseStateCanvas,
  drawKeepPieceForBoard,
  getGatehouseFramesForMode,
  makeGatehouseStateSheet,
  makeKeepPiecesSheet,
} from '../engine/castleKeepPieces';
import {
  BATTLEFIELD_H,
  BATTLEFIELD_MIRROR_SUM,
  BATTLEFIELD_ORIGIN_X,
  BATTLEFIELD_ORIGIN_Y,
  BATTLEFIELD_W,
  MapSideLayout,
  makeBattlefieldOuterTerrainCanvas,
  mirrorCanvasHorizontal,
} from '../engine/battlefieldOuterTerrain';
import {
  CRASH_PALETTE_SWATCHES,
  ENV_CRASH_SITE_TILES,
  buildCrashSiteMetadata,
  makeCrashSiteSheet,
} from '../engine/robotCrashSiteTiles';
import {
  CRASH_PIECE_COLS,
  CRASH_PIECE_PALETTE_SWATCHES,
  CRASH_PIECE_ROWS,
  CRASH_PIECE_SHEET_H,
  CRASH_PIECE_SHEET_W,
  CRASH_PIECE_SIZE,
  ENV_CRASH_PIECES,
  buildCrashPiecesMetadata,
  drawCrashPieceForBoard,
  makeCrashPiecesSheet,
} from '../engine/robotCrashPieces';
import { drawOuterWreckFlickerLights } from '../engine/battlefieldAmbience';
import {
  PORTAL_COLS,
  PORTAL_FRAMES,
  PORTAL_FRAME_SIZE,
  PORTAL_PALETTE_SWATCHES,
  PORTAL_ROWS,
  PORTAL_SHEET_H,
  PORTAL_SHEET_W,
  PortalAnimMode,
  TIME_PORTAL_FRAMES,
  buildTimePortalMetadata,
  drawTimePortalStateFrameCanvas,
  getTimePortalFramesForMode,
  makeTimePortalSheet,
  makeTimePortalStateSheet,
} from '../engine/timePortalSprite';
import {
  ENV_TRAINING_TILES,
  TRAINING_COLS,
  TRAINING_PALETTE_SWATCHES,
  TRAINING_ROWS,
  TRAINING_SHEET_H,
  TRAINING_SHEET_W,
  TRAINING_TILE_SIZE,
  buildTrainingTilesMetadata,
  makeTrainingTilesSheet,
} from '../engine/trainingGroundsTiles';
import {
  drawTargetDummyDirectional,
  drawTargetDummyShadowCanvas,
} from '../engine/targetDummySprites';
import { extractPaletteColors } from '../engine/pixel';
import { canvasToPngBlob, canvasToSvgBlob, downloadBlob } from '../engine/svgExport';
import { DirectCanvas, downloadCanvasPng, downloadCanvasSvg } from './SpriteCanvas';

export type EnvTilesetId =
  | 'castle_keep_pieces'
  | 'castle_gatehouse'
  | 'crash_pieces'
  | 'time_portal'
  | 'hex_overlays'
  | 'ashen_clearing'
  | 'crash_site'
  | 'castle_grounds'
  | 'training_tiles';

interface TilesetConfig {
  id: EnvTilesetId;
  shortName: string;
  badgeText: string;
  heading: string;
  subtitle: React.ReactNode;
  accentTextClass: string;
  accentBgActiveClass: string;
  guideStrokeRgba: string;
  zipFileName: string;
  filePrefix: string;
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
  sheetW: number;
  sheetH: number;
  layoutTag: string;
  layoutLabel: string;
  allowsSampleUnits: boolean;
  boardPreviewSubtitle: string;
  tiles: EnvTileDef[];
  swatches: EnvPaletteSwatch[];
  makeSheet: (bg: EnvSheetBgMode) => HTMLCanvasElement;
  buildMetadata: () =>
    | ReturnType<typeof buildKeepPiecesMetadata>
    | ReturnType<typeof buildGatehouseMetadata>
    | ReturnType<typeof buildCrashPiecesMetadata>
    | ReturnType<typeof buildTimePortalMetadata>
    | ReturnType<typeof buildHexOverlaysMetadata>
    | ReturnType<typeof buildAshenClearingMetadata>
    | ReturnType<typeof buildCastleGroundsMetadata>
    | ReturnType<typeof buildCrashSiteMetadata>
    | ReturnType<typeof buildTrainingTilesMetadata>;
  rowHeaders: Array<{ row: number; title: string; subtitle: string }>;
}

const TILESET_CONFIGS: Record<EnvTilesetId, TilesetConfig> = {
  castle_keep_pieces: {
    id: 'castle_keep_pieces',
    shortName: 'Castle Keep Wall',
    badgeText: 'Environment Pieces · 2.5D Castle Keep Wall & Ground Fillers',
    heading: '2.5D Castle Keep Wall & Hex-Gap Ground Sheet (4×3 · 12 Pieces)',
    subtitle: (
      <>
        2.5D 3/4 top-down sandstone keep architecture (<code className="text-[#cbd5e1]">#8A7F6A</code> /{' '}
        <code className="text-[#cbd5e1]">#5E5648</code>) with gold accents (
        <code className="text-[#E0B050]">#E0B050</code>), royal blue banners (
        <code className="text-[#7fa0e8]">#3A5BA0</code>), warm brown wood (
        <code className="text-[#cbd5e1]">#6B4A2E</code>), and Row 3 ground-only hex-gap connectors
        that fill every perimeter valley without covering any hex. No units.
      </>
    ),
    accentTextClass: 'text-[#E0B050]',
    accentBgActiveClass: 'bg-[#E0B050]/15 border-[#E0B050]/45 text-[#E0B050]',
    guideStrokeRgba: 'rgba(224, 176, 80, 0.95)',
    zipFileName: 'castle-keep-wall-pieces-4x3.zip',
    filePrefix: 'castle_keep_wall',
    cols: KEEP_COLS,
    rows: KEEP_ROWS,
    cellW: KEEP_PIECE_SIZE,
    cellH: KEEP_PIECE_SIZE,
    sheetW: KEEP_SHEET_W,
    sheetH: KEEP_SHEET_H,
    layoutTag: '4x3',
    layoutLabel: '4×3',
    allowsSampleUnits: false,
    boardPreviewSubtitle:
      'Unified 2.5D connected battlefield: pushed-back seam-welded castle keep, center gate road, gardens with critters, ash rim, crash debris & dormant Time Portal (zero outer hexes)',
    tiles: ENV_KEEP_PIECES,
    swatches: KEEP_PALETTE_SWATCHES,
    makeSheet: makeKeepPiecesSheet,
    buildMetadata: buildKeepPiecesMetadata,
    rowHeaders: [
      {
        row: 0,
        title: 'Row 1 · 2.5D Corner Towers, East Gatehouse & Straight Wall',
        subtitle: '1 NW Tower · 2 SW Tower · 3 East Gatehouse · 4 Straight Wall',
      },
      {
        row: 1,
        title: 'Row 2 · 2.5D Flank Wall, Turret, Rampart & Banners',
        subtitle: '5 Vertical Wall · 6 Round Turret · 7 Flat Rampart Edge · 8 Two Royal Blue Banners',
      },
      {
        row: 2,
        title: 'Row 3 · Hex-Gap Ground Connectors (Just Ground, Zero Hex Cover)',
        subtitle: '9 Left Pocket · 10 Gate Apron · 11 North Valleys · 12 South Valleys',
      },
    ],
  },
  castle_gatehouse: {
    id: 'castle_gatehouse',
    shortName: 'Castle Gatehouse',
    badgeText: 'Animated Object Sprite Sheet · Gatehouse Sequence',
    heading: '2.5D Castle Gatehouse Animation Sheet (8×1 · 8 Frames)',
    subtitle: (
      <>
        2.5D twin-bastion East-facing Castle Gatehouse (64×64, outline-free) cycling through
        Opening, Active Open Loop, and Closing sequences as allied units march onto the battlefield.
      </>
    ),
    accentTextClass: 'text-[#E0B050]',
    accentBgActiveClass: 'bg-[#E0B050]/15 border-[#E0B050]/45 text-[#E0B050]',
    guideStrokeRgba: 'rgba(224, 176, 80, 0.95)',
    zipFileName: 'castle-gatehouse-8x1.zip',
    filePrefix: 'castle_gatehouse',
    cols: GATEHOUSE_FRAMES,
    rows: 1,
    cellW: KEEP_PIECE_SIZE,
    cellH: KEEP_PIECE_SIZE,
    sheetW: GATEHOUSE_SHEET_W,
    sheetH: GATEHOUSE_SHEET_H,
    layoutTag: '8x1',
    layoutLabel: '8×1',
    allowsSampleUnits: false,
    boardPreviewSubtitle:
      'Live Castle Gatehouse mounted in the connected battlefield keep wall, animating in Opening, Open Loop, or Closing sequence',
    tiles: getGatehouseFramesForMode('opening'),
    swatches: KEEP_PALETTE_SWATCHES,
    makeSheet: (bg) => makeGatehouseStateSheet('opening', bg),
    buildMetadata: () => buildGatehouseMetadata('opening'),
    rowHeaders: [
      {
        row: 0,
        title: 'Single-Row Gatehouse Sequence · Frames 1–8 Left to Right (64×64 Cells)',
        subtitle: 'Opening oak doors & lifting portcullis · Golden courtyard light · Closing slam',
      },
    ],
  },
  crash_pieces: {
    id: 'crash_pieces',
    shortName: 'Crash Site Pieces',
    badgeText: 'Environment Pieces · Robot Crash Site Wreckage',
    heading: 'Robot Crash Site Environment Pieces Sheet (4×2 · 8 Pieces)',
    subtitle: (
      <>
        Calm, silent 2.5D wreckage directly styled after the Machines faction units (E-403 armor
        petals, RZR saw-rotors & sirens, Z4P copper coils, Strider hulls, and UFO cockpits): slate-teal
        chassis (<code className="text-[#cbd5e1]">#16313E</code>–
        <code className="text-[#cbd5e1]">#73B7C4</code>), outline-free ground-contact blending into{' '}
        <code className="text-[#cbd5e1]">#1F3A40</code>, and sparse{' '}
        <code className="text-[#2EE6D0]">#2EE6D0</code> sparks/beacons. No units.
      </>
    ),
    accentTextClass: 'text-[#2EE6D0]',
    accentBgActiveClass: 'bg-[#2EE6D0]/15 border-[#2EE6D0]/45 text-[#2EE6D0]',
    guideStrokeRgba: 'rgba(46, 230, 208, 0.95)',
    zipFileName: 'robot-crash-site-pieces-4x2.zip',
    filePrefix: 'robot_crash_pieces',
    cols: CRASH_PIECE_COLS,
    rows: CRASH_PIECE_ROWS,
    cellW: CRASH_PIECE_SIZE,
    cellH: CRASH_PIECE_SIZE,
    sheetW: CRASH_PIECE_SHEET_W,
    sheetH: CRASH_PIECE_SHEET_H,
    layoutTag: '4x2',
    layoutLabel: '4×2',
    allowsSampleUnits: false,
    boardPreviewSubtitle:
      'All 8 machine-unit-styled Crash Site pieces, scattered robot scraps, broken machine wrecks, and West-facing Time Portal framing the compact connected 2.5D battlefield',
    tiles: ENV_CRASH_PIECES,
    swatches: CRASH_PIECE_PALETTE_SWATCHES,
    makeSheet: makeCrashPiecesSheet,
    buildMetadata: buildCrashPiecesMetadata,
    rowHeaders: [
      {
        row: 0,
        title: 'Row 1 · Hull Plate, Smashed Gear, Crumpled Panel & Pipes',
        subtitle: '1 Broken Hull Plate · 2 Smashed Gear · 3 Crumpled Panel · 4 Pipes & Cables',
      },
      {
        row: 1,
        title: 'Row 2 · Cockpit Wreck, Scrap Pile, Antenna & Crater Rim',
        subtitle: '5 Cockpit Fragment · 6 Scrap Pile · 7 Broken Antenna · 8 Cracked Crater Rim',
      },
    ],
  },
  time_portal: {
    id: 'time_portal',
    shortName: 'Time Portal (8f)',
    badgeText: 'Animated Object Sprite Sheet · Dormant Loop',
    heading: 'Half-Broken Time Portal Sprite Sheet (8×1 · 8 Frames)',
    subtitle: (
      <>
        Monumental 2.5D West-facing (board-facing) shattered double-arch monolith (128×128,
        outline-free) with copper-coil buttresses, jagged top-crown steel teeth, diagonal east spire,
        and dead dark interior (zero swirl). Dormant loop: faint{' '}
        <code className="text-[#2EE6D0]">#2EE6D0</code> spark crawls cracks F1→F8 with a broken-edge
        blink on Frame 5.
      </>
    ),
    accentTextClass: 'text-[#2EE6D0]',
    accentBgActiveClass: 'bg-[#2EE6D0]/15 border-[#2EE6D0]/45 text-[#2EE6D0]',
    guideStrokeRgba: 'rgba(46, 230, 208, 0.95)',
    zipFileName: 'half-broken-time-portal-8x1.zip',
    filePrefix: 'half_broken_time_portal',
    cols: PORTAL_COLS,
    rows: PORTAL_ROWS,
    cellW: PORTAL_FRAME_SIZE,
    cellH: PORTAL_FRAME_SIZE,
    sheetW: PORTAL_SHEET_W,
    sheetH: PORTAL_SHEET_H,
    layoutTag: '8x1',
    layoutLabel: '8×1',
    allowsSampleUnits: false,
    boardPreviewSubtitle:
      'Monumental 128×128 West-facing Half-Broken Time Portal anchored live in its dormant 8-frame loop facing the right edge of the connected battlefield',
    tiles: TIME_PORTAL_FRAMES,
    swatches: PORTAL_PALETTE_SWATCHES,
    makeSheet: makeTimePortalSheet,
    buildMetadata: buildTimePortalMetadata,
    rowHeaders: [
      {
        row: 0,
        title: 'Single-Row Dormant Loop · Frames 1–8 Left to Right (128×128 Cells)',
        subtitle: '2.5D outline-free double-arch monolith · Crawling crack spark (F1→F8) + edge blink (F5)',
      },
    ],
  },
  hex_overlays: {
    id: 'hex_overlays',
    shortName: 'Hex Overlays',
    badgeText: 'Game Overlay Sheet · Pointy-Top Hex States',
    heading: 'Game Overlay Hex Sheet (4×2 · 8 Overlays)',
    subtitle: (
      <>
        Same 48×48 pointy-top hex footprint as ground tiles, rendered as crisp hard-edged pixel art
        on black: soft gold placement, white hover, bright gold selection, soft green move, red
        target, faint red range, faint purple dotted enemy ghost, and dim red blocked cross. No text.
      </>
    ),
    accentTextClass: 'text-sky-300',
    accentBgActiveClass: 'bg-sky-400/15 border-sky-400/40 text-sky-300',
    guideStrokeRgba: 'rgba(125, 211, 252, 0.92)',
    zipFileName: 'hex-overlays-sheet-4x2.zip',
    filePrefix: 'hex_overlays',
    cols: OVERLAY_COLS,
    rows: OVERLAY_ROWS,
    cellW: ENV_TILE_SIZE,
    cellH: ENV_TILE_SIZE,
    sheetW: OVERLAY_SHEET_W,
    sheetH: OVERLAY_SHEET_H,
    layoutTag: '4x2',
    layoutLabel: '4×2',
    allowsSampleUnits: false,
    boardPreviewSubtitle:
      'All 8 hex overlays composited pixel-for-pixel onto the neutral ash (#3A3A42) ground',
    tiles: ENV_HEX_OVERLAY_TILES,
    swatches: OVERLAY_PALETTE_SWATCHES,
    makeSheet: makeHexOverlaysSheet,
    buildMetadata: buildHexOverlaysMetadata,
    rowHeaders: [
      {
        row: 0,
        title: 'Row 1 · Deployment, Cursor & Move States',
        subtitle: '1 Placement Zone · 2 Hover · 3 Selected Unit · 4 Valid Move',
      },
      {
        row: 1,
        title: 'Row 2 · Combat, Ghost & Blocked States',
        subtitle: '5 Attack Target · 6 Attack Range · 7 Enemy Ghost · 8 Danger / Blocked',
      },
    ],
  },
  ashen_clearing: {
    id: 'ashen_clearing',
    shortName: 'Ashen Clearing',
    badgeText: 'Environment Tileset · Ashen Clearing',
    heading: 'Ashen Clearing Hex Tile Set (4×2 · 8 Tiles)',
    subtitle: (
      <>
        Pointy-top chunky pixel hexagons with subtle{' '}
        <code className="text-[#cbd5e1]">#2E2F37</code> 1px outlines, neutral ash gray ground (
        <code className="text-[#cbd5e1]">#3A3A42</code>), tiny specks of ash, sparse muted ember
        dots (<code className="text-[#e08b60]">#AE562C</code>), and small pebbles. Low contrast,
        no units.
      </>
    ),
    accentTextClass: 'text-amber-300',
    accentBgActiveClass: 'bg-amber-400/15 border-amber-400/40 text-amber-300',
    guideStrokeRgba: 'rgba(252, 211, 77, 0.92)',
    zipFileName: 'ashen-clearing-hex-tileset-4x2.zip',
    filePrefix: 'ashen_clearing',
    cols: ASH_COLS,
    rows: ASH_ROWS,
    cellW: ENV_TILE_SIZE,
    cellH: ENV_TILE_SIZE,
    sheetW: ASH_SHEET_W,
    sheetH: ASH_SHEET_H,
    layoutTag: '4x2',
    layoutLabel: '4×2',
    allowsSampleUnits: false,
    boardPreviewSubtitle:
      'Seamless neutral ash gray (#3A3A42) clearing assembled from all 8 subtle tile variations (no units)',
    tiles: ENV_ASHEN_CLEARING_TILES,
    swatches: ASH_PALETTE_SWATCHES,
    makeSheet: makeAshenClearingSheet,
    buildMetadata: buildAshenClearingMetadata,
    rowHeaders: [
      {
        row: 0,
        title: 'Row 1 · Neutral Ash Ground & Specks',
        subtitle: 'Calm #3A3A42 ground with tiny ash specks & sparse pebbles',
      },
      {
        row: 1,
        title: 'Row 2 · Subtle Embers, Pebbles & Ash',
        subtitle: 'Low-contrast ash variations with small pebbles & faint ember dots',
      },
    ],
  },
  crash_site: {
    id: 'crash_site',
    shortName: 'Robot Crash Site',
    badgeText: 'Environment Tileset · Robot Crash Site',
    heading: 'Robot Crash Site Hex Tile Set (4×4 · 16 Tiles)',
    subtitle: (
      <>
        Pointy-top chunky pixel hexagons with subtle{' '}
        <code className="text-[#cbd5e1]">#1E363C</code> 1px outlines, scorched steel-teal ground (
        <code className="text-[#cbd5e1]">#1F3A40</code>–
        <code className="text-[#cbd5e1]">#2C5258</code>), tiny 2–3px metal/bolt/cable/
        <code className="text-[#2EE6D0]">#2EE6D0</code> crack accents, and left-side neutral ash
        gray (<code className="text-[#cbd5e1]">#3A3A42</code>) blends.
      </>
    ),
    accentTextClass: 'text-[#2EE6D0]',
    accentBgActiveClass: 'bg-[#2EE6D0]/15 border-[#2EE6D0]/45 text-[#2EE6D0]',
    guideStrokeRgba: 'rgba(46, 230, 208, 0.95)',
    zipFileName: 'robot-crash-site-hex-tileset-4x4.zip',
    filePrefix: 'robot_crash_site',
    cols: ENV_COLS,
    rows: ENV_ROWS,
    cellW: ENV_TILE_SIZE,
    cellH: ENV_TILE_SIZE,
    sheetW: ENV_SHEET_W,
    sheetH: ENV_SHEET_H,
    layoutTag: '4x4',
    layoutLabel: '4×4',
    allowsSampleUnits: true,
    boardPreviewSubtitle:
      'Neutral ash center (left) → scorched steel-teal floor → dark crash edge (right)',
    tiles: ENV_CRASH_SITE_TILES,
    swatches: CRASH_PALETTE_SWATCHES,
    makeSheet: makeCrashSiteSheet,
    buildMetadata: buildCrashSiteMetadata,
    rowHeaders: [
      {
        row: 0,
        title: 'Row 1 · Plain Steel-Teal Variations',
        subtitle: 'Calm scorched #1F3A40 – #2C5258 ground base',
      },
      {
        row: 1,
        title: 'Row 2 · Small 2–3px Details',
        subtitle: 'Metal plate, hex bolt, scorch mark + teal crack, cable scrap',
      },
      {
        row: 2,
        title: 'Row 3 · Darker Edge Rim',
        subtitle: 'Slightly darker scorched rim framing crash perimeter',
      },
      {
        row: 3,
        title: 'Row 4 · Left-Side Neutral Ash Fade',
        subtitle: 'Progressive #3A3A42 blend into middle of board',
      },
    ],
  },
  castle_grounds: {
    id: 'castle_grounds',
    shortName: 'Castle Grounds',
    badgeText: 'Environment Tileset · The Castle Grounds',
    heading: 'Castle Grounds Hex Tile Set (4×4 · 16 Tiles)',
    subtitle: (
      <>
        Pointy-top chunky pixel hexagons with subtle{' '}
        <code className="text-[#cbd5e1]">#36382C</code> 1px outlines, calm olive-moss tones (
        <code className="text-[#cbd5e1]">#3D3F2F</code>–
        <code className="text-[#cbd5e1]">#4E5239</code>), and progressive right-side neutral ash
        gray (<code className="text-[#cbd5e1]">#3A3A42</code>) blends for board seams.
      </>
    ),
    accentTextClass: 'text-lime-300',
    accentBgActiveClass: 'bg-lime-400/15 border-lime-400/40 text-lime-300',
    guideStrokeRgba: 'rgba(163, 230, 53, 0.95)',
    zipFileName: 'castle-grounds-hex-tileset-4x4.zip',
    filePrefix: 'castle_grounds',
    cols: ENV_COLS,
    rows: ENV_ROWS,
    cellW: ENV_TILE_SIZE,
    cellH: ENV_TILE_SIZE,
    sheetW: ENV_SHEET_W,
    sheetH: ENV_SHEET_H,
    layoutTag: '4x4',
    layoutLabel: '4×4',
    allowsSampleUnits: true,
    boardPreviewSubtitle:
      'Outer edge rim (left) → olive-moss grounds → neutral ash gray center (right)',
    tiles: ENV_CASTLE_TILES,
    swatches: ENV_PALETTE_SWATCHES,
    makeSheet: makeCastleGroundsSheet,
    buildMetadata: buildCastleGroundsMetadata,
    rowHeaders: [
      {
        row: 0,
        title: 'Row 1 · Plain Olive-Moss Variations',
        subtitle: 'Calm #3D3F2F – #4E5239 ground base',
      },
      {
        row: 1,
        title: 'Row 2 · Small 2–3px Details',
        subtitle: 'Flower, pebble cluster, cobble patch, crack',
      },
      {
        row: 2,
        title: 'Row 3 · Darker Edge Rim',
        subtitle: 'Slightly darker rim framing outer castle walls',
      },
      {
        row: 3,
        title: 'Row 4 · Right-Side Neutral Ash Fade',
        subtitle: 'Progressive #3A3A42 blend into middle of board',
      },
    ],
  },
  training_tiles: {
    id: 'training_tiles',
    shortName: 'Training Tiles',
    badgeText: 'Environment Tileset · Training Grounds',
    heading: 'Training Grounds Hex Tiles (4×1 · 100×100 Native)',
    subtitle: (
      <>
        Bright fresh grass (<code className="text-[#a9e04e]">#7FC23A</code> /{' '}
        <code className="text-[#d6f28f]">#A9E04E</code>) pointy-top hexes (R=34, 6px soil bottom edge,
        1px <code className="text-[#cbd5e1]">#302C2E</code> outline) featuring 3 uniform plain grass
        variants plus the worn-dirt Training Tile calibrated for the Target Dummy.
      </>
    ),
    accentTextClass: 'text-lime-300',
    accentBgActiveClass: 'bg-lime-400/15 border-lime-400/40 text-lime-300',
    guideStrokeRgba: 'rgba(169, 224, 78, 0.95)',
    zipFileName: 'training-grounds-hex-tiles-4x1.zip',
    filePrefix: 'training_tiles',
    cols: TRAINING_COLS,
    rows: TRAINING_ROWS,
    cellW: TRAINING_TILE_SIZE,
    cellH: TRAINING_TILE_SIZE,
    sheetW: TRAINING_SHEET_W,
    sheetH: TRAINING_SHEET_H,
    layoutTag: '4x1',
    layoutLabel: '4×1',
    allowsSampleUnits: true,
    boardPreviewSubtitle:
      'Seamless bright plain grass variants (1–3) surrounding the worn-dirt Training Tile with optional Target Dummy',
    tiles: ENV_TRAINING_TILES,
    swatches: TRAINING_PALETTE_SWATCHES,
    makeSheet: makeTrainingTilesSheet,
    buildMetadata: buildTrainingTilesMetadata,
    rowHeaders: [
      {
        row: 0,
        title: 'Row 1 · Plain Grass (3 Variants) & Training Tile',
        subtitle: '1–3 Uniform Bright Grass · 4 Worn Dirt Training Tile (empty center)',
      },
    ],
  },
};

interface EnvSheetCanvasProps {
  sheet: HTMLCanvasElement;
  scale: number;
  showGuides: boolean;
  tiles: EnvTileDef[];
  selectedId: string;
  activeStrokeRgba: string;
  onSelectTile: (tile: EnvTileDef) => void;
}

const EnvSheetCanvas: React.FC<EnvSheetCanvasProps> = ({
  sheet,
  scale,
  showGuides,
  tiles,
  selectedId,
  activeStrokeRgba,
  onSelectTile,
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
      for (const tile of tiles) {
        const ox = tile.sheetX * scale;
        const oy = tile.sheetY * scale;
        const sw = tile.width * scale;
        const sh = tile.height * scale;
        const active = tile.id === selectedId;

        ctx.save();
        ctx.strokeStyle = active ? activeStrokeRgba : 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = active ? 2 : 1;
        ctx.strokeRect(ox - 0.5, oy - 0.5, sw + 1, sh + 1);
        ctx.restore();
      }
    }
  }, [sheet, scale, showGuides, tiles, selectedId, activeStrokeRgba, w, h]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * sheet.width;
    const py = ((e.clientY - rect.top) / rect.height) * sheet.height;

    for (const tile of tiles) {
      if (
        px >= tile.sheetX - 4 &&
        px <= tile.sheetX + tile.width + 4 &&
        py >= tile.sheetY - 4 &&
        py <= tile.sheetY + tile.height + 4
      ) {
        onSelectTile(tile);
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

interface TilePixelZoomCanvasProps {
  source: HTMLCanvasElement;
  scale: number;
  showPixelGrid: boolean;
}

const TilePixelZoomCanvas: React.FC<TilePixelZoomCanvasProps> = ({
  source,
  scale,
  showPixelGrid,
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

    if (showPixelGrid) {
      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 1; x < source.width; x++) {
        const px = x * scale + 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, h);
      }
      for (let y = 1; y < source.height; y++) {
        const py = y * scale + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(w, py);
      }
      ctx.stroke();
      ctx.restore();
    }
  }, [source, scale, showPixelGrid, w, h]);

  return (
    <canvas
      ref={canvasRef}
      width={w}
      height={h}
      className="pixelated block max-w-full h-auto"
      style={{ width: w, height: h }}
    />
  );
};

/**
 * Interactive preview assembling Row 1–4 hex tiles into a compact pointy-top arena flank
 * bridging seamlessly with neutral ash gray (#3A3A42), with optional sample units on top.
 */
const AssembledHexBoardPreview: React.FC<{
  tilesetId: EnvTilesetId;
  showUnits: boolean;
  tileCanvases: Record<string, HTMLCanvasElement>;
  selectedTileId: string;
  activeStrokeRgba: string;
  onSelectTileId: (id: string) => void;
  mapLayout: MapSideLayout;
  portalAnimMode: PortalAnimMode;
  gateAnimMode: GatehouseAnimMode;
}> = ({
  tilesetId,
  showUnits,
  tileCanvases,
  selectedTileId,
  activeStrokeRgba,
  onSelectTileId,
  mapLayout,
  portalAnimMode,
  gateAnimMode,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const boardLayout = useMemo<
    Array<{ col: number; row: number; tileId: string; overlayId?: string; unitId?: string }>
  >(() => {
    const isUnifiedBoard =
      tilesetId === 'castle_keep_pieces' ||
      tilesetId === 'castle_gatehouse' ||
      tilesetId === 'crash_pieces' ||
      tilesetId === 'time_portal';
    if (isUnifiedBoard) {
      // Full 7×10 landscape arena: Castle Grounds (cols 0–2) -> Ashen Clearing (cols 3–6) -> Crash Site (cols 7–9)
      const castleCenterPool = [
        'plain_01',
        'plain_02',
        'detail_flower',
        'plain_03',
        'detail_cobble',
        'detail_pebbles',
        'detail_crack',
      ];
      const ashPool = [
        'ash_clearing_01',
        'ash_clearing_02',
        'ash_clearing_03',
        'ash_clearing_04',
        'ash_clearing_05',
        'ash_clearing_06',
        'ash_clearing_07',
        'ash_clearing_08',
      ];
      const crashCenterPool = [
        'crash_plain_01',
        'crash_detail_plate',
        'crash_plain_02',
        'crash_detail_bolt',
        'crash_detail_scorch',
        'crash_plain_03',
        'crash_detail_cable',
      ];

      const cells: Array<{ col: number; row: number; tileId: string }> = [];
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 10; col++) {
          let tileId = 'plain_01';
          if (col === 0) {
            tileId = row === 0 ? 'edge_north_wall' : row === 6 ? 'edge_south_step' : 'edge_west_flank';
          } else if (col === 1) {
            tileId = row === 0 ? 'edge_north_wall' : castleCenterPool[(row * 3 + col) % castleCenterPool.length];
          } else if (col === 2) {
            tileId = row % 2 === 0 ? 'fade_ash_25' : 'fade_ash_50';
          } else if (col >= 3 && col <= 6) {
            tileId = ashPool[(row * 5 + col * 2) % ashPool.length];
          } else if (col === 7) {
            tileId = row % 2 === 0 ? 'crash_fade_ash_50' : 'crash_fade_ash_25';
          } else if (col === 8) {
            tileId = row === 0 ? 'crash_edge_north_wall' : crashCenterPool[(row * 3 + col) % crashCenterPool.length];
          } else {
            tileId = row === 0 ? 'crash_edge_north_wall' : row === 6 ? 'crash_edge_south_step' : 'crash_edge_east_flank';
          }
          cells.push({ col, row, tileId });
        }
      }
      return cells;
    }

    return tilesetId === 'hex_overlays'
      ? [
          // Row 0
          { col: 0, row: 0, tileId: 'ash_clearing_01', overlayId: 'overlay_placement_zone' },
          { col: 1, row: 0, tileId: 'ash_clearing_02', overlayId: 'overlay_placement_zone' },
          { col: 2, row: 0, tileId: 'ash_clearing_04', overlayId: 'overlay_valid_move' },
          { col: 3, row: 0, tileId: 'ash_clearing_01', overlayId: 'overlay_attack_range' },
          { col: 4, row: 0, tileId: 'ash_clearing_03', overlayId: 'overlay_enemy_ghost' },
          { col: 5, row: 0, tileId: 'ash_clearing_02' },
          // Row 1
          { col: 0, row: 1, tileId: 'ash_clearing_03', overlayId: 'overlay_placement_zone' },
          { col: 1, row: 1, tileId: 'ash_clearing_05', overlayId: 'overlay_selected_unit' },
          { col: 2, row: 1, tileId: 'ash_clearing_01', overlayId: 'overlay_valid_move' },
          { col: 3, row: 1, tileId: 'ash_clearing_06', overlayId: 'overlay_hover' },
          { col: 4, row: 1, tileId: 'ash_clearing_07', overlayId: 'overlay_attack_target' },
          { col: 5, row: 1, tileId: 'ash_clearing_01' },
          // Row 2
          { col: 0, row: 2, tileId: 'ash_clearing_02', overlayId: 'overlay_placement_zone' },
          { col: 1, row: 2, tileId: 'ash_clearing_08', overlayId: 'overlay_valid_move' },
          { col: 2, row: 2, tileId: 'ash_clearing_04', overlayId: 'overlay_danger_blocked' },
          { col: 3, row: 2, tileId: 'ash_clearing_02', overlayId: 'overlay_attack_range' },
          { col: 4, row: 2, tileId: 'ash_clearing_05', overlayId: 'overlay_attack_range' },
          { col: 5, row: 2, tileId: 'ash_clearing_03' },
          // Row 3
          { col: 0, row: 3, tileId: 'ash_clearing_01' },
          { col: 1, row: 3, tileId: 'ash_clearing_06' },
          { col: 2, row: 3, tileId: 'ash_clearing_07', overlayId: 'overlay_danger_blocked' },
          { col: 3, row: 3, tileId: 'ash_clearing_01' },
          { col: 4, row: 3, tileId: 'ash_clearing_08', overlayId: 'overlay_enemy_ghost' },
          { col: 5, row: 3, tileId: 'ash_clearing_04' },
        ]
      : tilesetId === 'ashen_clearing'
        ? [
            // Ashen Clearing: seamless 6x4 arena center using all 8 subtle ash gray (#3A3A42) tiles, no units
            { col: 0, row: 0, tileId: 'ash_clearing_01' },
            { col: 1, row: 0, tileId: 'ash_clearing_02' },
            { col: 2, row: 0, tileId: 'ash_clearing_04' },
            { col: 3, row: 0, tileId: 'ash_clearing_01' },
            { col: 4, row: 0, tileId: 'ash_clearing_03' },
            { col: 5, row: 0, tileId: 'ash_clearing_02' },
            // Row 1
            { col: 0, row: 1, tileId: 'ash_clearing_03' },
            { col: 1, row: 1, tileId: 'ash_clearing_05' },
            { col: 2, row: 1, tileId: 'ash_clearing_01' },
            { col: 3, row: 1, tileId: 'ash_clearing_06' },
            { col: 4, row: 1, tileId: 'ash_clearing_07' },
            { col: 5, row: 1, tileId: 'ash_clearing_01' },
            // Row 2
            { col: 0, row: 2, tileId: 'ash_clearing_02' },
            { col: 1, row: 2, tileId: 'ash_clearing_08' },
            { col: 2, row: 2, tileId: 'ash_clearing_04' },
            { col: 3, row: 2, tileId: 'ash_clearing_02' },
            { col: 4, row: 2, tileId: 'ash_clearing_05' },
            { col: 5, row: 2, tileId: 'ash_clearing_03' },
            // Row 3
            { col: 0, row: 3, tileId: 'ash_clearing_01' },
            { col: 1, row: 3, tileId: 'ash_clearing_06' },
            { col: 2, row: 3, tileId: 'ash_clearing_07' },
            { col: 3, row: 3, tileId: 'ash_clearing_01' },
            { col: 4, row: 3, tileId: 'ash_clearing_08' },
            { col: 5, row: 3, tileId: 'ash_clearing_04' },
          ]
        : tilesetId === 'crash_site'
          ? [
              // Robot Crash Site: Neutral Ash center (left) -> Steel-Teal Crash Floor -> East Crash Rim (right)
              { col: 0, row: 0, tileId: 'crash_fade_ash_95' },
              { col: 1, row: 0, tileId: 'crash_fade_ash_75' },
              { col: 2, row: 0, tileId: 'crash_fade_ash_25' },
              { col: 3, row: 0, tileId: 'crash_plain_02' },
              { col: 4, row: 0, tileId: 'crash_edge_north_wall' },
              { col: 5, row: 0, tileId: 'crash_edge_north_wall' },
              // Row 1
              { col: 0, row: 1, tileId: 'crash_fade_ash_95' },
              { col: 1, row: 1, tileId: 'crash_fade_ash_95' },
              { col: 2, row: 1, tileId: 'crash_fade_ash_50' },
              { col: 3, row: 1, tileId: 'crash_detail_plate', unitId: 'z4p' },
              { col: 4, row: 1, tileId: 'crash_detail_scorch' },
              { col: 5, row: 1, tileId: 'crash_edge_east_flank' },
              // Row 2
              { col: 0, row: 2, tileId: 'crash_fade_ash_95' },
              { col: 1, row: 2, tileId: 'crash_fade_ash_75' },
              { col: 2, row: 2, tileId: 'crash_fade_ash_25', unitId: 'e403' },
              { col: 3, row: 2, tileId: 'crash_detail_bolt' },
              { col: 4, row: 2, tileId: 'crash_plain_01', unitId: 'rzr' },
              { col: 5, row: 2, tileId: 'crash_edge_east_flank' },
              // Row 3
              { col: 0, row: 3, tileId: 'crash_fade_ash_95' },
              { col: 1, row: 3, tileId: 'crash_fade_ash_75' },
              { col: 2, row: 3, tileId: 'crash_fade_ash_50' },
              { col: 3, row: 3, tileId: 'crash_plain_03' },
              { col: 4, row: 3, tileId: 'crash_detail_cable' },
              { col: 5, row: 3, tileId: 'crash_edge_south_step' },
            ]
          : tilesetId === 'training_tiles'
            ? [
                // Training Grounds: uniform bright plain grass variants surrounding central training_tile
                { col: 0, row: 0, tileId: 'plain_grass_01' },
                { col: 1, row: 0, tileId: 'plain_grass_02' },
                { col: 2, row: 0, tileId: 'plain_grass_03' },
                { col: 3, row: 0, tileId: 'plain_grass_01' },
                // Row 1
                { col: 0, row: 1, tileId: 'plain_grass_03' },
                { col: 1, row: 1, tileId: 'plain_grass_01' },
                { col: 2, row: 1, tileId: 'training_tile', unitId: 'target_dummy' },
                { col: 3, row: 1, tileId: 'plain_grass_02' },
                // Row 2
                { col: 0, row: 2, tileId: 'plain_grass_02' },
                { col: 1, row: 2, tileId: 'plain_grass_03' },
                { col: 2, row: 2, tileId: 'plain_grass_01' },
                { col: 3, row: 2, tileId: 'plain_grass_03' },
              ]
            : [
              // Castle Grounds: West Castle Rim (left) -> Olive-Moss -> Right-Side Ash Blend (right)
              { col: 0, row: 0, tileId: 'edge_north_wall' },
              { col: 1, row: 0, tileId: 'edge_north_wall' },
              { col: 2, row: 0, tileId: 'plain_02' },
              { col: 3, row: 0, tileId: 'fade_ash_25' },
              { col: 4, row: 0, tileId: 'fade_ash_75' },
              { col: 5, row: 0, tileId: 'fade_ash_95' },
              // Row 1
              { col: 0, row: 1, tileId: 'edge_west_flank' },
              { col: 1, row: 1, tileId: 'detail_flower' },
              { col: 2, row: 1, tileId: 'detail_cobble', unitId: 'mage' },
              { col: 3, row: 1, tileId: 'fade_ash_50' },
              { col: 4, row: 1, tileId: 'fade_ash_95' },
              { col: 5, row: 1, tileId: 'fade_ash_95' },
              // Row 2
              { col: 0, row: 2, tileId: 'edge_west_flank' },
              { col: 1, row: 2, tileId: 'plain_01', unitId: 'archer' },
              { col: 2, row: 2, tileId: 'detail_pebbles' },
              { col: 3, row: 2, tileId: 'fade_ash_25', unitId: 'knight' },
              { col: 4, row: 2, tileId: 'fade_ash_75' },
              { col: 5, row: 2, tileId: 'fade_ash_95' },
              // Row 3
              { col: 0, row: 3, tileId: 'edge_south_step' },
              { col: 1, row: 3, tileId: 'detail_crack' },
              { col: 2, row: 3, tileId: 'plain_03' },
              { col: 3, row: 3, tileId: 'fade_ash_50' },
              { col: 4, row: 3, tileId: 'fade_ash_75' },
              { col: 5, row: 3, tileId: 'fade_ash_95' },
            ];
  }, [tilesetId]);

  const isUnifiedBoard =
    tilesetId === 'castle_keep_pieces' ||
    tilesetId === 'castle_gatehouse' ||
    tilesetId === 'crash_pieces' ||
    tilesetId === 'time_portal';

  const [portalAnimFrame, setPortalAnimFrame] = useState(0);
  useEffect(() => {
    if (!isUnifiedBoard) return;
    const timer = window.setInterval(() => {
      setPortalAnimFrame((f) => (f + 1) % PORTAL_FRAMES);
    }, 180);
    return () => window.clearInterval(timer);
  }, [isUnifiedBoard]);

  const ashenGroundCanvases = useMemo(() => {
    const map: Record<string, HTMLCanvasElement> = {};
    if (tilesetId !== 'hex_overlays' && !isUnifiedBoard) return map;
    for (const tile of ENV_ASHEN_CLEARING_TILES) {
      const c = tile.drawFn();
      map[tile.id] = isUnifiedBoard && mapLayout === 'machines_west' ? mirrorCanvasHorizontal(c) : c;
    }
    return map;
  }, [tilesetId, isUnifiedBoard, mapLayout]);

  const castleGroundCanvases = useMemo(() => {
    const map: Record<string, HTMLCanvasElement> = {};
    if (!isUnifiedBoard) return map;
    for (const tile of ENV_CASTLE_TILES) {
      const c = tile.drawFn();
      map[tile.id] = mapLayout === 'machines_west' ? mirrorCanvasHorizontal(c) : c;
    }
    return map;
  }, [isUnifiedBoard, mapLayout]);

  const crashGroundCanvases = useMemo(() => {
    const map: Record<string, HTMLCanvasElement> = {};
    if (!isUnifiedBoard) return map;
    for (const tile of ENV_CRASH_SITE_TILES) {
      const c = tile.drawFn();
      map[tile.id] = mapLayout === 'machines_west' ? mirrorCanvasHorizontal(c) : c;
    }
    return map;
  }, [isUnifiedBoard, mapLayout]);

  const crashPieceCanvases = useMemo(() => {
    const map: Record<string, HTMLCanvasElement[]> = {};
    if (!isUnifiedBoard) return map;
    for (const piece of ENV_CRASH_PIECES) {
      map[piece.id] = Array.from({ length: 8 }, (_, f) => {
        const c = drawCrashPieceForBoard(piece.id, f);
        return mapLayout === 'machines_west' ? mirrorCanvasHorizontal(c) : c;
      });
    }
    return map;
  }, [isUnifiedBoard, mapLayout]);

  const portalFrameCanvases = useMemo(() => {
    if (!isUnifiedBoard) return [];
    const activePortalMode: PortalAnimMode = tilesetId === 'time_portal' ? portalAnimMode : 'dormant';
    return Array.from({ length: PORTAL_FRAMES }, (_, f) => {
      const c = drawTimePortalStateFrameCanvas(activePortalMode, f);
      return mapLayout === 'machines_west' ? mirrorCanvasHorizontal(c) : c;
    });
  }, [isUnifiedBoard, tilesetId, portalAnimMode, mapLayout]);

  const outerTerrainCanvas = useMemo(
    () => (isUnifiedBoard ? makeBattlefieldOuterTerrainCanvas(mapLayout) : null),
    [isUnifiedBoard, mapLayout]
  );

  // Compact, outline-free 2.5D castle keep perimeter with breathing room on north edge (zero hex coverage)
  const keepWallPlacements = useMemo<
    Array<{
      id: string;
      x: number;
      y: number;
      layer: 'back' | 'flank' | 'front';
      joints: KeepJointOpenings;
    }>
  >(
    () => [
      // North wall (y = 0, plinth base 53 sits 12px clear above row 0 hex tips at y = 65)
      { id: 'keep_corner_tower_a', x: 16, y: 0, layer: 'back', joints: { bottom: true, right: true } },
      { id: 'keep_straight_wall', x: 74, y: 0, layer: 'back', joints: { left: true, right: true } },
      { id: 'keep_round_turret', x: 130, y: 0, layer: 'back', joints: { left: true, right: true } },
      { id: 'keep_rampart_edge', x: 189, y: 0, layer: 'back', joints: { left: true } },
      // Left east-facing curtain wall pushed back to x = 16; gatehouse centered dead-on row 3 road (y = 179)
      { id: 'keep_vertical_wall', x: 16, y: 54, layer: 'flank', joints: { top: true, bottom: true } },
      { id: 'keep_vertical_wall', x: 16, y: 98, layer: 'flank', joints: { top: true, bottom: true } },
      { id: 'keep_gatehouse', x: 16, y: 147, layer: 'flank', joints: { top: true, bottom: true } },
      { id: 'keep_vertical_wall', x: 16, y: 200, layer: 'flank', joints: { top: true, bottom: true } },
      { id: 'keep_vertical_wall', x: 16, y: 242, layer: 'flank', joints: { top: true, bottom: true } },
      // Compact South wall (y = 284, merlons start at 297 — 3px clear below row 6 hex tips at y = 294)
      { id: 'keep_corner_tower_b', x: 16, y: 284, layer: 'front', joints: { top: true, right: true } },
      { id: 'keep_straight_wall', x: 74, y: 284, layer: 'front', joints: { left: true, right: true } },
      { id: 'keep_rampart_edge', x: 130, y: 284, layer: 'front', joints: { left: true } },
    ],
    []
  );

  // Scattered 2.5D Machine-unit-inspired Robot Crash Site wreckage around the 616×350 plateau (zero hex overlap)
  const crashPiecePlacements = useMemo<
    Array<{ id: string; x: number; y: number; layer: 'back' | 'front' }>
  >(
    () => [
      { id: 'crash_crater_rim', x: 412, y: 4, layer: 'back' },
      { id: 'crash_broken_antenna', x: 452, y: 6, layer: 'back' },
      { id: 'crash_hull_plate', x: 490, y: 36, layer: 'back' },
      { id: 'crash_smashed_gear', x: 534, y: 58, layer: 'back' },
      { id: 'crash_cockpit_fragment', x: 488, y: 224, layer: 'front' },
      { id: 'crash_wall_panel', x: 532, y: 230, layer: 'front' },
      { id: 'crash_pipes_cables', x: 488, y: 268, layer: 'front' },
      { id: 'crash_scrap_pile', x: 534, y: 272, layer: 'front' },
      { id: 'crash_crater_rim', x: 412, y: 276, layer: 'front' },
    ],
    []
  );

  const portalPlacement = { x: 475, y: 108 };

  const weldedKeepCanvases = useMemo(() => {
    if (!isUnifiedBoard) return [];
    const effectiveGateMode: GatehouseAnimMode =
      tilesetId === 'castle_gatehouse' ? gateAnimMode : 'closed';
    return keepWallPlacements.map((kp) => {
      const fCount = kp.id === 'keep_gatehouse' && effectiveGateMode !== 'closed' ? GATEHOUSE_FRAMES : 4;
      const frames = Array.from({ length: fCount }, (_, f) => {
        const c =
          kp.id === 'keep_gatehouse' && effectiveGateMode !== 'closed'
            ? drawGatehouseStateCanvas(effectiveGateMode, f, kp.joints)
            : drawKeepPieceForBoard(kp.id, kp.joints, f);
        return mapLayout === 'machines_west' ? mirrorCanvasHorizontal(c) : c;
      });
      return {
        ...kp,
        x: mapLayout === 'machines_west' ? BATTLEFIELD_MIRROR_SUM - kp.x - KEEP_PIECE_SIZE : kp.x,
        frames,
      };
    });
  }, [isUnifiedBoard, keepWallPlacements, tilesetId, gateAnimMode, mapLayout]);

  const mirroredCrashPlacements = useMemo(
    () =>
      crashPiecePlacements.map((cp) => ({
        ...cp,
        x: mapLayout === 'machines_west' ? BATTLEFIELD_MIRROR_SUM - cp.x - CRASH_PIECE_SIZE : cp.x,
      })),
    [crashPiecePlacements, mapLayout]
  );

  const effectivePortalX =
    mapLayout === 'machines_west'
      ? BATTLEFIELD_MIRROR_SUM - portalPlacement.x - PORTAL_FRAME_SIZE
      : portalPlacement.x;

  const isTrainingTiles = tilesetId === 'training_tiles';
  const tileDrawSize = isTrainingTiles ? TRAINING_TILE_SIZE : ENV_TILE_SIZE;
  const scale = 2;
  const pitchX = isTrainingTiles ? 58 : 36;
  const pitchY = isTrainingTiles ? 50 : 31;
  const originX = isUnifiedBoard ? BATTLEFIELD_ORIGIN_X : isTrainingTiles ? -4 : 14;
  const originY = isUnifiedBoard ? BATTLEFIELD_ORIGIN_Y : isTrainingTiles ? 0 : 12;
  const viewW = Math.round(
    (isUnifiedBoard
      ? BATTLEFIELD_W
      : isTrainingTiles
        ? 3.5 * pitchX + TRAINING_TILE_SIZE - 8
        : originX * 2 + pitchX * 6.5 + 12) * scale
  );
  const viewH = Math.round(
    (isUnifiedBoard
      ? BATTLEFIELD_H
      : isTrainingTiles
        ? pitchY * 2 + TRAINING_TILE_SIZE - 4
        : originY * 2 + pitchY * 3 + ENV_TILE_SIZE) * scale
  );

  const unitCanvases = useMemo(() => {
    const map: Record<string, HTMLCanvasElement> = {};
    if (tilesetId === 'ashen_clearing' || tilesetId === 'hex_overlays' || isUnifiedBoard) {
      return map;
    }
    if (isTrainingTiles) {
      map['target_dummy'] = drawTargetDummyDirectional('S', 'idle', 0);
      map['target_dummy_shadow'] = drawTargetDummyShadowCanvas();
      return map;
    }
    const ids = tilesetId === 'crash_site' ? ['e403', 'z4p', 'rzr'] : ['knight', 'archer', 'mage'];
    const facing = tilesetId === 'crash_site' ? 'SW' : 'SE';
    for (const id of ids) {
      const unit = BATTLER_UNITS.find((u) => u.id === id);
      if (unit) {
        map[id] = unit.drawFn(facing, 'idle', 0);
      }
    }
    return map;
  }, [tilesetId, isUnifiedBoard, isTrainingTiles]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0D0E14';
    ctx.fillRect(0, 0, viewW, viewH);
    ctx.imageSmoothingEnabled = false;

    const drawKeepLayer = (layer: 'back' | 'flank' | 'front') => {
      for (const kp of weldedKeepCanvases) {
        if (kp.layer !== layer) continue;
        const canvas = kp.frames[portalAnimFrame % kp.frames.length] ?? kp.frames[0];
        ctx.drawImage(
          canvas,
          kp.x * scale,
          kp.y * scale,
          KEEP_PIECE_SIZE * scale,
          KEEP_PIECE_SIZE * scale
        );
        if (
          (tilesetId === 'castle_keep_pieces' && kp.id === selectedTileId) ||
          (tilesetId === 'castle_gatehouse' && kp.id === 'keep_gatehouse')
        ) {
          ctx.save();
          ctx.strokeStyle = activeStrokeRgba;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(
            (kp.x + 4) * scale,
            (kp.y + 4) * scale,
            (KEEP_PIECE_SIZE - 8) * scale,
            (KEEP_PIECE_SIZE - 8) * scale
          );
          ctx.restore();
        }
      }
    };

    const drawCrashLayer = (layer: 'back' | 'front') => {
      mirroredCrashPlacements.forEach((cp, idx) => {
        if (cp.layer !== layer) return;
        const frames = crashPieceCanvases[cp.id];
        const pieceCanvas = frames?.[(portalAnimFrame + idx * 3) % 8] ?? frames?.[0];
        if (!pieceCanvas) return;
        ctx.drawImage(
          pieceCanvas,
          cp.x * scale,
          cp.y * scale,
          CRASH_PIECE_SIZE * scale,
          CRASH_PIECE_SIZE * scale
        );
        if (tilesetId === 'crash_pieces' && cp.id === selectedTileId) {
          ctx.save();
          ctx.strokeStyle = activeStrokeRgba;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(
            (cp.x + 5) * scale,
            (cp.y + 5) * scale,
            (CRASH_PIECE_SIZE - 10) * scale,
            (CRASH_PIECE_SIZE - 10) * scale
          );
          ctx.restore();
        }
      });
    };

    if (isUnifiedBoard) {
      if (outerTerrainCanvas) {
        ctx.drawImage(outerTerrainCanvas, 0, 0, BATTLEFIELD_W * scale, BATTLEFIELD_H * scale);
        drawOuterWreckFlickerLights(ctx, portalAnimFrame * 180, scale, mapLayout);
      }
      drawKeepLayer('back');
      drawCrashLayer('back');
    }

    for (const cell of boardLayout) {
      const stdX = originX + cell.col * pitchX + (cell.row % 2 === 1 ? pitchX / 2 : 0);
      const px =
        (isUnifiedBoard && mapLayout === 'machines_west'
          ? BATTLEFIELD_MIRROR_SUM - stdX - ENV_TILE_SIZE
          : stdX) * scale;
      const py = (originY + cell.row * pitchY) * scale;
      const baseCanvas =
        tilesetId === 'hex_overlays'
          ? ashenGroundCanvases[cell.tileId]
          : isUnifiedBoard
            ? castleGroundCanvases[cell.tileId] ??
              ashenGroundCanvases[cell.tileId] ??
              crashGroundCanvases[cell.tileId]
            : tileCanvases[cell.tileId];
      if (baseCanvas) {
        ctx.drawImage(
          baseCanvas,
          px,
          py,
          tileDrawSize * scale,
          tileDrawSize * scale
        );
      }
      if (cell.overlayId) {
        const overlayCanvas = tileCanvases[cell.overlayId];
        if (overlayCanvas) {
          ctx.drawImage(
            overlayCanvas,
            px,
            py,
            tileDrawSize * scale,
            tileDrawSize * scale
          );
        }
      }
      if (!isUnifiedBoard) {
        const matchId = tilesetId === 'hex_overlays' ? cell.overlayId : cell.tileId;
        if (matchId === selectedTileId) {
          ctx.save();
          ctx.strokeStyle = activeStrokeRgba;
          ctx.lineWidth = 1.5;
          if (isTrainingTiles) {
            ctx.strokeRect(px + 20 * scale, py + 9 * scale, 60 * scale, 76 * scale);
          } else {
            ctx.strokeRect(
              px + 5 * scale,
              py + 3 * scale,
              (ENV_TILE_SIZE - 10) * scale,
              (ENV_TILE_SIZE - 6) * scale
            );
          }
          ctx.restore();
        }
      }
    }

    if (isUnifiedBoard) {
      drawKeepLayer('flank');
      // Centered Half-Broken Time Portal at heart of outer crash site
      const portalCanvas = portalFrameCanvases[portalAnimFrame] ?? portalFrameCanvases[0];
      if (portalCanvas) {
        ctx.drawImage(
          portalCanvas,
          effectivePortalX * scale,
          portalPlacement.y * scale,
          PORTAL_FRAME_SIZE * scale,
          PORTAL_FRAME_SIZE * scale
        );
        if (tilesetId === 'time_portal') {
          ctx.save();
          ctx.strokeStyle = activeStrokeRgba;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(
            (effectivePortalX + 4) * scale,
            (portalPlacement.y + 4) * scale,
            (PORTAL_FRAME_SIZE - 8) * scale,
            (PORTAL_FRAME_SIZE - 8) * scale
          );
          ctx.restore();
        }
      }
      drawKeepLayer('front');
      drawCrashLayer('front');
    }

    if (showUnits) {
      for (const cell of boardLayout) {
        if (!cell.unitId) continue;
        const uc = unitCanvases[cell.unitId];
        if (!uc) continue;
        const px = (originX + cell.col * pitchX + (cell.row % 2 === 1 ? pitchX / 2 : 0)) * scale;
        const py = (originY + cell.row * pitchY) * scale;
        if (isTrainingTiles && cell.unitId === 'target_dummy') {
          const shadow = unitCanvases['target_dummy_shadow'];
          if (shadow) {
            ctx.drawImage(shadow, px, py, TRAINING_TILE_SIZE * scale, TRAINING_TILE_SIZE * scale);
          }
          ctx.drawImage(uc, px, py, TRAINING_TILE_SIZE * scale, TRAINING_TILE_SIZE * scale);
        } else {
          const uw = 54;
          const uh = 54;
          ctx.drawImage(
            uc,
            px + (ENV_TILE_SIZE * scale - uw) / 2,
            py + (ENV_TILE_SIZE * scale - uh) / 2 - 12,
            uw,
            uh
          );
        }
      }
    }
  }, [
    tilesetId,
    isUnifiedBoard,
    isTrainingTiles,
    tileDrawSize,
    mapLayout,
    boardLayout,
    outerTerrainCanvas,
    ashenGroundCanvases,
    castleGroundCanvases,
    crashGroundCanvases,
    crashPieceCanvases,
    mirroredCrashPlacements,
    portalFrameCanvases,
    effectivePortalX,
    portalAnimFrame,
    weldedKeepCanvases,
    tileCanvases,
    showUnits,
    unitCanvases,
    selectedTileId,
    activeStrokeRgba,
    originX,
    originY,
    viewW,
    viewH,
  ]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * (viewW / scale);
    const clickY = ((e.clientY - rect.top) / rect.height) * (viewH / scale);

    if (tilesetId === 'crash_pieces') {
      let bestDist = Infinity;
      let bestId: string | null = null;
      for (const cp of mirroredCrashPlacements) {
        const cx = cp.x + CRASH_PIECE_SIZE / 2;
        const cy = cp.y + CRASH_PIECE_SIZE / 2;
        const d = Math.hypot(clickX - cx, clickY - cy);
        if (d < 34 && d < bestDist) {
          bestDist = d;
          bestId = cp.id;
        }
      }
      if (bestId) onSelectTileId(bestId);
      return;
    }

    if (tilesetId === 'time_portal') {
      onSelectTileId(
        portalAnimMode === 'dormant'
          ? `time_portal_f0${portalAnimFrame + 1}`
          : `time_portal_${portalAnimMode}_f0${portalAnimFrame + 1}`
      );
      return;
    }

    if (tilesetId === 'castle_gatehouse') {
      onSelectTileId(`castle_gate_${gateAnimMode}_f0${portalAnimFrame + 1}`);
      return;
    }

    if (tilesetId === 'castle_keep_pieces') {
      let bestDist = Infinity;
      let bestId: string | null = null;
      for (const kp of weldedKeepCanvases) {
        const cx = kp.x + KEEP_PIECE_SIZE / 2;
        const cy = kp.y + KEEP_PIECE_SIZE / 2;
        const d = Math.hypot(clickX - cx, clickY - cy);
        if (d < 34 && d < bestDist) {
          bestDist = d;
          bestId = kp.id;
        }
      }
      const normX = mapLayout === 'machines_west' ? BATTLEFIELD_MIRROR_SUM - 1 - clickX : clickX;
      if (bestId) {
        onSelectTileId(bestId);
      } else if (normX >= 58 && normX <= 122 && clickY >= 164 && clickY <= 196) {
        onSelectTileId('keep_ground_gate_apron');
      } else if (normX >= 60 && normX <= 116 && clickY >= 56 && clickY <= 294) {
        onSelectTileId('keep_ground_left_pocket');
      } else if (clickY < BATTLEFIELD_ORIGIN_Y) {
        onSelectTileId('keep_ground_north_valleys');
      } else if (clickY > BATTLEFIELD_ORIGIN_Y + pitchY * 6 + ENV_TILE_SIZE) {
        onSelectTileId('keep_ground_south_valleys');
      }
      return;
    }

    let bestDist = Infinity;
    let bestId: string | null = null;
    for (const cell of boardLayout) {
      const targetId = tilesetId === 'hex_overlays' ? cell.overlayId : cell.tileId;
      if (!targetId) continue;
      const cx = originX + cell.col * pitchX + (cell.row % 2 === 1 ? pitchX / 2 : 0) + (isTrainingTiles ? 50 : 23.5);
      const cy = originY + cell.row * pitchY + (isTrainingTiles ? 44 : 23.5);
      const d = Math.hypot(clickX - cx, clickY - cy);
      if (d < (isTrainingTiles ? 32 : 22) && d < bestDist) {
        bestDist = d;
        bestId = targetId;
      }
    }
    if (bestId) onSelectTileId(bestId);
  };

  return (
    <canvas
      ref={canvasRef}
      width={viewW}
      height={viewH}
      onClick={handleClick}
      className="pixelated block w-full h-auto rounded-lg border border-[#262e40] cursor-pointer"
    />
  );
};

export const EnvironmentStudio: React.FC = () => {
  const [tilesetId, setTilesetId] = useState<EnvTilesetId>('castle_keep_pieces');
  const [selectedId, setSelectedId] = useState<string>(ENV_KEEP_PIECES[0].id);
  const [bgMode, setBgMode] = useState<EnvSheetBgMode>('black');
  const [sheetZoom, setSheetZoom] = useState<2 | 3 | 4>(3);
  const [showGuides, setShowGuides] = useState(true);
  const [showPixelGrid, setShowPixelGrid] = useState(false);
  const [inspectorBackdrop, setInspectorBackdrop] = useState<'black' | 'navy' | 'ash' | 'moss'>('black');
  const [showSampleUnits, setShowSampleUnits] = useState(true);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [packingZip, setPackingZip] = useState(false);
  const [portalPlaying, setPortalPlaying] = useState(true);
  const [portalAnimMode, setPortalAnimMode] = useState<PortalAnimMode>('dormant');
  const [gateAnimMode, setGateAnimMode] = useState<Exclude<GatehouseAnimMode, 'closed'>>('opening');
  const [mapLayout, setMapLayout] = useState<MapSideLayout>('castle_west');

  const cfg = useMemo<TilesetConfig>(() => {
    const base = TILESET_CONFIGS[tilesetId];
    if (tilesetId === 'time_portal') {
      const modeTitle =
        portalAnimMode === 'dormant'
          ? 'Dormant Loop'
          : portalAnimMode === 'misfire'
            ? 'Misfire Flicker'
            : portalAnimMode === 'him_eyes'
              ? 'H.I.M. Eyes'
              : portalAnimMode === 'activating'
                ? 'Activating'
                : portalAnimMode === 'active'
                  ? 'Active Loop'
                  : 'Deactivating';
      return {
        ...base,
        heading: `Half-Broken Time Portal — ${modeTitle} (8×1 · 8 Frames)`,
        zipFileName: `half-broken-time-portal-${portalAnimMode}-8x1.zip`,
        filePrefix: `half_broken_time_portal_${portalAnimMode}`,
        tiles: getTimePortalFramesForMode(portalAnimMode),
        makeSheet: (bg) => makeTimePortalStateSheet(portalAnimMode, bg),
        buildMetadata: () => buildTimePortalMetadata(portalAnimMode),
      };
    }
    if (tilesetId === 'castle_gatehouse') {
      const modeTitle =
        gateAnimMode === 'opening'
          ? 'Opening'
          : gateAnimMode === 'open'
            ? 'Open Active Loop'
            : 'Closing';
      return {
        ...base,
        heading: `Castle Gatehouse — ${modeTitle} (8×1 · 8 Frames)`,
        zipFileName: `castle-gatehouse-${gateAnimMode}-8x1.zip`,
        filePrefix: `castle_gatehouse_${gateAnimMode}`,
        tiles: getGatehouseFramesForMode(gateAnimMode),
        makeSheet: (bg) => makeGatehouseStateSheet(gateAnimMode, bg),
        buildMetadata: () => buildGatehouseMetadata(gateAnimMode),
      };
    }
    return base;
  }, [tilesetId, portalAnimMode, gateAnimMode]);

  useEffect(() => {
    if ((tilesetId !== 'time_portal' && tilesetId !== 'castle_gatehouse') || !portalPlaying) return;
    const frames = cfg.tiles;
    const timer = window.setInterval(() => {
      setSelectedId((cur) => {
        const idx = frames.findIndex((f) => f.id === cur);
        const nextIdx = idx >= 0 ? (idx + 1) % frames.length : 0;
        return frames[nextIdx].id;
      });
    }, 180);
    return () => window.clearInterval(timer);
  }, [tilesetId, portalPlaying, cfg.tiles]);

  const handleSelectTileset = (nextId: EnvTilesetId) => {
    setTilesetId(nextId);
    if (nextId === 'time_portal') {
      setSelectedId(getTimePortalFramesForMode(portalAnimMode)[0].id);
    } else if (nextId === 'castle_gatehouse') {
      setSelectedId(getGatehouseFramesForMode(gateAnimMode)[0].id);
    } else {
      setSelectedId(TILESET_CONFIGS[nextId].tiles[0].id);
    }
  };

  const selectedTile = useMemo<EnvTileDef>(
    () => cfg.tiles.find((t) => t.id === selectedId) ?? cfg.tiles[0],
    [cfg, selectedId]
  );

  const sheetCanvas = useMemo(() => cfg.makeSheet(bgMode), [cfg, bgMode]);

  const tileCanvases = useMemo(() => {
    const map: Record<string, HTMLCanvasElement> = {};
    for (const tile of cfg.tiles) {
      map[tile.id] = tile.drawFn();
    }
    return map;
  }, [cfg]);

  const selectedCanvas = tileCanvases[selectedTile.id] ?? cfg.tiles[0].drawFn();

  const paletteColors = useMemo(() => extractPaletteColors(sheetCanvas), [sheetCanvas]);

  const rowGroups = useMemo(
    () =>
      cfg.rowHeaders.map((rh) => ({
        title: rh.title,
        subtitle: rh.subtitle,
        tiles: cfg.tiles.filter((t) => t.row === rh.row),
      })),
    [cfg]
  );

  const copyHex = (hexCode: string) => {
    navigator.clipboard?.writeText(hexCode);
    setCopiedHex(hexCode);
    setTimeout(() => setCopiedHex((cur) => (cur === hexCode ? null : cur)), 1400);
  };

  const handleExportTilesetZip = async () => {
    if (packingZip) return;
    setPackingZip(true);
    try {
      const zip = new JSZip();
      const blackSheet = cfg.makeSheet('black');
      const transSheet = cfg.makeSheet('transparent');

      zip.file(`tileset_${cfg.filePrefix}_${cfg.layoutTag}_black.svg`, canvasToSvgBlob(blackSheet, 1));
      zip.file(
        `tileset_${cfg.filePrefix}_${cfg.layoutTag}_transparent.svg`,
        canvasToSvgBlob(transSheet, 1)
      );

      const [b1, b4, t1, t4] = await Promise.all([
        canvasToPngBlob(blackSheet, 1),
        canvasToPngBlob(blackSheet, 4),
        canvasToPngBlob(transSheet, 1),
        canvasToPngBlob(transSheet, 4),
      ]);
      if (b1)
        zip.file(
          `tileset_${cfg.filePrefix}_${cfg.layoutTag}_black_${cfg.sheetW}x${cfg.sheetH}_1x.png`,
          b1
        );
      if (b4)
        zip.file(
          `tileset_${cfg.filePrefix}_${cfg.layoutTag}_black_${cfg.sheetW * 4}x${cfg.sheetH * 4}_4x.png`,
          b4
        );
      if (t1)
        zip.file(
          `tileset_${cfg.filePrefix}_${cfg.layoutTag}_transparent_${cfg.sheetW}x${cfg.sheetH}_1x.png`,
          t1
        );
      if (t4)
        zip.file(
          `tileset_${cfg.filePrefix}_${cfg.layoutTag}_transparent_${cfg.sheetW * 4}x${cfg.sheetH * 4}_4x.png`,
          t4
        );

      const tilesFolder = zip.folder('individual_tiles');
      if (tilesFolder) {
        for (const tile of cfg.tiles) {
          const c = tileCanvases[tile.id];
          const num = String(tile.index).padStart(2, '0');
          tilesFolder.file(`${num}_${tile.id}_${cfg.cellW}x${cfg.cellH}.svg`, canvasToSvgBlob(c, 1));
          const [p1, p4] = await Promise.all([canvasToPngBlob(c, 1), canvasToPngBlob(c, 4)]);
          if (p1) tilesFolder.file(`${num}_${tile.id}_${cfg.cellW}x${cfg.cellH}_1x.png`, p1);
          if (p4) tilesFolder.file(`${num}_${tile.id}_${cfg.cellW * 4}x${cfg.cellH * 4}_4x.png`, p4);
        }
      }

      zip.file(
        `${cfg.filePrefix}_metadata.json`,
        JSON.stringify(cfg.buildMetadata(), null, 2)
      );

      const blob = await zip.generateAsync({ type: 'blob' });
      downloadBlob(blob, cfg.zipFileName);
    } finally {
      setPackingZip(false);
    }
  };

  const inspectorBgClass =
    inspectorBackdrop === 'black'
      ? 'bg-black'
      : inspectorBackdrop === 'navy'
        ? 'bg-[#14102A]'
        : inspectorBackdrop === 'moss'
          ? 'bg-[#464935]'
          : 'bg-[#3A3A42]';

  const tileIndexPad = String(selectedTile.index).padStart(2, '0');
  const isKeep = tilesetId === 'castle_keep_pieces';
  const isGatehouse = tilesetId === 'castle_gatehouse';
  const isCrashPieces = tilesetId === 'crash_pieces';
  const isPortal = tilesetId === 'time_portal';
  const isOverlays = tilesetId === 'hex_overlays';
  const isAshen = tilesetId === 'ashen_clearing';
  const isCrash = tilesetId === 'crash_site';
  const isUnifiedTileset = isKeep || isGatehouse || isCrashPieces || isPortal;

  return (
    <div className="max-w-[1440px] mx-auto px-6 py-8 space-y-6">
      {/* Studio Header + Biome Tileset Switcher */}
      <div className="space-y-4 border-b border-[#262e40] pb-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="min-w-0">
            <div className={`flex items-center gap-2 text-xs font-mono uppercase tracking-wider mb-1 ${cfg.accentTextClass}`}>
              <Hexagon className="w-3.5 h-3.5 shrink-0" />
              <span>{cfg.badgeText}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
              {cfg.heading}
            </h1>
            <p className="text-sm text-[#94a3b8] mt-1 max-w-3xl leading-relaxed">
              {cfg.subtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportTilesetZip}
            disabled={packingZip}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg disabled:opacity-60 text-xs font-semibold text-slate-950 transition-colors cursor-pointer shrink-0 self-start sm:self-center whitespace-nowrap shadow-xs ${
              isKeep || isGatehouse
                ? 'bg-[#E0B050] hover:bg-[#efc870]'
                : isOverlays
                  ? 'bg-sky-300 hover:bg-sky-200'
                  : isAshen
                    ? 'bg-amber-300 hover:bg-amber-200'
                    : isCrash || isCrashPieces || isPortal
                      ? 'bg-[#2EE6D0] hover:bg-[#5ef0de]'
                      : 'bg-lime-400 hover:bg-lime-300'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            <span>{packingZip ? 'Packing ZIP...' : `Export ${cfg.shortName} ZIP`}</span>
          </button>
        </div>

        {/* Full-Width Biome / Piece Tileset Switcher */}
        <div
          role="tablist"
          aria-label="Environment Tileset Theme"
          className="flex flex-wrap items-center gap-1.5 bg-[#181d29] border border-[#262e40] rounded-xl p-1.5 text-xs"
        >
          {(
            [
              { id: 'castle_keep_pieces', label: 'Castle Keep Wall' },
              { id: 'castle_gatehouse', label: 'Castle Gatehouse (8f)' },
              { id: 'crash_pieces', label: 'Crash Site Pieces' },
              { id: 'time_portal', label: 'Time Portal (8f)' },
              { id: 'hex_overlays', label: 'Hex Overlays' },
              { id: 'ashen_clearing', label: 'Ashen Clearing' },
              { id: 'crash_site', label: 'Robot Crash Site' },
              { id: 'castle_grounds', label: 'Castle Grounds' },
              { id: 'training_tiles', label: 'Training Tiles' },
            ] as const
          ).map((opt) => {
            const active = tilesetId === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectTileset(opt.id)}
                className={`px-3 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                  active
                    ? opt.id === 'castle_keep_pieces' || opt.id === 'castle_gatehouse'
                      ? 'bg-[#3d3527] text-[#E0B050] border border-[#E0B050]/45 shadow-xs'
                      : opt.id === 'hex_overlays'
                        ? 'bg-[#1c2638] text-sky-300 border border-sky-400/45 shadow-xs'
                        : opt.id === 'ashen_clearing'
                          ? 'bg-[#3A3A42] text-amber-300 border border-amber-400/45 shadow-xs'
                          : opt.id === 'crash_site' || opt.id === 'crash_pieces' || opt.id === 'time_portal'
                            ? 'bg-[#1F3A40] text-[#2EE6D0] border border-[#2EE6D0]/45 shadow-xs'
                            : 'bg-[#2C3325] text-lime-300 border border-lime-400/45 shadow-xs'
                    : 'text-[#94a3b8] hover:text-white border border-transparent'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Workspace Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column (7 cols): Full Sprite Sheet + Interactive Selector */}
        <div className="xl:col-span-7 space-y-6">
          {/* Sheet Viewer Card */}
          <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Layers className={`w-4 h-4 ${cfg.accentTextClass}`} />
                  <span>
                    {cfg.layoutLabel}{' '}
                    {isPortal ? 'Sprite Sheet' : isKeep || isCrashPieces ? 'Environment Pieces' : 'Tile Set'}{' '}
                    ({cfg.sheetW}×{cfg.sheetH}px Native)
                  </span>
                </h2>
                <p className="text-xs text-[#94a3b8] mt-0.5">
                  {cfg.tiles.length} equal {cfg.cellW}×{cfg.cellH}px cells · Click any{' '}
                  {isPortal ? 'frame' : isKeep || isCrashPieces ? 'piece' : 'hex tile'} to inspect
                </p>
              </div>

              {/* Sheet Controls */}
              <div className="flex flex-wrap items-center gap-2">
                {isPortal && (
                  <div className="flex items-center gap-0.5 bg-[#12161f] border border-[#262e40] rounded-md p-0.5 text-[11px]">
                    {(
                      [
                        { id: 'dormant', label: 'Dormant' },
                        { id: 'misfire', label: 'Misfire' },
                        { id: 'him_eyes', label: 'H.I.M. Eyes' },
                        { id: 'activating', label: 'Activating' },
                        { id: 'active', label: 'Active Loop' },
                        { id: 'deactivating', label: 'Deactivating' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setPortalAnimMode(opt.id);
                          setSelectedId(getTimePortalFramesForMode(opt.id)[0].id);
                        }}
                        className={`px-2 py-1 rounded font-semibold cursor-pointer transition-colors ${
                          portalAnimMode === opt.id
                            ? opt.id === 'him_eyes'
                              ? 'bg-[#3b1522] text-[#FF6E7A] border border-[#FF2A3A]/55'
                              : 'bg-[#1F3A40] text-[#2EE6D0] border border-[#2EE6D0]/45'
                            : 'text-[#94a3b8] hover:text-white border border-transparent'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
                {isGatehouse && (
                  <div className="flex items-center gap-0.5 bg-[#12161f] border border-[#262e40] rounded-md p-0.5 text-[11px]">
                    {(
                      [
                        { id: 'opening', label: 'Opening' },
                        { id: 'open', label: 'Open Loop' },
                        { id: 'closing', label: 'Closing' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setGateAnimMode(opt.id);
                          setSelectedId(getGatehouseFramesForMode(opt.id)[0].id);
                        }}
                        className={`px-2 py-1 rounded font-semibold cursor-pointer transition-colors ${
                          gateAnimMode === opt.id
                            ? 'bg-[#3d3527] text-[#E0B050] border border-[#E0B050]/45'
                            : 'text-[#94a3b8] hover:text-white border border-transparent'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-0.5 bg-[#12161f] border border-[#262e40] rounded-md p-0.5 text-[11px]">
                  {(
                    [
                      { id: 'black', label: 'Black #000' },
                      { id: 'transparent', label: 'Alpha' },
                      { id: 'night', label: 'Night' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBgMode(opt.id)}
                      className={`px-2 py-1 rounded font-medium cursor-pointer transition-colors ${
                        bgMode === opt.id
                          ? 'bg-[#2a3349] text-white'
                          : 'text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-0.5 bg-[#12161f] border border-[#262e40] rounded-md p-0.5 text-[11px] font-mono">
                  {([2, 3, 4] as const).map((z) => (
                    <button
                      key={z}
                      type="button"
                      onClick={() => setSheetZoom(z)}
                      className={`px-2 py-1 rounded font-semibold cursor-pointer transition-colors ${
                        sheetZoom === z
                          ? `bg-[#2a3349] ${cfg.accentTextClass}`
                          : 'text-[#94a3b8] hover:text-white'
                      }`}
                    >
                      {z}×
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowGuides((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                    showGuides
                      ? cfg.accentBgActiveClass
                      : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                  }`}
                >
                  <Grid3X3 className="w-3 h-3" />
                  <span>Guides</span>
                </button>
              </div>
            </div>

            {/* Rendered Sheet */}
            <div
              className="rounded-lg border border-[#262e40] p-4 flex items-center justify-center overflow-auto"
              style={
                bgMode === 'transparent'
                  ? {
                      backgroundImage:
                        'repeating-conic-gradient(#1f2637 0% 25%, #161b28 0% 50%)',
                      backgroundSize: '16px 16px',
                    }
                  : { backgroundColor: bgMode === 'night' ? '#14102A' : '#000000' }
              }
            >
              <EnvSheetCanvas
                sheet={sheetCanvas}
                scale={sheetZoom}
                showGuides={showGuides}
                tiles={cfg.tiles}
                selectedId={selectedTile.id}
                activeStrokeRgba={cfg.guideStrokeRgba}
                onSelectTile={(tile) => setSelectedId(tile.id)}
              />
            </div>

            {/* Sheet Download Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="text-[11px] font-mono text-[#64748b]">
                {cfg.cols} cols × {cfg.rows} rows · {paletteColors.length} palette colors detected
                (max 16)
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    downloadCanvasPng(
                      sheetCanvas,
                      `${cfg.filePrefix}_tileset_${cfg.layoutTag}_${bgMode}_${cfg.sheetW}x${cfg.sheetH}_1x.png`,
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
                      sheetCanvas,
                      `${cfg.filePrefix}_tileset_${cfg.layoutTag}_${bgMode}_${cfg.sheetW * 4}x${cfg.sheetH * 4}_4x.png`,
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
                      sheetCanvas,
                      `${cfg.filePrefix}_tileset_${cfg.layoutTag}_${bgMode}_${cfg.sheetW * 8}x${cfg.sheetH * 8}_8x.png`,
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
                    downloadCanvasSvg(
                      sheetCanvas,
                      `${cfg.filePrefix}_tileset_${cfg.layoutTag}_${bgMode}.svg`,
                      1
                    )
                  }
                  className="px-2.5 py-1.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-[11px] font-semibold text-emerald-300 cursor-pointer transition-colors"
                >
                  SVG
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(
                      new Blob([JSON.stringify(cfg.buildMetadata(), null, 2)], {
                        type: 'application/json;charset=utf-8',
                      }),
                      `${cfg.filePrefix}_tileset_metadata.json`
                    )
                  }
                  className="px-2.5 py-1.5 rounded-md bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-[11px] font-medium text-[#cbd5e1] cursor-pointer transition-colors"
                >
                  JSON
                </button>
              </div>
            </div>
          </section>

          {/* Tile Picker Matrix organized by Row */}
          <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-white">
                All {cfg.tiles.length}{' '}
                {isPortal
                  ? 'Portal Frames'
                  : isGatehouse
                    ? 'Gatehouse Frames'
                    : isCrashPieces
                      ? 'Crash Site Pieces'
                      : isKeep
                        ? 'Keep Wall Pieces'
                        : 'Hex Tiles'}{' '}
                by Row
              </h2>
              <span className="text-[11px] font-mono text-[#64748b]">
                {cfg.cellW}×{cfg.cellH}px cell ·{' '}
                {isPortal
                  ? `2.5D ${portalAnimMode} (8×1)`
                  : isGatehouse
                    ? `2.5D Gate ${gateAnimMode} (8×1)`
                    : isCrashPieces
                      ? '2.5D Crash Wreckage'
                      : isKeep
                        ? '2.5D Hex-Wrap'
                        : 'Pointy-Top Hex'}
              </span>
            </div>

            <div className="space-y-4">
              {rowGroups.map((grp) => (
                <div key={grp.title} className="space-y-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#e2e8f0]">{grp.title}</span>
                    <span className="text-[11px] text-[#64748b]">{grp.subtitle}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {grp.tiles.map((tile) => {
                      const active = tile.id === selectedTile.id;
                      const num = String(tile.index).padStart(2, '0');
                      return (
                        <button
                          key={tile.id}
                          type="button"
                          onClick={() => {
                            if (isPortal || isGatehouse) setPortalPlaying(false);
                            setSelectedId(tile.id);
                          }}
                          className={`p-2.5 rounded-lg border transition-colors cursor-pointer flex flex-col items-center gap-2 ${
                            active
                              ? isKeep || isGatehouse
                                ? 'bg-[#30291e] border-[#E0B050] ring-1 ring-[#E0B050]/35'
                                : isOverlays
                                  ? 'bg-[#1c2638] border-sky-400 ring-1 ring-sky-400/35'
                                  : isAshen
                                    ? 'bg-[#2a2b34] border-amber-400 ring-1 ring-amber-400/35'
                                    : isCrash || isCrashPieces || isPortal
                                      ? 'bg-[#16272C] border-[#2EE6D0] ring-1 ring-[#2EE6D0]/35'
                                      : 'bg-[#202736] border-lime-400 ring-1 ring-lime-400/35'
                              : 'bg-[#12161f] border-[#262e40] hover:border-[#3b4760]'
                          }`}
                        >
                          <div className="w-full flex items-center justify-between text-[10px] font-mono">
                            <span className={active ? `${cfg.accentTextClass} font-bold` : 'text-[#94a3b8]'}>
                              {num}
                            </span>
                            <span className="text-[#64748b]">
                              R{tile.row + 1}·C{tile.col + 1}
                            </span>
                          </div>
                          <div className="w-full py-1.5 rounded bg-black flex items-center justify-center">
                            <DirectCanvas
                              source={tileCanvases[tile.id]}
                              scale={cfg.cellW >= 120 ? 0.72 : cfg.cellW >= 96 ? 0.9 : cfg.cellW > 48 ? 1.25 : 1.5}
                            />
                          </div>
                          <div className="w-full text-center">
                            <div
                              className={`text-xs font-semibold truncate ${
                                active ? 'text-white' : 'text-[#cbd5e1]'
                              }`}
                            >
                              {tile.shortLabel}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right Column (5 cols): Single Tile Pixel Inspector + Assembled Hex Board Preview */}
        <div className="xl:col-span-5 space-y-6">
          {/* Selected Tile Inspector */}
          <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className={`text-[11px] font-mono ${cfg.accentTextClass} mb-0.5`}>
                  {isPortal || isGatehouse ? 'FRAME' : isKeep || isCrashPieces ? 'PIECE' : 'TILE'}{' '}
                  {tileIndexPad} / {cfg.tiles.length} · ROW {selectedTile.row + 1}, COL{' '}
                  {selectedTile.col + 1} · {cfg.cellW}×{cfg.cellH}px
                </div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <span>{selectedTile.name}</span>
                  <span
                    className="w-2.5 h-2.5 rounded-xs inline-block border border-white/20"
                    style={{ backgroundColor: selectedTile.accentHex }}
                  />
                </h2>
                <p className="text-xs text-[#94a3b8] mt-0.5">
                  {selectedTile.groupLabel} · Sheet ({selectedTile.sheetX}, {selectedTile.sheetY})
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {(isPortal || isGatehouse) && (
                  <button
                    type="button"
                    onClick={() => setPortalPlaying((v) => !v)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer transition-colors ${
                      portalPlaying
                        ? cfg.accentBgActiveClass
                        : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    {portalPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                    <span>{portalPlaying ? 'Looping' : 'Paused'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowPixelGrid((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                    showPixelGrid
                      ? cfg.accentBgActiveClass
                      : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                  }`}
                >
                  <Grid3X3 className="w-3 h-3" />
                  <span>1px Grid</span>
                </button>
              </div>
            </div>

            <div
              className={`rounded-lg ${inspectorBgClass} border border-[#262e40] p-5 flex items-center justify-center min-h-[260px]`}
            >
              <TilePixelZoomCanvas
                source={selectedCanvas}
                scale={cfg.cellW >= 120 ? 2 : cfg.cellW >= 96 ? 3 : cfg.cellW > 48 ? 4 : 5}
                showPixelGrid={showPixelGrid}
              />
            </div>

            {/* Surface Check Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-[#94a3b8]">
                Surface check ({cfg.cellW >= 120 ? '2×' : cfg.cellW >= 96 ? '3×' : cfg.cellW > 48 ? '4×' : '5×'} zoom)
              </span>
              <div className="flex items-center gap-1 bg-[#12161f] border border-[#262e40] rounded-md p-0.5">
                {(
                  [
                    { id: 'black', label: 'Black #000' },
                    { id: 'navy', label: 'Night #14102A' },
                    { id: 'moss', label: 'Moss #464935' },
                    { id: 'ash', label: 'Ash #3A3A42' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setInspectorBackdrop(opt.id)}
                    className={`px-2 py-0.5 rounded font-medium cursor-pointer transition-colors ${
                      inspectorBackdrop === opt.id
                        ? 'bg-[#2a3349] text-white'
                        : 'text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-xs text-[#cbd5e1] leading-relaxed">{selectedTile.description}</p>

            {/* Individual Tile Exports */}
            <div className="grid grid-cols-4 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() =>
                  downloadCanvasPng(
                    selectedCanvas,
                    `${tileIndexPad}_${selectedTile.id}_${cfg.cellW}x${cfg.cellH}_1x.png`,
                    1
                  )
                }
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
              >
                <Download className="w-3 h-3" />
                <span>1×</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadCanvasPng(
                    selectedCanvas,
                    `${tileIndexPad}_${selectedTile.id}_${cfg.cellW * 4}x${cfg.cellH * 4}_4x.png`,
                    4
                  )
                }
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
              >
                <Download className="w-3 h-3" />
                <span>4×</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadCanvasPng(
                    selectedCanvas,
                    `${tileIndexPad}_${selectedTile.id}_${cfg.cellW * 8}x${cfg.cellH * 8}_8x.png`,
                    8
                  )
                }
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-[#1e2536] hover:bg-[#2a3349] border border-[#323c54] text-xs font-medium text-white cursor-pointer transition-colors"
              >
                <Download className="w-3 h-3" />
                <span>8×</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadCanvasSvg(
                    selectedCanvas,
                    `${tileIndexPad}_${selectedTile.id}_${cfg.cellW}x${cfg.cellH}.svg`,
                    1
                  )
                }
                className="inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-xs font-semibold text-emerald-300 cursor-pointer transition-colors"
              >
                <Download className="w-3 h-3" />
                <span>SVG</span>
              </button>
            </div>
          </section>

          {/* Interactive Assembled Board Transition Preview */}
          <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                  <Eye className={`w-4 h-4 ${cfg.accentTextClass}`} />
                  <span>
                    {isUnifiedTileset
                      ? 'Connected 2.5D Battlefield: Keep Courtyard + Crash Site + Time Portal (7×10)'
                      : isOverlays
                        ? 'Assembled Board Overlay Preview'
                        : isAshen
                          ? 'Assembled Clearing Preview'
                          : tilesetId === 'training_tiles'
                            ? 'Assembled Training Grounds + Target Dummy Preview'
                            : 'Assembled Board Transition Preview'}
                  </span>
                </h3>
                <p className="text-[11px] text-[#94a3b8] mt-0.5">{cfg.boardPreviewSubtitle}</p>
              </div>
              <div className="flex items-center gap-2">
                {isUnifiedTileset && (
                  <button
                    type="button"
                    onClick={() =>
                      setMapLayout((m) => (m === 'castle_west' ? 'machines_west' : 'castle_west'))
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer transition-colors ${
                      mapLayout === 'machines_west'
                        ? 'bg-[#1F3A40] border-[#2EE6D0]/50 text-[#2EE6D0]'
                        : 'bg-[#12161f] border-[#262e40] text-[#cbd5e1] hover:text-white'
                    }`}
                  >
                    <ArrowLeftRight className="w-3 h-3" />
                    <span>
                      {mapLayout === 'machines_west' ? 'Machines West' : 'Castle West'}
                    </span>
                  </button>
                )}
                {cfg.allowsSampleUnits && (
                  <button
                    type="button"
                    onClick={() => setShowSampleUnits((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer transition-colors ${
                      showSampleUnits
                        ? cfg.accentBgActiveClass
                        : 'bg-[#12161f] border-[#262e40] text-[#94a3b8] hover:text-white'
                    }`}
                  >
                    <Users className="w-3 h-3" />
                    <span>Sample Units</span>
                  </button>
                )}
              </div>
            </div>

            <AssembledHexBoardPreview
              tilesetId={tilesetId}
              showUnits={cfg.allowsSampleUnits && showSampleUnits}
              tileCanvases={tileCanvases}
              selectedTileId={selectedTile.id}
              activeStrokeRgba={cfg.guideStrokeRgba}
              onSelectTileId={(id) => setSelectedId(id)}
              mapLayout={mapLayout}
              portalAnimMode={portalAnimMode}
              gateAnimMode={gateAnimMode}
            />
          </section>
        </div>
      </div>

      {/* Bottom Palette Verification Strip */}
      <section className="bg-[#181d29] border border-[#262e40] rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">
              {cfg.shortName} Palette ({cfg.swatches.length} Tile Colors + #000000 Sheet Background)
            </h3>
            <p className="text-xs text-[#94a3b8]">
              Calm low-contrast palette so units stand out cleanly · Click any swatch to copy hex
            </p>
          </div>
          <span className={`text-xs font-mono ${cfg.accentTextClass}`}>
            {cfg.swatches.length} / 16 Asset Colors
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-8 gap-2">
          {cfg.swatches.map((sw) => {
            const copied = copiedHex === sw.hex;
            return (
              <button
                key={sw.hex}
                type="button"
                onClick={() => copyHex(sw.hex)}
                className="flex items-center gap-2 p-2 rounded-lg bg-[#12161f] border border-[#262e40] hover:border-[#3b4760] text-left cursor-pointer transition-colors"
              >
                <span
                  className="w-6 h-6 rounded border border-white/15 shrink-0"
                  style={{ backgroundColor: sw.hex }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1 text-[11px] font-mono text-white">
                    <span>{sw.hex}</span>
                    {copied ? (
                      <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                    ) : (
                      <Copy className="w-3 h-3 text-[#64748b] shrink-0" />
                    )}
                  </div>
                  <div className="text-[10px] text-[#94a3b8] truncate">{sw.name}</div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
