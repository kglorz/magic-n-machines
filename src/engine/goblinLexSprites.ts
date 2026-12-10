/**
 * Procedural 8-Directional NPC Sprite Engine: Lex the Ashen Scavenger Goblin (100x100 Native + 8-Frame System)
 *
 * Calibrated to the unified 100x100 chibi pixel art grid (ScaledPixelGrid 32x32 -> 100x100)
 * with #161922 dark ink outline, full 8-direction support (N, NE, E, SE, S, SW, W, NW),
 * and full 12-state animation support including sneaking ('passive'), scurrying ('move'),
 * scrappy pebble toss / dagger jab ('attack'), and full terrified panic flee ('super').
 */

import { Direction8, DIRECTION_MAP } from './directions';
import type { AnimState } from './directionalSprites';
import { ColorRGBA, SPRITE_SIZE, ScaledPixelGrid, hex } from './pixel';
import {
  mirrorCanvasX,
} from './spriteVfx';

const LEX_PAL = {
  outline: hex('#161922'),
  // Mossy goblin skin ramp
  skinDeep: hex('#284110'),
  skinDark: hex('#3F6212'),
  skinMid: hex('#65A30D'),
  skinLit: hex('#84CC16'),
  skinHi: hex('#BEF264'),
  // Ears & nose shadow
  earInner: hex('#4D7C0F'),
  noseTip: hex('#4D7C0F'),
  earringGold: hex('#FACC15'),
  earringDark: hex('#CA8A04'),
  // Scruffy ragged leather vest, shorts & belt
  clothDeep: hex('#2E1A0E'),
  clothDark: hex('#4A2B18'),
  clothMid: hex('#6E4325'),
  clothLit: hex('#96613A'),
  beltDark: hex('#3B2F2F'),
  buckleGold: hex('#EAB308'),
  // Overstuffed scavenger satchel on back
  packDark: hex('#3A2518'),
  packMid: hex('#5C3C26'),
  packLit: hex('#85583A'),
  scrapTeal: hex('#2EE6D0'),
  scrapSteel: hex('#94A3B8'),
  scrapGold: hex('#FDE047'),
  // Eyes & expressions
  eyeYellow: hex('#FEF08A'),
  eyeWhite: hex('#FEF9C3'),
  eyeAmber: hex('#F59E0B'),
  eyeCrimson: hex('#DC2626'),
  eyePupil: hex('#161922'),
  mouthDark: hex('#1E1310'),
  fangWhite: hex('#F8FAFC'),
  // Dagger / pebble
  steelLit: hex('#E2E8F0'),
  steelMid: hex('#94A3B8'),
  steelDark: hex('#475569'),
  // Panic & ground FX
  sweatCyan: [125, 211, 252, 235] as ColorRGBA,
  alertGold: [250, 204, 21, 245] as ColorRGBA,
  alertRed: [239, 68, 68, 245] as ColorRGBA,
  dustLit: [214, 211, 209, 200] as ColorRGBA,
  dustMid: [120, 113, 108, 160] as ColorRGBA,
  shadow: [12, 14, 20, 95] as ColorRGBA,
};

type BaseDir = 'S' | 'SE' | 'E' | 'NE' | 'N';

interface LexPose {
  yBob: number;
  xShift: number;
  crouch: number;
  legL: number;
  legR: number;
  armL: number;
  armR: number;
  panicked: boolean;
  lookSide: -1 | 0 | 1;
  earDroop: number;
  daggerThrust: boolean;
  flashWhite: boolean;
  lyingFlat: boolean;
  inAir: boolean;
  swayX: number;
  satchelBounce: number;
  dustRing: boolean;
  alertBang: boolean;
}

function defaultPose(): LexPose {
  return {
    yBob: 0,
    xShift: 0,
    crouch: 0,
    legL: 0,
    legR: 0,
    armL: 0,
    armR: 0,
    panicked: false,
    lookSide: 0,
    earDroop: 0,
    daggerThrust: false,
    flashWhite: false,
    lyingFlat: false,
    inAir: false,
    swayX: 0,
    satchelBounce: 0,
    dustRing: false,
    alertBang: false,
  };
}

function drawRoundedShadow(g: ScaledPixelGrid, cx: number, cy: number, rx: number, ry: number): void {
  for (let dy = -ry; dy <= ry; dy++) {
    for (let dx = -rx; dx <= rx; dx++) {
      if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1.0) {
        g.set(Math.round(cx + dx), Math.round(cy + dy), LEX_PAL.shadow);
      }
    }
  }
}

function drawLexCharacter(g: ScaledPixelGrid, dir: BaseDir, pose: LexPose): void {
  const cx = Math.round(16 + pose.xShift + pose.swayX);
  const footY = Math.round(27 + (pose.inAir ? -3 : 0));
  const headY = Math.round(17 + pose.yBob + pose.crouch);

  // Ground shadow
  if (pose.lyingFlat) {
    drawRoundedShadow(g, cx, 27, 5, 1.5);
    // Spilled flat goblin collapsed with dropped coins
    g.rect(cx - 5, 25, 10, 3, LEX_PAL.clothDark);
    g.rect(cx - 4, 25, 8, 2, LEX_PAL.clothMid);
    g.rect(cx + 2, 24, 4, 3, LEX_PAL.skinMid);
    g.set(cx + 4, 25, LEX_PAL.eyeCrimson);
    g.set(cx - 6, 26, LEX_PAL.scrapGold);
    g.set(cx - 4, 27, LEX_PAL.scrapSteel);
    return;
  }

  drawRoundedShadow(g, cx, footY + 1, pose.panicked ? 4.5 : 3.5, 1.5);

  // Small scavenger satchel with shiny loot
  const drawSmallSatchel = (bx: number, by: number, visible: boolean) => {
    if (!visible) return;
    g.rect(bx, by, 3, 3, LEX_PAL.clothDark);
    g.set(bx + 1, by, LEX_PAL.scrapGold);
    g.set(bx + 2, by + 1, LEX_PAL.scrapSteel);
  };

  const earLOff = pose.earDroop;
  const earROff = pose.earDroop;

  if (dir === 'S') {
    // 1. South — Front view (11x11 iconic small model)
    // Pointy bat ears
    g.rect(cx - 5, headY + 1 + earLOff, 2, 2, LEX_PAL.skinMid);
    g.set(cx - 5, headY + 1 + earLOff, LEX_PAL.skinHi);
    g.set(cx - 4, headY + 2 + earLOff, LEX_PAL.earringGold); // tiny gold earring
    g.rect(cx + 4, headY + 1 + earROff, 2, 2, LEX_PAL.skinMid);
    g.set(cx + 5, headY + 1 + earROff, LEX_PAL.skinHi);

    // Head
    g.rect(cx - 2, headY, 5, 4, LEX_PAL.skinMid);
    g.rect(cx - 1, headY, 3, 1, LEX_PAL.skinHi);
    g.set(cx, headY + 2, LEX_PAL.skinDark); // nose nub
    if (pose.panicked) {
      g.set(cx - 1, headY + 1, LEX_PAL.eyeYellow);
      g.set(cx + 1, headY + 1, LEX_PAL.eyeYellow);
      g.rect(cx - 1, headY + 3, 3, 1, LEX_PAL.mouthDark); // wide open scared mouth
    } else {
      g.set(cx - 1, headY + 1, LEX_PAL.eyeCrimson);
      g.set(cx + 1, headY + 1, LEX_PAL.eyeCrimson);
    }

    // Tunic
    g.rect(cx - 2, headY + 4, 5, 3, LEX_PAL.clothMid);
    g.rect(cx - 1, headY + 4, 3, 1, LEX_PAL.clothDark);
    g.set(cx - 2, headY + 6, LEX_PAL.clothDark);

    // Arms
    if (pose.panicked) {
      g.rect(cx - 4, headY + 1 + pose.armL, 2, 2, LEX_PAL.skinMid);
      g.set(cx - 4, headY + 1 + pose.armL, LEX_PAL.skinHi);
      g.rect(cx + 3, headY + 1 + pose.armR, 2, 2, LEX_PAL.skinMid);
      g.set(cx + 4, headY + 1 + pose.armR, LEX_PAL.skinHi);
    } else {
      g.rect(cx - 3, headY + 4 + pose.armL, 1, 2, LEX_PAL.skinDark);
      g.rect(cx + 3, headY + 4 + pose.armR, 1, 2, LEX_PAL.skinDark);
    }

    // Legs
    g.rect(cx - 2, headY + 7, 2, 2 + pose.legL, LEX_PAL.skinDark);
    g.rect(cx + 1, headY + 7, 2, 2 + pose.legR, LEX_PAL.skinMid);
  } else if (dir === 'SE') {
    // 2. South-East — 3/4 Front view
    // Pointy ears
    g.rect(cx - 4, headY + 1 + earLOff, 2, 2, LEX_PAL.skinMid);
    g.set(cx - 4, headY + 1 + earLOff, LEX_PAL.skinHi);
    g.set(cx - 3, headY + 2 + earLOff, LEX_PAL.earringGold);
    g.rect(cx + 4, headY + 1 + earROff, 1, 2, LEX_PAL.skinMid);
    g.set(cx + 4, headY + 1 + earROff, LEX_PAL.skinHi);

    // Head
    g.rect(cx - 1, headY, 5, 4, LEX_PAL.skinMid);
    g.rect(cx, headY, 3, 1, LEX_PAL.skinHi);
    g.set(cx + 2, headY + 2, LEX_PAL.skinDark); // nose nub shifted right
    if (pose.panicked) {
      g.set(cx, headY + 1, LEX_PAL.eyeYellow);
      g.set(cx + 2, headY + 1, LEX_PAL.eyeYellow);
      g.rect(cx, headY + 3, 3, 1, LEX_PAL.mouthDark);
    } else {
      g.set(cx, headY + 1, LEX_PAL.eyeCrimson);
      g.set(cx + 2, headY + 1, LEX_PAL.eyeCrimson);
    }

    // Tunic & side satchel
    g.rect(cx - 1, headY + 4, 5, 3, LEX_PAL.clothMid);
    g.rect(cx, headY + 4, 3, 1, LEX_PAL.clothDark);
    drawSmallSatchel(cx - 3, headY + 4, true);

    // Arms
    if (pose.panicked) {
      g.rect(cx - 3, headY + 1 + pose.armL, 2, 2, LEX_PAL.skinMid);
      g.set(cx - 3, headY + 1 + pose.armL, LEX_PAL.skinHi);
      g.rect(cx + 3, headY + 1 + pose.armR, 2, 2, LEX_PAL.skinMid);
      g.set(cx + 4, headY + 1 + pose.armR, LEX_PAL.skinHi);
    } else {
      g.rect(cx - 2, headY + 4 + pose.armL, 1, 2, LEX_PAL.skinDark);
      g.rect(cx + 3, headY + 4 + pose.armR, 1, 2, LEX_PAL.skinDark);
    }

    // Legs
    g.rect(cx - 1, headY + 7, 2, 2 + pose.legL, LEX_PAL.skinDark);
    g.rect(cx + 2, headY + 7, 2, 2 + pose.legR, LEX_PAL.skinMid);
  } else if (dir === 'E') {
    // 3. East — Profile view
    // Pointy swept-back ear
    g.rect(cx - 4, headY + 1 + earLOff, 3, 2, LEX_PAL.skinMid);
    g.set(cx - 4, headY + 1 + earLOff, LEX_PAL.skinHi);
    g.set(cx - 3, headY + 2 + earLOff, LEX_PAL.earringGold);

    // Head with protruding goblin nose
    g.rect(cx - 1, headY, 4, 4, LEX_PAL.skinMid);
    g.rect(cx, headY, 2, 1, LEX_PAL.skinHi);
    g.rect(cx + 3, headY + 2, 2, 1, LEX_PAL.skinDark); // long pointy nose
    if (pose.panicked) {
      g.set(cx + 1, headY + 1, LEX_PAL.eyeYellow);
      g.rect(cx + 1, headY + 3, 2, 1, LEX_PAL.mouthDark);
    } else {
      g.set(cx + 1, headY + 1, LEX_PAL.eyeCrimson);
    }

    // Tunic & back satchel
    g.rect(cx - 2, headY + 4, 4, 3, LEX_PAL.clothMid);
    drawSmallSatchel(cx - 4, headY + 4, true);

    // Arms
    if (pose.panicked) {
      g.rect(cx - 2, headY + pose.armL, 2, 2, LEX_PAL.skinMid);
      g.set(cx - 2, headY + pose.armL, LEX_PAL.skinHi);
      g.rect(cx + 2, headY + pose.armR, 2, 2, LEX_PAL.skinMid);
      g.set(cx + 3, headY + pose.armR, LEX_PAL.skinHi);
    } else {
      g.rect(cx, headY + 4 + pose.armR, 2, 2, LEX_PAL.skinDark);
    }

    // Legs
    g.rect(cx - 2, headY + 7, 2, 2 + pose.legL, LEX_PAL.skinDark);
    g.rect(cx + 1, headY + 7, 2, 2 + pose.legR, LEX_PAL.skinMid);
  } else if (dir === 'NE') {
    // 4. North-East — 3/4 Back view
    // Pointy ears
    g.rect(cx - 4, headY + 1 + earLOff, 2, 2, LEX_PAL.skinMid);
    g.set(cx - 4, headY + 1 + earLOff, LEX_PAL.skinHi);
    g.rect(cx + 3, headY + earROff, 2, 2, LEX_PAL.skinMid);
    g.set(cx + 4, headY + earROff, LEX_PAL.skinHi);

    // Back of head
    g.rect(cx - 1, headY, 5, 4, LEX_PAL.skinMid);
    g.rect(cx, headY, 3, 1, LEX_PAL.skinHi);

    // Back of tunic & prominent satchel
    g.rect(cx - 1, headY + 4, 5, 3, LEX_PAL.clothMid);
    drawSmallSatchel(cx - 3, headY + 3, true);

    // Arms
    if (pose.panicked) {
      g.rect(cx - 3, headY + 1 + pose.armL, 2, 2, LEX_PAL.skinMid);
      g.rect(cx + 3, headY + pose.armR, 2, 2, LEX_PAL.skinHi);
    } else {
      g.rect(cx - 2, headY + 4, 1, 2, LEX_PAL.skinDark);
      g.rect(cx + 3, headY + 4, 1, 2, LEX_PAL.skinDark);
    }

    // Legs
    g.rect(cx - 1, headY + 7, 2, 2 + pose.legL, LEX_PAL.skinDark);
    g.rect(cx + 2, headY + 7, 2, 2 + pose.legR, LEX_PAL.skinMid);
  } else {
    // 5. North — Back view
    // Both pointy ears
    g.rect(cx - 5, headY + 1 + earLOff, 2, 2, LEX_PAL.skinMid);
    g.set(cx - 5, headY + 1 + earLOff, LEX_PAL.skinHi);
    g.rect(cx + 4, headY + 1 + earROff, 2, 2, LEX_PAL.skinMid);
    g.set(cx + 5, headY + 1 + earROff, LEX_PAL.skinHi);

    // Back of head
    g.rect(cx - 2, headY, 5, 4, LEX_PAL.skinMid);
    g.rect(cx - 1, headY, 3, 1, LEX_PAL.skinHi);

    // Back of tunic & satchel in center
    g.rect(cx - 2, headY + 4, 5, 3, LEX_PAL.clothMid);
    drawSmallSatchel(cx - 1, headY + 3, true);

    // Arms
    if (pose.panicked) {
      g.rect(cx - 4, headY + 1 + pose.armL, 2, 2, LEX_PAL.skinMid);
      g.set(cx - 4, headY + 1 + pose.armL, LEX_PAL.skinHi);
      g.rect(cx + 3, headY + 1 + pose.armR, 2, 2, LEX_PAL.skinMid);
      g.set(cx + 4, headY + 1 + pose.armR, LEX_PAL.skinHi);
    } else {
      g.rect(cx - 3, headY + 4, 1, 2, LEX_PAL.skinDark);
      g.rect(cx + 3, headY + 4, 1, 2, LEX_PAL.skinDark);
    }

    // Legs
    g.rect(cx - 2, headY + 7, 2, 2 + pose.legL, LEX_PAL.skinDark);
    g.rect(cx + 1, headY + 7, 2, 2 + pose.legR, LEX_PAL.skinMid);
  }

  // Dagger thrust during attack
  if (pose.daggerThrust) {
    g.rect(cx + 3, headY + 5, 3, 1, LEX_PAL.steelLit);
    g.set(cx + 5, headY + 5, LEX_PAL.steelMid);
  }

  // Panic sweat drops
  if (pose.panicked) {
    g.set(cx - 6, headY, LEX_PAL.sweatCyan);
    g.set(cx + 6, headY - 1, LEX_PAL.sweatCyan);
  }

  // Dust ring
  if (pose.dustRing) {
    g.set(cx - 5, footY + 1, LEX_PAL.dustLit);
    g.set(cx + 5, footY + 1, LEX_PAL.dustLit);
  }

  // Startled "!" alert badge
  if (pose.alertBang) {
    g.rect(cx, headY - 5, 1, 3, LEX_PAL.alertRed);
    g.set(cx, headY - 1, LEX_PAL.alertGold);
  }

  if (pose.flashWhite) {
    for (let y = 0; y < g.grid.h; y++) {
      for (let x = 0; x < g.grid.w; x++) {
        const i = (y * g.grid.w + x) * 4;
        if (g.grid.data[i + 3] > 180) {
          g.grid.data[i] = 255;
          g.grid.data[i + 1] = 255;
          g.grid.data[i + 2] = 255;
        }
      }
    }
  }
}

export function drawGoblinLexDirectional(
  dir: Direction8,
  state: AnimState,
  frame: number
): HTMLCanvasElement {
  const info = DIRECTION_MAP[dir];
  const baseSide = (info.baseSide === 'W' ? 'E' : info.baseSide) as BaseDir;
  const f = ((frame % 8) + 8) % 8;
  const pose = defaultPose();

  if (state === 'idle') {
    pose.yBob = f === 2 || f === 3 ? -1 : 0;
    pose.lookSide = f >= 1 && f <= 3 ? -1 : f >= 5 && f <= 7 ? 1 : 0;
    pose.earDroop = f === 4 ? 1 : 0;
    pose.satchelBounce = f === 3 ? -1 : 0;
  } else if (state === 'passive') {
    // Sneaky low tiptoe crouch peering nervously
    pose.crouch = 2;
    pose.yBob = f % 2 === 1 ? -1 : 0;
    pose.legL = f % 4 < 2 ? -1 : 0;
    pose.legR = f % 4 >= 2 ? -1 : 0;
    pose.lookSide = f < 4 ? -1 : 1;
    pose.earDroop = 1;
    pose.satchelBounce = f % 2 === 0 ? 1 : 0;
  } else if (state === 'move') {
    // Brisk crouched scurry
    const stride = f % 4;
    pose.crouch = 1;
    pose.yBob = stride === 1 || stride === 3 ? -1 : 0;
    pose.legL = stride === 0 ? -1 : stride === 2 ? 1 : 0;
    pose.legR = stride === 2 ? -1 : stride === 0 ? 1 : 0;
    pose.armL = stride === 2 ? -1 : 1;
    pose.armR = stride === 0 ? -1 : 1;
    pose.satchelBounce = stride === 1 || stride === 3 ? -1 : 0;
    if (f === 5) pose.dustRing = true;
  } else if (state === 'attack') {
    // Scrappy rusty shiv jab
    pose.daggerThrust = true;
    pose.xShift = f >= 3 && f <= 5 ? 2 : f === 1 ? -1 : 0;
    pose.armR = f >= 3 && f <= 5 ? -1 : 0;
    pose.yBob = f === 3 || f === 4 ? -1 : 0;
  } else if (state === 'hit') {
    // Startled flinch back with alert
    pose.panicked = true;
    pose.alertBang = f <= 4;
    pose.flashWhite = f === 1 || f === 2;
    pose.xShift = f >= 1 && f <= 4 ? -2 : 0;
    pose.earDroop = 2;
  } else if (state === 'super') {
    // Terrified Panic Flee — raised arms, frantic high-knee sprint, alert "!" & dust puffs!
    const f12 = ((frame % 12) + 12) % 12;
    pose.panicked = true;
    pose.alertBang = true;
    pose.yBob = f12 % 2 === 0 ? -2 : 0;
    pose.legL = f12 % 2 === 0 ? -2 : 1;
    pose.legR = f12 % 2 === 1 ? -2 : 1;
    pose.armL = f12 % 2 === 0 ? -2 : 0;
    pose.armR = f12 % 2 === 1 ? -2 : 0;
    pose.satchelBounce = f12 % 2 === 0 ? -1 : 1;
    pose.dustRing = f12 % 3 === 0;
  } else if (state === 'death') {
    if (f < 2) {
      pose.panicked = true;
      pose.xShift = f === 1 ? -1 : 1;
    } else if (f < 4) {
      pose.crouch = 3;
      pose.earDroop = 2;
    } else {
      pose.lyingFlat = true;
    }
  } else if (state === 'lift') {
    pose.panicked = f >= 2;
    pose.alertBang = f >= 1 && f <= 4;
    pose.inAir = f >= 3;
    pose.yBob = -Math.min(3, Math.floor(f / 2));
    pose.armL = -2;
    pose.armR = -2;
    pose.legL = f % 2 === 0 ? 1 : -1;
    pose.legR = f % 2 === 1 ? 1 : -1;
  } else if (state === 'float') {
    pose.panicked = true;
    pose.inAir = true;
    pose.swayX = Math.round(Math.sin((f / 8) * Math.PI * 2) * 2);
    pose.armL = -2;
    pose.armR = -2;
    pose.legL = f % 2 === 0 ? 1 : -1;
    pose.legR = f % 2 === 1 ? 1 : -1;
  } else if (state === 'drop') {
    if (f <= 2) {
      pose.inAir = true;
      pose.panicked = true;
      pose.yBob = f - 2;
      pose.armL = -2;
      pose.armR = -2;
    } else if (f <= 4) {
      pose.crouch = 2;
      pose.dustRing = true;
      pose.satchelBounce = 1;
    } else {
      pose.yBob = f === 5 ? -1 : 0;
    }
  } else if (state === 'level_up' || state === 'victory') {
    pose.yBob = f % 2 === 1 ? -2 : 0;
    pose.armL = -1;
    pose.armR = -1;
    pose.satchelBounce = f % 2 === 1 ? -1 : 0;
  }

  const g = new ScaledPixelGrid(SPRITE_SIZE, SPRITE_SIZE);
  drawLexCharacter(g, baseSide, pose);

  let canvas = g.toCanvas();
  const shouldFlip = info.isFlippedX || dir === 'W';
  if (shouldFlip) {
    canvas = mirrorCanvasX(canvas);
  }
  return canvas;
}
