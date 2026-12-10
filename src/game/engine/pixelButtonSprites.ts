/**
 * Procedural 9-Slice Pixel-Art Button Sprite Generator for Game Mode UI
 *
 * Uses the MAGIC & MACHINES Forged Iron palette (#101216 outlines, flat shading,
 * stepped pixel corners, hard 1px drop shadow, and +1px physical press depression).
 * Sprites are pre-upscaled 2x using nearest-neighbor before exporting to PNG data URIs
 * so CSS `border-image` corners stay razor-sharp on all displays and browsers.
 */

import { ColorRGBA, PixelGrid, hex } from '../../engine/pixel';

export type PixelButtonTone =
  | 'primary'
  | 'secondary'
  | 'slate'
  | 'ghost'
  | 'danger'
  | 'gold'
  | 'bronze'
  | 'darkBronze'
  | 'teal'
  | 'disabled';

export type PixelButtonInteractiveState = 'normal' | 'hover' | 'pressed';

interface TonePalette {
  fill: ColorRGBA;
  top: ColorRGBA;
  corner: ColorRGBA;
  left: ColorRGBA;
  right: ColorRGBA;
  bottom: ColorRGBA;
  pressedTop: ColorRGBA;
  pressedBottom: ColorRGBA;
}

const OUTLINE = hex('#101216');
const HARD_SHADOW = hex('#080A0C');

const FORGED_BTN_PAL = {
  // Gunmetal & steel
  gunmetal: hex('#2B343C'),
  gunmetalHover: hex('#3B454D'),
  gunmetalDark: hex('#1C2228'),
  gunmetalDeep: hex('#14181D'),
  steelBorder: hex('#46515A'),
  steelLight: hex('#687682'),

  // Dark slate HUD utility buttons (#1E222B fill, #3B4452 border)
  slate: hex('#1E222B'),
  slateHover: hex('#272C38'),
  slateDark: hex('#14171E'),
  slateBorder: hex('#3B4452'),
  slateBorderHover: hex('#535F72'),
  slateSide: hex('#2E3541'),
  slateCorner: hex('#6E7D94'),

  // Antique & bright gold (Battle / Primary CTA)
  goldBright: hex('#E4BC78'),
  goldHover: hex('#ECCB8E'),
  goldTop: hex('#F4DBA8'),
  goldAntique: hex('#B18A50'),
  goldShade: hex('#826134'),

  // Bronze & dark bronze (Upgrade / Army Preset)
  bronze: hex('#60452E'),
  bronzeHover: hex('#735338'),
  bronzeLight: hex('#8F6A49'),
  bronzeDark: hex('#3F2C1D'),
  darkBronze: hex('#453222'),
  darkBronzeHover: hex('#563E2B'),
  darkBronzeDark: hex('#2A1D13'),

  // Muted burgundy (Clear All / Danger / Recall)
  burgundy: hex('#642F32'),
  burgundyHover: hex('#7B3A3D'),
  burgundyTop: hex('#C65B59'),
  burgundyLight: hex('#9E4A4A'),
  burgundyDark: hex('#3F1D1F'),

  // Mechanical teal (Active battlefield toggles)
  teal: hex('#30646C'),
  tealHover: hex('#3B7882'),
  tealTop: hex('#64BFC5'),
  tealCorner: hex('#98DCE0'),
  tealSide: hex('#478A94'),
  tealDark: hex('#183338'),

  // Disabled desaturated dark grey
  disabledBg: hex('#20252A'),
  disabledBorder: hex('#30363C'),
  disabledDark: hex('#161A1E'),

  parchment: hex('#EADCC0'),
} as const;

function getTonePalette(tone: PixelButtonTone, state: PixelButtonInteractiveState): TonePalette {
  const p = FORGED_BTN_PAL;

  if (tone === 'disabled') {
    return {
      fill: p.disabledBg,
      top: p.disabledBorder,
      corner: p.steelBorder,
      left: p.disabledBorder,
      right: p.disabledDark,
      bottom: p.disabledDark,
      pressedTop: p.disabledDark,
      pressedBottom: p.disabledDark,
    };
  }

  if (tone === 'primary' || tone === 'gold') {
    if (state === 'hover') {
      return {
        fill: p.goldHover,
        top: p.goldTop,
        corner: p.parchment,
        left: p.goldTop,
        right: p.goldAntique,
        bottom: p.goldShade,
        pressedTop: p.goldShade,
        pressedBottom: p.goldShade,
      };
    }
    return {
      fill: p.goldBright,
      top: p.goldTop,
      corner: p.parchment,
      left: p.goldHover,
      right: p.goldAntique,
      bottom: p.goldShade,
      pressedTop: p.goldShade,
      pressedBottom: p.goldShade,
    };
  }

  if (tone === 'bronze') {
    if (state === 'hover') {
      return {
        fill: p.bronzeHover,
        top: p.goldBright,
        corner: p.parchment,
        left: p.goldAntique,
        right: p.bronzeDark,
        bottom: p.bronzeDark,
        pressedTop: p.bronzeDark,
        pressedBottom: p.bronzeDark,
      };
    }
    return {
      fill: p.bronze,
      top: p.goldAntique,
      corner: p.goldBright,
      left: p.bronzeLight,
      right: p.bronzeDark,
      bottom: p.bronzeDark,
      pressedTop: p.bronzeDark,
      pressedBottom: p.bronzeDark,
    };
  }

  if (tone === 'darkBronze') {
    if (state === 'hover') {
      return {
        fill: p.darkBronzeHover,
        top: p.bronzeLight,
        corner: p.goldAntique,
        left: p.bronze,
        right: p.darkBronzeDark,
        bottom: p.darkBronzeDark,
        pressedTop: p.darkBronzeDark,
        pressedBottom: p.darkBronzeDark,
      };
    }
    return {
      fill: p.darkBronze,
      top: p.bronze,
      corner: p.bronzeLight,
      left: p.bronze,
      right: p.darkBronzeDark,
      bottom: p.darkBronzeDark,
      pressedTop: p.darkBronzeDark,
      pressedBottom: p.darkBronzeDark,
    };
  }

  if (tone === 'teal') {
    if (state === 'hover') {
      return {
        fill: p.tealHover,
        top: p.tealCorner,
        corner: p.parchment,
        left: p.tealTop,
        right: p.tealDark,
        bottom: p.tealDark,
        pressedTop: p.tealDark,
        pressedBottom: p.tealDark,
      };
    }
    return {
      fill: p.teal,
      top: p.tealTop,
      corner: p.tealCorner,
      left: p.tealSide,
      right: p.tealDark,
      bottom: p.tealDark,
      pressedTop: p.tealDark,
      pressedBottom: p.tealDark,
    };
  }

  if (tone === 'danger') {
    if (state === 'hover') {
      return {
        fill: p.burgundyHover,
        top: p.burgundyTop,
        corner: p.parchment,
        left: p.burgundyTop,
        right: p.burgundyDark,
        bottom: p.burgundyDark,
        pressedTop: p.burgundyDark,
        pressedBottom: p.burgundyDark,
      };
    }
    return {
      fill: p.burgundy,
      top: p.burgundyLight,
      corner: p.burgundyTop,
      left: p.burgundyLight,
      right: p.burgundyDark,
      bottom: p.burgundyDark,
      pressedTop: p.burgundyDark,
      pressedBottom: p.burgundyDark,
    };
  }

  if (tone === 'ghost') {
    const ghostFill = hex('#1C2228', 238);
    const ghostHover = hex('#2B343C', 248);
    if (state === 'hover') {
      return {
        fill: ghostHover,
        top: p.steelLight,
        corner: p.parchment,
        left: p.steelBorder,
        right: p.gunmetalDeep,
        bottom: p.gunmetalDeep,
        pressedTop: OUTLINE,
        pressedBottom: p.gunmetalDeep,
      };
    }
    return {
      fill: ghostFill,
      top: p.steelBorder,
      corner: p.steelLight,
      left: p.gunmetalHover,
      right: p.gunmetalDeep,
      bottom: p.gunmetalDeep,
      pressedTop: OUTLINE,
      pressedBottom: p.gunmetalDeep,
    };
  }

  if (tone === 'slate') {
    if (state === 'hover') {
      return {
        fill: p.slateHover,
        top: p.slateBorderHover,
        corner: p.slateCorner,
        left: p.slateBorder,
        right: p.slateDark,
        bottom: p.slateDark,
        pressedTop: OUTLINE,
        pressedBottom: p.slateDark,
      };
    }
    return {
      fill: p.slate,
      top: p.slateBorder,
      corner: p.slateBorderHover,
      left: p.slateSide,
      right: p.slateDark,
      bottom: p.slateDark,
      pressedTop: OUTLINE,
      pressedBottom: p.slateDark,
    };
  }

  // secondary (Forged Iron Dark Gunmetal)
  if (state === 'hover') {
    return {
      fill: p.gunmetalHover,
      top: p.steelLight,
      corner: p.parchment,
      left: p.steelBorder,
      right: p.gunmetalDark,
      bottom: p.gunmetalDeep,
      pressedTop: OUTLINE,
      pressedBottom: p.gunmetalDeep,
    };
  }
  return {
    fill: p.gunmetal,
    top: p.steelBorder,
    corner: p.steelLight,
    left: p.gunmetalHover,
    right: p.gunmetalDark,
    bottom: p.gunmetalDeep,
    pressedTop: OUTLINE,
    pressedBottom: p.gunmetalDeep,
  };
}

/**
 * 24×24 pixel-notched 9-slice grid (slice = 6 on each side).
 * Features 2-step chamfered pixel corners, crisp 1px dark outline, corner glints,
 * subtle bottom bevel, and 1px hard shadow. Pressed state drops down 1 exact pixel.
 */
function buildWideSprite(tone: PixelButtonTone, state: PixelButtonInteractiveState): PixelGrid {
  const S = 24;
  const g = new PixelGrid(S, S);
  const c = getTonePalette(tone, state);
  const pressed = state === 'pressed' && tone !== 'disabled';

  if (!pressed) {
    // Center & inner body rows y=2..18
    g.rect(2, 2, S - 4, 17, c.fill);
    g.rect(1, 3, 1, 16, c.left);
    g.rect(S - 2, 3, 1, 16, c.right);

    // Subtle upper-edge highlight & corner catch-lights
    g.rect(3, 1, S - 6, 1, c.top);
    g.set(2, 2, c.corner);
    g.set(S - 3, 2, c.corner);

    // Darker lower edge bevel y=19..21
    g.rect(1, 19, S - 2, 1, c.bottom);
    g.rect(2, 20, S - 4, 1, c.bottom);
    g.rect(3, 21, S - 6, 1, c.bottom);

    // Thin stepped #101216 pixel outline
    g.rect(2, 0, S - 4, 1, OUTLINE);
    g.rect(1, 1, 2, 1, OUTLINE);
    g.rect(S - 3, 1, 2, 1, OUTLINE);
    g.rect(0, 2, 2, 1, OUTLINE);
    g.rect(S - 2, 2, 2, 1, OUTLINE);
    g.rect(0, 3, 1, 17, OUTLINE);
    g.rect(S - 1, 3, 1, 17, OUTLINE);
    g.rect(0, 20, 2, 1, OUTLINE);
    g.rect(S - 2, 20, 2, 1, OUTLINE);
    g.rect(1, 21, 2, 1, OUTLINE);
    g.rect(S - 3, 21, 2, 1, OUTLINE);
    g.rect(2, 22, S - 4, 1, OUTLINE);

    // Minimal hard 1px pixel shadow beneath bottom outline
    g.set(0, 21, HARD_SHADOW);
    g.set(S - 1, 21, HARD_SHADOW);
    g.set(1, 22, HARD_SHADOW);
    g.set(S - 2, 22, HARD_SHADOW);
    g.rect(2, 23, S - 4, 1, HARD_SHADOW);
  } else {
    // Shifted +1px down (y=0 transparent, anchored to y=23)
    g.rect(2, 4, S - 4, 16, c.fill);
    g.rect(1, 4, 1, 16, c.left);
    g.rect(S - 2, 4, 1, 16, c.right);

    // Recessed inner top shadow
    g.rect(3, 2, S - 6, 1, c.pressedTop);
    g.rect(2, 3, S - 4, 1, c.pressedTop);

    // Compressed bottom bevel y=20..22
    g.rect(1, 20, S - 2, 1, c.pressedBottom);
    g.rect(2, 21, S - 4, 1, c.pressedBottom);
    g.rect(3, 22, S - 6, 1, c.pressedBottom);

    // Stepped outline shifted +1px down
    g.rect(2, 1, S - 4, 1, OUTLINE);
    g.rect(1, 2, 2, 1, OUTLINE);
    g.rect(S - 3, 2, 2, 1, OUTLINE);
    g.rect(0, 3, 2, 1, OUTLINE);
    g.rect(S - 2, 3, 2, 1, OUTLINE);
    g.rect(0, 4, 1, 17, OUTLINE);
    g.rect(S - 1, 4, 1, 17, OUTLINE);
    g.rect(0, 21, 2, 1, OUTLINE);
    g.rect(S - 2, 21, 2, 1, OUTLINE);
    g.rect(1, 22, 2, 1, OUTLINE);
    g.rect(S - 3, 22, 2, 1, OUTLINE);
    g.rect(2, 23, S - 4, 1, OUTLINE);
  }

  return g;
}

/**
 * 16×16 compact pixel-notched 9-slice grid (slice = 4 on each side).
 * Ideal for small square HUD chips, undo/redo tokens, and battlefield toggles.
 */
function buildCompactSprite(tone: PixelButtonTone, state: PixelButtonInteractiveState): PixelGrid {
  const S = 16;
  const g = new PixelGrid(S, S);
  const c = getTonePalette(tone, state);
  const pressed = state === 'pressed' && tone !== 'disabled';

  if (!pressed) {
    g.rect(2, 2, S - 4, 10, c.fill);
    g.rect(1, 2, 1, 10, c.left);
    g.rect(S - 2, 2, 1, 10, c.right);

    g.rect(2, 1, S - 4, 1, c.top);
    g.set(1, 1, c.corner);
    g.set(S - 2, 1, c.corner);

    g.rect(1, 12, S - 2, 2, c.bottom);

    // 1-step pixel-notched #101216 outline
    g.rect(1, 0, S - 2, 1, OUTLINE);
    g.rect(0, 1, 1, 13, OUTLINE);
    g.rect(S - 1, 1, 1, 13, OUTLINE);
    g.rect(1, 14, S - 2, 1, OUTLINE);

    // Minimal hard 1px pixel shadow
    g.set(0, 14, HARD_SHADOW);
    g.set(S - 1, 14, HARD_SHADOW);
    g.rect(1, 15, S - 2, 1, HARD_SHADOW);
  } else {
    g.rect(2, 3, S - 4, 10, c.fill);
    g.rect(1, 3, 1, 10, c.left);
    g.rect(S - 2, 3, 1, 10, c.right);

    g.rect(1, 2, S - 2, 1, c.pressedTop);
    g.rect(1, 13, S - 2, 2, c.pressedBottom);

    g.rect(1, 1, S - 2, 1, OUTLINE);
    g.rect(0, 2, 1, 13, OUTLINE);
    g.rect(S - 1, 2, 1, 13, OUTLINE);
    g.rect(1, 15, S - 2, 1, OUTLINE);
  }

  return g;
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

export function registerPixelButtonCssVars(): void {
  if (registered || typeof document === 'undefined') return;
  registered = true;

  const rootStyle = document.documentElement.style;
  const tones: PixelButtonTone[] = [
    'primary',
    'secondary',
    'slate',
    'ghost',
    'danger',
    'gold',
    'bronze',
    'darkBronze',
    'teal',
  ];
  const states: PixelButtonInteractiveState[] = ['normal', 'hover', 'pressed'];

  for (const tone of tones) {
    for (const state of states) {
      const wideUrl = gridToUpscaledDataUrl(buildWideSprite(tone, state), 2);
      const compactUrl = gridToUpscaledDataUrl(buildCompactSprite(tone, state), 2);
      rootStyle.setProperty(`--px-btn-${tone}-${state}`, `url("${wideUrl}")`);
      rootStyle.setProperty(`--px-btn-sm-${tone}-${state}`, `url("${compactUrl}")`);
    }
  }

  const wideDisabledUrl = gridToUpscaledDataUrl(buildWideSprite('disabled', 'normal'), 2);
  const compactDisabledUrl = gridToUpscaledDataUrl(buildCompactSprite('disabled', 'normal'), 2);
  rootStyle.setProperty('--px-btn-disabled', `url("${wideDisabledUrl}")`);
  rootStyle.setProperty('--px-btn-sm-disabled', `url("${compactDisabledUrl}")`);
}
