import React from 'react';
import {
  GLOSSARY_CATEGORIES,
  type GlossaryCategoryId,
} from '../../codex/codexData';
import { PixelUiIcon } from '../PixelUiIcons';

interface GlossarySearchProps {
  query: string;
  selectedCategory: GlossaryCategoryId | 'all';
  totalCount: number;
  matchCount: number;
  onQueryChange: (query: string) => void;
  onSelectCategory: (cat: GlossaryCategoryId | 'all') => void;
}

export const GlossarySearch: React.FC<GlossarySearchProps> = ({
  query,
  selectedCategory,
  totalCount,
  matchCount,
  onQueryChange,
  onSelectCategory,
}) => {
  return (
    <div className="war-panel p-3.5 space-y-3 shrink-0">
      <div className="flex flex-wrap items-center gap-3">
        <div className="codex-search-box flex-1 min-w-[220px]">
          <PixelUiIcon name="magnify" size={14} className="text-[var(--text-muted)] shrink-0" />
          <input
            type="search"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search terms, faction aliases (Mana, Chips, Redline, Freeze, GA, PSO)..."
            aria-label="Search gameplay glossary"
            className="codex-search-input"
          />
          {query && (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              className="btn-ghost px-2 py-0.5 text-[10px] font-mono whitespace-nowrap"
              aria-label="Clear search query"
            >
              Clear
            </button>
          )}
        </div>
        <div className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums whitespace-nowrap">
          {matchCount} / {totalCount} entries
        </div>
      </div>

      <div
        role="group"
        aria-label="Glossary categories"
        className="flex flex-wrap gap-1.5"
      >
        <button
          type="button"
          aria-pressed={selectedCategory === 'all'}
          onClick={() => onSelectCategory('all')}
          className={`codex-cat-btn whitespace-nowrap ${selectedCategory === 'all' ? 'is-active' : ''}`}
        >
          All Categories
        </button>
        {GLOSSARY_CATEGORIES.map((cat) => {
          const active = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectCategory(cat.id)}
              className={`codex-cat-btn whitespace-nowrap ${active ? 'is-active' : ''}`}
            >
              {cat.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
