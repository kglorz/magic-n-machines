import React, { useMemo } from 'react';
import {
  GLOSSARY_CATEGORIES,
  GLOSSARY_ENTRIES,
  type CodexNavigationTarget,
  type GlossaryCategoryId,
  type GlossaryEntry,
} from '../../codex/codexData';
import {
  ApprovedTooltipStatIcon,
  ApprovedUiIcon,
  ChipsIcon,
  ValorIcon,
} from '../ApprovedAssetIcons';
import { GlossarySearch } from './GlossarySearch';

interface GlossaryTabProps {
  query: string;
  selectedCategory: GlossaryCategoryId | 'all';
  highlightedTermId: string | null;
  onQueryChange: (query: string) => void;
  onSelectCategory: (category: GlossaryCategoryId | 'all') => void;
  onSelectRelatedTerm: (termId: string) => void;
  onNavigate: (target: CodexNavigationTarget) => void;
}

const CATEGORY_LABEL_MAP = new Map<GlossaryCategoryId, string>(
  GLOSSARY_CATEGORIES.map((c) => [c.id, c.label])
);

const TERM_LOOKUP_MAP = new Map<string, GlossaryEntry>(
  GLOSSARY_ENTRIES.map((e) => [e.id, e])
);

export const GlossaryTab: React.FC<GlossaryTabProps> = ({
  query,
  selectedCategory,
  highlightedTermId,
  onQueryChange,
  onSelectCategory,
  onSelectRelatedTerm,
  onNavigate,
}) => {
  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GLOSSARY_ENTRIES.filter((entry) => {
      if (selectedCategory !== 'all' && entry.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      const hay = [
        entry.term,
        ...(entry.aliases ?? []),
        entry.summary,
        entry.detail,
        CATEGORY_LABEL_MAP.get(entry.category) ?? '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [query, selectedCategory]);

  return (
    <div className="codex-tab-stack">
      <GlossarySearch
        query={query}
        selectedCategory={selectedCategory}
        totalCount={GLOSSARY_ENTRIES.length}
        matchCount={filteredEntries.length}
        onQueryChange={onQueryChange}
        onSelectCategory={onSelectCategory}
      />

      <div className="codex-scroll-region">
        {filteredEntries.length === 0 ? (
          <div className="war-panel p-8 text-center space-y-2">
            <div className="font-display text-base text-[var(--fi-text-primary)]">
              No matching glossary terms
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Try searching for a stat, faction alias (Mana, Chips, Frozen, Paralyzed), status effect, or AI system (GA, PSO).
            </p>
            <button
              type="button"
              onClick={() => {
                onQueryChange('');
                onSelectCategory('all');
              }}
              className="btn-secondary px-3 py-1.5 text-xs mt-2"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pb-2">
            {filteredEntries.map((entry) => {
              const isHighlighted = highlightedTermId === entry.id;
              return (
                <article
                  key={entry.id}
                  id={`codex-glossary-${entry.id}`}
                  className={`war-panel p-3.5 flex flex-col gap-2 ${
                    isHighlighted ? 'codex-glossary-highlight' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 codex-divider-b pb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      {entry.uiIcon && <ApprovedUiIcon name={entry.uiIcon} size={18} />}
                      {entry.statIcon && <ApprovedTooltipStatIcon id={entry.statIcon} size={16} />}
                      {entry.currencyIcon === 'valor' && <ValorIcon size={16} />}
                      {entry.currencyIcon === 'chips' && <ChipsIcon size={16} />}
                      <h2 className="font-display text-sm font-bold text-[#F5C26B] truncate">
                        {entry.term}
                      </h2>
                    </div>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] shrink-0">
                      {CATEGORY_LABEL_MAP.get(entry.category)}
                    </span>
                  </div>

                  {entry.aliases && entry.aliases.length > 0 && (
                    <div className="text-[10px] font-mono text-[var(--fi-machine-cyan)]">
                      Aliases: {entry.aliases.join(' · ')}
                    </div>
                  )}

                  <p className="text-xs font-semibold text-[#EDE3CE] leading-snug">
                    {entry.summary}
                  </p>
                  <p className="text-xs text-[#EDE3CE] opacity-90 leading-relaxed">
                    {entry.detail}
                  </p>

                  {((entry.relatedTerms && entry.relatedTerms.length > 0) ||
                    (entry.links && entry.links.length > 0)) && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-2 mt-auto codex-divider-t">
                      {entry.relatedTerms?.map((relId) => {
                        const rel = TERM_LOOKUP_MAP.get(relId);
                        if (!rel) return null;
                        return (
                          <button
                            key={relId}
                            type="button"
                            onClick={() => onSelectRelatedTerm(relId)}
                            className="codex-dir-btn text-[10px] font-mono px-2 py-0.5 whitespace-nowrap"
                          >
                            #{rel.term}
                          </button>
                        );
                      })}
                      {entry.links?.map((link, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => onNavigate(link.target)}
                          className="codex-ctrl-btn px-2 py-0.5 text-[10px] whitespace-nowrap"
                        >
                          {link.label} →
                        </button>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
