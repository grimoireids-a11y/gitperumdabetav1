import React from 'react';

export interface HighlightCounter {
  current: number;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function highlightQueryInText(
  text: string,
  query?: string,
  counter?: HighlightCounter,
  activeMatchIndex?: number
): React.ReactNode {
  const src = String(text ?? '');
  const q = (query || '').trim();
  if (!q || !src) return src;

  const regex = new RegExp(`(${escapeRegExp(q)})`, 'gi');
  const parts = src.split(regex);
  if (parts.length === 1) return src;

  return parts.map((part, idx) => {
    if (idx % 2 === 1) {
      const matchIdx = counter ? counter.current++ : idx;
      const isActive =
        typeof activeMatchIndex === 'number' && matchIdx === activeMatchIndex;
      return (
        <mark
          key={`hl-${matchIdx}-${idx}`}
          data-doc-match-idx={matchIdx}
          className={`rounded-xs px-0.5 print:bg-transparent print:text-inherit print:ring-0 transition-colors ${
            isActive
              ? 'bg-orange-400 text-slate-950 font-semibold ring-2 ring-orange-600'
              : 'bg-amber-200/95 text-slate-950'
          }`}
        >
          {part}
        </mark>
      );
    }
    return <React.Fragment key={`tx-${idx}`}>{part}</React.Fragment>;
  });
}
