import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  CodexNavigationTarget,
  CodexTab,
  GlossaryCategoryId,
  MechanicsChapterId,
  WorldRegionId,
} from '../../codex/codexData';
import type { Team, Tier, UnitClassId } from '../../engine/types';
import { CodexNavigation } from './CodexNavigation';
import { GlossaryTab } from './GlossaryTab';
import { MechanicsTab } from './MechanicsTab';
import { UnitsTab } from './UnitsTab';
import { WorldMapTab } from './WorldMapTab';

export interface CodexScreenProps {
  open: boolean;
  onClose: () => void;
  soundEnabled?: boolean;
  onStartTutorial?: () => void;
  onWatchPrologue?: () => void;
  initialTab?: CodexTab;
}

export const CodexScreen: React.FC<CodexScreenProps> = ({
  open,
  onClose,
  soundEnabled = true,
  onStartTutorial,
  onWatchPrologue,
  initialTab = 'units',
}) => {
  const [activeTab, setActiveTab] = useState<CodexTab>(initialTab);

  // Units state
  const [unitTeam, setUnitTeam] = useState<Team>('player');
  const [unitClass, setUnitClass] = useState<UnitClassId>('knight');
  const [unitTier, setUnitTier] = useState<Tier>(1);

  // Glossary state
  const [glossaryQuery, setGlossaryQuery] = useState('');
  const [glossaryCategory, setGlossaryCategory] = useState<GlossaryCategoryId | 'all'>('all');
  const [highlightedTermId, setHighlightedTermId] = useState<string | null>(null);

  // Mechanics state
  const [mechanicsChapter, setMechanicsChapter] = useState<MechanicsChapterId>(
    'battlefield_deployment'
  );

  // World Map state
  const [selectedRegionId, setSelectedRegionId] = useState<WorldRegionId>('central_plains');

  const backButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const frame = window.requestAnimationFrame(() => {
      backButtonRef.current?.focus();
    });

    return () => {
      window.cancelAnimationFrame(frame);
      const prev = previousFocusRef.current;
      previousFocusRef.current = null;
      if (prev && prev.isConnected) {
        window.requestAnimationFrame(() => prev.focus());
      }
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (document.querySelector('[data-codex-submodal="true"], .prologue-overlay')) return;
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onClose]);

  const handleNavigate = useCallback((target: CodexNavigationTarget) => {
    setActiveTab(target.tab);
    if (target.tab === 'units') {
      if (target.team) setUnitTeam(target.team);
      if (target.classId) setUnitClass(target.classId);
      if (target.tier) setUnitTier(target.tier);
    } else if (target.tab === 'glossary') {
      if (target.category) setGlossaryCategory(target.category);
      if (target.query !== undefined) setGlossaryQuery(target.query);
      if (target.termId) {
        setGlossaryQuery('');
        setGlossaryCategory('all');
        setHighlightedTermId(target.termId);
        window.requestAnimationFrame(() => {
          document.getElementById(`codex-glossary-${target.termId}`)?.scrollIntoView({
            block: 'nearest',
          });
        });
      }
    } else if (target.tab === 'mechanics') {
      if (target.chapterId) setMechanicsChapter(target.chapterId);
    } else if (target.tab === 'world') {
      if (target.regionId) setSelectedRegionId(target.regionId);
    }
  }, []);

  const handleSelectRelatedGlossaryTerm = useCallback((termId: string) => {
    setGlossaryQuery('');
    setGlossaryCategory('all');
    setHighlightedTermId(termId);
    window.requestAnimationFrame(() => {
      document.getElementById(`codex-glossary-${termId}`)?.scrollIntoView({
        block: 'nearest',
      });
    });
  }, []);

  if (!open) return null;

  const activeFaction = activeTab === 'units' && unitTeam === 'ai' ? 'machines' : 'humanity';

  return (
    <div
      data-codex-faction={activeFaction}
      className="codex-overlay fixed inset-0 flex flex-col text-[#EDE3CE] overflow-hidden"
      style={{ zIndex: 'calc(var(--z-modal) + 10)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="codex-screen-title"
    >
      <CodexNavigation
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onClose={onClose}
        onReplayTutorial={onStartTutorial}
        onWatchPrologue={onWatchPrologue}
        backButtonRef={backButtonRef}
      />

      <main
        id={`codex-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`codex-tab-${activeTab}`}
        className="codex-body flex-1 min-h-0 flex flex-col overflow-hidden"
      >
        {activeTab === 'units' && (
          <UnitsTab
            active={open && activeTab === 'units'}
            team={unitTeam}
            classId={unitClass}
            tier={unitTier}
            onSelectTeam={setUnitTeam}
            onSelectClass={setUnitClass}
            onSelectTier={setUnitTier}
            onNavigate={handleNavigate}
          />
        )}

        {activeTab === 'glossary' && (
          <GlossaryTab
            query={glossaryQuery}
            selectedCategory={glossaryCategory}
            highlightedTermId={highlightedTermId}
            onQueryChange={(q) => {
              setGlossaryQuery(q);
              setHighlightedTermId(null);
            }}
            onSelectCategory={(cat) => {
              setGlossaryCategory(cat);
              setHighlightedTermId(null);
            }}
            onSelectRelatedTerm={handleSelectRelatedGlossaryTerm}
            onNavigate={handleNavigate}
          />
        )}

        {activeTab === 'mechanics' && (
          <MechanicsTab
            activeChapter={mechanicsChapter}
            onSelectChapter={setMechanicsChapter}
            onNavigate={handleNavigate}
          />
        )}

        {activeTab === 'world' && (
          <WorldMapTab
            selectedRegionId={selectedRegionId}
            onSelectRegion={setSelectedRegionId}
            onNavigate={handleNavigate}
            onWatchPrologue={onWatchPrologue}
          />
        )}
      </main>
    </div>
  );
};
