import { hz } from './synth.mjs';

const classes = ['knight', 'barbarian', 'assassin', 'archer', 'mage'];
const actions = ['attack', 'passive', 'super', 'impact', 'move', 'death'];

function unit(v, machine, role, action, take) {
  const index = classes.indexOf(role);
  const pitch = (take ? .953 : 1.027) * (machine ? .81 : 1);
  const root = [228, 128, 415, 330, 523][index] * pitch;
  const metal = machine ? 'fm' : 'bell';
  const body = machine ? 'chip' : 'lute';
  const air = machine ? 'fm' : 'wind';
  const sweep = (t, d, level = .6) => v(air, t, d, (machine ? 2 : 7) * root, level, root * .45);
  const hit = (t, weight = 1) => {
    v('noise', t, .074, 4200 * pitch, .42, 350);
    v(body, t, .15, root * weight, .83, root * .33);
    v(metal, t + .009, .22, root * 2.55, .28);
  };
  const notes = (steps, gap, length, instrument = metal) =>
    steps.forEach((step, i) => v(instrument, i * gap, length, root * 2 ** (step / 12), .55));
  switch (action) {
    case 'move':
      v('noise', 0, .09, root * 5, .5, 180);
      v(machine ? 'fm' : 'sine', .014, .09, root * .75, .56, root * .28);
      if (machine) v('chip', .06, .054, root, .16, root * 1.6);
      if (index < 2) v(metal, .051, .09, root * 3, .19);
      if (role === 'mage') v('flute', 0, .14, root, .31, root * 1.2);
      break;
    case 'impact':
      hit(0, .84);
      if (index < 2) v(metal, .03, .23, root * 4, .48);
      if (machine) v('noise', .052, .06, 5100, .36);
      break;
    case 'death':
      sweep(0, .42);
      hit(.088);
      v(machine ? 'fm' : 'flute', .03, .57, root * 1.42, .69, 48, 0, 1.8);
      if (machine) notes([12, 7, 0, -12], .079, .09, 'chip');
      else v('noise', .26, .32, 670, .6, 120);
      break;
    case 'attack':
      if (role === 'knight') {
        sweep(0, .127);
        v(metal, .054, .25, root * 3.63, .45, root * 3.54);
      } else if (role === 'barbarian') {
        sweep(0, .164, 1);
        hit(.081, 1.4);
      } else if (role === 'assassin') {
        sweep(0, .092);
        sweep(.048, .103, .36);
        v(metal, .021, .11, root * 3, .19, root);
      } else if (role === 'archer') {
        v(body, 0, .14, root * 1.7, .7, root * .72);
        v(air, .009, .155, root * 4, .38, root * .8);
      } else {
        v(air, 0, .26, root * .51, .75, root * 2.7);
        notes(machine ? [7, 14] : [0, 7, 12], .053, .21);
      }
      break;
    case 'passive':
      if (role === 'knight') { hit(0); notes([0, 7], .071, .4); }
      if (role === 'barbarian') {
        v(air, 0, .36, root, .75, root * 4);
        notes([-7, 0, 3], .075, .18, body);
      }
      if (role === 'assassin') {
        v(air, 0, .34, root * 5, .55, 80);
        v('sine', .018, .36, root, .32, 62);
      }
      if (role === 'archer') notes([0, 4, 7], .035, .09, body);
      if (role === 'mage') { notes([12, 7, 0], .041, .19); sweep(.02, .2, .29); }
      break;
    case 'super':
      if (role === 'knight') {
        notes([0, 7, 12, 16], .072, .7);
        v(body, 0, .73, root / 2, .7);
      }
      if (role === 'barbarian') {
        for (const t of [0, .123, .22, .31]) { sweep(t, .19, 1); hit(t + .061); }
      }
      if (role === 'assassin') {
        v(air, 0, .18, root * .32, .72, root * 4, 0, .4);
        hit(.159);
        v(metal, .18, .51, root * 3, .35, root * 1.2);
      }
      if (role === 'archer') {
        for (let i = 0; i < 5; i++) {
          v(body, .067 * i, .13, root * (1 + i * .12), .55);
          sweep(.067 * i, .16);
        }
      }
      if (role === 'mage') {
        notes([0, 12, 7, 15, 12, 19], .044, .61);
        v(machine ? 'noise' : 'wind', .12, .71, 3600, .73, 80);
        v(body, .16, .66, 151, .77, 45);
      }
  }
}

export function effects(emit) {
  for (const side of ['humanity', 'machines']) {
    const machine = side === 'machines';
    for (const role of classes) for (const action of actions) {
      emit([side, role, action].join('.'), (voice, take) => unit(voice, machine, role, action, take), 2);
    }
    for (const [id, melody] of Object.entries({
      deploy: [48, 55], upgrade: [60, 64, 67, 76], synergy: [55, 62, 67, 71, 74],
      decloak: [79, 67], reflect: [69, 81], retaliation: [57, 50],
    })) {
      emit(side + '.' + id, v => {
        const gap = id === 'synergy' ? .115 : .058;
        melody.forEach((n, i) => v(machine ? 'fm' : 'lute', i * gap, gap * 4, hz(n - (machine ? 5 : 0)), .7));
        v(machine ? 'chip' : 'noise', 0, .097, 433, .37, 112);
      });
    }
  }
  emit('drain', v => {
    v('sine', 0, .31, 112, .83, 39);
    v('fm', .092, .22, 105, .39, 49);
    v('wind', 0, .32, 670, .31, 120);
  });
  for (const [id, melody, gap, timbre] of [
    ['ui.click', [76, 81], .026, 'lute'], ['ui.back', [74, 67], .036, 'chip'],
    ['ui.error', [50, 49], .084, 'fm'], ['him', [64, 76, 71, 78, 64], .061, 'chip'],
    ['battle', [38, 45, 50, 57], .145, 'chip'], ['sudden', [42, 54, 41, 53], .18, 'fm'],
    ['victory', [62, 66, 69, 74, 73, 76, 81], .123, 'lute'],
    ['defeat', [62, 57, 53, 52, 50], .22, 'flute'],
    ['epoch', [50, 57, 62, 66, 69, 74, 78, 81], .15, 'bell'],
  ]) {
    emit(id, v => {
      if (id === 'him') v('noise', 0, .36, 5100, .22);
      melody.forEach((n, i) => {
        const last = i === melody.length - 1;
        v(timbre, gap * i, gap * (last ? 4 : 1.85), hz(n), .61);
        if (gap > .1) v('sine', gap * i, gap * 3, hz(n - 12), .54);
        if (id === 'sudden') v('chip', gap * i, gap, 370, .37, 510);
        if (id === 'battle') v('noise', gap * i, .123, 1200, .65, 70);
      });
    });
  }
}
