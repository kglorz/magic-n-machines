/**
 * Procedural 9-Slice Pixel-Art UI Panel Sprite Generator for Game Mode
 *
 * Uses the exact 48x48 panel designs from Sprite Studio (`src/engine/gameUiSprites.ts`),
 * re-themed with the MAGIC & MACHINES Forged Iron palette:
 * - standard:         8px 9-slice — dark iron fill, steel border, top lip, 2x2 corner pips
 * - darkInset:        8px 9-slice — recessed subpanel cavity, inverted bevel, cast shadow, corner ticks
 * - humanityCompact:  8px 9-slice — standard panel frame in bronze & antique gold
 * - machinesCompact:  8px 9-slice — standard panel frame in deep petrol & mechanical teal
 * - humanityInset:    8px 9-slice — recessed inset well for Humanity subcards
 * - machinesInset:    8px 9-slice — recessed inset well for Machines subcards
 * - himInset:         8px 9-slice — recessed inset well for H.I.M. subcards
 * - modal:           12px 9-slice — thick steel armor band, inner seam, warm gold riveted corner studs
 * - humanity:        12px 9-slice — thick bronze armor band, antique gold lip, bright gold corner studs
 * - machines:        12px 9-slice — petrol body, gunmetal bezel, cyan/teal edge line, corner PCB circuit pads
 * - him:             12px 9-slice — near-black body, charcoal armor, H.I.M. red edge line, red LED corners & teal trim
 */

import { ColorRGBA, PixelGrid, hex } from '../../engine/pixel';

const PANEL_SIZE = 48;

export type PixelPanelVariant =
  | 'standard'
  | 'darkInset'
  | 'humanityCompact'
  | 'machinesCompact'
  | 'humanityInset'
  | 'machinesInset'
  | 'himInset'
  | 'modal'
  | 'humanity'
  | 'machines'
  | 'him'
  | 'codexHumanPanel'
  | 'codexMachinesPanel'
  | 'codexHumanInset'
  | 'codexMachinesInset';

const FORGED_PANEL_PAL = {
  outline: hex('#101216'),
  outlineDeep: hex('#050608'),

  // Foundation Forged Iron
  panelFill: hex('#1C2228'),
  subpanelFill: hex('#151A1F'),
  gunmetal: hex('#2B343C'),
  gunmetalHover: hex('#3B454D'),
  steelBorder: hex('#46515A'),
  steelLight: hex('#687682'),
  insetBounce: hex('#242B32'),

  // Humanity (bronze, antique gold, warm gold, parchment)
  bronze: hex('#60452E'),
  bronzeDark: hex('#3F2C1D'),
  bronzeDeep: hex('#1E150E'),
  goldAntique: hex('#B18A50'),
  goldBright: hex('#E4BC78'),
  parchment: hex('#EADCC0'),

  // Machines (deep petrol, mechanical teal, cybernetic cyan)
  petrol: hex('#183338'),
  petrolSub: hex('#122428'),
  petrolDeep: hex('#0C181B'),
  teal: hex('#30646C'),
  cyan: hex('#64BFC5'),

  // H.I.M. (near-black, red, mechanical teal accents)
  himBg: hex('#0B0D10'),
  himSub: hex('#101418'),
  himPlate: hex('#2B343C'),
  himRed: hex('#DA454B'),
  himRedDark: hex('#7B2226'),
} as const;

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
  g.rect(x, y + h - t, w, t, bottomCol);
  g.rect(x + w - t, y, t, h, rightCol);
  g.rect(x, y, w, t, topCol);
  g.rect(x, y, t, h, leftCol);
}

interface StandardColors {
  fill: ColorRGBA;
  outline: ColorRGBA;
  border: ColorRGBA;
  highlight: ColorRGBA;
  shade: ColorRGBA;
}

function buildStandardPanel(c: StandardColors): PixelGrid {
  const g = new PixelGrid(PANEL_SIZE, PANEL_SIZE);

  g.rect(0, 0, 48, 48, c.fill);
  drawFrameRing(g, 0, 0, 48, 48, 2, c.outline);
  drawFrameRing(g, 2, 2, 44, 44, 2, c.border);

  // 1px top highlight lip & 2px bottom/right inner shade
  g.rect(4, 2, 40, 1, c.highlight);
  g.rect(4, 42, 40, 2, c.shade);
  g.rect(42, 4, 2, 40, c.shade);

  // 2x2 corner pips
  g.rect(2, 2, 2, 2, c.highlight);
  g.rect(44, 2, 2, 2, c.highlight);
  g.rect(2, 44, 2, 2, c.shade);
  g.rect(44, 44, 2, 2, c.shade);

  // Flat center fill [6..41, 6..41]
  g.rect(6, 6, 36, 36, c.fill);
  return g;
}

function buildCodexHumanPanel(): PixelGrid {
  const g = new PixelGrid(PANEL_SIZE, PANEL_SIZE);
  const out = hex('#0D0B10');
  const gold = hex('#E2B76B');
  const amber = hex('#F5C26B');
  const glint = hex('#EDE3CE');
  const bronze = hex('#8C5828');
  const bronzeDeep = hex('#4B2D14');
  const dropShade = hex('#120E16');

  // 2px stepped #0D0B10 outer outline (with 1px notched outer pixel corners for RPG look)
  g.rect(2, 0, 44, 2, out);
  g.rect(2, 46, 44, 2, out);
  g.rect(0, 2, 2, 44, out);
  g.rect(46, 2, 2, 44, out);
  g.rect(1, 1, 2, 2, out);
  g.rect(45, 1, 2, 2, out);
  g.rect(1, 45, 2, 2, out);
  g.rect(45, 45, 2, 2, out);

  // 4px thick frame band: top/left warm medieval gold -> bronze bevel; bottom/right bronze -> deep shadow
  g.rect(2, 2, 44, 4, gold);
  g.rect(2, 2, 4, 44, gold);
  g.rect(2, 42, 44, 4, bronze);
  g.rect(42, 2, 4, 44, bronze);

  // Top-left 1px bright amber/parchment highlight & bottom-right 2px deep bronze drop shadow
  g.rect(3, 2, 42, 1, glint);
  g.rect(2, 3, 1, 42, glint);
  g.rect(4, 3, 40, 1, amber);
  g.rect(3, 4, 1, 40, amber);
  g.rect(4, 44, 41, 2, bronzeDeep);
  g.rect(44, 4, 2, 42, bronzeDeep);

  // Inner 2px #0D0B10 rim + 2px inner cast drop-shadow
  drawFrameRing(g, 6, 6, 36, 36, 2, out);
  g.rect(8, 8, 32, 2, dropShade);
  g.rect(8, 8, 2, 32, dropShade);

  // Decorative 10x10 corner medieval bronze/gold rivet caps (stay inside 12px slice)
  const drawRivetCorner = (cx: number, cy: number, flipX: boolean, flipY: boolean) => {
    g.rect(cx, cy, 10, 10, out);
    g.rect(cx + 1, cy + 1, 8, 8, bronze);
    g.rect(cx + 2, cy + 2, 6, 6, gold);
    g.rect(cx + 2, cy + 5, 6, 3, bronze);
    g.rect(cx + 5, cy + 2, 3, 6, bronze);
    // Stud center
    g.rect(cx + 3, cy + 3, 4, 4, amber);
    g.rect(cx + 3, cy + 3, 2, 2, glint);
    g.rect(cx + 6, cy + 6, 1, 1, bronzeDeep);
    // Flanking rivet pips along frame edge
    const px = flipX ? cx - 2 : cx + 10;
    const py = flipY ? cy - 2 : cy + 10;
    g.rect(px, cy + 3, 2, 2, amber);
    g.rect(cx + 3, py, 2, 2, amber);
  };
  drawRivetCorner(0, 0, false, false);
  drawRivetCorner(38, 0, true, false);
  drawRivetCorner(0, 38, false, true);
  drawRivetCorner(38, 38, true, true);

  // Leave interior [12..35, 12..35] transparent so panel stone texture renders natively
  return g;
}

function buildCodexMachinesPanel(): PixelGrid {
  const g = new PixelGrid(PANEL_SIZE, PANEL_SIZE);
  const out = hex('#0D0B10');
  const steel = hex('#7A899E');
  const steelHi = hex('#B2C0D4');
  const steelMid = hex('#586578');
  const steelShade = hex('#374150');
  const cyan = hex('#38F2FF');
  const cyanDim = hex('#197C8A');
  const crimson = hex('#FF3B30');
  const glint = hex('#E6F9FF');

  // Crisp #0D0B10 pixel-stepped outer frame
  g.rect(2, 0, 44, 2, out);
  g.rect(2, 46, 44, 2, out);
  g.rect(0, 2, 2, 44, out);
  g.rect(46, 2, 2, 44, out);
  g.rect(1, 1, 2, 2, out);
  g.rect(45, 1, 2, 2, out);
  g.rect(1, 45, 2, 2, out);
  g.rect(45, 45, 2, 2, out);

  // 4px Brushed gunmetal steel armor band
  g.rect(2, 2, 44, 4, steel);
  g.rect(2, 2, 4, 44, steel);
  g.rect(2, 42, 44, 4, steelMid);
  g.rect(42, 2, 4, 44, steelMid);

  // Top-left steel highlight + bottom-right drop shadow
  g.rect(3, 2, 42, 1, steelHi);
  g.rect(2, 3, 1, 42, steelHi);
  g.rect(4, 44, 41, 2, steelShade);
  g.rect(44, 4, 2, 42, steelShade);

  // Inner 2px #0D0B10 seam + 1px cyan/teal circuit trim
  drawFrameRing(g, 6, 6, 36, 36, 2, out);
  g.rect(8, 8, 32, 1, cyanDim);
  g.rect(8, 8, 1, 32, cyanDim);

  // Decorative 10x10 corner gunmetal bolt plates + glowing cyan / crimson LED pips
  const drawBoltLedCorner = (
    cx: number,
    cy: number,
    ledCol: ColorRGBA,
    flipX: boolean,
    flipY: boolean
  ) => {
    g.rect(cx, cy, 10, 10, out);
    g.rect(cx + 1, cy + 1, 8, 8, steelMid);
    g.rect(cx + 1, cy + 1, 7, 1, steelHi);
    g.rect(cx + 1, cy + 1, 1, 7, steelHi);
    g.rect(cx + 2, cy + 2, 6, 6, steel);
    g.rect(cx + 2, cy + 7, 6, 2, steelShade);
    g.rect(cx + 7, cy + 2, 2, 6, steelShade);
    // Glowing LED dot with 1px center glint
    g.rect(cx + 3, cy + 3, 4, 4, out);
    g.rect(cx + 4, cy + 4, 2, 2, ledCol);
    g.set(cx + 4, cy + 4, glint);
    // Corner trace / micro-bolt accent along beam
    const px = flipX ? cx - 2 : cx + 10;
    const py = flipY ? cy - 2 : cy + 10;
    g.rect(px, cy + 3, 2, 2, cyan);
    g.rect(cx + 3, py, 2, 2, cyanDim);
  };
  drawBoltLedCorner(0, 0, cyan, false, false);
  drawBoltLedCorner(38, 0, crimson, true, false);
  drawBoltLedCorner(0, 38, crimson, false, true);
  drawBoltLedCorner(38, 38, cyan, true, true);

  return g;
}

function buildCodexCompactInset(isMachines: boolean): PixelGrid {
  const g = new PixelGrid(PANEL_SIZE, PANEL_SIZE);
  const out = hex('#0D0B10');
  const frameCol = isMachines ? hex('#5D6B7E') : hex('#8C5828');
  const hiCol = isMachines ? hex('#9AA9BE') : hex('#E2B76B');
  const shadeCol = isMachines ? hex('#333D4B') : hex('#4B2D14');
  const glintCol = isMachines ? hex('#38F2FF') : hex('#F5C26B');
  const altLed = isMachines ? hex('#FF3B30') : hex('#E2B76B');

  // 2px crisp #0D0B10 outer outline
  drawFrameRing(g, 0, 0, 48, 48, 2, out);
  // 3px beveled inner frame
  drawFrameRing(g, 2, 2, 44, 44, 3, frameCol, shadeCol, frameCol, shadeCol);
  // 1px top-left highlight & 1px bottom-right rim bounce
  g.rect(2, 2, 44, 1, hiCol);
  g.rect(2, 2, 1, 44, hiCol);
  g.rect(3, 45, 43, 1, out);
  g.rect(45, 3, 1, 43, out);
  // Inner 1px outline rim inside 8px slice
  drawFrameRing(g, 5, 5, 38, 38, 1, out);

  // 4x4 decorative corner rivets / LED bolts
  const drawMiniCorner = (cx: number, cy: number, dot: ColorRGBA) => {
    g.rect(cx, cy, 6, 6, out);
    g.rect(cx + 1, cy + 1, 4, 4, frameCol);
    g.rect(cx + 2, cy + 2, 2, 2, dot);
  };
  drawMiniCorner(1, 1, glintCol);
  drawMiniCorner(41, 1, altLed);
  drawMiniCorner(1, 41, altLed);
  drawMiniCorner(41, 41, glintCol);

  return g;
}

interface InsetColors {
  fill: ColorRGBA;
  outline: ColorRGBA;
  bevelDark: ColorRGBA;
  bevelLight: ColorRGBA;
  bounce: ColorRGBA;
  tickMid: ColorRGBA;
  tickBright: ColorRGBA;
}

function buildDarkInsetPanel(c: InsetColors): PixelGrid {
  const g = new PixelGrid(PANEL_SIZE, PANEL_SIZE);

  g.rect(0, 0, 48, 48, c.fill);
  drawFrameRing(g, 0, 0, 48, 48, 2, c.outline);
  drawFrameRing(g, 2, 2, 44, 44, 2, c.bevelDark, c.bevelLight, c.bevelDark, c.bevelLight);

  // Inner top/left cast shadow band
  g.rect(4, 4, 40, 2, c.outline);
  g.rect(4, 4, 2, 40, c.outline);

  // Subtle bottom/right bounce line
  g.rect(6, 42, 38, 2, c.bounce);
  g.rect(42, 6, 2, 38, c.bounce);

  // Corner notch ticks inside 8px corners
  g.rect(2, 44, 2, 2, c.tickMid);
  g.rect(44, 2, 2, 2, c.tickMid);
  g.rect(44, 44, 2, 2, c.tickBright);

  // Flat center fill [6..41, 6..41]
  g.rect(6, 6, 36, 36, c.fill);
  return g;
}

interface ModalColors {
  fill: ColorRGBA;
  outline: ColorRGBA;
  band: ColorRGBA;
  bandLight: ColorRGBA;
  bandDark: ColorRGBA;
  cavityShade: ColorRGBA;
  studBody: ColorRGBA;
  studShade: ColorRGBA;
  studGlint: ColorRGBA;
  pipAccent: ColorRGBA;
}

function buildModalFrame(c: ModalColors): PixelGrid {
  const g = new PixelGrid(PANEL_SIZE, PANEL_SIZE);

  g.rect(0, 0, 48, 48, c.fill);
  drawFrameRing(g, 0, 0, 48, 48, 2, c.outline);
  drawFrameRing(g, 2, 2, 44, 44, 4, c.band);

  // Outer edge bevel highlight & shade
  g.rect(2, 2, 44, 1, c.bandLight);
  g.rect(2, 2, 1, 44, c.bandLight);
  g.rect(3, 45, 43, 1, c.bandDark);
  g.rect(45, 3, 1, 43, c.bandDark);

  // Inner 2px seam
  drawFrameRing(g, 6, 6, 36, 36, 2, c.outline);

  // 2px inner cavity drop shade
  g.rect(8, 8, 32, 2, c.cavityShade);
  g.rect(8, 8, 2, 32, c.cavityShade);
  g.rect(8, 38, 32, 2, c.cavityShade);
  g.rect(38, 8, 2, 32, c.cavityShade);

  // Flat center fill [10..37, 10..37]
  g.rect(10, 10, 28, 28, c.fill);

  const drawCornerStud = (cx: number, cy: number, flipX: boolean, flipY: boolean) => {
    g.rect(cx, cy, 10, 10, c.outline);
    g.rect(cx + 2, cy + 2, 6, 6, c.band);

    const sx = cx + 3;
    const sy = cy + 3;
    g.rect(sx, sy, 4, 4, c.studBody);
    g.rect(sx, sy + 3, 4, 1, c.studShade);
    g.rect(sx + 3, sy, 1, 4, c.studShade);
    g.rect(sx, sy, 2, 1, c.studGlint);
    g.set(sx, sy + 1, c.studGlint);

    const px = flipX ? cx - 2 : cx + 10;
    const py = flipY ? cy - 2 : cy + 10;
    g.rect(px, cy + 4, 2, 2, c.pipAccent);
    g.rect(cx + 4, py, 2, 2, c.pipAccent);
  };

  drawCornerStud(0, 0, false, false);
  drawCornerStud(38, 0, true, false);
  drawCornerStud(0, 38, false, true);
  drawCornerStud(38, 38, true, true);

  return g;
}

function buildMachinesPanel(): PixelGrid {
  const g = new PixelGrid(PANEL_SIZE, PANEL_SIZE);
  const p = FORGED_PANEL_PAL;

  // Deep petrol fill
  g.rect(0, 0, 48, 48, p.petrol);

  // Outer 2px dark outline
  drawFrameRing(g, 0, 0, 48, 48, 2, p.outline);

  // 2px gunmetal armor bezel
  drawFrameRing(g, 2, 2, 44, 44, 2, p.steelBorder);

  // Crisp 2px Machines cyan/teal edge line
  drawFrameRing(g, 4, 4, 40, 40, 2, p.cyan, p.teal, p.cyan, p.teal);

  // Inner 2px dark petrol groove
  drawFrameRing(g, 6, 6, 36, 36, 2, p.petrolSub);

  // Flat petrol center fill [8..39, 8..39]
  g.rect(8, 8, 32, 32, p.petrol);

  // Corner armor blocks + right-angle PCB circuit traces & glowing cyan terminal pads (inside 12x12)
  // Top-left circuit corner
  g.rect(2, 2, 4, 4, p.cyan);
  g.rect(2, 2, 2, 2, p.parchment);
  g.rect(6, 8, 4, 2, p.teal);
  g.rect(8, 6, 2, 4, p.teal);
  g.rect(8, 8, 4, 4, p.outline);
  g.rect(9, 9, 2, 2, p.cyan);

  // Top-right circuit corner
  g.rect(42, 2, 4, 4, p.cyan);
  g.rect(44, 2, 2, 2, p.parchment);
  g.rect(38, 8, 4, 2, p.teal);
  g.rect(38, 6, 2, 4, p.teal);
  g.rect(36, 8, 4, 4, p.outline);
  g.rect(37, 9, 2, 2, p.cyan);

  // Bottom-left circuit corner
  g.rect(2, 42, 4, 4, p.teal);
  g.rect(4, 42, 2, 2, p.cyan);
  g.rect(6, 38, 4, 2, p.teal);
  g.rect(8, 38, 2, 4, p.teal);
  g.rect(8, 36, 4, 4, p.outline);
  g.rect(9, 37, 2, 2, p.cyan);

  // Bottom-right circuit corner
  g.rect(42, 42, 4, 4, p.teal);
  g.rect(42, 42, 2, 2, p.cyan);
  g.rect(38, 38, 4, 2, p.teal);
  g.rect(38, 38, 2, 4, p.teal);
  g.rect(36, 36, 4, 4, p.outline);
  g.rect(37, 37, 2, 2, p.cyan);

  // Clean flat center [12..35, 12..35]
  g.rect(12, 12, 24, 24, p.petrol);

  return g;
}

function buildHimPanel(): PixelGrid {
  const g = new PixelGrid(PANEL_SIZE, PANEL_SIZE);
  const p = FORGED_PANEL_PAL;

  // Nearly black fill
  g.rect(0, 0, 48, 48, p.himBg);

  // Outer 2px deep outline
  drawFrameRing(g, 0, 0, 48, 48, 2, p.outlineDeep);

  // 2px dark gunmetal armor plating
  drawFrameRing(g, 2, 2, 44, 44, 2, p.himPlate);

  // Crisp 2px H.I.M. red edge line
  drawFrameRing(g, 4, 4, 40, 40, 2, p.himRed, p.himRedDark, p.himRed, p.himRedDark);

  // 2px restrained mechanical teal inner channel framing the nearly-black interior
  drawFrameRing(g, 6, 6, 36, 36, 2, p.teal);

  // Flat near-black interior
  g.rect(8, 8, 32, 32, p.himBg);

  const drawRedCornerLight = (
    cx: number,
    cy: number,
    innerX: number,
    innerY: number,
    litTop: boolean
  ) => {
    g.rect(cx, cy, 8, 8, p.outlineDeep);
    g.rect(cx + 2, cy + 2, 4, 4, p.himPlate);
    g.rect(cx + 3, cy + 3, 2, 2, p.himRed);
    if (litTop) {
      g.set(cx + 3, cy + 3, p.parchment);
    }
    g.rect(innerX, innerY, 4, 4, p.outlineDeep);
    g.rect(innerX + 1, innerY + 1, 2, 2, litTop ? p.himRed : p.himRedDark);
  };

  drawRedCornerLight(0, 0, 8, 8, true);
  drawRedCornerLight(40, 0, 36, 8, true);
  drawRedCornerLight(0, 40, 8, 36, false);
  drawRedCornerLight(40, 40, 36, 36, false);

  // Crimson bracket ticks flanking corner caps
  g.rect(8, 2, 2, 2, p.himRedDark);
  g.rect(2, 8, 2, 2, p.himRedDark);
  g.rect(38, 2, 2, 2, p.himRedDark);
  g.rect(44, 8, 2, 2, p.himRedDark);
  g.rect(8, 44, 2, 2, p.himRedDark);
  g.rect(2, 38, 2, 2, p.himRedDark);
  g.rect(38, 44, 2, 2, p.himRedDark);
  g.rect(44, 38, 2, 2, p.himRedDark);

  // Clean flat center [12..35, 12..35]
  g.rect(12, 12, 24, 24, p.himBg);

  return g;
}

function buildPanelGrid(variant: PixelPanelVariant): PixelGrid {
  const p = FORGED_PANEL_PAL;

  switch (variant) {
    case 'standard':
      return buildStandardPanel({
        fill: p.panelFill,
        outline: p.outline,
        border: p.steelBorder,
        highlight: p.steelLight,
        shade: p.subpanelFill,
      });

    case 'humanityCompact':
      return buildStandardPanel({
        fill: p.panelFill,
        outline: p.outline,
        border: p.goldAntique,
        highlight: p.goldBright,
        shade: p.bronze,
      });

    case 'machinesCompact':
      return buildStandardPanel({
        fill: p.petrol,
        outline: p.outline,
        border: p.teal,
        highlight: p.cyan,
        shade: p.petrolDeep,
      });

    case 'darkInset':
      return buildDarkInsetPanel({
        fill: p.subpanelFill,
        outline: p.outline,
        bevelDark: p.panelFill,
        bevelLight: p.steelBorder,
        bounce: p.insetBounce,
        tickMid: p.gunmetal,
        tickBright: p.steelLight,
      });

    case 'humanityInset':
      return buildDarkInsetPanel({
        fill: p.subpanelFill,
        outline: p.outline,
        bevelDark: p.bronzeDeep,
        bevelLight: p.bronze,
        bounce: p.bronzeDark,
        tickMid: p.bronze,
        tickBright: p.goldAntique,
      });

    case 'machinesInset':
      return buildDarkInsetPanel({
        fill: p.petrolSub,
        outline: p.outline,
        bevelDark: p.petrolDeep,
        bevelLight: p.teal,
        bounce: p.petrol,
        tickMid: p.teal,
        tickBright: p.cyan,
      });

    case 'himInset':
      return buildDarkInsetPanel({
        fill: p.himSub,
        outline: p.outlineDeep,
        bevelDark: p.himBg,
        bevelLight: p.teal,
        bounce: p.petrolSub,
        tickMid: p.teal,
        tickBright: p.himRed,
      });

    case 'modal':
      return buildModalFrame({
        fill: p.panelFill,
        outline: p.outline,
        band: p.steelBorder,
        bandLight: p.steelLight,
        bandDark: p.gunmetal,
        cavityShade: p.subpanelFill,
        studBody: p.goldBright,
        studShade: p.bronze,
        studGlint: p.parchment,
        pipAccent: p.goldAntique,
      });

    case 'humanity':
      return buildModalFrame({
        fill: p.panelFill,
        outline: p.outline,
        band: p.bronze,
        bandLight: p.goldAntique,
        bandDark: p.bronzeDark,
        cavityShade: p.subpanelFill,
        studBody: p.goldBright,
        studShade: p.bronze,
        studGlint: p.parchment,
        pipAccent: p.goldAntique,
      });

    case 'machines':
      return buildMachinesPanel();

    case 'him':
      return buildHimPanel();

    case 'codexHumanPanel':
      return buildCodexHumanPanel();

    case 'codexMachinesPanel':
      return buildCodexMachinesPanel();

    case 'codexHumanInset':
      return buildCodexCompactInset(false);

    case 'codexMachinesInset':
      return buildCodexCompactInset(true);
  }
}

function gridToUpscaledDataUrl(grid: PixelGrid, scale = 2): string {
  const src = grid.toCanvas();
  const out = document.createElement('canvas');
  out.width = grid.w * scale;
  out.height = grid.h * scale;
  const ctx = out.getContext('2d');
  if (!ctx) return src.toDataURL('image/png');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

let registered = false;

export function registerPixelPanelCssVars(): void {
  if (registered || typeof document === 'undefined') return;
  registered = true;

  const rootStyle = document.documentElement.style;
  const variants: PixelPanelVariant[] = [
    'standard',
    'darkInset',
    'humanityCompact',
    'machinesCompact',
    'humanityInset',
    'machinesInset',
    'himInset',
    'modal',
    'humanity',
    'machines',
    'him',
    'codexHumanPanel',
    'codexMachinesPanel',
    'codexHumanInset',
    'codexMachinesInset',
  ];

  for (const variant of variants) {
    const url = gridToUpscaledDataUrl(buildPanelGrid(variant), 2);
    rootStyle.setProperty(`--px-panel-${variant}`, `url("${url}")`);
  }
}
