import React, { useId, useLayoutEffect, useRef } from 'react';
import type { AbilityDemoId } from '../../codex/abilityDemoScenarios';
import type { CodexAbility } from '../../codex/abilityInformation';
import type { Team, Tier, UnitClassId } from '../../engine/types';
import { ApprovedCloseButton, ApprovedTooltipStatIcon, ApprovedUiIcon } from '../ApprovedAssetIcons';
import { PixelUiIcon } from '../PixelUiIcons';
import { TrainingGroundsCanvas } from './TrainingGroundsCanvas';

function AbilityArt({ icon, size }: { icon: CodexAbility['icon']; size: number }) {
  return icon === 'stat_attack'
    ? <ApprovedTooltipStatIcon id={icon} size={size} />
    : <ApprovedUiIcon name={icon} size={size} />;
}

interface AbilityCardProps {
  ability: CodexAbility;
  onOpen: (id: AbilityDemoId) => void;
}

function AbilityCard({ ability, onOpen }: AbilityCardProps) {
  const summaryId = useId();
  const statsId = useId();
  return (
    <button
      type="button"
      className="codex-ability-card codex-bevel-box"
      data-ability={ability.id}
      aria-haspopup="dialog"
      aria-label={`Preview ${ability.category}: ${ability.name}`}
      aria-describedby={`${summaryId} ${statsId}`}
      onClick={(event) => {
        event.currentTarget.focus();
        onOpen(ability.id);
      }}
    >
      <span className="codex-ability-card-top">
        <span className="codex-ability-category">{ability.category}</span>
        <PixelUiIcon name="play" size={11} className="codex-ability-play" />
      </span>
      <span className="codex-ability-card-title">
        <span className="codex-ability-art"><AbilityArt icon={ability.icon} size={24} /></span>
        <span>{ability.name}</span>
      </span>
      <span id={summaryId} className="codex-ability-card-summary">{ability.compactSummary}</span>
      <span id={statsId} className="codex-ability-card-stats">
        {ability.stats.filter((stat) => !stat.detailOnly).map(({ label, value, tone }) => (
          <span key={label} className="codex-ability-stat">
            <span>{label}</span>
            <strong data-tone={tone}>{value}</strong>
          </span>
        ))}
      </span>
    </button>
  );
}

interface AbilityDetailsProps {
  abilities: Record<AbilityDemoId, CodexAbility>;
  onOpenAbilityDemo: (abilityId: AbilityDemoId) => void;
}

export function AbilityDetails({ abilities, onOpenAbilityDemo }: AbilityDetailsProps) {
  return (
    <div className="codex-abilities-row" role="group" aria-label="Unit abilities">
      {Object.values(abilities).map((ability) => (
        <AbilityCard key={ability.id} ability={ability} onOpen={onOpenAbilityDemo} />
      ))}
    </div>
  );
}

interface AbilityPreviewProps {
  ability: CodexAbility;
  team: Team;
  classId: UnitClassId;
  tier: Tier;
  tierName: string;
  unitName: string;
  onClose: () => void;
}

export function AbilityPreview({ ability, team, classId, tier, tierName, unitName, onClose }: AbilityPreviewProps) {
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

  const faction = team === 'player' ? 'humanity' : 'machines';
  const sections = [
    { title: 'Effects', paragraphs: ability.effects },
    { title: 'Restrictions', paragraphs: ability.restrictions },
    { title: 'Synergy interactions', paragraphs: ability.synergies },
    { title: 'Tier enhancement', paragraphs: ability.enhancement ? [ability.enhancement] : [] },
  ];

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={`codex-ability-preview codex-panel is-${faction}`}
      data-codex-submodal="true"
      data-ability={ability.id}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="codex-ability-preview-header codex-divider-b">
        <span className="codex-ability-art"><AbilityArt icon={ability.icon} size={28} /></span>
        <div className="min-w-0">
          <p className="codex-ability-preview-meta">
            <span>{unitName}</span>
            <span>{tierName}</span>
            <span className="codex-ability-category">{ability.category}</span>
          </p>
          <h2 id={titleId}>{ability.name}</h2>
        </div>
        <ApprovedCloseButton
          buttonRef={closeRef}
          className="codex-ability-close"
          label="Close ability preview"
          onClick={onClose}
        />
      </header>
      <div className="codex-ability-preview-body">
        <TrainingGroundsCanvas active team={team} classId={classId} tier={tier} abilityId={ability.id} hideTransportControls />
        <div className="codex-ability-information codex-subpanel" tabIndex={0} role="region" aria-label="Ability information">
          <section>
            <h3>Summary</h3>
            <p className="codex-ability-detail-summary">{ability.summary}</p>
          </section>
          <section>
            <h3>Activation</h3>
            <p>{ability.activation}</p>
          </section>
          <section>
            <h3>Key values</h3>
            <dl>
              {ability.stats.map(({ label, value, tone }) => (
                <div key={label} className="codex-ability-stat">
                  <dt>{label}</dt>
                  <dd data-tone={tone}>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
          {sections.map(({ title, paragraphs }) => paragraphs?.length ? (
            <section key={title}>
              <h3>{title}</h3>
              {paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </section>
          ) : null)}
        </div>
      </div>
    </dialog>
  );
}
