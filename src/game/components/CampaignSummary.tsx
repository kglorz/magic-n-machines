import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { Team } from '../engine/types';
import { ApprovedCloseButton, FactionEmblemIcon, HimAnimatedRedEye, SplitLogoIcon } from './ApprovedAssetIcons';

export const CAMPAIGN_FACTIONS = {
  player: { name: 'Heroes', emblem: 'humanity' },
  ai: { name: 'Machines', emblem: 'machines' },
} as const;

export function CampaignOutcomeBanner({ winner, identity, title, detail, playerWins, aiWins, scoreLabel }: {
  winner: Team | null;
  identity: string;
  title: string;
  detail: ReactNode;
  playerWins: number;
  aiWins: number;
  scoreLabel: string;
}) {
  const titleId = useId();
  const faction = winner ? CAMPAIGN_FACTIONS[winner] : undefined;
  return (
    <section className="campaign-outcome" aria-labelledby={titleId}>
      <div className="campaign-outcome-atmosphere" aria-hidden="true" />
      <div className="campaign-outcome-standard" aria-hidden="true">
        {faction ? <FactionEmblemIcon faction={faction.emblem} variant="badge_64" size={68} /> : <SplitLogoIcon variant="icon_32" size={56} />}
      </div>
      <div className="campaign-outcome-verdict">
        <p className="campaign-outcome-identity">{identity}</p>
        <h1 id={titleId}>{title}</h1>
        <p className="campaign-outcome-detail">{detail}</p>
      </div>
      <div className="campaign-outcome-score" role="group" aria-label={scoreLabel}>
        <span className="campaign-outcome-label">{scoreLabel}</span>
        <div className="campaign-outcome-score-values">
          <div className="is-humanity"><strong>{playerWins}</strong><span>{CAMPAIGN_FACTIONS.player.name}</span></div>
          <span className="campaign-outcome-score-separator" aria-hidden="true">–</span>
          <div className="is-machines"><strong>{aiWins}</strong><span>{CAMPAIGN_FACTIONS.ai.name}</span></div>
        </div>
      </div>
    </section>
  );
}

export function CampaignTransmission({ quote }: { quote?: string }) {
  const titleId = useId();
  return (
    <aside className="campaign-transmission" aria-labelledby={titleId}>
      {quote && (
        <div className="campaign-transmission-eye" aria-hidden="true">
          <HimAnimatedRedEye size={40} />
        </div>
      )}
      <div className="campaign-transmission-message">
        <h2 id={titleId} className="campaign-transmission-heading">H.I.M. Transmission</h2>
        {quote ? <blockquote>“{quote}”</blockquote> : <p>No transmission recorded.</p>}
      </div>
    </aside>
  );
}

export function CampaignDialog({ title, onClose, children }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    closeRef.current?.focus();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="campaign-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="campaign-dialog-heading">
        <h2 id={titleId}>{title}</h2>
        <ApprovedCloseButton buttonRef={closeRef} onClick={onClose} />
      </header>
      <div className="campaign-dialog-body">{children}</div>
    </dialog>
  );
}
