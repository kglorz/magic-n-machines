import React, { useState } from 'react';
import { BookOpen, Play, RotateCcw, Settings } from 'lucide-react';
import { UNIT_CLASS_IDS, CLASS_DEFS } from '../engine/classes';
import { CampaignState, Difficulty } from '../engine/types';
import { UnitShapeIcon } from './UnitShapeIcon';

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
  colorBlindMode,
  difficulty,
  onNewGame,
  onContinue,
  onOpenSettings,
  onOpenHelp,
  onChangeDifficulty,
}) => {
  const [setupOpen, setSetupOpen] = useState(false);

  return (
  <div className="title-screen min-h-screen flex flex-col relative overflow-hidden text-[var(--text-primary)]">
    <header className="title-topbar relative z-10 flex items-center justify-between px-6 py-3">
      <div className="flex items-center gap-3">
        <span className="title-mark">M&amp;M</span>
        <div>
          <div className="font-display text-sm tracking-widest text-[var(--gold)]">MAGIC&amp;MACHINES</div>
          <div className="text-[9px] font-mono tracking-[0.22em] text-[var(--text-muted)]">TACTICAL AUTO-BATTLER</div>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button onClick={onOpenHelp} className="btn-ghost px-3 py-1.5 text-xs"><BookOpen className="w-3.5 h-3.5" /> Codex</button>
        <button onClick={onOpenSettings} className="btn-ghost px-3 py-1.5 text-xs"><Settings className="w-3.5 h-3.5" /> Settings</button>
      </div>
    </header>

    {setupOpen ? (
      <main className="setup-main relative z-10 flex-1 w-full max-w-[1180px] mx-auto px-5 py-7 flex flex-col justify-center">
        <div className="mb-5">
          <div className="font-mono text-[9px] uppercase tracking-widest text-[var(--player-bright)]">Campaign terminal</div>
          <h1 className="pixel-title text-2xl mt-2">Game setup</h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">Choose the Machine difficulty and start a run.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-[0.9fr_1.3fr] gap-3">
          <section className="setup-card setup-card-new p-5 flex flex-col">
            <div className="font-mono text-[9px] uppercase tracking-widest text-[var(--gold)]">01. New campaign</div>
            <h2 className="font-display text-2xl mt-3">New Game</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-2 leading-relaxed">Start at Epoch 01, Year 01. The Machines begin with no memory of your formations.</p>
            <div className="border-t border-[var(--border-subtle)] mt-5 pt-4">
              <div className="font-mono text-[9px] uppercase tracking-widest text-[var(--text-muted)] mb-2">Difficulty</div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['easy', 'normal', 'hard'] as Difficulty[]).map((option) => (
                  <button key={option} onClick={() => onChangeDifficulty(option)} aria-pressed={difficulty === option} className={`difficulty-choice ${difficulty === option ? 'is-selected' : ''}`}>{option}</button>
                ))}
              </div>
              <p className="text-[10px] text-[var(--text-muted)] mt-2">{difficulty === 'easy' ? 'Forgiving Valor rewards and gentler AI search.' : difficulty === 'hard' ? 'Tighter Valor economy and deeper AI search.' : 'Standard Valor rewards and AI search depth.'}</p>
            </div>
            <button onClick={onNewGame} className="btn-primary w-full mt-auto py-2.5 text-xs">Start new campaign <Play className="w-3.5 h-3.5" /></button>
          </section>
          <section className="setup-card p-5 flex flex-col">
            <div className="font-mono text-[9px] uppercase tracking-widest text-[var(--player-bright)]">02. Save slot</div>
            <h2 className="font-display text-xl mt-3">Continue</h2>
            {savedCampaign ? (
              <button onClick={onContinue} className="save-slot-row mt-3 flex items-center justify-between gap-3 p-3 text-left">
                <span><span className="block font-mono text-[9px] uppercase tracking-wider text-[var(--gold)]">Slot 01</span><strong className="block font-display text-sm mt-1">Epoch {String(savedCampaign.epoch).padStart(2, '0')} · Year {String(savedCampaign.year).padStart(2, '0')}</strong><span className="block text-[10px] text-[var(--text-secondary)] mt-1">{savedCampaign.playerWins} wins · {savedCampaign.aiWins} losses</span></span>
                <Play className="w-4 h-4 text-[var(--gold)]" />
              </button>
            ) : (
              <div className="save-slot-row mt-3 flex-1 min-h-[150px] flex items-center justify-center text-center text-xs text-[var(--text-muted)]">No saved campaigns yet.<br />Your campaign will appear here after its first battle.</div>
            )}
            <div className="text-[10px] text-[var(--text-muted)] mt-3">Local campaign data is saved automatically.</div>
          </section>
        </div>
        <button className="btn-ghost self-start mt-4 px-0 text-[10px] font-mono uppercase tracking-widest" onClick={() => setSetupOpen(false)}>Esc&nbsp;&nbsp; Main menu</button>
      </main>
    ) : (
    <main className="title-main relative z-10 flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(320px,0.82fr)_minmax(0,1.5fr)]">
      <section className="title-menu flex flex-col justify-center px-7 py-8 sm:px-12 lg:px-16">
        <div className="text-[10px] font-mono uppercase tracking-[0.24em] text-[var(--gold)] mb-3">Campaign terminal</div>
        <h1 className="pixel-title text-4xl sm:text-5xl 2xl:text-6xl leading-[1.35] text-[var(--gold)]">
          MAGIC&amp;<br /><span className="text-[var(--player-bright)]">MACHINES</span>
        </h1>
        <p className="font-mono text-xs sm:text-sm italic tracking-wide text-[var(--ai-bright)] mt-3 mb-7">H.I.M. is watching.</p>

        <nav aria-label="Main menu" className="title-menu-actions flex flex-col gap-2 max-w-[290px]">
          {savedCampaign && (
            <button onClick={onContinue} className="btn-primary justify-start px-5 py-3 text-sm">
              <Play className="w-4 h-4" /> Continue campaign
            </button>
          )}
          <button onClick={() => setSetupOpen(true)} className={`${savedCampaign ? 'btn-secondary' : 'btn-primary'} justify-start px-5 py-3 text-sm`}>
            {savedCampaign ? <RotateCcw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            Play
          </button>
          <button onClick={onOpenHelp} className="btn-secondary justify-start px-5 py-3 text-sm"><BookOpen className="w-4 h-4" /> How to play</button>
          <button onClick={onOpenSettings} className="btn-secondary justify-start px-5 py-3 text-sm"><Settings className="w-4 h-4" /> Settings</button>
        </nav>

        <div className="title-save-slot mt-7 max-w-[340px]">
          <div className="flex items-center justify-between text-[9px] font-mono uppercase tracking-widest text-[var(--text-muted)]">
            <span>Slot 01</span><span>{savedCampaign ? 'Campaign saved' : 'No campaign saved'}</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-3">
            <div>
              <div className="font-display text-sm text-[var(--text-primary)]">{savedCampaign ? `Epoch ${savedCampaign.epoch} · Year ${savedCampaign.year}` : 'New Game'}</div>
              <div className="text-[10px] text-[var(--text-muted)] mt-1">{savedCampaign ? 'Resume your campaign' : 'Start at Epoch 01, Year 01'}</div>
            </div>
            {savedCampaign && <div className="font-mono text-xs text-[var(--player-bright)]">{savedCampaign.playerWins}W · {savedCampaign.aiWins}L</div>}
          </div>
        </div>
      </section>

      <section className="title-scene relative min-h-[420px] lg:min-h-0 overflow-hidden" aria-label="A moonlit battlefield">
        <div className="scene-stars" aria-hidden="true" />
        <div className="scene-moon" aria-hidden="true" />
        <svg className="scene-mountains" viewBox="0 0 1000 520" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 350 175 200 290 285 488 74 700 300 820 210 1000 340V520H0Z" fill="#211832" />
          <path d="m393 190 95-116 94 121-55-30-38 22-37-23-30 26Z" fill="#d3c68e" opacity=".85" />
          <path d="M0 385 210 270 330 350 550 210 738 350 875 268 1000 372V520H0Z" fill="#171425" />
        </svg>
        <div className="scene-forest" aria-hidden="true" />
        <div className="scene-ground" aria-hidden="true" />
        <div className="scene-campfire" aria-hidden="true"><span /></div>
        <div className="scene-party">
          {UNIT_CLASS_IDS.map((cls, index) => (
            <div className={`scene-unit scene-unit-${index + 1}`} key={cls} title={CLASS_DEFS[cls].playerName}>
              <div className="scene-unit-platform" />
              <UnitShapeIcon classId={cls} team="player" size={52} colorBlindMode={colorBlindMode} />
              <span>{CLASS_DEFS[cls].playerName}</span>
            </div>
          ))}
        </div>
        <div className="scene-caption font-mono uppercase tracking-[0.18em]">The Ashen Clearing <span>·</span> Field 01</div>
      </section>
    </main>
    )}

    <footer className="title-footer relative z-10 flex items-center justify-between px-6 py-2 text-[9px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
      <span>v0.4.0 · Development build</span>
      <span>First to three wins claims the Epoch</span>
    </footer>
  </div>
  );
};
