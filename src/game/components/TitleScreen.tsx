import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CampaignState, Difficulty, PlayerFaction, SaveSlotId, SaveSlotSummary } from '../engine/types';
import { CampfireTitleScene } from './CampfireTitleScene';
import { CampaignSetupView } from './CampaignSetupView';
import { MainMenuMasthead } from './MainMenuMasthead';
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
  saveSlots: Record<SaveSlotId, SaveSlotSummary>;
  colorBlindMode: boolean;
  difficulty: Difficulty;
  onSelectSlotFaction: (slotId: SaveSlotId, faction: PlayerFaction, startFresh?: boolean) => void;
  onClearSlot: (slotId: SaveSlotId) => void;
  onContinue: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onWatchPrologue?: () => void;
  onOpenResearch?: () => void;
  onChangeDifficulty: (difficulty: Difficulty) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  savedCampaign,
  saveSlots,
  difficulty,
  onSelectSlotFaction,
  onClearSlot,
  onContinue,
  onOpenSettings,
  onOpenHelp,
  onWatchPrologue,
  onOpenResearch,
  onChangeDifficulty,
}) => {
  const [setupStep, setSetupStep] = useState<'menu' | 'slots' | 'faction'>('menu');
  const [selectedSlotId, setSelectedSlotId] = useState<SaveSlotId | null>(null);
  const [hoveredFaction, setHoveredFaction] = useState<PlayerFaction | null>(null);
  const setupOpen = setupStep !== 'menu';
  const deckRef = useRef<number[]>(createShuffledDeck());
  const firstShowRef = useRef(true);
  const [activeSplash, setActiveSplash] = useState<MastheadSplash | null>(null);
  const [splashSeq, setSplashSeq] = useState(0);
  const [splashFading, setSplashFading] = useState(false);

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
      if (e.key === 'Escape') {
        setHoveredFaction(null);
        setSetupStep((prev) => (prev === 'faction' ? 'slots' : 'menu'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setupOpen]);

  const activeSlot = selectedSlotId ? saveSlots[selectedSlotId] : saveSlots[1];
  const factionVibeClass =
    setupStep === 'faction' && hoveredFaction === 'magic'
      ? 'vibe-magic'
      : setupStep === 'faction' && hoveredFaction === 'machine'
      ? activeSlot.machineUnlocked
        ? 'vibe-machine'
        : 'vibe-machine-locked'
      : '';

  return (
    <div
      className={`title-screen h-full min-h-full w-full flex flex-col relative overflow-hidden text-[var(--text-primary)] ${factionVibeClass}`.trim()}
      aria-label="Magic and Machines main menu"
    >
      {/* Full dynamic pixel-art scene occupying the canvas & anchored right-majority */}
      <div className="title-scene-backdrop absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        <CampfireTitleScene interactive={!setupOpen} />
        <div
          className={`title-scene-scrim ${setupOpen ? 'is-dimmed' : ''}`}
          aria-hidden="true"
        />
        <div className="faction-vibe-layer is-magic-vibe" aria-hidden="true" />
        <div className="faction-vibe-layer is-machine-vibe" aria-hidden="true" />
        <div className="faction-vibe-layer is-machine-locked-vibe" aria-hidden="true" />
      </div>

      {setupStep !== 'menu' ? (
        <CampaignSetupView
          step={setupStep}
          saveSlots={saveSlots}
          selectedSlotId={selectedSlotId}
          difficulty={difficulty}
          hoveredFaction={hoveredFaction}
          onSelectSlot={(slotId) => {
            setSelectedSlotId(slotId);
            setHoveredFaction(null);
            setSetupStep('faction');
          }}
          onSelectSlotFaction={onSelectSlotFaction}
          onClearSlot={onClearSlot}
          onChangeDifficulty={onChangeDifficulty}
          onHoverFactionChange={setHoveredFaction}
          onBackToSlots={() => {
            setHoveredFaction(null);
            setSetupStep('slots');
          }}
          onBackToMenu={() => {
            setHoveredFaction(null);
            setSetupStep('menu');
          }}
        />
      ) : (
        <main className="title-main relative z-10 flex-1 min-h-0 flex items-center pointer-events-none">
          <section className="title-menu pointer-events-auto flex flex-col justify-center pl-5 pr-6 pt-3 pb-12 sm:pl-10 sm:pr-8 md:pl-14 lg:pl-18 xl:pl-22">
            <div className="title-masthead-wrap relative inline-block w-fit -mt-8 sm:-mt-12">
              <h1 className="select-none m-0">
                <span className="sr-only">MAGIC &amp; MACHINES</span>
                <MainMenuMasthead
                  className="block w-[min(84vw,360px)] h-auto overflow-visible"
                  measureActive={!setupOpen}
                />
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
                    {savedCampaign.playerFaction === 'machine' ? 'MCH ' : ''}
                    E{savedCampaign.epoch}·Y{savedCampaign.year}
                  </span>
                </button>
              )}
              <button
                onClick={() => {
                  setHoveredFaction(null);
                  setSetupStep('slots');
                }}
                className={`${savedCampaign ? 'btn-secondary' : 'btn-primary'} game-action title-menu-action justify-start gap-2.5`}
              >
                <PixelUiIcon name="play" size={12} />
                Play
              </button>
              <button onClick={onOpenHelp} className="btn-secondary game-action title-menu-action justify-start gap-2.5">
                <PixelUiIcon name="book" size={12} /> Codex
              </button>
              {onWatchPrologue && (
                <button onClick={onWatchPrologue} className="btn-secondary game-action title-menu-action justify-start gap-2.5">
                  <PixelUiIcon name="history" size={12} /> Watch Prologue
                </button>
              )}
              <button onClick={onOpenSettings} className="btn-secondary game-action title-menu-action justify-start gap-2.5">
                <PixelUiIcon name="settings" size={12} /> Settings
              </button>
              {onOpenResearch && (
                <button onClick={onOpenResearch} className="btn-secondary game-action title-menu-action justify-start gap-2.5">
                  <PixelUiIcon name="chart" size={12} /> Research Lab
                </button>
              )}
            </nav>
          </section>
        </main>
      )}
    </div>
  );
};
