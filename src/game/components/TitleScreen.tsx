import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CampaignState, Difficulty } from '../engine/types';
import { FactionEmblemIcon } from './ApprovedAssetIcons';
import { CampfireTitleScene } from './CampfireTitleScene';
import { PixelUiIcon } from './PixelUiIcons';

type MastheadSplashKind = 'tip' | 'lore' | 'funny' | 'eerie';

interface MastheadSplash {
  text: string;
  kind: MastheadSplashKind;
}

const MASTHEAD_SPLASHES: MastheadSplash[] = [
  // Genuine tips
  { text: 'Recalling refunds 100% Valor!', kind: 'tip' },
  { text: 'Lose a Year? Gain +3 Valor!', kind: 'tip' },
  { text: 'Elite upgrades Passives!', kind: 'tip' },
  { text: 'Master powers up Supers!', kind: 'tip' },
  { text: 'Year 5: Singularity Overclock!', kind: 'tip' },
  { text: 'Flank backliners with Assassins!', kind: 'tip' },
  { text: 'Right-click a hex unit to recall!', kind: 'tip' },
  { text: 'Tanks gain Mana taking damage!', kind: 'tip' },
  { text: 'Check Last Year’s Enemy before Ready!', kind: 'tip' },
  // Lore bits
  { text: 'Born at the Time Portal crash!', kind: 'lore' },
  { text: 'Defenders of the Central Plains!', kind: 'lore' },
  { text: 'Ice and Fire meet at the Tower!', kind: 'lore' },
  { text: 'Beware the Southern Desert Guild!', kind: 'lore' },
  { text: 'Scouts of the Western Deep Forest!', kind: 'lore' },
  { text: 'First to 3 Years claims the Epoch!', kind: 'lore' },
  { text: 'Every Epoch trains the Machines!', kind: 'lore' },
  { text: 'One brief truce by the fire...', kind: 'lore' },
  // Funny
  { text: 'Don’t drop your marshmallow!', kind: 'funny' },
  { text: 'Hover heroes at your own risk!', kind: 'funny' },
  { text: 'Goblin-approved stealth tactics!', kind: 'funny' },
  { text: 'Broomsticks fly solo sometimes!', kind: 'funny' },
  { text: 'Still warmer than Northern Peaks!', kind: 'funny' },
  { text: 'Keep Lex away from the snacks!', kind: 'funny' },
  { text: '99% hex-based, 100% tactical!', kind: 'funny' },
  { text: 'Do machines dream of electric sparks?', kind: 'funny' },
  { text: 'Press Space to panic slower!', kind: 'funny' },
  // Eerie & mysterious
  { text: 'H.I.M. is always watching!', kind: 'eerie' },
  { text: 'Look closely at the full moon...', kind: 'eerie' },
  { text: 'Something stirs in the treeline!', kind: 'eerie' },
  { text: 'It remembers your last formation.', kind: 'eerie' },
  { text: 'Every defeat teaches H.I.M. more.', kind: 'eerie' },
  { text: 'Who tore open the sky rift?', kind: 'eerie' },
  { text: 'They never blink in the dark.', kind: 'eerie' },
  { text: 'The infection spreads from the south...', kind: 'eerie' },
  { text: 'Not all lights are fireflies.', kind: 'eerie' },
];

function createShuffledDeck(): number[] {
  const indices = MASTHEAD_SPLASHES.map((_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return indices;
}

interface TitleScreenProps {
  savedCampaign: CampaignState | null;
  colorBlindMode: boolean;
  difficulty: Difficulty;
  onNewGame: () => void;
  onContinue: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onChangeDifficulty: (difficulty: Difficulty) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  savedCampaign,
  difficulty,
  onNewGame,
  onContinue,
  onOpenSettings,
  onOpenHelp,
  onChangeDifficulty,
}) => {
  const [setupOpen, setSetupOpen] = useState(false);
  const deckRef = useRef<number[]>(createShuffledDeck());
  const firstShowRef = useRef(true);
  const magicTextRef = useRef<SVGTextElement | null>(null);
  const [ampX, setAmpX] = useState(227);
  const [activeSplash, setActiveSplash] = useState<MastheadSplash | null>(null);
  const [splashSeq, setSplashSeq] = useState(0);
  const [splashFading, setSplashFading] = useState(false);

  useLayoutEffect(() => {
    if (setupOpen) return;
    let cancelled = false;
    const measureInkBounds = (
      text: string,
      font: string,
      letterSpacingPx: number,
      originX: number,
      originY: number
    ) => {
      const scale = 2;
      const w = 360;
      const h = 130;
      const canvas = document.createElement('canvas');
      canvas.width = w * scale;
      canvas.height = h * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.scale(scale, scale);
      ctx.font = font;
      ctx.textBaseline = 'alphabetic';
      if ('letterSpacing' in ctx) {
        (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${letterSpacingPx}px`;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillText(text, originX, originY);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const pw = canvas.width;
      const ph = canvas.height;
      let minX = pw;
      let maxX = -1;
      let minY = ph;
      let maxY = -1;
      for (let py = 0; py < ph; py++) {
        const row = py * pw;
        for (let px = 0; px < pw; px++) {
          if (data[(row + px) * 4 + 3] > 24) {
            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
          }
        }
      }
      if (maxX < minX || maxY < minY) return null;
      return {
        minX: minX / scale,
        maxX: (maxX + 1) / scale,
        minY: minY / scale,
        maxY: (maxY + 1) / scale,
      };
    };

    const syncAmpPosition = () => {
      if (cancelled || !magicTextRef.current) return;
      const magicBounds = measureInkBounds(
        'MAGIC',
        "58px 'Lindiscule', 'Meadow Uncial', 'Jacquard 24', serif",
        -1,
        4,
        56
      );
      const ampBounds = measureInkBounds('&', "48px 'Press Start 2P', monospace", 0, 10, 67);
      const machinesBounds = measureInkBounds(
        'MACHINES',
        "43px 'Bitrune', 'Mecha', monospace",
        -3,
        4,
        95
      );
      if (magicBounds && ampBounds && machinesBounds) {
        const verticalGap = Math.max(1, machinesBounds.minY - ampBounds.maxY);
        const ampLeftOffset = ampBounds.minX - 10;
        const targetAmpX = magicBounds.maxX + verticalGap - ampLeftOffset;
        setAmpX(Math.round(targetAmpX));
        return;
      }
      const magicWidth = magicTextRef.current.getComputedTextLength();
      if (magicWidth > 40) {
        setAmpX(Math.round(4 + magicWidth - 1));
      }
    };
    syncAmpPosition();
    document.fonts?.ready.then(syncAmpPosition).catch(() => {});
    document.fonts?.addEventListener?.('loadingdone', syncAmpPosition);
    return () => {
      cancelled = true;
      document.fonts?.removeEventListener?.('loadingdone', syncAmpPosition);
    };
  }, [setupOpen]);

  const pickNextSplash = useCallback((): MastheadSplash => {
    if (deckRef.current.length === 0) {
      deckRef.current = createShuffledDeck();
    }
    const idx = deckRef.current.pop() ?? 0;
    return MASTHEAD_SPLASHES[idx];
  }, []);

  useEffect(() => {
    if (setupOpen) {
      setActiveSplash(null);
      setSplashFading(false);
      firstShowRef.current = true;
      return;
    }

    let cancelled = false;
    let tOuter = 0;
    let tFade = 0;

    if (!activeSplash) {
      const delayMs = firstShowRef.current ? 450 : 4200 + Math.floor(Math.random() * 3400);
      firstShowRef.current = false;
      tOuter = window.setTimeout(() => {
        if (cancelled) return;
        setSplashFading(false);
        setActiveSplash(pickNextSplash());
        setSplashSeq((s) => s + 1);
      }, delayMs);
    } else {
      const showMs = 6800 + Math.floor(Math.random() * 1800);
      tOuter = window.setTimeout(() => {
        if (cancelled) return;
        setSplashFading(true);
        tFade = window.setTimeout(() => {
          if (cancelled) return;
          setActiveSplash(null);
          setSplashFading(false);
          setSplashSeq((s) => s + 1);
        }, 260);
      }, showMs);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(tOuter);
      window.clearTimeout(tFade);
    };
  }, [setupOpen, splashSeq, activeSplash, pickNextSplash]);

  useEffect(() => {
    if (!setupOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSetupOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setupOpen]);

  return (
    <div
      className="title-screen h-full min-h-full w-full flex flex-col relative overflow-hidden text-[var(--text-primary)]"
      aria-label="Magic and Machines main menu"
    >
      {/* Full dynamic pixel-art scene occupying the canvas & anchored right-majority */}
      <div className="title-scene-backdrop absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        <CampfireTitleScene interactive={!setupOpen} />
        <div
          className={`title-scene-scrim ${setupOpen ? 'is-dimmed' : ''}`}
          aria-hidden="true"
        />
      </div>

      {setupOpen ? (
        <main className="setup-main relative z-10 flex-1 min-h-0 overflow-y-auto w-full max-w-[1060px] mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col justify-start md:justify-center">
          <div className="mb-5 shrink-0">
            <h1 className="pixel-title text-3xl sm:text-4xl text-[var(--gold)]">Game setup</h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              Choose the Machine difficulty and start a run.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-[0.95fr_1.25fr] gap-4">
            <section className="setup-card setup-card-new p-5 flex flex-col">
              <div className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-widest text-[var(--fi-human-gold-bright)]">
                <FactionEmblemIcon faction="humanity" variant="badge_16" size={14} />
                <span>01. New campaign</span>
              </div>
              <h2 className="font-display text-2xl mt-3 text-[var(--fi-human-gold-bright)]">New Game</h2>
              <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed">
                Start at Epoch 01, Year 01. The Machines begin with no memory of your formations.
              </p>
              <div className="border-t border-[var(--fi-human-bronze)] mt-5 pt-4">
                <div className="font-mono text-[9px] uppercase tracking-widest text-[var(--text-muted)] mb-2">
                  Difficulty
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['easy', 'normal', 'hard'] as Difficulty[]).map((option) => (
                    <button
                      key={option}
                      onClick={() => onChangeDifficulty(option)}
                      aria-pressed={difficulty === option}
                      className={`difficulty-choice ${difficulty === option ? 'is-selected' : ''}`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-[var(--text-muted)] mt-2">
                  {difficulty === 'easy'
                    ? 'Forgiving Valor rewards and gentler AI search.'
                    : difficulty === 'hard'
                    ? 'Tighter Valor economy and deeper AI search.'
                    : 'Standard Valor rewards and AI search depth.'}
                </p>
              </div>
              <button onClick={onNewGame} className="btn-primary game-action w-full mt-5">
                Start new campaign <PixelUiIcon name="play" size={12} />
              </button>
            </section>
            <section className="setup-card setup-card-machines p-5 flex flex-col">
              <div className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-widest text-[var(--fi-machine-cyan)]">
                <FactionEmblemIcon faction="machines" variant="badge_16" size={14} />
                <span>02. Save slot</span>
              </div>
              <h2 className="font-display text-xl mt-3 text-[var(--fi-machine-cyan)]">Continue</h2>
              {savedCampaign ? (
                <button
                  onClick={onContinue}
                  className="save-slot-row mt-3 flex items-center justify-between gap-3 p-3 text-left"
                >
                  <span>
                    <strong className="block font-display text-sm">
                      Epoch {String(savedCampaign.epoch).padStart(2, '0')} · Year{' '}
                      {String(savedCampaign.year).padStart(2, '0')}
                    </strong>
                    <span className="block text-[10px] text-[var(--text-secondary)] mt-1">
                      {savedCampaign.playerWins} wins · {savedCampaign.aiWins} losses
                    </span>
                  </span>
                  <PixelUiIcon name="play" size={14} className="text-[var(--gold)]" />
                </button>
              ) : (
                <div className="save-slot-row mt-3 flex-1 min-h-[110px] py-4 px-3 flex items-center justify-center text-center text-xs text-[var(--text-muted)]">
                  No saved campaigns yet.
                  <br />
                  Your campaign will appear here after its first battle.
                </div>
              )}
              <div className="text-[10px] text-[var(--text-muted)] mt-3">
                Local campaign data is saved automatically.
              </div>
            </section>
          </div>
          <button
            className="btn-ghost self-start mt-4 px-2 py-1 text-[10px] font-mono uppercase tracking-widest"
            onClick={() => setSetupOpen(false)}
          >
            Back to menu
          </button>
        </main>
      ) : (
        <main className="title-main relative z-10 flex-1 min-h-0 flex items-center pointer-events-none">
          <section className="title-menu pointer-events-auto flex flex-col justify-center pl-5 pr-6 pt-3 pb-12 sm:pl-10 sm:pr-8 md:pl-14 lg:pl-18 xl:pl-22">
            <div className="title-masthead-wrap relative inline-block w-fit -mt-8 sm:-mt-12">
              <h1 className="select-none m-0">
                <span className="sr-only">MAGIC &amp; MACHINES</span>
                <svg
                  viewBox="0 0 304 110"
                  aria-hidden="true"
                  className="title-masthead-svg block w-[min(84vw,360px)] h-auto overflow-visible"
                >
                  <defs>
                    {/* 16-bit crisp stepped vertical gradient for MAGIC: moonlight cream -> UI gold -> campfire ember */}
                    <linearGradient
                      id="mm-magic-campfire"
                      gradientUnits="userSpaceOnUse"
                      x1="0"
                      y1="20"
                      x2="0"
                      y2="57"
                    >
                      <stop offset="0%" stopColor="#FFF2B2" />
                      <stop offset="32%" stopColor="#FFF2B2" />
                      <stop offset="32%" stopColor="#E2B76B" />
                      <stop offset="67%" stopColor="#E2B76B" />
                      <stop offset="67%" stopColor="#C85A17" />
                      <stop offset="100%" stopColor="#C85A17" />
                    </linearGradient>

                    {/* Neutral warm parchment & stepped bottom shading for & */}
                    <linearGradient
                      id="mm-amp-parchment"
                      gradientUnits="userSpaceOnUse"
                      x1="0"
                      y1="21"
                      x2="0"
                      y2="67"
                    >
                      <stop offset="0%" stopColor="#E6DEC8" />
                      <stop offset="70%" stopColor="#E6DEC8" />
                      <stop offset="70%" stopColor="#B8B09C" />
                      <stop offset="100%" stopColor="#B8B09C" />
                    </linearGradient>

                    {/* 16-bit crisp stepped metallic gradient for MACHINES: silver steel -> mountain slate -> charcoal */}
                    <linearGradient
                      id="mm-machines-steel"
                      gradientUnits="userSpaceOnUse"
                      x1="0"
                      y1="64"
                      x2="0"
                      y2="95"
                    >
                      <stop offset="0%" stopColor="#D0DAE5" />
                      <stop offset="34%" stopColor="#D0DAE5" />
                      <stop offset="34%" stopColor="#7A899E" />
                      <stop offset="70%" stopColor="#7A899E" />
                      <stop offset="70%" stopColor="#3B4452" />
                      <stop offset="100%" stopColor="#3B4452" />
                    </linearGradient>

                    {/* Subtle 1-pixel inner top bevel highlight mask for MACHINES */}
                    <mask id="mm-machines-top-bevel" maskUnits="userSpaceOnUse">
                      <rect x="-20" y="40" width="360" height="80" fill="black" />
                      <text
                        x="4"
                        y="95"
                        fill="white"
                        fontFamily="'Bitrune', 'Mecha', monospace"
                        fontSize="43"
                        letterSpacing="-3"
                      >
                        MACHINES
                      </text>
                      <text
                        x="4"
                        y="96.15"
                        fill="black"
                        fontFamily="'Bitrune', 'Mecha', monospace"
                        fontSize="43"
                        letterSpacing="-3"
                      >
                        MACHINES
                      </text>
                    </mask>

                    <clipPath id="mm-g-descender-zone">
                      <rect x="122" y="50" width="48" height="32" />
                    </clipPath>
                    <mask id="mm-machines-g-cutout" maskUnits="userSpaceOnUse">
                      <rect x="-20" y="-20" width="360" height="160" fill="white" />
                      <g clipPath="url(#mm-g-descender-zone)">
                        <path
                          d="M 124 60 Q 127 74.2 144.5 74.5 Q 161 74.2 165.5 60 L 165.5 50 L 124 50 Z"
                          fill="black"
                        />
                        <text
                          x="4"
                          y="56"
                          fill="black"
                          stroke="black"
                          strokeWidth="7.5"
                          strokeLinejoin="round"
                          fontFamily="'Lindiscule', 'Meadow Uncial', 'Jacquard 24', serif"
                          fontSize="58"
                          letterSpacing="-1"
                        >
                          MAGIC
                        </text>
                      </g>
                    </mask>

                    {/* Strict text-fill-only mask (excludes 1px outlines and 2px shadows) for the diagonal glare */}
                    <mask id="mm-masthead-fill-mask" maskUnits="userSpaceOnUse">
                      <rect x="-20" y="-20" width="360" height="160" fill="black" />
                      <text
                        x="4"
                        y="56"
                        fill="white"
                        fontFamily="'Lindiscule', 'Meadow Uncial', 'Jacquard 24', serif"
                        fontSize="58"
                        letterSpacing="-1"
                      >
                        MAGIC
                      </text>
                      <text
                        x={ampX}
                        y="67"
                        fill="white"
                        fontFamily="'Press Start 2P', monospace"
                        fontSize="48"
                      >
                        &amp;
                      </text>
                      <g mask="url(#mm-machines-g-cutout)">
                        <text
                          x="4"
                          y="95"
                          fill="white"
                          fontFamily="'Bitrune', 'Mecha', monospace"
                          fontSize="43"
                          letterSpacing="-3"
                        >
                          MACHINES
                        </text>
                      </g>
                    </mask>
                  </defs>

                  {/* Line 1: MAGIC in Lindiscule */}
                  <text
                    x="6"
                    y="58"
                    fill="#0A0912"
                    stroke="#0A0912"
                    strokeWidth="2"
                    strokeLinejoin="round"
                    paintOrder="stroke fill"
                    opacity="0.84"
                    fontFamily="'Lindiscule', 'Meadow Uncial', 'Jacquard 24', serif"
                    fontSize="58"
                    letterSpacing="-1"
                  >
                    MAGIC
                  </text>
                  <text
                    ref={magicTextRef}
                    x="4"
                    y="56"
                    fill="url(#mm-magic-campfire)"
                    stroke="#14121D"
                    strokeWidth="2"
                    strokeLinejoin="round"
                    paintOrder="stroke fill"
                    fontFamily="'Lindiscule', 'Meadow Uncial', 'Jacquard 24', serif"
                    fontSize="58"
                    letterSpacing="-1"
                  >
                    MAGIC
                  </text>

                  {/* Enlarged Press Start 2P ampersand equally close to MAGIC and MACHINES */}
                  <text
                    x={ampX + 2}
                    y="69"
                    fill="#0A0912"
                    stroke="#0A0912"
                    strokeWidth="2"
                    strokeLinejoin="round"
                    paintOrder="stroke fill"
                    opacity="0.84"
                    fontFamily="'Press Start 2P', monospace"
                    fontSize="48"
                  >
                    &amp;
                  </text>
                  <text
                    x={ampX}
                    y="67"
                    fill="url(#mm-amp-parchment)"
                    stroke="#14121D"
                    strokeWidth="2"
                    strokeLinejoin="round"
                    paintOrder="stroke fill"
                    fontFamily="'Press Start 2P', monospace"
                    fontSize="48"
                  >
                    &amp;
                  </text>

                  {/* Line 2: MACHINES in Bitrune tucked close under MAGIC with G-arc cutout on H and I */}
                  <g mask="url(#mm-machines-g-cutout)">
                    <text
                      x="6"
                      y="97"
                      fill="#0A0912"
                      stroke="#0A0912"
                      strokeWidth="2"
                      strokeLinejoin="round"
                      paintOrder="stroke fill"
                      opacity="0.84"
                      fontFamily="'Bitrune', 'Mecha', monospace"
                      fontSize="43"
                      letterSpacing="-3"
                    >
                      MACHINES
                    </text>
                    <text
                      x="4"
                      y="95"
                      fill="url(#mm-machines-steel)"
                      stroke="#14121D"
                      strokeWidth="2"
                      strokeLinejoin="round"
                      paintOrder="stroke fill"
                      fontFamily="'Bitrune', 'Mecha', monospace"
                      fontSize="43"
                      letterSpacing="-3"
                    >
                      MACHINES
                    </text>
                    <rect
                      x="0"
                      y="60"
                      width="310"
                      height="42"
                      fill="#EDF3FA"
                      fillOpacity="0.78"
                      mask="url(#mm-machines-top-bevel)"
                    />
                  </g>

                  {/* Pixel-snapped hard-edged diagonal glare sweep masked strictly to letter fills */}
                  <g mask="url(#mm-masthead-fill-mask)" pointerEvents="none">
                    <polygon
                      className="title-masthead-glare-band"
                      points="18,10 42,10 14,105 -10,105"
                      fill="#FFF9DB"
                      fillOpacity="0.35"
                      shapeRendering="crispEdges"
                    />
                  </g>
                </svg>
              </h1>
              {activeSplash && (
                <button
                  key={splashSeq}
                  type="button"
                  onClick={() => {
                    setSplashFading(false);
                    setActiveSplash(pickNextSplash());
                    setSplashSeq((s) => s + 1);
                  }}
                  title="Click for another splash"
                  className={`title-splash ${activeSplash.kind === 'eerie' ? 'is-eerie' : ''} ${splashFading ? 'is-fading' : ''}`}
                >
                  {activeSplash.text}
                </button>
              )}
            </div>

            <nav aria-label="Main menu" className="title-menu-actions flex flex-col gap-2.5 mt-12 sm:mt-14 w-full max-w-[340px]">
              {savedCampaign && (
                <button
                  onClick={onContinue}
                  className="btn-primary game-action title-menu-action justify-between"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <PixelUiIcon name="play" size={12} />
                    Continue campaign
                  </span>
                  <span className="font-mono text-[9px] opacity-80">
                    E{savedCampaign.epoch}·Y{savedCampaign.year}
                  </span>
                </button>
              )}
              <button
                onClick={() => setSetupOpen(true)}
                className={`${savedCampaign ? 'btn-secondary' : 'btn-primary'} game-action title-menu-action justify-start gap-2.5`}
              >
                <PixelUiIcon name="play" size={12} />
                Play
              </button>
              <button onClick={onOpenHelp} className="btn-secondary game-action title-menu-action justify-start gap-2.5">
                <PixelUiIcon name="book" size={12} /> Codex
              </button>
              <button onClick={onOpenSettings} className="btn-secondary game-action title-menu-action justify-start gap-2.5">
                <PixelUiIcon name="settings" size={12} /> Settings
              </button>
            </nav>
          </section>
        </main>
      )}
    </div>
  );
};
