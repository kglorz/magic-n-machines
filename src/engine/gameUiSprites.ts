/**
 * Procedural Pixel Art Game UI 9-Slice Panel Engine (MAGIC& MACHINES Calm Night Theme)
 *
 * Strictly flat, front-facing, chunky square-pixel art matching the MAGIC& MACHINES main menu:
 * - Zero gradients, zero blur, zero anti-aliasing, zero text/letters/numbers
 * - Very dark navy outlines (#1B1830), NEVER pure black on assets
 * - At most 16 unique colors across the entire 3x2 sheet (15 asset colors + optional #000000 sheet bg)
 * - Every frame is 48x48 native pixels with strictly repeatable middle edges & flat interior fills
 *   for pixel-perfect 9-slice stretching in Godot, Unity, Aseprite, Pygame, or HTML Canvas.
 */

import { ColorRGBA, PixelGrid, hex } from './pixel';

export const UI_PANEL_SIZE = 48;
export const UI_SHEET_COLS = 3;
export const UI_SHEET_ROWS = 2;
export const UI_SHEET_GAP = 12;
export const UI_SHEET_MARGIN = 12;
export const UI_SHEET_W =
  UI_SHEET_MARGIN * 2 + UI_PANEL_SIZE * UI_SHEET_COLS + UI_SHEET_GAP * (UI_SHEET_COLS - 1);
export const UI_SHEET_H =
  UI_SHEET_MARGIN * 2 + UI_PANEL_SIZE * UI_SHEET_ROWS + UI_SHEET_GAP * (UI_SHEET_ROWS - 1);

export type UiSheetBgMode = 'black' | 'transparent' | 'night';

/**
 * Master 15-color asset palette (+ #000000 pure black sheet bg = 16 colors max per sheet).
 */
export const GAME_UI_PAL = {
  outline: hex('#1B1830'),       // 1. Very dark navy outline (never pure black)
  bgNavy: hex('#14102A'),        // 2. Deep night navy (dark inset fill)
  panelDark: hex('#201A38'),     // 3. Dark shade of panel purple
  panelPurple: hex('#2A2347'),   // 4. Flat panel purple fill
  borderPurple: hex('#3B3360'),  // 5. Lighter purple panel border
  mutedPurple: hex('#8A84A8'),   // 6. Muted gray-purple highlight trim
  peach: hex('#F2C28D'),         // 7. Warm peach / gold stud base
  peachDark: hex('#B58450'),     // 8. Dark shade of warm peach / bronze
  cream: hex('#E8E0D0'),         // 9. Warm cream highlight pip
  teal: hex('#2EE6D0'),          // 10. Machines faction bright teal
  tealDark: hex('#188C84'),      // 11. Dark shade of Machines teal
  himFill: hex('#22222C'),       // 12. H.I.M. near-black charcoal fill
  himBorder: hex('#3A3A48'),     // 13. H.I.M. lighter charcoal armor border
  himRed: hex('#FF2A3A'),        // 14. H.I.M. crimson red edge & corner lights
  himRedDark: hex('#8A1020'),    // 15. Dark shade of H.I.M. crimson red
  sheetBlack: hex('#000000'),    // 16. Solid pure black sheet background only
} as const;

export const GAME_UI_SWATCHES: Array<{ name: string; hex: string; role: string }> = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Asset outline' },
  { name: 'Night Navy', hex: '#14102A', role: 'Inset fill / sky' },
  { name: 'Panel Shadow', hex: '#201A38', role: 'Purple dark shade' },
  { name: 'Panel Purple', hex: '#2A2347', role: 'Primary flat fill' },
  { name: 'Border Purple', hex: '#3B3360', role: 'Frame border' },
  { name: 'Muted Lilac', hex: '#8A84A8', role: 'Border highlight' },
  { name: 'Warm Peach', hex: '#F2C28D', role: 'Gold stud base' },
  { name: 'Bronze Shade', hex: '#B58450', role: 'Gold dark shade' },
  { name: 'Moon Cream', hex: '#E8E0D0', role: 'Specular pip' },
  { name: 'Machines Teal', hex: '#2EE6D0', role: 'Teal edge / PCB' },
  { name: 'Teal Shadow', hex: '#188C84', role: 'Teal dark shade' },
  { name: 'H.I.M. Charcoal', hex: '#22222C', role: 'Boss panel fill' },
  { name: 'H.I.M. Plate', hex: '#3A3A48', role: 'Charcoal border' },
  { name: 'H.I.M. Crimson', hex: '#FF2A3A', role: 'Red edge / LED' },
  { name: 'Crimson Shade', hex: '#8A1020', role: 'Red dark shade' },
];

export interface NineSliceInsets {
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Optional centered top notch width kept unstretched when tiling the top edge */
  topNotchWidth?: number;
}

export interface GameUiPanelDef {
  id: string;
  index: number;
  name: string;
  shortName: string;
  col: number;
  row: number;
  width: number;
  height: number;
  fillHex: string;
  slice: NineSliceInsets;
  usage: string;
  details: string;
  drawFn: () => HTMLCanvasElement;
}

/** Draws a crisp axis-aligned rectangular ring (hollow frame) of thickness `t` inside [x, y, w, h]. */
function drawFrameRing(
  g: PixelGrid,
  x: number,
  y: number,
  w: number,
  h: number,
  t: number,
  topCol: ColorRGBA,
  bottomCol: ColorRGBA = topCol,
  leftCol: ColorRGBA = topCol,
  rightCol: ColorRGBA = bottomCol
): void {
  // Bottom & right first, then top & left so lit corners sit cleanly over shadowed corners
  g.rect(x, y + h - t, w, t, bottomCol);
  g.rect(x + w - t, y, t, h, rightCol);
  g.rect(x, y, w, t, topCol);
  g.rect(x, y, t, h, leftCol);
}

/**
 * 1. Standard Panel (48x48)
 * Flat panel purple fill (#2A2347), crisp thin lighter purple border (#3B3360),
 * subtle top highlight lip (#8A84A8) & bottom inner shade (#201A38), dark navy outline (#1B1830).
 */
function drawStandardPanelGrid(): PixelGrid {
  const g = new PixelGrid(UI_PANEL_SIZE, UI_PANEL_SIZE);
  const p = GAME_UI_PAL;

  // Solid base fill
  g.rect(0, 0, 48, 48, p.panelPurple);

  // Outer 2px dark navy outline (#1B1830) — crisp square corners
  drawFrameRing(g, 0, 0, 48, 48, 2, p.outline);

  // 2px lighter purple border (#3B3360)
  drawFrameRing(g, 2, 2, 44, 44, 2, p.borderPurple);

  // Subtle 1-shade pixel highlight along top edge & shadow inside bottom/right
  g.rect(4, 2, 40, 1, p.mutedPurple);
  g.rect(4, 42, 40, 2, p.panelDark);
  g.rect(42, 4, 2, 40, p.panelDark);

  // Subtle chunky 2x2 corner pips for cute readable craft (strictly inside 8px slice margin)
  g.rect(2, 2, 2, 2, p.mutedPurple);
  g.rect(44, 2, 2, 2, p.mutedPurple);
  g.rect(2, 44, 2, 2, p.panelDark);
  g.rect(44, 44, 2, 2, p.panelDark);

  // Re-ensure 100% pure flat center fill across [8..39, 8..39]
  g.rect(6, 6, 36, 36, p.panelPurple);

  return g;
}

/**
 * 2. Dark Inset Panel (48x48)
 * Darker recessed navy fill (#14102A) used for lists, item wells, and log panes.
 * Recessed bevel: shadowed top/left inner rim, lighter purple catch-lip along bottom/right.
 */
function drawDarkInsetPanelGrid(): PixelGrid {
  const g = new PixelGrid(UI_PANEL_SIZE, UI_PANEL_SIZE);
  const p = GAME_UI_PAL;

  // Flat deep night navy interior fill
  g.rect(0, 0, 48, 48, p.bgNavy);

  // Outer 2px dark navy outline (#1B1830)
  drawFrameRing(g, 0, 0, 48, 48, 2, p.outline);

  // Recessed outer bevel rim: darker top/left (#201A38), subtle purple catch-lip bottom/right (#3B3360)
  drawFrameRing(g, 2, 2, 44, 44, 2, p.panelDark, p.borderPurple, p.panelDark, p.borderPurple);

  // Inner top/left cast shadow band so the cavity reads unmistakably inset
  g.rect(4, 4, 40, 2, p.outline);
  g.rect(4, 4, 2, 40, p.outline);

  // Subtle bottom/right deep purple bounce line inside rim
  g.rect(6, 42, 38, 2, p.panelDark);
  g.rect(42, 6, 2, 38, p.panelDark);

  // Tiny square corner notch ticks inside the 8px corner slices
  g.rect(2, 44, 2, 2, p.panelPurple);
  g.rect(44, 2, 2, 2, p.panelPurple);
  g.rect(44, 44, 2, 2, p.mutedPurple);

  // Clean flat #14102A interior across [6..41, 6..41]
  g.rect(6, 6, 36, 36, p.bgNavy);

  return g;
}

/**
 * 3. Tooltip Frame (48x48)
 * Flat panel purple fill (#2A2347) with a crisp chunky centered upward notch at the top.
 * Square corners, thin lighter-purple border (#3B3360), dark navy outline (#1B1830).
 */
function drawTooltipFrameGrid(): PixelGrid {
  const g = new PixelGrid(UI_PANEL_SIZE, UI_PANEL_SIZE);
  const p = GAME_UI_PAL;

  const bodyTop = 6;
  const bodyH = 48 - bodyTop; // 42px tall body (y = 6..47)

  // Flat purple body fill
  g.rect(0, bodyTop, 48, bodyH, p.panelPurple);

  // Outer 2px dark navy outline (#1B1830)
  drawFrameRing(g, 0, bodyTop, 48, bodyH, 2, p.outline);

  // 2px lighter purple border (#3B3360)
  drawFrameRing(g, 2, bodyTop + 2, 44, bodyH - 4, 2, p.borderPurple);

  // Subtle top highlight & bottom inner shade (cleanly repeatable on left & right of notch)
  g.rect(4, bodyTop + 2, 40, 1, p.mutedPurple);
  g.rect(4, 42, 40, 2, p.panelDark);
  g.rect(42, bodyTop + 4, 2, bodyH - 8, p.panelDark);

  // Crisp square corner highlight pips
  g.rect(2, bodyTop + 2, 2, 2, p.mutedPurple);
  g.rect(44, bodyTop + 2, 2, 2, p.mutedPurple);
  g.rect(2, 44, 2, 2, p.panelDark);
  g.rect(44, 44, 2, 2, p.panelDark);

  // Flat interior fill
  g.rect(4, bodyTop + 4, 38, bodyH - 10, p.panelPurple);

  // Centered chunky upward pixel notch at top (x = 16..31, y = 0..9)
  // Step 1: Outer dark navy outline (#1B1830)
  g.rect(22, 0, 4, 2, p.outline);
  g.rect(20, 2, 8, 2, p.outline);
  g.rect(18, 4, 12, 2, p.outline);
  g.rect(16, 6, 16, 2, p.outline);

  // Step 2: Lighter purple inner border stepping up into the notch (#3B3360 + #8A84A8 apex)
  g.rect(22, 2, 4, 2, p.mutedPurple);
  g.rect(20, 4, 8, 2, p.borderPurple);
  g.rect(20, 4, 2, 1, p.mutedPurple);
  g.rect(26, 4, 2, 1, p.mutedPurple);
  g.rect(18, 6, 12, 2, p.borderPurple);
  g.rect(18, 6, 2, 1, p.mutedPurple);
  g.rect(28, 6, 2, 1, p.mutedPurple);

  // Step 3: Open notch throat seamlessly into flat panel purple interior (#2A2347)
  g.rect(22, 4, 4, 2, p.panelPurple);
  g.rect(20, 6, 8, 2, p.panelPurple);
  g.rect(18, 8, 12, 2, p.panelPurple);

  return g;
}

/**
 * 4. Modal Frame (48x48)
 * Thicker ornate purple border with 4 chunky warm peach/gold riveted corner studs
 * (#F2C28D body, #E8E0D0 cream glint, #B58450 bronze shadow). Flat #2A2347 center.
 */
function drawModalFrameGrid(): PixelGrid {
  const g = new PixelGrid(UI_PANEL_SIZE, UI_PANEL_SIZE);
  const p = GAME_UI_PAL;

  // Solid base fill
  g.rect(0, 0, 48, 48, p.panelPurple);

  // Outer 2px dark navy outline (#1B1830)
  drawFrameRing(g, 0, 0, 48, 48, 2, p.outline);

  // Thick 4px purple border band (x/y = 2..45)
  drawFrameRing(g, 2, 2, 44, 44, 4, p.borderPurple);

  // Crisp top/left outer edge bevel highlight (#8A84A8) & bottom/right darker frame shade (#201A38)
  g.rect(2, 2, 44, 1, p.mutedPurple);
  g.rect(2, 2, 1, 44, p.mutedPurple);
  g.rect(3, 45, 43, 1, p.panelDark);
  g.rect(45, 3, 1, 43, p.panelDark);

  // Inner thin warm-gold accent pin-line along the inner border band? Keep clean subtle shadow seam:
  // 2px dark navy inner frame seam (x/y = 6..41)
  drawFrameRing(g, 6, 6, 36, 36, 2, p.outline);

  // 2px soft inner drop shade around cavity (x/y = 8..39)
  g.rect(8, 8, 32, 2, p.panelDark);
  g.rect(8, 8, 2, 32, p.panelDark);
  g.rect(8, 38, 32, 2, p.panelDark);
  g.rect(38, 8, 2, 32, p.panelDark);

  // 100% pure flat center fill [10..37, 10..37]
  g.rect(10, 10, 28, 28, p.panelPurple);

  // Four chunky armored corner brackets with warm gold/peach studs (strictly inside 12x12 corners)
  const drawCornerStud = (cx: number, cy: number, flipX: boolean, flipY: boolean) => {
    // 10x10 framed corner plate
    g.rect(cx, cy, 10, 10, p.outline);
    g.rect(cx + 2, cy + 2, 6, 6, p.borderPurple);

    // 4x4 chunky warm gold/peach stud centered inside the plate
    const sx = cx + 3;
    const sy = cy + 3;
    g.rect(sx, sy, 4, 4, p.peach);
    // 1 dark shade bottom-right bronze bevel
    g.rect(sx, sy + 3, 4, 1, p.peachDark);
    g.rect(sx + 3, sy, 1, 4, p.peachDark);
    // 1 light cream specular pixel at top-left
    g.rect(sx, sy, 2, 1, p.cream);
    g.set(sx, sy + 1, p.cream);

    // Subtle 2px gold L-accent pips stepping off the inner corner bracket
    const px = flipX ? cx - 2 : cx + 10;
    const py = flipY ? cy - 2 : cy + 10;
    g.rect(px, flipY ? cy + 4 : cy + 4, 2, 2, p.peachDark);
    g.rect(flipX ? cx + 4 : cx + 4, py, 2, 2, p.peachDark);
  };

  drawCornerStud(0, 0, false, false);
  drawCornerStud(38, 0, true, false);
  drawCornerStud(0, 38, false, true);
  drawCornerStud(38, 38, true, true);

  return g;
}

/**
 * 5. Machines Panel (48x48)
 * Same calm night panel purple (#2A2347) with a crisp Machines teal edge line
 * (#2EE6D0 lit / #188C84 shaded) and tiny right-angle circuit corner traces & nodes.
 */
function drawMachinesPanelGrid(): PixelGrid {
  const g = new PixelGrid(UI_PANEL_SIZE, UI_PANEL_SIZE);
  const p = GAME_UI_PAL;

  // Flat panel purple base
  g.rect(0, 0, 48, 48, p.panelPurple);

  // Outer 2px dark navy outline (#1B1830)
  drawFrameRing(g, 0, 0, 48, 48, 2, p.outline);

  // 2px purple armor bezel (#3B3360)
  drawFrameRing(g, 2, 2, 44, 44, 2, p.borderPurple);

  // Crisp 2px Machines teal edge line (#2EE6D0 top/left, #188C84 bottom/right) — cleanly repeatable!
  drawFrameRing(g, 4, 4, 40, 40, 2, p.teal, p.tealDark, p.teal, p.tealDark);

  // Inner dark groove framing the flat purple cavity
  drawFrameRing(g, 6, 6, 36, 36, 2, p.panelDark);

  // Flat center purple fill [8..39, 8..39]
  g.rect(8, 8, 32, 32, p.panelPurple);

  // Subtle corner armor blocks + tiny PCB circuit corner traces & glowing terminal pads (inside 12x12)
  // Top-left circuit corner
  g.rect(2, 2, 4, 4, p.teal);
  g.rect(2, 2, 2, 2, p.cream);
  g.rect(6, 8, 4, 2, p.tealDark);
  g.rect(8, 6, 2, 4, p.tealDark);
  g.rect(8, 8, 4, 4, p.outline);
  g.rect(9, 9, 2, 2, p.teal);

  // Top-right circuit corner
  g.rect(42, 2, 4, 4, p.teal);
  g.rect(44, 2, 2, 2, p.cream);
  g.rect(38, 8, 4, 2, p.tealDark);
  g.rect(38, 6, 2, 4, p.tealDark);
  g.rect(36, 8, 4, 4, p.outline);
  g.rect(37, 9, 2, 2, p.teal);

  // Bottom-left circuit corner
  g.rect(2, 42, 4, 4, p.tealDark);
  g.rect(4, 42, 2, 2, p.teal);
  g.rect(6, 38, 4, 2, p.tealDark);
  g.rect(8, 38, 2, 4, p.tealDark);
  g.rect(8, 36, 4, 4, p.outline);
  g.rect(9, 37, 2, 2, p.teal);

  // Bottom-right circuit corner
  g.rect(42, 42, 4, 4, p.tealDark);
  g.rect(42, 42, 2, 2, p.teal);
  g.rect(38, 38, 4, 2, p.tealDark);
  g.rect(38, 38, 2, 4, p.tealDark);
  g.rect(36, 36, 4, 4, p.outline);
  g.rect(37, 37, 2, 2, p.teal);

  // Strictly clean flat center [12..35, 12..35]
  g.rect(12, 12, 24, 24, p.panelPurple);

  return g;
}

/**
 * 6. H.I.M. Panel (48x48)
 * Near-black charcoal fill (#22222C) with armored charcoal border (#3A3A48),
 * blazing crimson red edge line (#FF2A3A lit / #8A1020 shaded), and tiny red corner lights.
 */
function drawHimPanelGrid(): PixelGrid {
  const g = new PixelGrid(UI_PANEL_SIZE, UI_PANEL_SIZE);
  const p = GAME_UI_PAL;

  // Flat near-black charcoal base fill
  g.rect(0, 0, 48, 48, p.himFill);

  // Outer 2px very dark navy outline (#1B1830 — NOT pure black)
  drawFrameRing(g, 0, 0, 48, 48, 2, p.outline);

  // 2px charcoal armor border plating (#3A3A48)
  drawFrameRing(g, 2, 2, 44, 44, 2, p.himBorder);

  // Crisp 2px H.I.M. crimson red edge line (#FF2A3A top/left, #8A1020 bottom/right)
  drawFrameRing(g, 4, 4, 40, 40, 2, p.himRed, p.himRedDark, p.himRed, p.himRedDark);

  // 2px dark navy recessed inner channel around flat charcoal interior
  drawFrameRing(g, 6, 6, 36, 36, 2, p.outline);

  // Flat charcoal interior fill
  g.rect(8, 8, 32, 32, p.himFill);

  // Tiny glowing red corner indicator lights in armored charcoal corner housings (inside 12x12)
  const drawRedCornerLight = (cx: number, cy: number, innerX: number, innerY: number, litTop: boolean) => {
    // Armored outer corner cap
    g.rect(cx, cy, 8, 8, p.outline);
    g.rect(cx + 2, cy + 2, 4, 4, p.himBorder);
    // Tiny glowing crimson LED light inside socket
    g.rect(cx + 3, cy + 3, 2, 2, p.himRed);
    if (litTop) {
      g.set(cx + 3, cy + 3, p.cream);
    }
    // Inner recessed dark-red sensor pip hugging the inner frame corner
    g.rect(innerX, innerY, 4, 4, p.outline);
    g.rect(innerX + 1, innerY + 1, 2, 2, litTop ? p.himRed : p.himRedDark);
  };

  drawRedCornerLight(0, 0, 8, 8, true);
  drawRedCornerLight(40, 0, 36, 8, true);
  drawRedCornerLight(0, 40, 8, 36, false);
  drawRedCornerLight(40, 40, 36, 36, false);

  // Tiny crimson bracket ticks along the outside of the corner caps (still inside 12px slice)
  g.rect(8, 2, 2, 2, p.himRedDark);
  g.rect(2, 8, 2, 2, p.himRedDark);
  g.rect(38, 2, 2, 2, p.himRedDark);
  g.rect(44, 8, 2, 2, p.himRedDark);
  g.rect(8, 44, 2, 2, p.himRedDark);
  g.rect(2, 38, 2, 2, p.himRedDark);
  g.rect(38, 44, 2, 2, p.himRedDark);
  g.rect(44, 38, 2, 2, p.himRedDark);

  // Strictly flat #22222C interior [12..35, 12..35]
  g.rect(12, 12, 24, 24, p.himFill);

  return g;
}

const panelGridBuilders: Record<string, () => PixelGrid> = {
  standard_panel: drawStandardPanelGrid,
  dark_inset_panel: drawDarkInsetPanelGrid,
  tooltip_frame: drawTooltipFrameGrid,
  modal_frame: drawModalFrameGrid,
  machines_panel: drawMachinesPanelGrid,
  him_panel: drawHimPanelGrid,
};

const panelCanvasCache = new Map<string, HTMLCanvasElement>();

function renderCachedPanel(id: string): HTMLCanvasElement {
  const hit = panelCanvasCache.get(id);
  if (hit) return hit;
  const builder = panelGridBuilders[id];
  const canvas = builder().toCanvas();
  panelCanvasCache.set(id, canvas);
  return canvas;
}

export const GAME_UI_PANELS: GameUiPanelDef[] = [
  {
    id: 'standard_panel',
    index: 1,
    name: 'Standard Panel',
    shortName: 'Standard',
    col: 0,
    row: 0,
    width: UI_PANEL_SIZE,
    height: UI_PANEL_SIZE,
    fillHex: '#2A2347',
    slice: { left: 8, right: 8, top: 8, bottom: 8 },
    usage: 'HUD cards, menus, unit sheets & general containers',
    details: 'Flat #2A2347 purple fill, 2px #3B3360 border, crisp #8A84A8 top lip & #201A38 bottom inner shade.',
    drawFn: () => renderCachedPanel('standard_panel'),
  },
  {
    id: 'dark_inset_panel',
    index: 2,
    name: 'Dark Inset Panel',
    shortName: 'Dark Inset',
    col: 1,
    row: 0,
    width: UI_PANEL_SIZE,
    height: UI_PANEL_SIZE,
    fillHex: '#14102A',
    slice: { left: 8, right: 8, top: 8, bottom: 8 },
    usage: 'Scrollable lists, codex slots, logs & recessed wells',
    details: 'Flat #14102A night navy fill, inverted top/left cast shadow recess & bottom/right #3B3360 catch lip.',
    drawFn: () => renderCachedPanel('dark_inset_panel'),
  },
  {
    id: 'tooltip_frame',
    index: 3,
    name: 'Tooltip Frame',
    shortName: 'Tooltip',
    col: 2,
    row: 0,
    width: UI_PANEL_SIZE,
    height: UI_PANEL_SIZE,
    fillHex: '#2A2347',
    slice: { left: 8, right: 8, top: 14, bottom: 8, topNotchWidth: 16 },
    usage: 'Hover descriptions, skill popovers & stat callouts',
    details: 'Flat #2A2347 purple fill with a crisp centered upward pixel notch that stays unstretched at any width.',
    drawFn: () => renderCachedPanel('tooltip_frame'),
  },
  {
    id: 'modal_frame',
    index: 4,
    name: 'Modal Frame',
    shortName: 'Modal',
    col: 0,
    row: 1,
    width: UI_PANEL_SIZE,
    height: UI_PANEL_SIZE,
    fillHex: '#2A2347',
    slice: { left: 12, right: 12, top: 12, bottom: 12 },
    usage: 'Confirm dialogs, settings windows & reward popups',
    details: 'Thick 4px #3B3360 framed border with double dark navy seam & chunky #F2C28D peach-gold corner studs.',
    drawFn: () => renderCachedPanel('modal_frame'),
  },
  {
    id: 'machines_panel',
    index: 5,
    name: 'Machines Panel',
    shortName: 'Machines',
    col: 1,
    row: 1,
    width: UI_PANEL_SIZE,
    height: UI_PANEL_SIZE,
    fillHex: '#2A2347',
    slice: { left: 12, right: 12, top: 12, bottom: 12 },
    usage: 'Machines faction cards, tech upgrades & robot intel',
    details: 'Flat #2A2347 purple fill framed by a #2EE6D0 / #188C84 teal edge line & right-angle corner circuit nodes.',
    drawFn: () => renderCachedPanel('machines_panel'),
  },
  {
    id: 'him_panel',
    index: 6,
    name: 'H.I.M. Panel',
    shortName: 'H.I.M.',
    col: 2,
    row: 1,
    width: UI_PANEL_SIZE,
    height: UI_PANEL_SIZE,
    fillHex: '#22222C',
    slice: { left: 12, right: 12, top: 12, bottom: 12 },
    usage: 'Boss encounter banners, alerts & H.I.M. transmissions',
    details: 'Near-black #22222C charcoal fill, #3A3A48 plating, #FF2A3A crimson edge line & glowing red corner lights.',
    drawFn: () => renderCachedPanel('him_panel'),
  },
];

const sheetCache = new Map<UiSheetBgMode, HTMLCanvasElement>();

/**
 * Generates the complete 3-column × 2-row 9-slice UI panel sprite sheet (192×132 native pixels).
 * Contains ZERO text, ZERO letters, ZERO numbers, and at most 16 unique flat colors.
 */
export function makeGameUiPanelSheet(bgMode: UiSheetBgMode = 'black'): HTMLCanvasElement {
  const cached = sheetCache.get(bgMode);
  if (cached) return cached;

  const sheet = new PixelGrid(UI_SHEET_W, UI_SHEET_H);
  if (bgMode === 'black') {
    sheet.fill(GAME_UI_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(GAME_UI_PAL.bgNavy);
  }

  for (const panel of GAME_UI_PANELS) {
    const ox = UI_SHEET_MARGIN + panel.col * (UI_PANEL_SIZE + UI_SHEET_GAP);
    const oy = UI_SHEET_MARGIN + panel.row * (UI_PANEL_SIZE + UI_SHEET_GAP);
    const pg = panelGridBuilders[panel.id]();
    for (let y = 0; y < pg.h; y++) {
      for (let x = 0; x < pg.w; x++) {
        const si = (y * pg.w + x) * 4;
        if (pg.data[si + 3] > 0) {
          sheet.set(ox + x, oy + y, [
            pg.data[si],
            pg.data[si + 1],
            pg.data[si + 2],
            pg.data[si + 3],
          ]);
        }
      }
    }
  }

  const canvas = sheet.toCanvas();
  sheetCache.set(bgMode, canvas);
  return canvas;
}

/**
 * Draws a pixel-exact 9-slice stretched panel onto a fresh native HTMLCanvasElement.
 * Preserves crisp square pixels, exact corner sizes, and (for the Tooltip Frame) keeps
 * the top centered notch crisp and unstretched in the middle of the top edge.
 */
export function renderStretchedNineSlice(
  panel: GameUiPanelDef,
  targetW: number,
  targetH: number
): HTMLCanvasElement {
  const { left: l, right: r, top: t, bottom: b, topNotchWidth } = panel.slice;
  const sw = panel.width;
  const sh = panel.height;
  const w = Math.max(l + r + (topNotchWidth ?? 2), Math.round(targetW));
  const h = Math.max(t + b + 2, Math.round(targetH));

  const src = panel.drawFn();
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return out;
  ctx.imageSmoothingEnabled = false;

  const midSrcW = sw - l - r;
  const midSrcH = sh - t - b;
  const midDstW = w - l - r;
  const midDstH = h - t - b;

  // 4 corners (exact unstretched pixel copies)
  ctx.drawImage(src, 0, 0, l, t, 0, 0, l, t);
  ctx.drawImage(src, sw - r, 0, r, t, w - r, 0, r, t);
  ctx.drawImage(src, 0, sh - b, l, b, 0, h - b, l, b);
  ctx.drawImage(src, sw - r, sh - b, r, b, w - r, h - b, r, b);

  // Top edge (keep centered notch unstretched when present!)
  if (topNotchWidth && topNotchWidth > 0) {
    const notchSrcX = Math.floor((sw - topNotchWidth) / 2);
    const notchDstX = Math.floor((w - topNotchWidth) / 2);
    const leftEdgeSrcW = notchSrcX - l;
    const rightEdgeSrcX = notchSrcX + topNotchWidth;
    const rightEdgeSrcW = sw - r - rightEdgeSrcX;
    const leftEdgeDstW = Math.max(0, notchDstX - l);
    const rightEdgeDstX = notchDstX + topNotchWidth;
    const rightEdgeDstW = Math.max(0, w - r - rightEdgeDstX);

    if (leftEdgeDstW > 0 && leftEdgeSrcW > 0) {
      ctx.drawImage(src, l, 0, leftEdgeSrcW, t, l, 0, leftEdgeDstW, t);
    }
    ctx.drawImage(src, notchSrcX, 0, topNotchWidth, t, notchDstX, 0, topNotchWidth, t);
    if (rightEdgeDstW > 0 && rightEdgeSrcW > 0) {
      ctx.drawImage(src, rightEdgeSrcX, 0, rightEdgeSrcW, t, rightEdgeDstX, 0, rightEdgeDstW, t);
    }
  } else {
    ctx.drawImage(src, l, 0, midSrcW, t, l, 0, midDstW, t);
  }

  // Bottom, left, right edges
  ctx.drawImage(src, l, sh - b, midSrcW, b, l, h - b, midDstW, b);
  ctx.drawImage(src, 0, t, l, midSrcH, 0, t, l, midDstH);
  ctx.drawImage(src, sw - r, t, r, midSrcH, w - r, t, r, midDstH);

  // Flat center fill
  ctx.drawImage(src, l, t, midSrcW, midSrcH, l, t, midDstW, midDstH);

  return out;
}

export function buildGameUiMetadata() {
  return {
    sheet: {
      name: 'magic_and_machines_ui_panels',
      columns: UI_SHEET_COLS,
      rows: UI_SHEET_ROWS,
      cellWidth: UI_PANEL_SIZE,
      cellHeight: UI_PANEL_SIZE,
      gap: UI_SHEET_GAP,
      margin: UI_SHEET_MARGIN,
      sheetWidth: UI_SHEET_W,
      sheetHeight: UI_SHEET_H,
      maxColors: 16,
      outlineColor: '#1B1830',
    },
    panels: GAME_UI_PANELS.map((p) => ({
      index: p.index,
      id: p.id,
      name: p.name,
      x: UI_SHEET_MARGIN + p.col * (UI_PANEL_SIZE + UI_SHEET_GAP),
      y: UI_SHEET_MARGIN + p.row * (UI_PANEL_SIZE + UI_SHEET_GAP),
      width: p.width,
      height: p.height,
      fillColor: p.fillHex,
      nineSlice: p.slice,
    })),
  };
}
