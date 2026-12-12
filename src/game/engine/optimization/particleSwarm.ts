import type { SeededRNG } from '../rng';
import { clamp01 } from './tacticalProfile';

export interface Particle {
  pos: number[];
  vel: number[];
  pBestPos: number[];
  pBestFit: number;
  pBestWins: number;
}

export function advanceRingSwarm(particles: Particle[], inertia: number, rng: SeededRNG): void {
  for (let i = 0; i < particles.length; i++) {
    const left = particles[(i - 1 + particles.length) % particles.length];
    const self = particles[i];
    const right = particles[(i + 1) % particles.length];
    let localBest = self;
    if (left.pBestWins > localBest.pBestWins || (left.pBestWins === localBest.pBestWins && left.pBestFit > localBest.pBestFit)) localBest = left;
    if (right.pBestWins > localBest.pBestWins || (right.pBestWins === localBest.pBestWins && right.pBestFit > localBest.pBestFit)) localBest = right;
    for (let d = 0; d < self.pos.length; d++) {
      const velocity = inertia * self.vel[d] + 1.5 * rng.next() * (self.pBestPos[d] - self.pos[d]) +
        1.5 * rng.next() * (localBest.pBestPos[d] - self.pos[d]);
      self.vel[d] = Math.max(-0.2, Math.min(0.2, velocity));
      self.pos[d] = clamp01(self.pos[d] + self.vel[d]);
    }
  }
}
