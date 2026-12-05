import type { Team, UnitClassId } from '../engine/types';

const portraits: Record<UnitClassId, { accent: string; pixels: string[] }> = {
  knight: {
    accent: '#638e8b',
    pixels: [
      '....oooo....', '...ollllo...', '...olsllo...', '...olooko...',
      '...ollllo...', '..oaaaao.s..', '.oaoaatooso.', '.ololato.s..',
      '.oloaaao.s..', '..oooooo....', '...o..o.....', '..oo..oo....',
    ],
  },
  archer: {
    accent: '#678c45',
    pixels: [
      '....ooo.....', '...oaaao....', '..oaaatao...', '..oakkoo..s.',
      '...okko..s.s', '...oaaos.s.s', '..oaatoso..s', '..oaoaos.s.s',
      '...oaao..ss.', '...oaoo.....', '...o..o.....', '..oo..oo....',
    ],
  },
  mage: {
    accent: '#a65c38',
    pixels: [
      '.....o......', '....oao..t..', '...oaaootst.', '..ooaaoo.s..',
      '...okko..s..', '...ootoo.s..', '..oaataooso.', '..oaataa.s..',
      '..oaataa.s..', '.oaaaaaos...', '.ooooooo....', '..oo.oo.....',
    ],
  },
  assassin: {
    accent: '#76658d',
    pixels: [
      '....ooo.....', '...oaaao....', '..oaooao....', '..oaokao....',
      '...oaaao....', '..oaatto....', '.soaatato.s.', '.sooaaatoos.',
      '...oaaao....', '...oo.oo....', '..oo...oo...', '..o.....o...',
    ],
  },
  barbarian: {
    accent: '#a75246',
    pixels: [
      '...oooo..ll.', '..oaaaaolls.', '..oakko..ll.', '..okako..s..',
      '...oaao..s..', '..oaato..s..', '.okoatoooso.', '.okolklo.s..',
      '..ooaao.....', '...oato.....', '..oo.oo.....', '..oo..oo....',
    ],
  },
};

export function drawPrepPortrait(
  context: CanvasRenderingContext2D, classId: UnitClassId, team: Team,
  left: number, top: number, size: number,
) {
  const portrait = portraits[classId];
  const palette: Record<string, string> = {
    o: '#272033', l: '#c1c8c1', s: '#f4d898', k: '#dbac76',
    a: team === 'player' ? portrait.accent : '#685581',
    t: team === 'player' ? '#e0ac65' : '#c395e5',
  };
  const scale = size / 12;
  context.save();
  context.translate(Math.round(left), Math.round(top));
  context.scale(scale, scale);
  portrait.pixels.forEach((row, y) => {
    Array.from(row).forEach((pixel, x) => {
      if (pixel === '.') return;
      context.fillStyle = palette[pixel];
      context.fillRect(x, y, 1, 1);
    });
  });
  context.restore();
}
