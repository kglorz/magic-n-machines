/**
 * Procedural 16-Bit Pixel Art Split-Theme HUD Nameplate Banner & Diamond Pips
 *
 * Bridges the flanking 64x64 Humanity and Machines faction crests with short
 * horizontal connector brackets and a 140px-wide split-theme nameplate:
 * - Left Half: Ornate gold filigree trim (#E2B76B/#F6CA4E) & warm dark-brown beveling (#52352A/#3B261C)
 * - Right Half: Riveted dark gunmetal steel (#22222C..#4D5866, #8A96A3 rivets) & thin #FF3B30 red LED accent line
 * - Crisp 1px #14121D outline, zero gradients, zero anti-aliasing
 */

import { type ColorRGBA, PixelGrid, hex } from './pixel';

export const EPOCH_BANNER_CORE_W = 140;
export const EPOCH_BANNER_BRACKET_W = 12;
export const EPOCH_BANNER_W = EPOCH_BANNER_CORE_W + EPOCH_BANNER_BRACKET_W * 2; // 164px
export const EPOCH_BANNER_H = 56;

export const DIAMOND_PIP_SIZE = 7;

export type EpochBannerMode = 'normal' | 'shatter' | 'sudden_death';

export const EPOCH_BANNER_PALETTE = {
  outline: hex('#14121D'),
  // Humanity left half — ornate gold filigree, warm dark brown & arcane purple accent
  goldSpec: hex('#FFF2C2'),
  goldBright: hex('#F6CA4E'),
  goldMid: hex('#E2B76B'),
  goldWarm: hex('#E0B050'),
  goldShadow: hex('#9E6728'),
  brownEdge: hex('#6A4432'),
  brownLight: hex('#52352A'),
  brownMid: hex('#3B261C'),
  brownDark: hex('#281915'),
  brownDeep: hex('#1C1210'),
  arcaneGem: hex('#B8A0FF'),
  purpleHot: hex('#D8C8FF'),
  purpleAccent: hex('#B8A0FF'),
  purpleDim: hex('#6E56C4'),
  // Machines right half — riveted dark gunmetal steel & red LED
  steelRivet: hex('#8A96A3'),
  steelLight: hex('#4D5866'),
  steelMid: hex('#3A3A48'),
  steelBody: hex('#2C313C'),
  steelDark: hex('#22222C'),
  steelPit: hex('#161922'),
  steelDeep: hex('#12151C'),
  ledHot: hex('#FF6E7A'),
  ledRed: hex('#FF3B30'),
  ledDim: hex('#9E1324'),
  // Shatter flash & diamond pip extras
  flashWhite: hex('#FFFFFF'),
  pipDarkEdge: hex('#3A434B'),
  pipDarkCore: hex('#282E38'),
  pipDarkShade: hex('#181B22'),
} as const;

function applyPixelOutline(fg: PixelGrid, outlineCol: ColorRGBA): void {
  const copy = new Uint8ClampedArray(fg.data);
  const isSolid = (x: number, y: number): boolean =>
    x >= 0 && y >= 0 && x < fg.w && y < fg.h && copy[(y * fg.w + x) * 4 + 3] > 0;

  for (let y = 0; y < fg.h; y++) {
    for (let x = 0; x < fg.w; x++) {
      if (isSolid(x, y)) continue;
      if (
        isSolid(x - 1, y) ||
        isSolid(x + 1, y) ||
        isSolid(x, y - 1) ||
        isSolid(x, y + 1)
      ) {
        fg.set(x, y, outlineCol);
      }
    }
  }
}

function insideBannerSilhouette(x: number, y: number): boolean {
  const bx0 = EPOCH_BANNER_BRACKET_W; // 12
  const bx1 = EPOCH_BANNER_W - 1 - EPOCH_BANNER_BRACKET_W; // 151 (core width = 140)

  // Left & right physical connector brackets bridging to the flanking 64x64 faction crests
  if ((x >= 1 && x < bx0) || (x > bx1 && x <= EPOCH_BANNER_W - 2)) {
    return y >= 22 && y <= 33;
  }

  if (x < bx0 || x > bx1 || y < 1 || y > EPOCH_BANNER_H - 2) {
    return false;
  }

  // Stepped 16-bit chamfered corners
  const dxLeft = x - bx0;
  const dxRight = bx1 - x;
  const dyTop = y - 1;
  const dyBot = EPOCH_BANNER_H - 2 - y;

  if (dxLeft + dyTop < 2) return false;
  if (dxLeft + dyBot < 2) return false;
  if (dxRight + dyTop < 2) return false;
  if (dxRight + dyBot < 2) return false;

  return true;
}

export function buildEpochBannerGrid(mode: EpochBannerMode = 'normal'): PixelGrid {
  const g = new PixelGrid(EPOCH_BANNER_W, EPOCH_BANNER_H);
  const P = EPOCH_BANNER_PALETTE;
  const bx0 = EPOCH_BANNER_BRACKET_W; // 12
  const bx1 = EPOCH_BANNER_W - 1 - EPOCH_BANNER_BRACKET_W; // 151
  const midX = EPOCH_BANNER_W / 2; // 82
  const isShatter = mode === 'shatter';
  const isSd = mode === 'sudden_death';

  // 1. Base split silhouette fill + bevel frame + interior fields
  for (let y = 0; y < EPOCH_BANNER_H; y++) {
    for (let x = 0; x < EPOCH_BANNER_W; x++) {
      if (!insideBannerSilhouette(x, y)) continue;

      const isLeft = x < midX;
      const inLeftBracket = x < bx0;
      const inRightBracket = x > bx1;

      if (inLeftBracket) {
        // Horizontal celestial-gold & purple conduit connector bracket (in line with Machines red conduit)
        if (y === 22) {
          g.set(x, y, isShatter ? P.flashWhite : P.goldBright);
        } else if (y === 23 || y === 24) {
          g.set(x, y, P.goldMid);
        } else if (y === 27 || y === 28) {
          g.set(x, y, isShatter ? P.flashWhite : isSd ? P.ledRed : P.purpleAccent);
        } else if (y === 26 || y === 29) {
          g.set(x, y, P.outline);
        } else if (y === 32) {
          g.set(x, y, P.goldShadow);
        } else if (y === 33) {
          g.set(x, y, P.brownDark);
        } else {
          g.set(x, y, P.brownMid);
        }
        continue;
      }

      if (inRightBracket) {
        // Horizontal riveted gunmetal steel & thin red LED connector bracket
        if (y === 22) {
          g.set(x, y, isShatter ? P.flashWhite : P.steelLight);
        } else if (y === 23 || y === 24) {
          g.set(x, y, P.steelMid);
        } else if (y === 27 || y === 28) {
          g.set(x, y, isShatter ? P.flashWhite : isSd ? P.ledHot : P.ledRed);
        } else if (y === 26 || y === 29) {
          g.set(x, y, P.outline);
        } else if (y >= 32) {
          g.set(x, y, P.steelDark);
        } else {
          g.set(x, y, P.steelBody);
        }
        continue;
      }

      const dLeft = x - bx0;
      const dRight = bx1 - x;
      const dTop = y - 1;
      const dBot = EPOCH_BANNER_H - 2 - y;

      if (isLeft) {
        // LEFT HALF: Ornate gold filigree trim + warm dark-brown beveling + purple accent inline with red LED
        const inOuterFrame = dTop <= 3 || dBot <= 3 || dLeft <= 3;
        const inPurpleChannel =
          (dTop === 4 && dLeft >= 4) ||
          (dBot === 4 && dLeft >= 4) ||
          (dLeft === 4 && dTop >= 4 && dBot >= 4);
        const inInnerLip = dTop === 5 || dBot === 5 || dLeft === 5;

        if (inOuterFrame) {
          if (isShatter && (dTop === 0 || dBot === 0 || dLeft === 0)) {
            g.set(x, y, P.ledRed);
          } else if (dTop === 0 || dLeft === 0) {
            g.set(x, y, P.goldSpec);
          } else if (dTop === 1 || dLeft === 1) {
            g.set(x, y, P.goldBright);
          } else if (dBot === 0 || dBot === 1) {
            g.set(x, y, P.goldShadow);
          } else {
            // Carved filigree dentil notches along gold rail
            const notch = (dTop === 2 || dBot === 2) && x % 6 === 0;
            g.set(x, y, notch ? P.brownLight : P.goldMid);
          }
        } else if (inPurpleChannel) {
          // Glowing purple arcane accent line symmetrically aligned with the Machines red LED strip
          const cornerPin = (dTop === 4 || dBot === 4) && dLeft === 4;
          if (isShatter) {
            g.set(x, y, cornerPin || x % 4 === 0 ? P.flashWhite : P.ledHot);
          } else if (isSd) {
            g.set(x, y, cornerPin || x % 5 === 0 ? P.purpleHot : P.ledRed);
          } else {
            g.set(x, y, cornerPin ? P.purpleHot : dLeft <= 6 ? P.purpleDim : P.purpleAccent);
          }
        } else if (inInnerLip) {
          g.set(x, y, P.outline);
        } else {
          // Warm dark-brown interior bevel & field
          const seamHighlight = y === 7 ? P.brownLight : y === EPOCH_BANNER_H - 9 ? P.brownMid : P.brownDark;
          g.set(x, y, seamHighlight);
        }
      } else {
        // RIGHT HALF: Riveted dark gunmetal steel + thin red LED accent line
        const inOuterFrame = dTop <= 3 || dBot <= 3 || dRight <= 3;
        const inLedChannel =
          (dTop === 4 && dRight >= 4) ||
          (dBot === 4 && dRight >= 4) ||
          (dRight === 4 && dTop >= 4 && dBot >= 4);
        const inInnerLip = dTop === 5 || dBot === 5 || dRight === 5;

        if (inOuterFrame) {
          if (dTop === 0) {
            g.set(x, y, isShatter ? P.flashWhite : P.steelLight);
          } else if (dTop === 1) {
            g.set(x, y, P.steelMid);
          } else if (dRight === 0 || dBot === 0) {
            g.set(x, y, P.steelDark);
          } else {
            g.set(x, y, P.steelBody);
          }
        } else if (inLedChannel) {
          // Thin crimson LED accent line recessed into steel trim
          const cornerPin = (dTop === 4 || dBot === 4) && dRight === 4;
          if (isShatter) {
            g.set(x, y, cornerPin || x % 4 === 0 ? P.flashWhite : P.ledHot);
          } else if (isSd) {
            g.set(x, y, cornerPin || x % 5 === 0 ? P.ledHot : P.ledRed);
          } else {
            g.set(x, y, cornerPin ? P.ledHot : dRight <= 6 ? P.ledDim : P.ledRed);
          }
        } else if (inInnerLip) {
          g.set(x, y, P.outline);
        } else {
          // Dark gunmetal interior backing
          const plateShade = y === 7 ? P.steelDark : y === EPOCH_BANNER_H - 9 ? P.steelBody : P.steelPit;
          g.set(x, y, plateShade);
        }
      }
    }
  }

  // 2. Decorative filigree corner curls (left) & machined steel rivets (right)
  g.set(bx0 + 2, 3, P.goldSpec);
  g.set(bx0 + 3, 2, P.goldSpec);
  g.set(bx0 + 2, EPOCH_BANNER_H - 4, P.goldBright);
  g.set(bx0 + 3, EPOCH_BANNER_H - 3, P.goldMid);

  // Right gunmetal steel rivets
  const rivetPositions: ReadonlyArray<readonly [number, number]> = [
    [bx1 - 2, 2],
    [bx1 - 2, EPOCH_BANNER_H - 4],
    [94, 2],
    [118, 2],
    [138, 2],
    [94, EPOCH_BANNER_H - 4],
    [118, EPOCH_BANNER_H - 4],
    [138, EPOCH_BANNER_H - 4],
    [bx1 - 2, 20],
    [bx1 - 2, 35],
    [EPOCH_BANNER_W - 7, 23],
    [EPOCH_BANNER_W - 7, 31],
  ];
  for (const [rx, ry] of rivetPositions) {
    g.set(rx, ry, P.steelRivet);
    g.set(rx + 1, ry, P.steelLight);
    g.set(rx, ry + 1, P.steelDark);
    g.set(rx + 1, ry + 1, P.outline);
  }

  // 3. Center fusion bridge clasp joining Humanity gold+purple and Machines steel+red
  for (const cy of [1, 2, 3, 4, EPOCH_BANNER_H - 6, EPOCH_BANNER_H - 5, EPOCH_BANNER_H - 4, EPOCH_BANNER_H - 3]) {
    g.set(midX - 2, cy, P.goldBright);
    g.set(midX - 1, cy, isShatter ? P.flashWhite : isSd ? P.ledRed : P.purpleAccent);
    g.set(midX, cy, isShatter ? P.flashWhite : isSd ? P.ledHot : P.ledRed);
    g.set(midX + 1, cy, P.steelRivet);
  }
  // Subtle interior split seam guideline so left/right split reads behind crisp typography
  for (let y = 7; y < EPOCH_BANNER_H - 7; y++) {
    g.set(midX - 1, y, P.brownDeep);
    g.set(midX, y, P.steelDeep);
  }

  // 4. Crisp 1px #14121D pixel outline around the complete silhouette & brackets
  applyPixelOutline(g, P.outline);

  return g;
}

export function buildDiamondPipGrid(lit: boolean): PixelGrid {
  const g = new PixelGrid(DIAMOND_PIP_SIZE, DIAMOND_PIP_SIZE);
  const P = EPOCH_BANNER_PALETTE;
  const charMap: Record<string, ColorRGBA> = lit
    ? {
        O: P.outline,
        W: P.goldSpec,
        B: P.goldBright,
        C: P.goldMid,
        S: P.goldShadow,
      }
    : {
        O: P.outline,
        W: P.pipDarkEdge,
        B: P.pipDarkEdge,
        C: P.pipDarkCore,
        S: P.pipDarkShade,
      };

  const rows: readonly string[] = [
    '...O...',
    '..OBO..',
    '.OBWCO.',
    'OBWCCSO',
    '.OCSSO.',
    '..OSO..',
    '...O...',
  ];

  for (let y = 0; y < DIAMOND_PIP_SIZE; y++) {
    const row = rows[y];
    for (let x = 0; x < DIAMOND_PIP_SIZE; x++) {
      const ch = row[x];
      if (!ch || ch === '.') continue;
      const col = charMap[ch];
      if (col) g.set(x, y, col);
    }
  }
  return g;
}

const bannerUrlCache = new Map<EpochBannerMode, string>();
const diamondPipUrlCache = new Map<string, string>();

export function getEpochBannerDataUrl(mode: EpochBannerMode = 'normal'): string | null {
  if (typeof document === 'undefined') return null;
  const hit = bannerUrlCache.get(mode);
  if (hit) return hit;

  const url = buildEpochBannerGrid(mode).toCanvas().toDataURL('image/png');
  bannerUrlCache.set(mode, url);
  return url;
}

export function getDiamondPipDataUrl(lit: boolean): string | null {
  if (typeof document === 'undefined') return null;
  const key = lit ? 'lit' : 'dark';
  const hit = diamondPipUrlCache.get(key);
  if (hit) return hit;

  const url = buildDiamondPipGrid(lit).toCanvas().toDataURL('image/png');
  diamondPipUrlCache.set(key, url);
  return url;
}
