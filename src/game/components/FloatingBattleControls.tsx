import React, { useEffect, useState } from 'react';
import { getFactionForceLabel, resolveTeamAssetFaction } from '../engine/factions';
import type {
  Difficulty,
  GamePhase,
  PlayerFaction,
} from '../engine/types';
import {
  EPOCH_BANNER_CORE_W,
  EPOCH_BANNER_H,
  EPOCH_BANNER_W,
  EPOCH_BANNER_BRACKET_W,
  getEpochBannerDataUrl,
  type EpochBannerMode,
} from '../../engine/gameUiEpochBanner';
import { FactionEmblemIcon, FactionRoundNodes } from './ApprovedAssetIcons';
import { EpochHourglass } from './EpochHourglass';
import { PixelUiIcon } from './PixelUiIcons';

interface FloatingCornerActionsProps {
  phase: GamePhase;
  isReplayMode?: boolean;
  canRetryBattle?: boolean;
  damageMeterOpen: boolean;
  battleSpeed: 1 | 2;
  onGoTitle: () => void;
  onOpenSettings: () => void;
  onToggleDamageMeter: () => void;
  onOpenHelp: () => void;
  onChangeBattleSpeed: (speed: 1 | 2) => void;
  onRetryBattle?: () => void;
}

export const FloatingCornerActions: React.FC<FloatingCornerActionsProps> = ({
  phase,
  isReplayMode = false,
  canRetryBattle = true,
  damageMeterOpen,
  battleSpeed,
  onGoTitle,
  onOpenSettings,
  onToggleDamageMeter,
  onOpenHelp,
  onChangeBattleSpeed,
  onRetryBattle,
}) => {
  const isBattle = phase === 'BATTLE';
  const showLiveBattleTopControls = isBattle && !isReplayMode;

  return (
    <>
      <div className="floating-corner is-tl pointer-events-none">
        <div className="floating-corner-group pointer-events-auto" aria-label="Battle data and controls">
          <div className="floating-chip-wrap">
            <button
              type="button"
              className="floating-chip-btn"
              aria-pressed={damageMeterOpen}
              onClick={onToggleDamageMeter}
              aria-label={damageMeterOpen ? 'Hide Battle Data' : 'Show Battle Data'}
            >
              <PixelUiIcon name="chart" size={12} />
            </button>
            <span role="tooltip" className="floating-chip-tooltip">
              Battle Data
            </span>
          </div>

          {showLiveBattleTopControls && onRetryBattle && (
            <div className="floating-chip-wrap">
              <button
                type="button"
                className="floating-chip-btn"
                disabled={!canRetryBattle}
                onClick={onRetryBattle}
                aria-label="Restart"
              >
                <PixelUiIcon name="restart" size={12} />
              </button>
              <span role="tooltip" className="floating-chip-tooltip">
                {canRetryBattle ? 'Restart' : 'Replay Only'}
              </span>
            </div>
          )}

          {showLiveBattleTopControls && (
            <div className="floating-chip-wrap">
              <button
                type="button"
                role="switch"
                aria-checked={battleSpeed === 2}
                aria-label={`Battle Speed (${battleSpeed}x)`}
                onClick={() => onChangeBattleSpeed(battleSpeed === 1 ? 2 : 1)}
                className="pixel-speed-toggle"
              >
                <span className="pixel-speed-cell tabular-nums" data-active={battleSpeed === 1}>
                  1x
                </span>
                <span className="pixel-speed-cell tabular-nums" data-active={battleSpeed === 2}>
                  2x
                </span>
              </button>
              <span role="tooltip" className="floating-chip-tooltip">
                Battle Speed
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="floating-corner is-tr pointer-events-none">
        <div className="floating-corner-group pointer-events-auto" aria-label="Navigation and help">
          <div className="floating-chip-wrap">
            <button
              type="button"
              className="floating-chip-btn"
              onClick={onGoTitle}
              aria-label="Home"
            >
              <PixelUiIcon name="home" size={12} />
            </button>
            <span role="tooltip" className="floating-chip-tooltip">
              Home
            </span>
          </div>

          {!isReplayMode && (
            <div className="floating-chip-wrap">
              <button
                type="button"
                className="floating-chip-btn"
                onClick={onOpenHelp}
                aria-label="Codex (?)"
              >
                <PixelUiIcon name="book" size={12} />
              </button>
              <span role="tooltip" className="floating-chip-tooltip">
                Codex (?)
              </span>
            </div>
          )}

          <div className="floating-chip-wrap">
            <button
              type="button"
              className="floating-chip-btn"
              onClick={onOpenSettings}
              aria-label="Settings"
            >
              <PixelUiIcon name="settings" size={12} />
            </button>
            <span role="tooltip" className="floating-chip-tooltip">
              Settings
            </span>
          </div>
        </div>
      </div>
    </>
  );
};

interface TopCenterEpochHudProps {
  phase: GamePhase;
  epoch: number;
  year: number;
  playerWins: number;
  aiWins: number;
  playerFaction?: PlayerFaction;
  effectiveDifficulty: Difficulty;
  selectedDifficulty: Difficulty;
  sandRatio?: number;
  battleElapsedMs?: number;
  isSuddenDeath?: boolean;
}

export function formatBattleCountdown(battleElapsedMs: number): {
  text: string;
  isDecimal: boolean;
  isZero: boolean;
} {
  const remainingMs = Math.max(0, 30000 - Math.max(0, battleElapsedMs));
  if (remainingMs === 0) {
    return { text: '00', isDecimal: false, isZero: true };
  }
  if (remainingMs <= 10000) {
    const tenths = Math.max(1, Math.ceil(remainingMs / 100));
    return {
      text: (tenths / 10).toFixed(1),
      isDecimal: true,
      isZero: false,
    };
  }
  const remainingSeconds = Math.ceil(remainingMs / 1000);
  return {
    text: String(remainingSeconds).padStart(2, '0'),
    isDecimal: false,
    isZero: false,
  };
}

export const TopCenterEpochHud: React.FC<TopCenterEpochHudProps> = ({
  phase,
  epoch,
  year,
  playerWins,
  aiWins,
  playerFaction = 'magic',
  effectiveDifficulty,
  selectedDifficulty,
  sandRatio = 1,
  battleElapsedMs = 0,
  isSuddenDeath = false,
}) => {
  const [isShattering, setIsShattering] = useState(false);
  const isBattle = phase === 'BATTLE';
  const countdown = formatBattleCountdown(battleElapsedMs);
  const countdownText = countdown.text;
  const battleSuddenDeath = isBattle && (isSuddenDeath || countdown.isZero);
  const leftAssetFaction = resolveTeamAssetFaction('player', playerFaction);
  const rightAssetFaction = resolveTeamAssetFaction('ai', playerFaction);
  const isMirroredHud = playerFaction === 'machine';

  useEffect(() => {
    if (!isBattle || !battleSuddenDeath) {
      setIsShattering(false);
    }
  }, [isBattle, battleSuddenDeath]);

  const bannerMode: EpochBannerMode = !isBattle
    ? 'normal'
    : isShattering
      ? 'shatter'
      : battleSuddenDeath
        ? 'sudden_death'
        : 'normal';

  const bannerSrc = getEpochBannerDataUrl(bannerMode);

  return (
    <div className="top-center-epoch-anchor pointer-events-none">
      <div
        className="top-center-epoch-hud pointer-events-auto"
        data-tutorial-target="phase-stepper"
        data-phase={phase}
        title={`Epoch ${epoch} · Year ${year}/5 · First to 3 Year wins claims the Epoch · Selected difficulty ${selectedDifficulty}${effectiveDifficulty !== selectedDifficulty ? ` · Temporary assistance active at ${effectiveDifficulty}` : ''}`}
      >
        {/* Left Wing: Player Round-Win Container + 64x64 Player Crest */}
        <div className="epoch-faction-side is-humanity">
          <div className="epoch-crest-orbit is-humanity">
            <div
              className="epoch-round-nodes-wing is-humanity"
              style={isMirroredHud ? { transform: 'scaleX(-1)' } : undefined}
            >
              <FactionRoundNodes faction={leftAssetFaction} wins={playerWins} height={64} />
            </div>
            <div className="epoch-crest-wrap">
              <FactionEmblemIcon
                faction={leftAssetFaction}
                variant="badge_64"
                size={64}
                decorative={false}
                label={`${getFactionForceLabel(leftAssetFaction)} Crest`}
              />
            </div>
          </div>
        </div>

        {/* Center Plaque: Custom 140px Split-Theme Pixel Banner with Crest Connector Brackets */}
        <div
          className={`epoch-center-plaque ${
            battleSuddenDeath ? 'is-sudden-death' : ''
          } ${isShattering ? 'is-shattering' : ''}`.trim()}
          style={{ width: EPOCH_BANNER_CORE_W, height: EPOCH_BANNER_H }}
        >
          {bannerSrc && (
            <img
              src={bannerSrc}
              alt=""
              aria-hidden="true"
              width={EPOCH_BANNER_W}
              height={EPOCH_BANNER_H}
              draggable={false}
              className="epoch-banner-sprite"
              style={{
                left: -EPOCH_BANNER_BRACKET_W,
                width: EPOCH_BANNER_W,
                height: EPOCH_BANNER_H,
                imageRendering: 'pixelated',
                transform: isMirroredHud ? 'scaleX(-1)' : undefined,
              }}
            />
          )}

          {!isBattle ? (
            <div className="epoch-banner-content is-prep">
              <span className="epoch-title-label">EPOCH {epoch}</span>
              <span className="epoch-year-label tabular-nums">Year {year}/5</span>
            </div>
          ) : (
            <div className={`epoch-banner-content is-battle ${battleSuddenDeath ? 'is-sudden-death' : ''}`}>
              <EpochHourglass
                key={`battle-hg-${epoch}-${year}`}
                sandRatio={sandRatio}
                isSuddenDeath={battleSuddenDeath}
                size={32}
                nativeSize={32}
                onShatterActiveChange={setIsShattering}
              />
              <div className="epoch-battle-timer-col">
                {battleSuddenDeath ? (
                  <span className="epoch-sudden-death-label" role="status">
                    <span>SUDDEN</span>
                    <span>DEATH</span>
                  </span>
                ) : (
                  <span
                    className={`epoch-countdown-value tabular-nums ${
                      countdown.isDecimal ? 'is-decimal' : ''
                    } ${Math.max(0, 30000 - battleElapsedMs) <= 5000 ? 'is-urgent' : ''}`.trim()}
                    aria-label={`${countdownText} seconds remaining`}
                  >
                    {countdownText}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Wing: 64x64 Enemy Crest + Enemy Round-Win Container */}
        <div className="epoch-faction-side is-machines">
          <div className="epoch-crest-orbit is-machines">
            <div className="epoch-crest-wrap">
              <FactionEmblemIcon
                faction={rightAssetFaction}
                variant="badge_64"
                size={64}
                decorative={false}
                label={`${getFactionForceLabel(rightAssetFaction)} Crest`}
              />
            </div>
            <div
              className="epoch-round-nodes-wing is-machines"
              style={isMirroredHud ? { transform: 'scaleX(-1)' } : undefined}
            >
              <FactionRoundNodes faction={rightAssetFaction} wins={aiWins} height={64} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};


interface FloatingBattleDockProps {
  totalTicks: number;
  currentTickIndex: number;
  isPlaying: boolean;
  speed: 0.5 | 1 | 2;
  onTogglePlay: () => void;
  onChangeSpeed: (s: 0.5 | 1 | 2) => void;
  onStepTick: () => void;
  onSkipToResult: () => void;
  onRestartBattle: () => void;
  onScrubTick: (tickIndex: number) => void;
  onExitReplayToResult?: () => void;
}

export const FloatingBattleDock: React.FC<FloatingBattleDockProps> = ({
  totalTicks,
  currentTickIndex,
  isPlaying,
  speed,
  onTogglePlay,
  onChangeSpeed,
  onStepTick,
  onSkipToResult,
  onRestartBattle,
  onScrubTick,
  onExitReplayToResult,
}) => {
  return (
    <div className="tarot-footer-anchor pointer-events-none">
      <div className="floating-battle-dock pointer-events-auto relative">
        <div className="flex items-center gap-2 flex-wrap justify-center">
          <button
            type="button"
            onClick={onTogglePlay}
            className="btn-primary game-action"
            title="Play / Pause (Space)"
          >
            <PixelUiIcon name={isPlaying ? 'pause' : 'play'} size={12} />
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <div className="floating-chip-wrap">
            <div
              role="group"
              aria-label={`Replay Speed (${speed}x)`}
              className="pixel-speed-toggle"
            >
              {([0.5, 1, 2] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  aria-pressed={speed === spd}
                  onClick={() => onChangeSpeed(spd)}
                  className="pixel-speed-cell tabular-nums"
                  data-active={speed === spd}
                >
                  {spd}x
                </button>
              ))}
            </div>
            <span role="tooltip" className="floating-chip-tooltip">
              Replay Speed
            </span>
          </div>

          <button
            type="button"
            onClick={onStepTick}
            disabled={isPlaying}
            className="btn-secondary game-action"
            title="Step forward 1 tick"
          >
            <PixelUiIcon name="step" size={12} />
            <span>Step</span>
          </button>

          {totalTicks > 1 && (
            <div className="flex items-center gap-2 min-w-[120px] sm:min-w-[165px] px-1">
              <input
                type="range"
                min={0}
                max={totalTicks - 1}
                value={currentTickIndex}
                onChange={(e) => onScrubTick(parseInt(e.target.value, 10))}
                aria-label="Battle timeline scrubber"
                className="war-slider"
              />
            </div>
          )}

          <button
            type="button"
            onClick={onRestartBattle}
            className="btn-secondary game-action"
            title="Restart replay"
          >
            <PixelUiIcon name="restart" size={12} />
            <span>Restart</span>
          </button>

          <button
            type="button"
            onClick={onSkipToResult}
            className="btn-secondary game-action"
            title="Skip to end of replay"
          >
            <PixelUiIcon name="skip" size={12} />
            <span>Skip</span>
          </button>

          {onExitReplayToResult && (
            <button
              type="button"
              onClick={onExitReplayToResult}
              className="btn-secondary game-action"
            >
              Summary
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
