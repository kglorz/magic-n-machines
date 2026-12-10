import React, { useState } from 'react';
import { getClassNameForSide } from '../engine/factions';
import { MACHINE_UNLOCK_REQUIRED_EPOCH, SAVE_SLOT_IDS } from '../engine/persistence';
import type { CampaignState, Difficulty, PlayerFaction, SaveSlotId, SaveSlotSummary, UnitClassId } from '../engine/types';
import { ChipsIcon, FactionEmblemIcon, ValorIcon } from './ApprovedAssetIcons';
import { PixelUiIcon } from './PixelUiIcons';
import { UnitPortrait } from './UnitPortrait';

const SLOT_ROMAN: Record<SaveSlotId, string> = {
  1: 'I',
  2: 'II',
  3: 'III',
};

const FACTION_ROSTER: readonly UnitClassId[] = ['knight', 'barbarian', 'assassin', 'archer', 'mage'];

function PixelLockIcon({ size = 16, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      shapeRendering="crispEdges"
      className={`inline-block shrink-0 ${className}`.trim()}
    >
      <path d="M5 7V5a3 3 0 0 1 6 0v2" stroke="currentColor" strokeWidth="2" />
      <rect x="3" y="7" width="10" height="7" fill="currentColor" opacity="0.22" stroke="currentColor" strokeWidth="1.5" />
      <rect x="7" y="9" width="2" height="3" fill="currentColor" />
    </svg>
  );
}

const CHAIN_PAIR_OFFSETS = Array.from({ length: 19 }, (_, idx) => -288 + idx * 32);

function LockedChainsPadlockOverlay() {
  return (
    <div className="faction-chains-overlay" aria-hidden="true">
      <svg
        className="faction-chains-svg"
        viewBox="0 0 400 400"
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="crispEdges"
      >
        <defs>
          <g id="mm-forged-chain-pair">
            {/* Outer dark outline frame (hollow center) */}
            <rect x="-12" y="-8" width="24" height="2" fill="#090B0F" />
            <rect x="-12" y="6" width="24" height="2" fill="#090B0F" />
            <rect x="-12" y="-6" width="2" height="12" fill="#090B0F" />
            <rect x="10" y="-6" width="2" height="12" fill="#090B0F" />

            {/* Forged steel sides */}
            <rect x="-10" y="-6" width="20" height="4" fill="#5A677A" />
            <rect x="-10" y="-6" width="20" height="2" fill="#8A9AB0" />
            <rect x="-10" y="2" width="20" height="4" fill="#465161" />
            <rect x="-10" y="4" width="20" height="2" fill="#232933" />
            <rect x="-10" y="-2" width="5" height="4" fill="#5A677A" />
            <rect x="5" y="-2" width="5" height="4" fill="#465161" />

            {/* Inner hole outline rim */}
            <rect x="-5" y="-2" width="10" height="1" fill="#090B0F" />
            <rect x="-5" y="1" width="10" height="1" fill="#090B0F" />
            <rect x="-5" y="-1" width="1" height="2" fill="#090B0F" />
            <rect x="4" y="-1" width="1" height="2" fill="#090B0F" />

            {/* Interlocking perpendicular pin link */}
            <rect x="7" y="-5" width="18" height="10" fill="#090B0F" />
            <rect x="9" y="-3" width="14" height="6" fill="#465161" />
            <rect x="9" y="-3" width="14" height="2" fill="#7C8C9F" />
            <rect x="9" y="1" width="14" height="2" fill="#1E242D" />
          </g>
        </defs>

        <g transform="translate(200 200) rotate(45)">
          {CHAIN_PAIR_OFFSETS.map((offset) => (
            <use key={`a-${offset}`} href="#mm-forged-chain-pair" x={offset} y={0} />
          ))}
        </g>

        <g transform="translate(200 200) rotate(-45)">
          {CHAIN_PAIR_OFFSETS.map((offset) => (
            <use key={`b-${offset}`} href="#mm-forged-chain-pair" x={offset} y={0} />
          ))}
        </g>

        {/* Central iron collar binding the crossed chains behind the padlock */}
        <rect x="176" y="176" width="48" height="48" fill="#090B0F" />
        <rect x="180" y="180" width="40" height="40" fill="#2D3542" />
        <rect x="180" y="180" width="40" height="4" fill="#68768C" />
        <rect x="180" y="216" width="40" height="4" fill="#171B22" />
      </svg>

      <div className="faction-central-padlock">
        <svg
          width={88}
          height={100}
          viewBox="0 0 22 25"
          fill="none"
          shapeRendering="crispEdges"
          className="block select-none"
        >
          {/* Shackle dark outline */}
          <rect x="7" y="0" width="8" height="2" fill="#090B0F" />
          <rect x="5" y="1" width="12" height="3" fill="#090B0F" />
          <rect x="4" y="3" width="5" height="8" fill="#090B0F" />
          <rect x="13" y="3" width="5" height="8" fill="#090B0F" />

          {/* Shackle forged steel */}
          <rect x="7" y="1" width="8" height="2" fill="#7D8DA3" />
          <rect x="6" y="2" width="10" height="2" fill="#5D6B7E" />
          <rect x="7" y="1" width="5" height="1" fill="#A6B6CC" />
          <rect x="5" y="3" width="3" height="7" fill="#6A788C" />
          <rect x="5" y="3" width="1" height="7" fill="#99A9BF" />
          <rect x="14" y="3" width="3" height="7" fill="#465161" />
          <rect x="16" y="4" width="1" height="6" fill="#282F3A" />

          {/* Shackle inner cutout */}
          <rect x="9" y="4" width="4" height="6" fill="#090B0F" opacity="0.7" />

          {/* Padlock body outer outline */}
          <rect x="2" y="10" width="18" height="15" fill="#090B0F" />
          <rect x="1" y="11" width="20" height="13" fill="#090B0F" />

          {/* Padlock body bevel & iron plates */}
          <rect x="2" y="11" width="18" height="13" fill="#323A46" />
          <rect x="2" y="11" width="18" height="1" fill="#8C9CB2" />
          <rect x="2" y="11" width="1" height="12" fill="#76869C" />
          <rect x="19" y="12" width="1" height="12" fill="#1A1F27" />
          <rect x="2" y="23" width="18" height="1" fill="#181C24" />

          {/* Inner recessed plate & iron band */}
          <rect x="3" y="13" width="16" height="9" fill="#252C36" />
          <rect x="3" y="13" width="16" height="1" fill="#485364" />
          <rect x="3" y="21" width="16" height="1" fill="#191E26" />

          {/* Corner rivets */}
          <rect x="3" y="12" width="1" height="1" fill="#A6B6CC" />
          <rect x="18" y="12" width="1" height="1" fill="#7D8DA3" />
          <rect x="3" y="22" width="1" height="1" fill="#68768C" />
          <rect x="18" y="22" width="1" height="1" fill="#434E5E" />

          {/* Keyhole plate */}
          <rect x="8" y="14" width="6" height="7" fill="#141820" />
          <rect x="9" y="15" width="4" height="3" fill="#DA454B" />
          <rect x="10" y="16" width="2" height="2" fill="#FF8C90" />
          <rect x="10" y="18" width="2" height="3" fill="#B52E34" />
        </svg>
      </div>
    </div>
  );
}

function formatRunSummary(run: CampaignState): string {
  return `Epoch ${String(run.epoch).padStart(2, '0')} · Year ${String(run.year).padStart(2, '0')}/05`;
}

function formatLastPlayed(ts: number | null): string | null {
  if (!ts) return null;
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return null;
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (isSameDay) {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

interface CampaignSetupViewProps {
  step: 'slots' | 'faction';
  saveSlots: Record<SaveSlotId, SaveSlotSummary>;
  selectedSlotId: SaveSlotId | null;
  difficulty: Difficulty;
  hoveredFaction: PlayerFaction | null;
  onSelectSlot: (slotId: SaveSlotId) => void;
  onSelectSlotFaction: (slotId: SaveSlotId, faction: PlayerFaction, startFresh?: boolean) => void;
  onClearSlot: (slotId: SaveSlotId) => void;
  onChangeDifficulty: (difficulty: Difficulty) => void;
  onHoverFactionChange: (faction: PlayerFaction | null) => void;
  onBackToSlots: () => void;
  onBackToMenu: () => void;
}

export const CampaignSetupView: React.FC<CampaignSetupViewProps> = ({
  step,
  saveSlots,
  selectedSlotId,
  difficulty,
  hoveredFaction,
  onSelectSlot,
  onSelectSlotFaction,
  onClearSlot,
  onChangeDifficulty,
  onHoverFactionChange,
  onBackToSlots,
  onBackToMenu,
}) => {
  const [confirmClearSlotId, setConfirmClearSlotId] = useState<SaveSlotId | null>(null);
  const [confirmFreshFaction, setConfirmFreshFaction] = useState<PlayerFaction | null>(null);

  if (step === 'slots') {
    return (
      <main className="setup-main relative z-10 flex-1 min-h-0 overflow-y-auto w-full max-w-[1080px] mx-auto px-4 sm:px-6 py-5 sm:py-7 flex flex-col justify-start md:justify-center">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 mb-5 shrink-0">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-widest text-[var(--gold)]">
              Campaign Records
            </div>
            <h1 className="pixel-title text-2xl sm:text-3xl text-[var(--gold)] mt-1">
              Select Save Slot
            </h1>
            <p className="text-xs text-[var(--text-secondary)] mt-1.5 max-w-[540px]">
              Choose one of three independent campaign slots, then choose Magic or Machine.
            </p>
          </div>

          <div className="setup-difficulty-bar px-3.5 py-2.5 shrink-0">
            <div className="flex items-center justify-between gap-4 mb-1.5">
              <span className="font-mono text-[9px] uppercase tracking-widest text-[var(--text-muted)]">
                Difficulty
              </span>
              <span className="text-[10px] text-[var(--text-secondary)]">
                {difficulty === 'easy'
                  ? 'Forgiving economy & gentler AI'
                  : difficulty === 'hard'
                  ? 'Tighter economy & deeper AI'
                  : 'Standard economy & AI search'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5 min-w-[230px]">
              {(['easy', 'normal', 'hard'] as Difficulty[]).map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => onChangeDifficulty(option)}
                  aria-pressed={difficulty === option}
                  className={`difficulty-choice ${difficulty === option ? 'is-selected' : ''}`}
                >
                  {option}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="save-slots-grid grid grid-cols-1 md:grid-cols-3 gap-4">
          {SAVE_SLOT_IDS.map((slotId) => {
            const slot = saveSlots[slotId];
            const hasAnyProgress = Boolean(
              slot.magic || slot.machine || slot.highestEpochCleared > 0 || slot.machineUnlocked
            );
            const lastPlayed = formatLastPlayed(slot.lastPlayedAt);
            const isConfirmingClear = confirmClearSlotId === slotId;

            return (
              <article
                key={slotId}
                className={`save-slot-card p-4 sm:p-5 flex flex-col justify-between ${
                  hasAnyProgress ? 'has-progress' : 'is-empty'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--border-subtle)]">
                    <div>
                      <div className="font-mono text-[9px] uppercase tracking-widest text-[var(--gold)]">
                        Slot {SLOT_ROMAN[slotId]}
                      </div>
                      <h2 className="font-display text-lg text-[var(--text-primary)] mt-1">
                        {hasAnyProgress ? 'Saved Chronicle' : 'Empty Slot'}
                      </h2>
                    </div>
                    <div className="text-right font-mono text-[9px] text-[var(--text-muted)]">
                      <div>
                        Epoch {Math.min(slot.highestEpochCleared, MACHINE_UNLOCK_REQUIRED_EPOCH)}/
                        {MACHINE_UNLOCK_REQUIRED_EPOCH}
                      </div>
                      {lastPlayed && <div className="mt-1">{lastPlayed}</div>}
                    </div>
                  </div>

                  <div className="mt-3.5 space-y-2.5">
                    <div className="save-slot-faction-entry is-magic p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-wider text-[var(--fi-human-gold-bright)]">
                          <FactionEmblemIcon faction="humanity" variant="badge_16" size={14} />
                          Magic
                        </span>
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          {slot.magic
                            ? `${slot.magic.playerWins}W–${slot.magic.aiWins}L`
                            : 'Fresh'}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] mt-1">
                        {slot.magic ? formatRunSummary(slot.magic) : 'Epoch 01 · Not started'}
                      </div>
                    </div>

                    <div
                      className={`save-slot-faction-entry is-machine p-2.5 ${
                        slot.machineUnlocked ? '' : 'is-locked'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 font-display text-[10px] uppercase tracking-wider ${
                            slot.machineUnlocked
                              ? 'text-[var(--fi-machine-cyan)]'
                              : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {slot.machineUnlocked ? (
                            <FactionEmblemIcon faction="machines" variant="badge_16" size={14} />
                          ) : (
                            <PixelLockIcon size={13} />
                          )}
                          Machine
                        </span>
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">
                          {!slot.machineUnlocked
                            ? `Locked`
                            : slot.machine
                            ? `${slot.machine.playerWins}W–${slot.machine.aiWins}L`
                            : 'Unlocked'}
                        </span>
                      </div>
                      <div className="text-xs text-[var(--text-secondary)] mt-1">
                        {!slot.machineUnlocked
                          ? `Clear Epoch ${MACHINE_UNLOCK_REQUIRED_EPOCH} to unlock (${slot.highestEpochCleared}/${MACHINE_UNLOCK_REQUIRED_EPOCH})`
                          : slot.machine
                          ? formatRunSummary(slot.machine)
                          : 'Epoch 01 · Ready to deploy'}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmClearSlotId(null);
                      setConfirmFreshFaction(null);
                      onSelectSlot(slotId);
                    }}
                    className={`${hasAnyProgress ? 'btn-primary' : 'btn-secondary'} game-action w-full justify-between`}
                  >
                    <span>{hasAnyProgress ? `Open Slot ${SLOT_ROMAN[slotId]}` : `Use Slot ${SLOT_ROMAN[slotId]}`}</span>
                    <PixelUiIcon name="play" size={12} />
                  </button>

                  {hasAnyProgress && (
                    <div className="flex items-center justify-end gap-2 min-h-[26px]">
                      {isConfirmingClear ? (
                        <>
                          <span className="text-[10px] text-[var(--fi-danger)] mr-auto">
                            Erase Slot {SLOT_ROMAN[slotId]}?
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onClearSlot(slotId);
                              setConfirmClearSlotId(null);
                            }}
                            className="slot-clear-confirm px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClearSlotId(null)}
                            className="btn-ghost px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmClearSlotId(slotId)}
                          className="btn-ghost px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--fi-danger)]"
                        >
                          Clear Slot
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>

        <div className="mt-5 flex items-center justify-between gap-3">
          <button
            type="button"
            className="btn-ghost px-2 py-1 text-[10px] font-mono uppercase tracking-widest"
            onClick={onBackToMenu}
          >
            Back to Menu
          </button>
          <span className="text-[11px] text-[var(--text-muted)]">
            Progress saves automatically per slot.
          </span>
        </div>
      </main>
    );
  }

  const slot = saveSlots[selectedSlotId ?? 1];
  const magicSave = slot.magic;
  const machineSave = slot.machine;
  const machineUnlocked = slot.machineUnlocked;
  const epochProgress = Math.min(slot.highestEpochCleared, MACHINE_UNLOCK_REQUIRED_EPOCH);

  return (
    <main className="setup-main relative z-10 flex-1 min-h-0 overflow-y-auto w-full max-w-[1100px] mx-auto px-4 sm:px-6 py-4 sm:py-6 flex flex-col justify-start md:justify-center">
      <div className="text-center mb-16 sm:mb-[76px] shrink-0">
        <h1
          className={`pixel-title text-2xl sm:text-4xl transition-colors duration-300 ${
            hoveredFaction === 'machine' && machineUnlocked
              ? 'text-[var(--fi-machine-cyan)]'
              : hoveredFaction === 'machine'
              ? 'text-[var(--text-secondary)]'
              : 'text-[var(--fi-human-gold-bright)]'
          }`}
        >
          Pledge Your Allegiance
        </h1>
      </div>

      <div className="faction-choice-grid grid grid-cols-1 md:grid-cols-2 gap-20 md:gap-6 items-stretch">
        {/* MAGIC / HUMANITY PANEL */}
        <section
          className={`faction-panel is-magic px-5 pb-5 sm:px-6 sm:pb-6 pt-[70px] sm:pt-[74px] flex flex-col justify-between ${
            hoveredFaction === 'magic' ? 'is-focused' : hoveredFaction === 'machine' ? 'is-receded' : ''
          }`}
          onMouseEnter={() => onHoverFactionChange('magic')}
          onMouseLeave={() => onHoverFactionChange(null)}
          onFocusCapture={() => onHoverFactionChange('magic')}
          onBlurCapture={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              onHoverFactionChange(null);
            }
          }}
        >
          <div className="faction-crest-crown is-magic" aria-hidden="true">
            <FactionEmblemIcon faction="humanity" variant="badge_64" size={128} />
          </div>

          <div>
            <div className="text-center">
              <div className="font-mono text-[9px] uppercase tracking-widest text-[var(--fi-human-gold-bright)]">
                Humanity Vanguard
              </div>
              <h2 className="font-display text-2xl sm:text-3xl text-[var(--fi-human-gold-bright)] mt-0.5">
                Magic
              </h2>
              <div className="inline-flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)] mt-1">
                <span className="inline-flex items-center gap-1">
                  <ValorIcon size={13} /> Valor
                </span>
                <span aria-hidden="true">·</span>
                <span>Mana · Western Citadel</span>
              </div>
            </div>

            <p className="text-sm text-[var(--text-secondary)] mt-4 leading-relaxed">
              Rally the defenders of the Central Plains with steel, frost, and arcane fire before H.I.M. adapts to your formation.
            </p>

            <div className="faction-roster-strip is-magic mt-4 p-2.5">
              <div className="grid grid-cols-5 gap-1.5">
                {FACTION_ROSTER.map((cls) => (
                  <div key={cls} className="faction-roster-cell flex flex-col items-center text-center py-1.5 px-1">
                    <UnitPortrait classId={cls} team="player" playerFaction="magic" size={42} />
                    <span className="text-[10px] font-semibold text-[var(--text-primary)] mt-1 leading-tight truncate w-full">
                      {getClassNameForSide(cls, 'player', 'magic')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[var(--fi-human-bronze)] flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-muted)]">Slot {SLOT_ROMAN[slot.slotId]} Status</span>
              <span className="font-semibold text-[var(--fi-human-gold-bright)]">
                {magicSave
                  ? `${formatRunSummary(magicSave)} · ${magicSave.playerWins}W–${magicSave.aiWins}L`
                  : 'New Campaign · Epoch 01'}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onSelectSlotFaction(slot.slotId, 'magic', false)}
              className="btn-primary game-action w-full justify-between py-2.5"
            >
              <span>{magicSave ? 'Continue as Magic' : 'Command Magic'}</span>
              <PixelUiIcon name="play" size={13} />
            </button>

            {magicSave && (
              <div className="flex items-center justify-between gap-2 min-h-[26px]">
                {confirmFreshFaction === 'magic' ? (
                  <>
                    <span className="text-[11px] text-[var(--fi-warning)]">
                      Reset Magic progress in Slot {SLOT_ROMAN[slot.slotId]}?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmFreshFaction(null);
                          onSelectSlotFaction(slot.slotId, 'magic', true);
                        }}
                        className="slot-clear-confirm px-2 py-0.5 text-[10px] font-mono uppercase"
                      >
                        Start Fresh
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmFreshFaction(null)}
                        className="btn-ghost px-2 py-0.5 text-[10px] font-mono uppercase"
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmFreshFaction('magic')}
                    className="btn-ghost ml-auto px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--fi-human-gold-bright)]"
                  >
                    New Magic Run
                  </button>
                )}
              </div>
            )}
          </div>
        </section>

        {/* MACHINE / H.I.M. PANEL */}
        <section
          className={`faction-panel is-machine px-5 pb-5 sm:px-6 sm:pb-6 pt-[70px] sm:pt-[74px] flex flex-col justify-between ${
            !machineUnlocked ? 'is-locked' : ''
          } ${
            hoveredFaction === 'machine' ? 'is-focused' : hoveredFaction === 'magic' ? 'is-receded' : ''
          }`}
          onMouseEnter={() => onHoverFactionChange('machine')}
          onMouseLeave={() => onHoverFactionChange(null)}
          onFocusCapture={() => onHoverFactionChange('machine')}
          onBlurCapture={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              onHoverFactionChange(null);
            }
          }}
        >
          <div className={`faction-crest-crown is-machine ${!machineUnlocked ? 'is-locked' : ''}`} aria-hidden="true">
            <FactionEmblemIcon faction="machines" variant="badge_64" size={128} />
          </div>

          {!machineUnlocked && <LockedChainsPadlockOverlay />}

          <div>
            <div className="text-center">
              <div
                className={`font-mono text-[9px] uppercase tracking-widest ${
                  machineUnlocked ? 'text-[var(--fi-machine-cyan)]' : 'text-[var(--text-muted)]'
                }`}
              >
                H.I.M. Directive
              </div>
              <h2
                className={`font-display text-2xl sm:text-3xl mt-0.5 ${
                  machineUnlocked ? 'text-[var(--fi-machine-cyan)]' : 'text-[var(--text-secondary)]'
                }`}
              >
                Machine
              </h2>
              <div className="inline-flex items-center justify-center gap-2 text-xs text-[var(--text-secondary)] mt-1">
                <span className="inline-flex items-center gap-1">
                  <ChipsIcon size={13} /> Chips
                </span>
                <span aria-hidden="true">·</span>
                <span>Energy · Crash Site</span>
              </div>
            </div>

            <p className="text-sm text-[var(--text-secondary)] mt-4 leading-relaxed">
              Assume direct command of H.I.M.’s tactical chassis from the mirrored crash zone and outmaneuver Humanity’s vanguard.
            </p>

            <div className="faction-roster-strip is-machine mt-4 p-2.5">
              <div className="grid grid-cols-5 gap-1.5">
                {FACTION_ROSTER.map((cls) => (
                  <div key={cls} className="faction-roster-cell flex flex-col items-center text-center py-1.5 px-1">
                    <UnitPortrait classId={cls} team="player" playerFaction="machine" size={42} />
                    <span className="text-[10px] font-semibold text-[var(--text-primary)] mt-1 leading-tight truncate w-full">
                      {getClassNameForSide(cls, 'player', 'machine')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="relative z-[18] mt-5 pt-4 border-t border-[var(--fi-machine-teal)] flex flex-col gap-2.5">
            {!machineUnlocked ? (
              <>
                <div className="faction-lock-notice p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-display text-[11px] uppercase tracking-wider text-[var(--fi-warning)]">
                      <PixelLockIcon size={15} />
                      Locked · Clear Epoch {MACHINE_UNLOCK_REQUIRED_EPOCH}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                      {epochProgress}/{MACHINE_UNLOCK_REQUIRED_EPOCH} Epochs
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 mt-2" aria-hidden="true">
                    {[1, 2, 3].map((stepIdx) => (
                      <div
                        key={stepIdx}
                        className={`h-2 border border-[var(--border-strong)] ${
                          epochProgress >= stepIdx
                            ? 'bg-[var(--fi-machine-cyan)]'
                            : 'bg-[var(--fi-bg-inset)]'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] mt-2 leading-snug">
                    Clear Epoch {MACHINE_UNLOCK_REQUIRED_EPOCH} as Magic in Slot {SLOT_ROMAN[slot.slotId]} to unlock Machine command.
                  </p>
                </div>

                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="btn-secondary game-action faction-locked-btn w-full justify-between py-2.5"
                >
                  <span className="inline-flex items-center gap-2">
                    <PixelLockIcon size={14} />
                    Machine Locked
                  </span>
                  <span className="font-mono text-[9px] uppercase">Epoch 3 Req</span>
                </button>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-muted)]">Slot {SLOT_ROMAN[slot.slotId]} Status</span>
                  <span className="font-semibold text-[var(--fi-machine-cyan)]">
                    {machineSave
                      ? `${formatRunSummary(machineSave)} · ${machineSave.playerWins}W–${machineSave.aiWins}L`
                      : 'Unlocked · Epoch 01 Ready'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectSlotFaction(slot.slotId, 'machine', false)}
                  className="btn-primary game-action faction-machine-cta w-full justify-between py-2.5"
                >
                  <span>{machineSave ? 'Continue as Machine' : 'Command Machine'}</span>
                  <PixelUiIcon name="play" size={13} />
                </button>

                {machineSave && (
                  <div className="flex items-center justify-between gap-2 min-h-[26px]">
                    {confirmFreshFaction === 'machine' ? (
                      <>
                        <span className="text-[11px] text-[var(--fi-warning)]">
                          Reset Machine progress in Slot {SLOT_ROMAN[slot.slotId]}?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmFreshFaction(null);
                              onSelectSlotFaction(slot.slotId, 'machine', true);
                            }}
                            className="slot-clear-confirm px-2 py-0.5 text-[10px] font-mono uppercase"
                          >
                            Start Fresh
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmFreshFaction(null)}
                            className="btn-ghost px-2 py-0.5 text-[10px] font-mono uppercase"
                          >
                            Cancel
                          </button>
                        </div>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmFreshFaction('machine')}
                        className="btn-ghost ml-auto px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] hover:text-[var(--fi-machine-cyan)]"
                      >
                        New Machine Run
                      </button>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>

      <div className="mt-5 flex items-center justify-between gap-3">
        <button
          type="button"
          className="btn-secondary game-action px-3 py-1.5 text-[10px] font-mono uppercase tracking-wider"
          onClick={() => {
            onHoverFactionChange(null);
            setConfirmFreshFaction(null);
            onBackToSlots();
          }}
        >
          Back to Save Slots
        </button>
        <button
          type="button"
          className="btn-ghost px-2 py-1 text-[10px] font-mono uppercase tracking-widest"
          onClick={() => {
            onHoverFactionChange(null);
            setConfirmFreshFaction(null);
            onBackToMenu();
          }}
        >
          Back to Menu
        </button>
      </div>
    </main>
  );
};
