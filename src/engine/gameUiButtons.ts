/**
 * Procedural Pixel Art Game UI 9-Slice Button Sheet Engine (MAGIC& MACHINES Calm Night Theme)
 *
 * Strictly flat, front-facing, chunky square-pixel art matching the MAGIC& MACHINES main menu:
 * - Zero gradients, zero blur, zero anti-aliasing, zero text/letters/numbers
 * - Very dark navy outlines (#1B1830), NEVER pure black on assets
 * - Strictly 15 asset colors (+ optional #000000 pure black sheet bg = 16 unique colors max)
 * - 4 columns × 4 rows sheet:
 *   Row 1: Primary button (peach fill + darker peach bottom edge) — 64×20 — normal, hover, pressed (-1px), disabled
 *   Row 2: Secondary button (dark purple fill + lighter border)   — 64×20 — normal, hover, pressed (-1px), disabled
 *   Row 3: Danger button (muted red)                              — 64×20 — normal, hover, pressed (-1px), disabled
 *   Row 4: Small square icon button (20×20) in 4 states + Close button (20×20 with X cross) in 3 states
 */

import { ColorRGBA, PixelGrid, hex } from './pixel';
import { NineSliceInsets, UiSheetBgMode } from './gameUiSprites';

export const UI_BTN_WIDE_W = 64;
export const UI_BTN_H = 20;
export const UI_BTN_SQ_SIZE = 20;

export const UI_BTN_SHEET_MARGIN = 12;
export const UI_BTN_SHEET_GAP_X = 12;
export const UI_BTN_SHEET_GAP_Y = 12;
export const UI_BTN_SQ_GAP_X = 12;

export const UI_BTN_SHEET_W =
  UI_BTN_SHEET_MARGIN * 2 + UI_BTN_WIDE_W * 4 + UI_BTN_SHEET_GAP_X * 3; // 316px
export const UI_BTN_SHEET_H =
  UI_BTN_SHEET_MARGIN * 2 + UI_BTN_H * 4 + UI_BTN_SHEET_GAP_Y * 3; // 140px

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'icon' | 'close';
export type ButtonState = 'normal' | 'hover' | 'pressed' | 'disabled';

/**
 * Strictly 15 flat asset colors (+ #000000 sheet background only = 16 unique colors total).
 * Each family uses one base color, one light shade, and one dark shade.
 */
export const GAME_UI_BUTTON_PAL = {
  outline: hex('#1B1830'),       // 1. Very dark navy outline (NEVER pure black)
  peach: hex('#F2C28D'),         // 2. Primary peach normal fill
  peachLight: hex('#FCE2BE'),    // 3. Primary peach bright hover fill & top highlight
  peachDark: hex('#C88F5A'),     // 4. Primary darker peach bottom edge & shadow
  cream: hex('#E8E0D0'),         // 5. Warm moon cream specular & close X cross
  purple: hex('#2A2347'),        // 6. Secondary & icon dark purple normal fill
  purpleLight: hex('#3B3360'),   // 7. Secondary lighter purple border & hover fill
  purpleDark: hex('#201A38'),    // 8. Secondary dark purple bottom edge & pressed shade
  purpleHi: hex('#5A5085'),      // 9. Secondary hover top border catch-light
  red: hex('#A23A4A'),           // 10. Danger & close muted red normal fill
  redLight: hex('#C44F60'),      // 11. Danger muted red hover fill & top highlight
  redDark: hex('#6E2331'),       // 12. Danger muted red dark bottom edge & shadow
  gray: hex('#4B475C'),          // 13. Disabled muted gray fill
  grayDark: hex('#353245'),      // 14. Disabled dark gray bottom edge & shadow
  grayLight: hex('#8A84A8'),     // 15. Disabled muted gray-purple border & highlight
  sheetBlack: hex('#000000'),    // 16. Solid pure black sheet background ONLY
} as const;

export const GAME_UI_BUTTON_SWATCHES: Array<{ name: string; hex: string; role: string }> = [
  { name: 'Navy Outline', hex: '#1B1830', role: 'Asset outline' },
  { name: 'Warm Peach', hex: '#F2C28D', role: 'Primary normal' },
  { name: 'Bright Peach', hex: '#FCE2BE', role: 'Primary hover / light' },
  { name: 'Peach Shade', hex: '#C88F5A', role: 'Primary bottom edge' },
  { name: 'Moon Cream', hex: '#E8E0D0', role: 'Specular / close X' },
  { name: 'Panel Purple', hex: '#2A2347', role: 'Secondary / icon fill' },
  { name: 'Border Purple', hex: '#3B3360', role: 'Secondary border / hover' },
  { name: 'Purple Shade', hex: '#201A38', role: 'Secondary bottom edge' },
  { name: 'Lilac Trim', hex: '#5A5085', role: 'Secondary hover trim' },
  { name: 'Muted Red', hex: '#A23A4A', role: 'Danger / close fill' },
  { name: 'Bright Red', hex: '#C44F60', role: 'Danger hover / light' },
  { name: 'Red Shade', hex: '#6E2331', role: 'Danger bottom edge' },
  { name: 'Disabled Gray', hex: '#4B475C', role: 'Disabled fill' },
  { name: 'Gray Shade', hex: '#353245', role: 'Disabled bottom edge' },
  { name: 'Muted Lilac', hex: '#8A84A8', role: 'Disabled rim / trim' },
];

export interface GameUiButtonDef {
  id: string;
  index: number;
  name: string;
  rowLabel: string;
  variant: ButtonVariant;
  state: ButtonState;
  row: number;
  col: number;
  /** Exact top-left X coordinate inside the 4x4 sprite sheet */
  sheetX: number;
  /** Exact top-left Y coordinate inside the 4x4 sprite sheet */
  sheetY: number;
  width: number;
  height: number;
  fillHex: string;
  hasCloseCross?: boolean;
  slice: NineSliceInsets;
  details: string;
  drawFn: () => HTMLCanvasElement;
}

interface ButtonColorScheme {
  fill: ColorRGBA;
  topLip: ColorRGBA;
  sideBorder: ColorRGBA;
  sideBorderRight: ColorRGBA;
  bottomEdge: ColorRGBA;
  cornerLight: ColorRGBA;
  cornerDark: ColorRGBA;
  pressedTopShade: ColorRGBA;
  /** Optional 1px inner border right inside the outer outline (for framed secondary/icon buttons) */
  innerBorder?: ColorRGBA;
}

function getScheme(variant: ButtonVariant, state: ButtonState): ButtonColorScheme {
  const p = GAME_UI_BUTTON_PAL;

  if (state === 'disabled') {
    if (variant === 'secondary' || variant === 'icon') {
      return {
        fill: p.grayDark,
        topLip: p.gray,
        sideBorder: p.gray,
        sideBorderRight: p.gray,
        bottomEdge: p.purpleDark,
        cornerLight: p.gray,
        cornerDark: p.purpleDark,
        pressedTopShade: p.purpleDark,
        innerBorder: p.gray,
      };
    }
    return {
      fill: p.gray,
      topLip: p.grayLight,
      sideBorder: p.grayLight,
      sideBorderRight: p.grayDark,
      bottomEdge: p.grayDark,
      cornerLight: p.grayLight,
      cornerDark: p.grayDark,
      pressedTopShade: p.grayDark,
    };
  }

  if (variant === 'primary') {
    if (state === 'hover') {
      return {
        fill: p.peachLight,
        topLip: p.cream,
        sideBorder: p.cream,
        sideBorderRight: p.peach,
        bottomEdge: p.peachDark,
        cornerLight: p.cream,
        cornerDark: p.peachDark,
        pressedTopShade: p.peach,
      };
    }
    if (state === 'pressed') {
      return {
        fill: p.peach,
        topLip: p.peachDark,
        sideBorder: p.peachDark,
        sideBorderRight: p.peachDark,
        bottomEdge: p.peachDark,
        cornerLight: p.peachDark,
        cornerDark: p.peachDark,
        pressedTopShade: p.peachDark,
      };
    }
    // normal
    return {
      fill: p.peach,
      topLip: p.peachLight,
      sideBorder: p.peachLight,
      sideBorderRight: p.peachDark,
      bottomEdge: p.peachDark,
      cornerLight: p.cream,
      cornerDark: p.peachDark,
      pressedTopShade: p.peachDark,
    };
  }

  if (variant === 'danger' || variant === 'close') {
    if (state === 'hover') {
      return {
        fill: p.redLight,
        topLip: p.peach,
        sideBorder: p.redLight,
        sideBorderRight: p.red,
        bottomEdge: p.redDark,
        cornerLight: p.peach,
        cornerDark: p.redDark,
        pressedTopShade: p.redDark,
      };
    }
    if (state === 'pressed') {
      return {
        fill: p.red,
        topLip: p.redDark,
        sideBorder: p.redDark,
        sideBorderRight: p.redDark,
        bottomEdge: p.redDark,
        cornerLight: p.redDark,
        cornerDark: p.redDark,
        pressedTopShade: p.redDark,
      };
    }
    // normal
    return {
      fill: p.red,
      topLip: p.redLight,
      sideBorder: p.redLight,
      sideBorderRight: p.redDark,
      bottomEdge: p.redDark,
      cornerLight: p.redLight,
      cornerDark: p.redDark,
      pressedTopShade: p.redDark,
    };
  }

  // secondary & icon (dark purple fill with lighter purple border, matching main menu buttons)
  if (state === 'hover') {
    return {
      fill: p.purpleLight,
      topLip: p.grayLight,
      sideBorder: p.purpleHi,
      sideBorderRight: p.purpleHi,
      bottomEdge: p.purpleDark,
      cornerLight: p.grayLight,
      cornerDark: p.purpleDark,
      pressedTopShade: p.purpleDark,
      innerBorder: p.purpleHi,
    };
  }
  if (state === 'pressed') {
    return {
      fill: p.purpleDark,
      topLip: p.purpleDark,
      sideBorder: p.purpleLight,
      sideBorderRight: p.purpleLight,
      bottomEdge: p.purpleDark,
      cornerLight: p.purple,
      cornerDark: p.purpleDark,
      pressedTopShade: p.outline,
      innerBorder: p.purpleLight,
    };
  }
  // normal
  return {
    fill: p.purple,
    topLip: p.purpleHi,
    sideBorder: p.purpleLight,
    sideBorderRight: p.purpleLight,
    bottomEdge: p.purpleDark,
    cornerLight: p.grayLight,
    cornerDark: p.purpleDark,
    pressedTopShade: p.purpleDark,
    innerBorder: p.purpleLight,
  };
}

/**
 * Draws a chunky flat front-facing pixel button with square corners,
 * #1B1830 dark navy outline, strictly repeatable 9-slice edges, and flat center fill.
 * Pressed state is physically pushed down 1 pixel (top row y=0 left transparent,
 * bottom anchored at y=h-1 with compressed 1px bottom bevel).
 */
function drawButtonGrid(
  w: number,
  h: number,
  variant: ButtonVariant,
  state: ButtonState,
  withCloseCross = false
): PixelGrid {
  const g = new PixelGrid(w, h);
  const p = GAME_UI_BUTTON_PAL;
  const s = getScheme(variant, state);
  const isPressed = state === 'pressed';
  const isFramed = variant === 'secondary' || variant === 'icon';

  const topY = isPressed ? 1 : 0;
  const boxH = h - topY; // 20px normal/hover/disabled, 19px pressed (anchored at bottom)

  // Base fill
  g.rect(0, topY, w, boxH, s.fill);

  // Outer 1px very dark navy outline (#1B1830 — NEVER pure black), crisp square corners
  g.rect(0, topY, w, 1, p.outline);
  g.rect(0, h - 1, w, 1, p.outline);
  g.rect(0, topY, 1, boxH, p.outline);
  g.rect(w - 1, topY, 1, boxH, p.outline);

  if (isPressed) {
    if (isFramed && s.innerBorder) {
      // Framed secondary/icon pressed: muted side border, dark depressed top & thin bottom
      g.rect(1, topY + 1, w - 2, 1, s.innerBorder);
      g.rect(1, h - 2, w - 2, 1, s.innerBorder);
      g.rect(1, topY + 1, 1, boxH - 2, s.innerBorder);
      g.rect(w - 2, topY + 1, 1, boxH - 2, s.innerBorder);
      // Recessed top shadow line inside border so it feels clicked in
      g.rect(2, topY + 2, w - 4, 1, p.outline);
      g.rect(2, topY + 3, w - 4, h - topY - 5, s.fill);
    } else {
      // Solid bevel button (primary / danger / close) pressed: pushed down 1px + compressed 1px bottom edge
      g.rect(1, topY + 1, w - 2, 2, s.pressedTopShade);
      g.rect(1, topY + 1, 1, boxH - 2, s.sideBorder);
      g.rect(w - 2, topY + 1, 1, boxH - 2, s.sideBorderRight);
      g.rect(1, h - 2, w - 2, 1, s.bottomEdge);
      // Pure flat fill in body
      g.rect(2, topY + 3, w - 4, h - topY - 5, s.fill);
    }
  } else {
    if (isFramed && s.innerBorder) {
      // Secondary / Square icon button: crisp lighter-purple inner frame matching main menu
      g.rect(1, topY + 1, w - 2, 1, s.innerBorder);
      g.rect(1, h - 2, w - 2, 1, s.innerBorder);
      g.rect(1, topY + 1, 1, boxH - 2, s.innerBorder);
      g.rect(w - 2, topY + 1, 1, boxH - 2, s.innerBorder);

      // Subtle crisp top highlight inside border (x=2..w-3) & darker 2px bottom bevel lip
      g.rect(1, topY + 1, w - 2, 1, s.topLip);
      g.rect(2, h - 4, w - 4, 2, s.bottomEdge);

      // Subtle 1px square corner accents strictly inside the 5px corner slice
      g.set(1, topY + 1, s.cornerLight);
      g.set(w - 2, topY + 1, s.cornerLight);
      g.set(1, h - 2, s.cornerDark);
      g.set(w - 2, h - 2, s.cornerDark);
      // Re-assert crisp interior flat fill
      g.rect(2, topY + 2, w - 4, h - topY - 6, s.fill);
    } else {
      // Solid tactile button (Primary peach / Danger muted red / Close):
      // Prominent chunky 3px darker bottom edge + crisp 1px light top catch-light
      g.rect(1, topY + 1, w - 2, 1, s.topLip);
      // Subtle 1px side bevels
      g.rect(1, topY + 2, 1, boxH - 3, s.sideBorder);
      g.rect(w - 2, topY + 2, 1, boxH - 3, s.sideBorderRight);
      // Chunky 3px darker bottom edge (exact prompt: "peach fill with a darker peach bottom edge")
      g.rect(1, h - 4, w - 2, 3, s.bottomEdge);
      // Crisp top corner highlight pixel & bottom corner shade pixel (inside slice corners)
      g.set(1, topY + 1, s.cornerLight);
      g.set(w - 2, topY + 1, s.cornerLight);
      g.set(1, h - 2, s.cornerDark);
      g.set(w - 2, h - 2, s.cornerDark);
      // Guarantee pure flat single-color body across middle
      g.rect(2, topY + 2, w - 4, h - 4 - (topY + 2), s.fill);
    }
  }

  // Optional chunky pixel X cross for the 20×20 Close button (geometric icon, NO text)
  if (withCloseCross) {
    // 8×8 bold 2px-thick symmetrical X cross centered on the button face
    // Shifts down 1 exact pixel when pressed so it moves with the cap!
    const ox = Math.floor((w - 8) / 2); // 6 for 20px button
    const oy = isPressed ? 6 : 5;
    const crossCol = p.cream;
    const shadowCol = p.redDark;

    // 1px dark underside shadow for crisp chunky readability
    for (let i = 0; i < 7; i++) {
      g.rect(ox + i, oy + i + 1, 2, 2, shadowCol);
      g.rect(ox + (6 - i), oy + i + 1, 2, 2, shadowCol);
    }
    // Crisp flat 2px-thick diagonal X strokes
    for (let i = 0; i < 7; i++) {
      g.rect(ox + i, oy + i, 2, 2, crossCol);
      g.rect(ox + (6 - i), oy + i, 2, 2, crossCol);
    }
  }

  return g;
}

const colX = (col: number) => UI_BTN_SHEET_MARGIN + col * (UI_BTN_WIDE_W + UI_BTN_SHEET_GAP_X);
const rowY = (row: number) => UI_BTN_SHEET_MARGIN + row * (UI_BTN_H + UI_BTN_SHEET_GAP_Y);

// Row 4 placement: 4 icon squares aligned to Col 1 left edge, 3 close squares aligned to Col 3 left edge
const ICON_ROW_X = [0, 1, 2, 3].map(
  (i) => colX(0) + i * (UI_BTN_SQ_SIZE + UI_BTN_SQ_GAP_X)
); // 12, 44, 76, 108
const CLOSE_ROW_X = [0, 1, 2].map(
  (i) => colX(2) + i * (UI_BTN_SQ_SIZE + UI_BTN_SQ_GAP_X)
); // 164, 196, 228

const buttonCache = new Map<string, HTMLCanvasElement>();

function renderCachedButton(
  id: string,
  w: number,
  h: number,
  variant: ButtonVariant,
  state: ButtonState,
  withCloseCross = false
): HTMLCanvasElement {
  const hit = buttonCache.get(id);
  if (hit) return hit;
  const c = drawButtonGrid(w, h, variant, state, withCloseCross).toCanvas();
  buttonCache.set(id, c);
  return c;
}

const WIDE_SLICE: NineSliceInsets = { left: 6, right: 6, top: 5, bottom: 5 };
const SQ_SLICE: NineSliceInsets = { left: 5, right: 5, top: 5, bottom: 5 };

const STATE_LABEL: Record<ButtonState, string> = {
  normal: 'Normal',
  hover: 'Hover',
  pressed: 'Pressed',
  disabled: 'Disabled',
};

function fillHexFor(variant: ButtonVariant, state: ButtonState): string {
  if (state === 'disabled') {
    return variant === 'secondary' || variant === 'icon' ? '#353245' : '#4B475C';
  }
  if (variant === 'primary') return state === 'hover' ? '#FCE2BE' : '#F2C28D';
  if (variant === 'danger' || variant === 'close') return state === 'hover' ? '#C44F60' : '#A23A4A';
  if (state === 'hover') return '#3B3360';
  if (state === 'pressed') return '#201A38';
  return '#2A2347';
}

function buildButtonDefs(): GameUiButtonDef[] {
  const list: GameUiButtonDef[] = [];
  let idx = 1;

  const states4: ButtonState[] = ['normal', 'hover', 'pressed', 'disabled'];

  const wideRows: Array<{
    variant: 'primary' | 'secondary' | 'danger';
    label: string;
    row: number;
    desc: Record<ButtonState, string>;
  }> = [
    {
      variant: 'primary',
      label: 'Primary',
      row: 0,
      desc: {
        normal: 'Warm #F2C28D peach fill with a chunky 3px #C88F5A darker peach bottom edge and light top lip.',
        hover: 'Brightened #FCE2BE peach fill with a crisp #E8E0D0 cream top highlight lip.',
        pressed: 'Pushed down 1 exact pixel (y=0 transparent) with recessed top shade and compressed 1px bottom bevel.',
        disabled: 'Muted flat #4B475C gray fill with #353245 bottom edge and #8A84A8 quiet top trim.',
      },
    },
    {
      variant: 'secondary',
      label: 'Secondary',
      row: 1,
      desc: {
        normal: 'Calm night #2A2347 purple fill with crisp #3B3360 border, #5A5085 top lip, and #201A38 bottom lip.',
        hover: 'Lifted #3B3360 purple fill with brighter #5A5085 border and #8A84A8 top highlight.',
        pressed: 'Pushed down 1 exact pixel into deep #201A38 purple with recessed dark navy inner top rim.',
        disabled: 'Flat muted #353245 dark gray fill framed by a low-contrast #4B475C border.',
      },
    },
    {
      variant: 'danger',
      label: 'Danger',
      row: 2,
      desc: {
        normal: 'Cozy muted red #A23A4A fill with a 3px #6E2331 dark red bottom edge and #C44F60 top lip.',
        hover: 'Brightened #C44F60 muted red fill with a warm #F2C28D top highlight lip.',
        pressed: 'Pushed down 1 exact pixel (y=0 transparent) with recessed #6E2331 top rim and 1px bottom edge.',
        disabled: 'Muted flat #4B475C gray fill with #353245 bottom edge and #8A84A8 quiet top trim.',
      },
    },
  ];

  for (const r of wideRows) {
    states4.forEach((state, col) => {
      const id = `btn_${r.variant}_${state}`;
      list.push({
        id,
        index: idx++,
        name: `${r.label} · ${STATE_LABEL[state]}`,
        rowLabel: `Row ${r.row + 1} · ${r.label} (64×20)`,
        variant: r.variant,
        state,
        row: r.row,
        col,
        sheetX: colX(col),
        sheetY: rowY(r.row),
        width: UI_BTN_WIDE_W,
        height: UI_BTN_H,
        fillHex: fillHexFor(r.variant, state),
        slice: WIDE_SLICE,
        details: r.desc[state],
        drawFn: () => renderCachedButton(id, UI_BTN_WIDE_W, UI_BTN_H, r.variant, state, false),
      });
    });
  }

  // Row 4a: Small square icon button (20×20) in 4 states
  const iconDesc: Record<ButtonState, string> = {
    normal: '20×20 dark purple #2A2347 square icon frame with #3B3360 border and empty flat 10×10 center.',
    hover: '20×20 lifted #3B3360 purple square icon frame with #5A5085 border and #8A84A8 top catch-light.',
    pressed: '20×20 square icon frame pushed down 1 exact pixel with recessed #201A38 face.',
    disabled: '20×20 muted #353245 gray square icon frame for inactive toolbar/HUD actions.',
  };

  states4.forEach((state, i) => {
    const id = `btn_icon_${state}`;
    list.push({
      id,
      index: idx++,
      name: `Icon · ${STATE_LABEL[state]}`,
      rowLabel: 'Row 4 · Icon & Close (20×20)',
      variant: 'icon',
      state,
      row: 3,
      col: i,
      sheetX: ICON_ROW_X[i],
      sheetY: rowY(3),
      width: UI_BTN_SQ_SIZE,
      height: UI_BTN_SQ_SIZE,
      fillHex: fillHexFor('icon', state),
      slice: SQ_SLICE,
      details: iconDesc[state],
      drawFn: () => renderCachedButton(id, UI_BTN_SQ_SIZE, UI_BTN_SQ_SIZE, 'icon', state, false),
    });
  });

  // Row 4b: Close button (20×20 square with chunky X cross) in normal, hover, pressed
  const closeStates: Array<'normal' | 'hover' | 'pressed'> = ['normal', 'hover', 'pressed'];
  const closeDesc: Record<'normal' | 'hover' | 'pressed', string> = {
    normal: '20×20 muted red #A23A4A close square with chunky 2px warm cream #E8E0D0 pixel X cross.',
    hover: '20×20 bright #C44F60 hover close square with warm #F2C28D top highlight and cream X cross.',
    pressed: '20×20 close square pushed down 1 exact pixel — X cross depresses cleanly with the button face.',
  };

  closeStates.forEach((state, i) => {
    const id = `btn_close_${state}`;
    list.push({
      id,
      index: idx++,
      name: `Close · ${STATE_LABEL[state]}`,
      rowLabel: 'Row 4 · Icon & Close (20×20)',
      variant: 'close',
      state,
      row: 3,
      col: 4 + i,
      sheetX: CLOSE_ROW_X[i],
      sheetY: rowY(3),
      width: UI_BTN_SQ_SIZE,
      height: UI_BTN_SQ_SIZE,
      fillHex: fillHexFor('close', state),
      hasCloseCross: true,
      slice: SQ_SLICE,
      details: closeDesc[state],
      drawFn: () => renderCachedButton(id, UI_BTN_SQ_SIZE, UI_BTN_SQ_SIZE, 'close', state, true),
    });
  });

  return list;
}

export const GAME_UI_BUTTONS: GameUiButtonDef[] = buildButtonDefs();

const buttonSheetCache = new Map<UiSheetBgMode, HTMLCanvasElement>();

/**
 * Generates the complete 4-column × 4-row pixel-art button sheet (316×140 native pixels).
 * Contains ZERO text, ZERO letters, ZERO numbers, and strictly <= 16 unique flat colors.
 */
export function makeGameUiButtonSheet(bgMode: UiSheetBgMode = 'black'): HTMLCanvasElement {
  const hit = buttonSheetCache.get(bgMode);
  if (hit) return hit;

  const sheet = new PixelGrid(UI_BTN_SHEET_W, UI_BTN_SHEET_H);
  if (bgMode === 'black') {
    sheet.fill(GAME_UI_BUTTON_PAL.sheetBlack);
  } else if (bgMode === 'night') {
    sheet.fill(hex('#14102A'));
  }

  for (const btn of GAME_UI_BUTTONS) {
    const pg = drawButtonGrid(btn.width, btn.height, btn.variant, btn.state, !!btn.hasCloseCross);
    for (let y = 0; y < pg.h; y++) {
      for (let x = 0; x < pg.w; x++) {
        const si = (y * pg.w + x) * 4;
        if (pg.data[si + 3] > 0) {
          sheet.set(btn.sheetX + x, btn.sheetY + y, [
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
  buttonSheetCache.set(bgMode, canvas);
  return canvas;
}

/**
 * Pixel-exact 9-slice stretcher for any button frame.
 * For Close buttons, keeps the centered X cross crisp and unstretched while stretching the frame.
 */
export function renderStretchedButton(
  btn: GameUiButtonDef,
  targetW: number,
  targetH: number
): HTMLCanvasElement {
  const { left: l, right: r, top: t, bottom: b } = btn.slice;
  const sw = btn.width;
  const sh = btn.height;
  const w = Math.max(l + r + 2, Math.round(targetW));
  const h = Math.max(t + b + 2, Math.round(targetH));

  // If close button is stretched larger than 20x20, stretch an empty danger base and stamp X centered
  const src = btn.hasCloseCross
    ? renderCachedButton(`_close_base_${btn.state}`, sw, sh, 'close', btn.state, false)
    : btn.drawFn();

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

  // 4 corners
  ctx.drawImage(src, 0, 0, l, t, 0, 0, l, t);
  ctx.drawImage(src, sw - r, 0, r, t, w - r, 0, r, t);
  ctx.drawImage(src, 0, sh - b, l, b, 0, h - b, l, b);
  ctx.drawImage(src, sw - r, sh - b, r, b, w - r, h - b, r, b);

  // Edges
  ctx.drawImage(src, l, 0, midSrcW, t, l, 0, midDstW, t);
  ctx.drawImage(src, l, sh - b, midSrcW, b, l, h - b, midDstW, b);
  ctx.drawImage(src, 0, t, l, midSrcH, 0, t, l, midDstH);
  ctx.drawImage(src, sw - r, t, r, midSrcH, w - r, t, r, midDstH);

  // Flat center fill
  ctx.drawImage(src, l, t, midSrcW, midSrcH, l, t, midDstW, midDstH);

  // Re-stamp crisp unstretched centered X cross for close buttons
  if (btn.hasCloseCross) {
    const full = btn.drawFn();
    const isPressed = btn.state === 'pressed';
    const srcCrossX = 5;
    const srcCrossY = isPressed ? 5 : 4;
    const cw = 10;
    const ch = 10;
    const dstX = Math.floor((w - cw) / 2);
    const dstY = Math.floor((h - ch) / 2) + (isPressed ? 0 : -1);
    ctx.drawImage(full, srcCrossX, srcCrossY, cw, ch, dstX, dstY, cw, ch);
  }

  return out;
}

export function buildGameUiButtonMetadata() {
  return {
    sheet: {
      name: 'magic_and_machines_ui_buttons',
      rows: 4,
      wideButtonSize: { width: UI_BTN_WIDE_W, height: UI_BTN_H },
      squareButtonSize: { width: UI_BTN_SQ_SIZE, height: UI_BTN_SQ_SIZE },
      gapX: UI_BTN_SHEET_GAP_X,
      gapY: UI_BTN_SHEET_GAP_Y,
      squareGapX: UI_BTN_SQ_GAP_X,
      margin: UI_BTN_SHEET_MARGIN,
      sheetWidth: UI_BTN_SHEET_W,
      sheetHeight: UI_BTN_SHEET_H,
      maxColors: 16,
      outlineColor: '#1B1830',
      pressedOffsetY: 1,
    },
    buttons: GAME_UI_BUTTONS.map((b) => ({
      index: b.index,
      id: b.id,
      name: b.name,
      variant: b.variant,
      state: b.state,
      x: b.sheetX,
      y: b.sheetY,
      width: b.width,
      height: b.height,
      fillColor: b.fillHex,
      hasCloseCross: !!b.hasCloseCross,
      nineSlice: b.slice,
    })),
  };
}
