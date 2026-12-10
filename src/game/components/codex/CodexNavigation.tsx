import React, { useRef } from 'react';
import { CODEX_PRIMARY_TABS, type CodexTab } from '../../codex/codexData';
import { PixelUiIcon } from '../PixelUiIcons';

interface CodexNavigationProps {
  activeTab: CodexTab;
  onSelectTab: (tab: CodexTab) => void;
  onClose: () => void;
  onReplayTutorial?: () => void;
  onWatchPrologue?: () => void;
  backButtonRef?: React.RefObject<HTMLButtonElement | null>;
}

export const CodexNavigation: React.FC<CodexNavigationProps> = ({
  activeTab,
  onSelectTab,
  onClose,
  onReplayTutorial,
  onWatchPrologue,
  backButtonRef,
}) => {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const count = CODEX_PRIMARY_TABS.length;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (index + 1) % count;
    else if (e.key === 'ArrowLeft') nextIdx = (index - 1 + count) % count;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = count - 1;

    if (nextIdx !== null) {
      e.preventDefault();
      const target = CODEX_PRIMARY_TABS[nextIdx];
      onSelectTab(target.id);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <header className="codex-header">
      <div className="codex-header-top">
        <div className="codex-brand-group">
          <div className="min-w-0">
            <div className="codex-brand-eyebrow">Magic &amp; Machines</div>
            <h1 id="codex-screen-title" className="codex-title">
              Tactical Codex
            </h1>
          </div>
        </div>

        <nav
          role="tablist"
          aria-label="Codex sections"
          className="codex-primary-tabs"
        >
          {CODEX_PRIMARY_TABS.map((tab, idx) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`codex-tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={`codex-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => onSelectTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`codex-primary-tab whitespace-nowrap ${selected ? 'is-active' : ''}`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div className="codex-header-actions">
          {onWatchPrologue && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onWatchPrologue();
              }}
              className="btn-secondary game-action whitespace-nowrap"
              title="Watch Storyline Prologue"
            >
              <PixelUiIcon name="history" size={12} />
              <span>Watch Prologue</span>
            </button>
          )}
          {onReplayTutorial && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onReplayTutorial();
              }}
              className="btn-secondary game-action whitespace-nowrap"
              title="Replay 6-Step Tutorial"
            >
              <PixelUiIcon name="compass" size={12} />
              <span>Tutorial</span>
            </button>
          )}
          <button
            ref={backButtonRef}
            type="button"
            onClick={onClose}
            className="btn-secondary game-action whitespace-nowrap"
            aria-label="Back to previous screen (Escape)"
          >
            <PixelUiIcon name="arrowRight" size={12} className="rotate-180" />
            <span>Back</span>
          </button>
        </div>
      </div>
    </header>
  );
};
