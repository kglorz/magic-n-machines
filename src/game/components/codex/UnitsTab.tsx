import React, { useMemo, useState } from 'react';
import type { AbilityDemoId } from '../../codex/abilityDemoScenarios';
import { getUnitAbilitiesStructured, type CodexNavigationTarget } from '../../codex/codexData';
import { CLASS_DEFS, getTierDisplayName } from '../../engine/classes';
import type { Team, Tier, UnitClassId } from '../../engine/types';
import { AbilityDetails, AbilityPreview } from './AbilityDetails';
import { UnitRoster } from './UnitRoster';
import { UnitShowcase } from './UnitShowcase';
import { UnitStatsPanel } from './UnitStatsPanel';

interface UnitsTabProps {
  active: boolean;
  team: Team;
  classId: UnitClassId;
  tier: Tier;
  onSelectTeam: (team: Team) => void;
  onSelectClass: (classId: UnitClassId) => void;
  onSelectTier: (tier: Tier) => void;
  onNavigate: (target: CodexNavigationTarget) => void;
}

export const UnitsTab: React.FC<UnitsTabProps> = ({
  active,
  team,
  classId,
  tier,
  onSelectTeam,
  onSelectClass,
  onSelectTier,
  onNavigate,
}) => {
  const [selectSeq, setSelectSeq] = useState(0);
  const [openDemoAbility, setOpenDemoAbility] = useState<AbilityDemoId | null>(null);

  const def = CLASS_DEFS[classId];
  const displayName = team === 'player' ? def.playerName : def.aiName;
  const abilities = useMemo(() => getUnitAbilitiesStructured(classId, team, tier), [classId, team, tier]);

  const handleSelectTeam = (nextTeam: Team) => {
    onSelectTeam(nextTeam);
    setSelectSeq((sequence) => sequence + 1);
  };

  const handleSelectClass = (nextClass: UnitClassId) => {
    onSelectClass(nextClass);
    setSelectSeq((sequence) => sequence + 1);
  };

  return (
    <>
      <div className="codex-units-grid">
        <div className="codex-units-col is-left">
          <UnitRoster
            team={team}
            selectedClass={classId}
            onSelectTeam={handleSelectTeam}
            onSelectClass={handleSelectClass}
          />
        </div>

        <div className="codex-units-col is-center">
          <UnitShowcase
            team={team}
            classId={classId}
            active={active}
            selectionSeq={selectSeq}
            onNavigate={onNavigate}
          />
        </div>

        <div className="codex-units-col is-right">
          <UnitStatsPanel team={team} classId={classId} tier={tier} onSelectTier={onSelectTier} />
          <AbilityDetails abilities={abilities} onOpenAbilityDemo={setOpenDemoAbility} />
        </div>
      </div>

      {active && openDemoAbility && (
        <AbilityPreview
          ability={abilities[openDemoAbility]}
          team={team}
          classId={classId}
          tier={tier}
          tierName={getTierDisplayName(tier, team)}
          unitName={displayName}
          onClose={() => setOpenDemoAbility(null)}
        />
      )}
    </>
  );
};
