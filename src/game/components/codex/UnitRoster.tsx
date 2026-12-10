import React from 'react';
import { CLASS_DEFS, UNIT_CLASS_IDS } from '../../engine/classes';
import type { Team, UnitClassId } from '../../engine/types';
import { FactionEmblemIcon } from '../ApprovedAssetIcons';
import { UnitPortrait } from '../UnitPortrait';

interface UnitRosterProps {
  team: Team;
  selectedClass: UnitClassId;
  onSelectTeam: (team: Team) => void;
  onSelectClass: (classId: UnitClassId) => void;
}

export const UnitRoster: React.FC<UnitRosterProps> = ({
  team,
  selectedClass,
  onSelectTeam,
  onSelectClass,
}) => {
  const faction = team === 'player' ? 'humanity' : 'machines';

  return (
    <aside className="codex-unit-roster codex-panel p-2 flex flex-col gap-2.5 min-h-0">
      <div
        role="group"
        aria-label="Toggle faction"
        className={`codex-faction-toggle is-${faction}`}
      >
        {(
          [
            { team: 'player' as const, faction: 'humanity' as const, label: 'Humanity' },
            { team: 'ai' as const, faction: 'machines' as const, label: 'Machines' },
          ] as const
        ).map((item) => {
          const active = team === item.team;
          return (
            <button
              key={item.team}
              type="button"
              aria-pressed={active}
              aria-label={item.label}
              title={item.label}
              onClick={() => onSelectTeam(item.team)}
              className={`codex-faction-btn ${
                active ? 'is-active' : ''
              } is-${item.faction}`}
            >
              <FactionEmblemIcon faction={item.faction} variant="badge_32" size={26} />
            </button>
          );
        })}
      </div>

      <div
        className="codex-roster-list flex flex-col gap-2"
        role="listbox"
        aria-label="Units"
      >
        {UNIT_CLASS_IDS.map((classId) => {
          const def = CLASS_DEFS[classId];
          const displayName = team === 'player' ? def.playerName : def.aiName;
          const active = selectedClass === classId;
          return (
            <button
              key={classId}
              type="button"
              role="option"
              aria-selected={active}
              onClick={() => onSelectClass(classId)}
              className={`codex-roster-card ${active ? 'is-selected' : ''} is-${faction}`}
            >
              <span className="codex-roster-portrait">
                <UnitPortrait
                  classId={classId}
                  team={team}
                  variant="icon"
                  size={32}
                />
              </span>
              <span className="codex-roster-name">{displayName}</span>
            </button>
          );
        })}
      </div>
    </aside>
  );
};
