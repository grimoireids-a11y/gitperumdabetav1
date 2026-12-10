import { LegalContentTable, LegalTableRow } from '../types/legalProduct';

export type ParsedLegalBodySegment =
  | { type: 'text'; text: string }
  | {
      type: 'table';
      caption?: string;
      headers: string[];
      rows: LegalTableRow[];
    };

function normalizeCellText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\u00a0/g, ' ')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter((line, idx, arr) => line.length > 0 || (idx > 0 && idx < arr.length - 1))
    .join('\n')
    .trim();
}

function isPipeSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = trimmed
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function splitPipeRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((c) => c.trim());
}

/**
 * Parses copied clipboard HTML (`<table>` from MS Word, Excel, Google Docs)
 * or plain text (Tab-separated or Markdown pipe format) into structured headers + rows.
 */
export function parseClipboardTableData(
  htmlInput: string,
  plainTextInput: string
): { headers: string[]; rows: LegalTableRow[] } | null {
  if (htmlInput && /<table[\s>]/i.test(htmlInput) && typeof DOMParser !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlInput, 'text/html');
      const tableEl = doc.querySelector('table');
      if (tableEl) {
        const extractedRows: string[][] = [];
        const trNodes = Array.from(tableEl.querySelectorAll('tr'));
        for (const tr of trNodes) {
          const cellNodes = Array.from(tr.querySelectorAll('th, td'));
          if (cellNodes.length === 0) continue;
          const rowVals = cellNodes.map((cell) => {
            // Preserve paragraph breaks inside Word table cells
            const clone = cell.cloneNode(true) as HTMLElement;
            clone.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
            clone.querySelectorAll('p, div, li').forEach((block) => {
              block.append('\n');
            });
            return normalizeCellText(clone.textContent || '');
          });
          if (rowVals.some((v) => v.length > 0)) {
            extractedRows.push(rowVals);
          }
        }

        if (extractedRows.length >= 1) {
          const colCount = Math.max(...extractedRows.map((r) => r.length), 1);
          const padded = extractedRows.map((r) => {
            const next = [...r];
            while (next.length < colCount) next.push('');
            return next;
          });
          const headers = padded[0].map((h, i) => h || `Kolom ${i + 1}`);
          const rows: LegalTableRow[] =
            padded.length > 1
              ? padded.slice(1).map((cells) => ({ cells }))
              : [{ cells: new Array(colCount).fill('') }];
          return { headers, rows };
        }
      }
    } catch {
      // Fall through to plain-text parsing
    }
  }

  const cleanPlain = String(plainTextInput || '').replace(/\r\n/g, '\n').trim();
  if (!cleanPlain) return null;

  const rawLines = cleanPlain.split('\n').filter((l) => l.trim().length > 0);
  if (rawLines.length === 0) return null;

  // 1) Try Tab-Separated format (standard Excel / MS Word plain-text clipboard copy)
  if (rawLines.some((l) => l.includes('\t'))) {
    const parsedGrid = rawLines.map((l) =>
      l.split('\t').map((cell) => normalizeCellText(cell))
    );
    const colCount = Math.max(...parsedGrid.map((r) => r.length), 1);
    if (colCount >= 2) {
      const padded = parsedGrid.map((r) => {
        const next = [...r];
        while (next.length < colCount) next.push('');
        return next;
      });
      const headers = padded[0].map((h, i) => h || `Kolom ${i + 1}`);
      const rows: LegalTableRow[] =
        padded.length > 1
          ? padded.slice(1).map((cells) => ({ cells }))
          : [{ cells: new Array(colCount).fill('') }];
      return { headers, rows };
    }
  }

  // 2) Try Markdown Pipe format (| Col 1 | Col 2 |)
  if (rawLines.filter((l) => l.includes('|')).length >= 2) {
    const nonDividerLines = rawLines
      .filter((l) => l.includes('|') && !isPipeSeparatorLine(l))
      .map((l) => splitPipeRow(l));

    if (nonDividerLines.length >= 1) {
      const colCount = Math.max(...nonDividerLines.map((r) => r.length), 1);
      const padded = nonDividerLines.map((r) => {
        const next = [...r];
        while (next.length < colCount) next.push('');
        return next;
      });
      const headers = padded[0].map((h, i) => h || `Kolom ${i + 1}`);
      const rows: LegalTableRow[] =
        padded.length > 1
          ? padded.slice(1).map((cells) => ({ cells }))
          : [{ cells: new Array(colCount).fill('') }];
      return { headers, rows };
    }
  }

  return null;
}

/**
 * Parses a Pasal/Diktum `bodyText` + optional structured `tables[]` into ordered segments.
 * Supports:
 * - Explicit `[[TABEL_1]]`, `[[TABEL_2]]` placement tags in `bodyText`
 * - Inline Markdown pipe tables (`| Kol 1 | Kol 2 |`) inside `bodyText`
 * - Structured `tables[]` positioned before or after `bodyText`
 */
export function buildLegalBodySegments(
  bodyText: string,
  tables?: LegalContentTable[]
): ParsedLegalBodySegment[] {
  const safeTables = Array.isArray(tables) ? tables.filter((t) => t.headers?.length > 0) : [];
  const usedTableIndices = new Set<number>();
  const inlineSegments: ParsedLegalBodySegment[] = [];

  const lines = String(bodyText || '').split('\n');
  let textBuffer: string[] = [];

  const flushText = () => {
    const joined = textBuffer.join('\n');
    if (joined.trim().length > 0) {
      inlineSegments.push({ type: 'text', text: joined });
    }
    textBuffer = [];
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Token placeholder: [[TABEL_1]]
    const tokenMatch = trimmed.match(/^\[\[TABEL_(\d+)\]\]$/i);
    if (tokenMatch) {
      const idx = Number(tokenMatch[1]) - 1;
      if (idx >= 0 && idx < safeTables.length) {
        flushText();
        const tbl = safeTables[idx];
        usedTableIndices.add(idx);
        inlineSegments.push({
          type: 'table',
          caption: tbl.caption,
          headers: tbl.headers,
          rows: tbl.rows || [],
        });
        i += 1;
        continue;
      }
    }

    // Inline Markdown pipe table detection (at least 2 consecutive pipe lines with >= 2 columns)
    if (trimmed.includes('|') && trimmed.split('|').length >= 3) {
      const lookahead: string[] = [];
      let j = i;
      while (j < lines.length) {
        const candidate = lines[j].trim();
        if (!candidate.includes('|') || candidate.split('|').length < 3) break;
        lookahead.push(candidate);
        j += 1;
      }
      const dataLines = lookahead.filter((l) => !isPipeSeparatorLine(l));
      if (lookahead.length >= 2 && dataLines.length >= 2) {
        flushText();
        const rawGrid = dataLines.map((l) => splitPipeRow(l));
        const colCount = Math.max(...rawGrid.map((r) => r.length), 2);
        const padded = rawGrid.map((r) => {
          const next = [...r];
          while (next.length < colCount) next.push('');
          return next;
        });
        inlineSegments.push({
          type: 'table',
          headers: padded[0],
          rows: padded.slice(1).map((cells) => ({ cells })),
        });
        i = j;
        continue;
      }
    }

    textBuffer.push(line);
    i += 1;
  }
  flushText();

  const beforeTables: ParsedLegalBodySegment[] = [];
  const afterTables: ParsedLegalBodySegment[] = [];

  safeTables.forEach((tbl, idx) => {
    if (usedTableIndices.has(idx)) return;
    const seg: ParsedLegalBodySegment = {
      type: 'table',
      caption: tbl.caption,
      headers: tbl.headers,
      rows: tbl.rows || [],
    };
    if (tbl.placement === 'before_text') {
      beforeTables.push(seg);
    } else {
      afterTables.push(seg);
    }
  });

  return [...beforeTables, ...inlineSegments, ...afterTables];
}

export function formatLegalTablesAsPlainText(tables?: LegalContentTable[]): string[] {
  if (!Array.isArray(tables) || tables.length === 0) return [];
  const out: string[] = [];

  tables.forEach((tbl, tIdx) => {
    if (!tbl?.headers?.length) return;
    if (tbl.caption) {
      out.push(`[${tbl.caption}]`);
    } else if (tables.length > 1) {
      out.push(`[Tabel ${tIdx + 1}]`);
    }
    const headerLine = `| ${tbl.headers.map((h) => h.replace(/\n+/g, ' ')).join(' | ')} |`;
    const sepLine = `| ${tbl.headers.map(() => '---').join(' | ')} |`;
    out.push(headerLine);
    out.push(sepLine);
    (tbl.rows || []).forEach((r) => {
      const cells = tbl.headers.map((_, cIdx) =>
        String(r.cells?.[cIdx] || '')
          .replace(/\n+/g, '; ')
          .trim()
      );
      out.push(`| ${cells.join(' | ')} |`);
    });
    out.push('');
  });

  return out;
}

export function collectTableSearchText(tables?: LegalContentTable[]): string {
  if (!Array.isArray(tables) || tables.length === 0) return '';
  return tables
    .flatMap((t) => [
      t.caption || '',
      ...(t.headers || []),
      ...(t.rows || []).flatMap((r) => r.cells || []),
    ])
    .join(' ');
}

const LEGAL_FOOTER_NOISE_RE =
  /^(?:BIRO\s+HUKUM|Sekretariat\s+Jenderal|KEMENTERIAN\s+TENAGA\s+KERJA\s+DAN\s+TRANSMIGRASI\s+RI|PRESIDEN\s+REPUBLIK\s+INDONESIA|-\s*\d+\s*-)$/i;

function isLegalStructuralLineStarter(trimmed: string): boolean {
  if (!trimmed) return true;
  if (/^\|.*\|$/.test(trimmed)) return true; // Markdown/pipe table row
  if (/^\(\d+[a-zA-Z]?\)\.?(?:\s|$)/.test(trimmed)) return true; // (1), (1)., (2a)
  if (/^[a-z]{1,2}\.\s+/.test(trimmed)) return true; // a. , b. , aa.
  if (/^[a-z]{1,2}\)\s+/.test(trimmed)) return true; // a) , b)
  if (/^\d{1,3}[.)]\s+/.test(trimmed)) return true; // 1. , 12. , 1)
  if (/^[•\-–]\s+/.test(trimmed)) return true; // bullet list
  if (/^\[\[TABEL_\d+\]\]$/i.test(trimmed)) return true;
  if (/^\[[^\]]+\]$/.test(trimmed)) return true; // [Bagian Kesatu — ...]
  if (
    /^(?:Bagian|Paragraf)\s+(?:Kesatu|Kedua|Ketiga|Keempat|Kelima|Keenam|Ketujuh|Kedelapan|Kesembilan|Kesepuluh|XI*V?I*|Umum|\d+)\b/i.test(
      trimmed
    )
  ) {
    return true;
  }
  if (/^[IVXLCDM]{1,5}\.\s+[A-Z0-9\s,/-]{3,}$/.test(trimmed)) return true;
  if (/^(?:Pasal\s+\d+[A-Z]?|Ayat\s+\(\d+[A-Z]?\)|Huruf\s+[a-z]{1,2})\s*$/i.test(trimmed)) {
    return true;
  }
  return false;
}

function joinWrappedLinePair(prevLine: string, nextTrimmed: string): string {
  const prevClean = prevLine.trimEnd();
  if (!prevClean) return nextTrimmed;
  if (/[A-Za-z0-9]-$/.test(prevClean)) {
    return `${prevClean}${nextTrimmed}`;
  }
  return `${prevClean} ${nextTrimmed}`;
}

export function unwrapLegalParagraphText(rawText: string): string {
  const normalized = String(rawText || '').replace(/\r\n/g, '\n');
  if (!normalized.trim()) return '';

  const rawLines = normalized.split('\n');
  const blocks: { text: string; kind: 'structured' | 'prose' | 'heading' }[] = [];

  let currentText = '';
  let currentKind: 'structured' | 'prose' | null = null;
  let lastRawLine = '';
  let sawBlankLine = false;

  const flushCurrent = () => {
    if (currentText.trim().length > 0 && currentKind) {
      blocks.push({ text: currentText.trim(), kind: currentKind });
    }
    currentText = '';
    currentKind = null;
    lastRawLine = '';
  };

  for (let i = 0; i < rawLines.length; i++) {
    const rawTrimmed = rawLines[i].trim();

    if (!rawTrimmed) {
      sawBlankLine = true;
      continue;
    }

    if (LEGAL_FOOTER_NOISE_RE.test(rawTrimmed)) {
      continue;
    }

    const isPipeRow = /^\|.*\|$/.test(rawTrimmed);
    const trimmed = isPipeRow ? rawTrimmed : rawTrimmed.replace(/[ \t]{2,}/g, ' ');

    const isHeadingLine =
      isPipeRow ||
      /^\[\[TABEL_\d+\]\]$/i.test(trimmed) ||
      /^\[[^\]]+\]$/.test(trimmed) ||
      /^(?:Bagian|Paragraf)\s+(?:Kesatu|Kedua|Ketiga|Keempat|Kelima|Keenam|Ketujuh|Kedelapan|Kesembilan|Kesepuluh|XI*V?I*|Umum|\d+)\b/i.test(
        trimmed
      ) ||
      /^[IVXLCDM]{1,5}\.\s+[A-Z0-9\s,/-]{3,}$/.test(trimmed) ||
      /^(?:Pasal\s+\d+[A-Z]?|Ayat\s+\(\d+[A-Z]?\)|Huruf\s+[a-z]{1,2})\s*$/i.test(trimmed);

    const isStarter = isLegalStructuralLineStarter(trimmed);

    if (sawBlankLine) {
      const prevEndedSentence = /[.:;!?]["”']?$/.test(lastRawLine);
      const endsMidSentence =
        currentKind !== null &&
        lastRawLine.length > 0 &&
        !prevEndedSentence;
      const nextIsContinuation =
        !isStarter &&
        !isHeadingLine &&
        (endsMidSentence || /^[a-z(]/.test(trimmed));

      if (endsMidSentence && nextIsContinuation && currentText) {
        currentText = joinWrappedLinePair(currentText, trimmed);
        lastRawLine = trimmed;
        sawBlankLine = false;
        continue;
      }

      flushCurrent();
      sawBlankLine = false;
    }

    if (isHeadingLine) {
      flushCurrent();
      blocks.push({ text: trimmed, kind: 'heading' });
      continue;
    }

    if (isStarter) {
      flushCurrent();
      currentText = trimmed;
      currentKind = 'structured';
      lastRawLine = trimmed;
      continue;
    }

    if (!currentKind) {
      currentText = trimmed;
      currentKind = 'prose';
      lastRawLine = trimmed;
      continue;
    }

    const prevEndedWithColon = /:$/.test(lastRawLine);
    const prevEndedShortSentence =
      currentKind === 'prose' &&
      /[.;!?]$/.test(lastRawLine) &&
      lastRawLine.length < 48 &&
      /^[A-Z("]/.test(trimmed);

    if (prevEndedWithColon || prevEndedShortSentence) {
      flushCurrent();
      currentText = trimmed;
      currentKind = 'prose';
      lastRawLine = trimmed;
      continue;
    }

    currentText = joinWrappedLinePair(currentText, trimmed);
    lastRawLine = trimmed;
  }

  flushCurrent();
  return blocks.map((b) => b.text).join('\n');
}
