import React from 'react';
import {
  LegalContentTable,
  LegalProductDocument,
  LegalTableRow,
} from '../../types/legalProduct';
import { useAppBranding } from '../../context/AppBrandingContext';
import {
  buildLegalBodySegments,
  unwrapLegalParagraphText,
} from '../../lib/legalTableParser';
import { HighlightCounter, highlightQueryInText } from '../../lib/textHighlight';

interface LegalProductDocumentViewProps {
  docItem: LegalProductDocument;
  showKop?: boolean;
  kopMode?: 'digital' | 'manual';
  kopSpacingCm?: number;
  highlightQuery?: string;
  activeMatchIndex?: number;
}

interface HighlightCtx {
  query?: string;
  counter: HighlightCounter;
  activeMatchIndex?: number;
}

function renderInlineItalics(text: string, hl?: HighlightCtx): React.ReactNode {
  const parts = text.split(/(\*[^*\n]+\*)/g);
  if (parts.length === 1) {
    return hl?.query
      ? highlightQueryInText(text, hl.query, hl.counter, hl.activeMatchIndex)
      : text;
  }
  return parts.map((part, idx) => {
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      const inner = part.slice(1, -1);
      return (
        <em key={idx}>
          {hl?.query
            ? highlightQueryInText(inner, hl.query, hl.counter, hl.activeMatchIndex)
            : inner}
        </em>
      );
    }
    return (
      <React.Fragment key={idx}>
        {hl?.query
          ? highlightQueryInText(part, hl.query, hl.counter, hl.activeMatchIndex)
          : part}
      </React.Fragment>
    );
  });
}

function renderMultilineCell(text: string, hl?: HighlightCtx): React.ReactNode {
  const cellLines = String(text || '').split('\n');
  return cellLines.map((line, idx) => (
    <React.Fragment key={idx}>
      {idx > 0 && <br />}
      {renderInlineItalics(line, hl)}
    </React.Fragment>
  ));
}

const LegalContentTableBlock: React.FC<{
  caption?: string;
  headers: string[];
  rows: LegalTableRow[];
  hl?: HighlightCtx;
}> = ({ caption, headers, rows, hl }) => (
  <div className="my-2.5 overflow-x-auto">
    {caption && (
      <div className="text-[11.5px] font-semibold text-center mb-1.5">
        {renderInlineItalics(caption, hl)}
      </div>
    )}
    <table className="w-full border-collapse border border-black text-[11.5px] leading-[1.45] text-black">
      <thead>
        <tr className="break-inside-avoid">
          {headers.map((header, idx) => (
            <th
              key={idx}
              className="border border-black px-2.5 py-2 font-bold text-center align-middle bg-slate-50/60 print:bg-transparent"
            >
              {renderMultilineCell(header, hl)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, rIdx) => (
          <tr key={rIdx} className="break-inside-avoid">
            {headers.map((_, cIdx) => {
              const val = row.cells?.[cIdx] || '';
              return (
                <td
                  key={cIdx}
                  className="border border-black px-2.5 py-2 text-left align-top break-words"
                >
                  {renderMultilineCell(val, hl)}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

function renderFormattedTextLines(bodyText: string, hl?: HighlightCtx) {
  const unwrappedText = unwrapLegalParagraphText(bodyText);
  const lines = unwrappedText
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  let afterColonLetter = false;

  return (
    <div className="space-y-1.5 text-[12.5px] leading-[1.6] text-justify">
      {lines.map((line, idx) => {
        const trimmed = line.trim();

        // Bracketed Bagian / Paragraf header: [Bagian Kesatu — Pengangkatan Pegawai]
        const bracketHeaderMatch = trimmed.match(/^\[(.+)\]$/);
        if (bracketHeaderMatch) {
          afterColonLetter = false;
          return (
            <div key={idx} className="text-center font-medium pt-2 pb-0.5 leading-snug">
              {renderInlineItalics(bracketHeaderMatch[1], hl)}
            </div>
          );
        }

        // Unbracketed Bagian / Paragraf or Penjelasan Roman heading
        if (
          /^(?:Bagian|Paragraf)\s+(?:Kesatu|Kedua|Ketiga|Keempat|Kelima|Keenam|Ketujuh|Kedelapan|Kesembilan|Kesepuluh|XI*V?I*|Umum|\d+)\b/i.test(
            trimmed
          ) &&
          trimmed.length <= 95 &&
          !/[.;]$/.test(trimmed)
        ) {
          afterColonLetter = false;
          return (
            <div key={idx} className="text-center font-medium pt-2 pb-0.5 leading-snug">
              {renderInlineItalics(trimmed, hl)}
            </div>
          );
        }

        if (/^[IVXLCDM]{1,5}\.\s+[A-Z0-9\s,/-]{3,}$/.test(trimmed)) {
          afterColonLetter = false;
          return (
            <div key={idx} className="font-semibold pt-2 text-left">
              {renderInlineItalics(trimmed, hl)}
            </div>
          );
        }

        if (/^(?:Pasal\s+\d+[A-Z]?|Ayat\s+\(\d+[A-Z]?\)|Huruf\s+[a-z]{1,2})\s*$/i.test(trimmed)) {
          afterColonLetter = false;
          return (
            <div key={idx} className="font-semibold pt-1 text-left">
              {renderInlineItalics(trimmed, hl)}
            </div>
          );
        }

        // Ayat: (1) ... or (1). ... or (2a) ...
        const ayatMatch = trimmed.match(/^(\(\d+[a-zA-Z]?\))\.?\s+([\s\S]+)$/);
        if (ayatMatch) {
          afterColonLetter = false;
          return (
            <div key={idx} className="flex items-start gap-2.5">
              <span className="w-7 shrink-0 text-left tabular-nums">{ayatMatch[1]}</span>
              <span className="flex-1 text-justify">{renderInlineItalics(ayatMatch[2], hl)}</span>
            </div>
          );
        }

        // Huruf: a. ... atau b. ... atau a) ...
        const letterMatch = trimmed.match(/^([a-z]{1,2}[.)])\s+([\s\S]+)$/);
        if (letterMatch) {
          afterColonLetter = /:$/.test(letterMatch[2].trim());
          return (
            <div key={idx} className="flex items-start gap-2 pl-7">
              <span className="w-5 shrink-0">{letterMatch[1]}</span>
              <span className="flex-1 text-justify">{renderInlineItalics(letterMatch[2], hl)}</span>
            </div>
          );
        }

        // Angka daftar definisi atau sub-butir: 1. ... atau 1) ...
        const numMatch = trimmed.match(/^(\d{1,3}[.)])\s+([\s\S]+)$/);
        if (numMatch) {
          const isParenSubNum = numMatch[1].endsWith(')') && afterColonLetter;
          afterColonLetter = false;
          return (
            <div
              key={idx}
              className={`flex items-start gap-2 ${isParenSubNum ? 'pl-12' : 'pl-3'}`}
            >
              <span className="w-6 shrink-0 tabular-nums">{numMatch[1]}</span>
              <span className="flex-1 text-justify">{renderInlineItalics(numMatch[2], hl)}</span>
            </div>
          );
        }

        // Bullet list item
        const bulletMatch = trimmed.match(/^([•\-–])\s+([\s\S]+)$/);
        if (bulletMatch) {
          afterColonLetter = false;
          return (
            <div key={idx} className="flex items-start gap-2 pl-7">
              <span className="w-4 shrink-0">•</span>
              <span className="flex-1 text-justify">{renderInlineItalics(bulletMatch[2], hl)}</span>
            </div>
          );
        }

        afterColonLetter = false;
        return (
          <p key={idx} className="text-justify">
            {renderInlineItalics(trimmed, hl)}
          </p>
        );
      })}
    </div>
  );
}

function renderFormattedLegalLines(
  bodyText: string,
  tables?: LegalContentTable[],
  hl?: HighlightCtx
) {
  const segments = buildLegalBodySegments(bodyText, tables);
  if (segments.length === 0) return null;

  return (
    <div className="space-y-2.5">
      {segments.map((seg, idx) =>
        seg.type === 'table' ? (
          <LegalContentTableBlock
            key={`tbl-${idx}`}
            caption={seg.caption}
            headers={seg.headers}
            rows={seg.rows}
            hl={hl}
          />
        ) : (
          <React.Fragment key={`txt-${idx}`}>
            {renderFormattedTextLines(seg.text, hl)}
          </React.Fragment>
        )
      )}
    </div>
  );
}

function collectReferencedTableIndices(texts: string[], tableCount: number): Set<number> {
  const used = new Set<number>();
  if (tableCount <= 0) return used;
  for (const txt of texts) {
    const lines = String(txt || '').split('\n');
    for (const line of lines) {
      const m = line.trim().match(/^\[\[TABEL_(\d+)\]\]$/i);
      if (m) {
        const idx = Number(m[1]) - 1;
        if (idx >= 0 && idx < tableCount) used.add(idx);
      }
    }
  }
  return used;
}

function renderInlineBodyWithSpecificTables(
  rawText: string,
  allTables: LegalContentTable[],
  hl?: HighlightCtx,
  extraTextClass = '',
  useFormattedLines = false
): React.ReactNode {
  const safeTables = allTables.filter((t) => t.headers?.length > 0);
  const lines = String(rawText || '').split('\n');
  const chunks: Array<
    | { kind: 'text'; text: string }
    | { kind: 'table'; tbl: LegalContentTable }
  > = [];
  let buf: string[] = [];

  const flush = () => {
    const joined = buf.join('\n');
    if (joined.trim().length > 0) chunks.push({ kind: 'text', text: joined });
    buf = [];
  };

  for (const line of lines) {
    const m = line.trim().match(/^\[\[TABEL_(\d+)\]\]$/i);
    if (m) {
      const idx = Number(m[1]) - 1;
      if (idx >= 0 && idx < safeTables.length) {
        flush();
        chunks.push({ kind: 'table', tbl: safeTables[idx] });
        continue;
      }
    }
    buf.push(line);
  }
  flush();

  if (chunks.length === 0) return null;

  return (
    <div className="space-y-2">
      {chunks.map((chunk, cIdx) => {
        if (chunk.kind === 'table') {
          return (
            <LegalContentTableBlock
              key={`inline-tbl-${cIdx}`}
              caption={chunk.tbl.caption}
              headers={chunk.tbl.headers}
              rows={chunk.tbl.rows || []}
              hl={hl}
            />
          );
        }
        // Check for inline Markdown pipe tables via buildLegalBodySegments with no extra tables
        const segs = buildLegalBodySegments(chunk.text, []);
        return (
          <React.Fragment key={`inline-txt-${cIdx}`}>
            {segs.map((seg, sIdx) =>
              seg.type === 'table' ? (
                <LegalContentTableBlock
                  key={`pipe-tbl-${sIdx}`}
                  caption={seg.caption}
                  headers={seg.headers}
                  rows={seg.rows}
                  hl={hl}
                />
              ) : useFormattedLines ? (
                <React.Fragment key={`txt-seg-${sIdx}`}>
                  {renderFormattedTextLines(seg.text, hl)}
                </React.Fragment>
              ) : (
                <div key={`txt-seg-${sIdx}`} className={`text-justify ${extraTextClass}`}>
                  {renderInlineItalics(unwrapLegalParagraphText(seg.text), hl)}
                </div>
              )
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

function renderKonsideransSection(
  items: string[],
  tables: LegalContentTable[] | undefined,
  markerFn: (idx: number) => string,
  hl?: HighlightCtx
) {
  const safeTables = Array.isArray(tables)
    ? tables.filter((t) => t.headers?.length > 0)
    : [];
  const usedIndices = collectReferencedTableIndices(items, safeTables.length);
  const beforeTables = safeTables.filter(
    (t, idx) => !usedIndices.has(idx) && t.placement === 'before_text'
  );
  const afterTables = safeTables.filter(
    (t, idx) => !usedIndices.has(idx) && t.placement !== 'before_text'
  );

  return (
    <div className="flex-1 space-y-2">
      {beforeTables.map((tbl, idx) => (
        <LegalContentTableBlock
          key={`k-before-${tbl.id || idx}`}
          caption={tbl.caption}
          headers={tbl.headers}
          rows={tbl.rows || []}
          hl={hl}
        />
      ))}

      {items.length > 0 && (
        <div className="space-y-1.5">
          {items.map((item, idx) => (
            <div key={idx} className="flex items-start gap-2">
              <span className="w-5 shrink-0 tabular-nums">{markerFn(idx)}</span>
              <div className="flex-1 min-w-0">
                {renderInlineBodyWithSpecificTables(item, safeTables, hl)}
              </div>
            </div>
          ))}
        </div>
      )}

      {afterTables.map((tbl, idx) => (
        <LegalContentTableBlock
          key={`k-after-${tbl.id || idx}`}
          caption={tbl.caption}
          headers={tbl.headers}
          rows={tbl.rows || []}
          hl={hl}
        />
      ))}
    </div>
  );
}

const PasamanFallbackCrest: React.FC = () => (
  <svg viewBox="0 0 64 64" className="w-16 h-16 mx-auto" aria-label="Lambang Daerah">
    <path
      d="M32 4 L56 14 V34 C56 48 44 57 32 61 C20 57 8 48 8 34 V14 Z"
      fill="#ecfdf5"
      stroke="#14532d"
      strokeWidth="2.5"
    />
    <path d="M14 22 L32 10 L50 22" fill="none" stroke="#b45309" strokeWidth="2.5" />
    <circle cx="32" cy="34" r="10" fill="#15803d" opacity="0.18" stroke="#15803d" strokeWidth="1.5" />
    <path d="M22 44 Q32 37 42 44" fill="none" stroke="#0369a1" strokeWidth="2.2" />
  </svg>
);

const TirtaSaiyoFallbackCrest: React.FC = () => (
  <svg viewBox="0 0 64 64" className="w-16 h-16 mx-auto" aria-label="Logo Perumda">
    <circle cx="32" cy="32" r="27" fill="#eff6ff" stroke="#1d4ed8" strokeWidth="2.5" />
    <path
      d="M32 12 C42 26 46 34 46 40 A14 14 0 1 1 18 40 C18 34 22 26 32 12 Z"
      fill="#0284c7"
      fillOpacity="0.22"
      stroke="#0369a1"
      strokeWidth="2.2"
    />
    <path d="M22 42 Q32 37 42 42" fill="none" stroke="#0369a1" strokeWidth="2" />
  </svg>
);

export const LegalProductDocumentView: React.FC<LegalProductDocumentViewProps> = ({
  docItem,
  showKop = true,
  kopMode = 'digital',
  kopSpacingCm = 3.2,
  highlightQuery,
  activeMatchIndex,
}) => {
  const { branding } = useAppBranding();
  const rightLogo = docItem.rightLogoUrl || (branding.logoType === 'image' ? branding.logoUrl : '');
  const hlCtx: HighlightCtx | undefined = highlightQuery?.trim()
    ? { query: highlightQuery.trim(), counter: { current: 0 }, activeMatchIndex }
    : undefined;
  const hl = (val?: string) =>
    hlCtx
      ? highlightQueryInText(val || '', hlCtx.query, hlCtx.counter, hlCtx.activeMatchIndex)
      : val || '';

  const renderAttachmentBlock = (
    att: LegalProductDocument['attachments'][number],
    aIdx: number
  ) => {
    const attTables = Array.isArray(att.tables)
      ? att.tables.filter((t) => t.headers?.length > 0)
      : [];
    const freeText = att.freeBodyText || '';
    const usedInFreeText = collectReferencedTableIndices([freeText], attTables.length);
    const beforeAttTables = attTables.filter(
      (t, idx) => !usedInFreeText.has(idx) && t.placement === 'before_text'
    );
    const afterAttTables = attTables.filter(
      (t, idx) => !usedInFreeText.has(idx) && t.placement !== 'before_text'
    );

    return (
      <div
        key={att.id}
        className="px-8 sm:px-14 py-10 border-t-2 border-dashed border-slate-300 print:border-t-0 break-before-page space-y-6 text-[12.5px] leading-[1.6]"
        style={{
          pageBreakBefore: 'always',
          fontFamily: '"Bookman Old Style", "Georgia", "Times New Roman", serif',
        }}
      >
        {/* Header Lampiran */}
        <div className="flex justify-end">
          <div className="w-full max-w-[540px] space-y-0.5 text-[12px] leading-snug">
            <div className="uppercase">
              LAMPIRAN{(docItem.attachments || []).length > 1 ? ` ${aIdx + 1}` : ''}{' '}
              {docItem.documentHeading} {docItem.institutionTitleLine}
            </div>
            <div className="flex gap-2">
              <span className="w-24 shrink-0 uppercase">NOMOR</span>
              <span>:</span>
              <span>
                {docItem.docNumber
                  ? `${docItem.docNumber} TAHUN ${docItem.year}`
                  : `TAHUN ${docItem.year}`}
              </span>
            </div>
            <div className="flex gap-2">
              <span className="w-24 shrink-0 uppercase">TANGGAL</span>
              <span>:</span>
              <span className="uppercase">{docItem.closingDateText}</span>
            </div>
            <div className="flex gap-2">
              <span className="w-24 shrink-0 uppercase">TENTANG</span>
              <span>:</span>
              <span className="uppercase">{docItem.titleSubject}</span>
            </div>
          </div>
        </div>

        {/* Judul Lampiran */}
        <div className="text-center uppercase font-medium pt-2">
          {hl(att.headingTitle)}
        </div>

        {att.introNote && (
          <p className="text-justify">{renderInlineItalics(att.introNote, hlCtx)}</p>
        )}

        {/* Tabel posisi di atas daftar/teks */}
        {beforeAttTables.map((tbl, idx) => (
          <LegalContentTableBlock
            key={`att-before-${tbl.id || idx}`}
            caption={tbl.caption}
            headers={tbl.headers}
            rows={tbl.rows || []}
            hl={hlCtx}
          />
        ))}

        {/* Baris Lampiran sejajar ":" */}
        {att.rows && att.rows.length > 0 && (
          <div className="space-y-1 max-w-[560px] mx-auto">
            {att.rows.map((row, rIdx) => (
              <div key={rIdx} className="flex items-start gap-2">
                <div className="w-64 shrink-0">{renderInlineItalics(row.label, hlCtx)}</div>
                <div className="w-4 shrink-0 text-center">:</div>
                <div className="flex-1">{renderInlineItalics(row.value, hlCtx)}</div>
              </div>
            ))}
          </div>
        )}

        {/* Teks bebas lampiran (termasuk [[TABEL_n]] & pipe table) */}
        {freeText.trim().length > 0 &&
          renderInlineBodyWithSpecificTables(freeText, attTables, hlCtx, '', true)}

        {/* Tabel posisi di bawah daftar/teks */}
        {afterAttTables.map((tbl, idx) => (
          <LegalContentTableBlock
            key={`att-after-${tbl.id || idx}`}
            caption={tbl.caption}
            headers={tbl.headers}
            rows={tbl.rows || []}
            hl={hlCtx}
          />
        ))}

        {/* Tanda Tangan Lampiran */}
        <div className="pt-8 flex justify-end leading-snug">
          <div className="w-72 text-left">
            <div className="uppercase">{docItem.signerPositionLabel}</div>
            <div className="h-20" />
            <div className="uppercase font-medium">{docItem.signerName}</div>
            {docItem.signerNip && (
              <div className="text-[11.5px]">NIP. {docItem.signerNip}</div>
            )}
          </div>
        </div>
      </div>
    );
  };

  if (docItem.structureMode === 'TEKS_ASLI') {
    const margins = docItem.pageMargins || {};
    const topMm = margins.topMm || 20;
    const rightMm = margins.rightMm || 20;
    const bottomMm = margins.bottomMm || 20;
    const leftMm = margins.leftMm || 22;
    const textContent = (docItem.convertedPlainText || docItem.summaryNote || '').replace(/\s+$/, '');
    const plainTables = Array.isArray(docItem.plainTextTables)
      ? docItem.plainTextTables.filter((t) => t.headers?.length > 0)
      : [];
    const plainSegments =
      plainTables.length > 0
        ? buildLegalBodySegments(textContent, plainTables)
        : [{ type: 'text' as const, text: textContent }];

    return (
      <div className="bg-white text-black mx-auto max-w-[820px] shadow-xs border border-slate-200 print:border-none print:shadow-none overflow-x-auto">
        <div
          style={{
            fontFamily: '"Courier New", "Liberation Mono", ui-monospace, SFMono-Regular, monospace',
            paddingTop: `${topMm}mm`,
            paddingRight: `${rightMm}mm`,
            paddingBottom: `${bottomMm}mm`,
            paddingLeft: `${leftMm}mm`,
          }}
          className="space-y-3"
        >
          {plainSegments.map((seg, idx) =>
            seg.type === 'table' ? (
              <div
                key={`pt-tbl-${idx}`}
                style={{
                  fontFamily: '"Bookman Old Style", "Georgia", "Times New Roman", serif',
                }}
              >
                <LegalContentTableBlock
                  caption={seg.caption}
                  headers={seg.headers}
                  rows={seg.rows}
                  hl={hlCtx}
                />
              </div>
            ) : (
              <div
                key={`pt-txt-${idx}`}
                className="text-[12.5px] leading-[1.6] whitespace-pre-wrap break-words"
                style={{ tabSize: 4 }}
              >
                {hl(seg.text)}
              </div>
            )
          )}
        </div>

        {(docItem.attachments || []).map((att, aIdx) =>
          renderAttachmentBlock(att, aIdx)
        )}
      </div>
    );
  }

  const letters = 'abcdefghijklmnopqrstuvwxyz';

  return (
    <div
      className="bg-white text-black mx-auto max-w-[820px] shadow-xs border border-slate-200 print:border-none print:shadow-none"
      style={{
        fontFamily: '"Bookman Old Style", "Georgia", "Times New Roman", serif',
      }}
    >
      {/* HALAMAN UTAMA NASKAH HUKUM */}
      <div className="px-8 sm:px-14 py-10 space-y-5">
        {/* KOP SURAT RESMI (PERSIS FORMAT PDF UPLOAD) */}
        {showKop && kopMode === 'digital' && (
          <header className="pb-2">
            <div className="flex items-center justify-between gap-4">
              <div className="w-20 shrink-0 flex items-center justify-center">
                {docItem.leftLogoUrl ? (
                  <img
                    src={docItem.leftLogoUrl}
                    alt="Logo Kiri"
                    className="w-16 h-16 object-contain"
                  />
                ) : (
                  <PasamanFallbackCrest />
                )}
              </div>

              <div className="flex-1 text-center leading-tight">
                <div className="text-[13.5px] tracking-wide uppercase font-normal">
                  {docItem.kopLine1}
                </div>
                <div className="text-[15.5px] sm:text-[16.5px] font-bold uppercase tracking-tight mt-0.5">
                  {docItem.kopLine2}
                </div>
                <div className="text-[11px] mt-1">{docItem.kopAddress}</div>
                <div className="text-[12.5px] font-semibold uppercase tracking-widest mt-0.5">
                  {docItem.kopCity}
                </div>
              </div>

              <div className="w-20 shrink-0 flex items-center justify-center">
                {rightLogo ? (
                  <img
                    src={rightLogo}
                    alt="Logo Perusahaan"
                    className="w-16 h-16 object-contain"
                  />
                ) : (
                  <TirtaSaiyoFallbackCrest />
                )}
              </div>
            </div>

            {/* Garis Ganda Kop Surat (Tebal-Tipis) */}
            <div className="mt-2.5 border-t-[2.5px] border-black pt-[2px]">
              <div className="border-t border-black" />
            </div>
          </header>
        )}

        {showKop && kopMode === 'manual' && (
          <div style={{ height: `${kopSpacingCm}cm` }} aria-hidden="true" />
        )}

        {/* BLOK JUDUL NASKAH */}
        <div className="text-center space-y-1.5 pt-1 text-[13px] leading-snug">
          <div className="uppercase">{hl(docItem.documentHeading)}</div>
          <div className="uppercase">{hl(docItem.institutionTitleLine)}</div>
          <div className="uppercase pt-1">{hl(docItem.numberLineDisplay)}</div>
          <div className="uppercase pt-2">TENTANG</div>
          <div className="uppercase pt-1 font-semibold max-w-xl mx-auto">
            {hl(docItem.titleSubject)}
          </div>
          <div className="uppercase pt-3">{hl(docItem.enactingOfficerHeading)}</div>
        </div>

        {/* KONSIDERANS: MENIMBANG, MENGINGAT, MEMPERHATIKAN */}
        <div className="space-y-3 pt-2 text-[12.5px] leading-[1.6]">
          {/* Menimbang */}
          <div className="flex items-start gap-2">
            <div className="w-28 shrink-0">Menimbang</div>
            <div className="w-3 shrink-0">:</div>
            {renderKonsideransSection(
              docItem.menimbang || [],
              docItem.menimbangTables,
              (idx) => `${letters[idx] || `${idx + 1}`}.`,
              hlCtx
            )}
          </div>

          {/* Mengingat */}
          <div className="flex items-start gap-2">
            <div className="w-28 shrink-0">Mengingat</div>
            <div className="w-3 shrink-0">:</div>
            {renderKonsideransSection(
              docItem.mengingat || [],
              docItem.mengingatTables,
              (idx) => `${idx + 1}.`,
              hlCtx
            )}
          </div>

          {/* Memperhatikan (Opsional) */}
          {((docItem.memperhatikan && docItem.memperhatikan.length > 0) ||
            (docItem.memperhatikanTables && docItem.memperhatikanTables.length > 0)) && (
            <div className="flex items-start gap-2">
              <div className="w-28 shrink-0">Memperhatikan</div>
              <div className="w-3 shrink-0">:</div>
              {renderKonsideransSection(
                docItem.memperhatikan || [],
                docItem.memperhatikanTables,
                (idx) => `${idx + 1}.`,
                hlCtx
              )}
            </div>
          )}
        </div>

        {/* MEMUTUSKAN & MENETAPKAN */}
        <div className="pt-2 space-y-3 text-[12.5px] leading-[1.6]">
          <div className="text-center uppercase tracking-wide">MEMUTUSKAN:</div>
          <div className="flex items-start gap-2">
            <div className="w-28 shrink-0">Menetapkan</div>
            <div className="w-3 shrink-0">:</div>
            <div className="flex-1 min-w-0 space-y-2">
              {(() => {
                const menTables = Array.isArray(docItem.menetapkanTables)
                  ? docItem.menetapkanTables.filter((t) => t.headers?.length > 0)
                  : [];
                const usedMen = collectReferencedTableIndices(
                  [docItem.menetapkanText || ''],
                  menTables.length
                );
                const beforeMen = menTables.filter(
                  (t, i) => !usedMen.has(i) && t.placement === 'before_text'
                );
                const afterMen = menTables.filter(
                  (t, i) => !usedMen.has(i) && t.placement !== 'before_text'
                );
                return (
                  <>
                    {beforeMen.map((tbl, idx) => (
                      <LegalContentTableBlock
                        key={`men-before-${tbl.id || idx}`}
                        caption={tbl.caption}
                        headers={tbl.headers}
                        rows={tbl.rows || []}
                        hl={hlCtx}
                      />
                    ))}
                    {renderInlineBodyWithSpecificTables(
                      docItem.menetapkanText || '',
                      menTables,
                      hlCtx,
                      'uppercase'
                    )}
                    {afterMen.map((tbl, idx) => (
                      <LegalContentTableBlock
                        key={`men-after-${tbl.id || idx}`}
                        caption={tbl.caption}
                        headers={tbl.headers}
                        rows={tbl.rows || []}
                        hl={hlCtx}
                      />
                    ))}
                  </>
                );
              })()}
            </div>
          </div>
        </div>

        {/* BATANG TUBUH: MODE BAB & PASAL (PERDIR) ATAU DIKTUM (SK DIREKTUR) */}
        {docItem.structureMode === 'BAB_PASAL' ? (
          <div className="space-y-6 pt-3">
            {(docItem.chapters || []).map((bab) => (
              <section key={bab.id} className="space-y-4">
                <div className="text-center leading-snug pt-2">
                  <div className="text-[13px] uppercase">BAB {hl(bab.babNumber)}</div>
                  <div className="text-[13px] uppercase font-semibold">{hl(bab.babTitle)}</div>
                  {bab.bagianLabel && (
                    <div className="text-[12.5px] mt-2">{hl(bab.bagianLabel)}</div>
                  )}
                </div>

                <div className="space-y-4">
                  {(bab.pasals || []).map((pasal) => (
                    <div key={pasal.id} className="space-y-2">
                      <div className="text-center text-[12.5px] font-medium">
                        Pasal {hl(pasal.pasalNumber)}
                        {pasal.pasalTitle ? <> — {hl(pasal.pasalTitle)}</> : ''}
                      </div>
                      {renderFormattedLegalLines(pasal.bodyText, pasal.tables, hlCtx)}
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ) : (
          <div className="space-y-4 pt-3 text-[12.5px] leading-[1.6]">
            {(docItem.dictums || []).map((diktum) => (
              <div key={diktum.id} className="flex items-start gap-2">
                <div className="w-28 shrink-0 uppercase">{hl(diktum.label)}</div>
                <div className="w-3 shrink-0">:</div>
                <div className="flex-1 space-y-1.5">
                  {diktum.title && (
                    <div className="font-semibold">{hl(diktum.title)}</div>
                  )}
                  {renderFormattedLegalLines(diktum.bodyText, diktum.tables, hlCtx)}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* BLOK PENETAPAN & TANDA TANGAN PENUTUP */}
        <div className="pt-6 flex justify-end text-[12.5px] leading-snug">
          <div className="w-72 text-left">
            <div>Ditetapkan di {docItem.closingLocation}</div>
            <div>pada tanggal &nbsp;&nbsp; {docItem.closingDateText}</div>
            <div className="mt-1 uppercase">{docItem.signerPositionLabel}</div>
            <div className="h-20" />
            <div className="uppercase font-medium">{docItem.signerName}</div>
            {docItem.signerNip && (
              <div className="text-[11.5px]">NIP. {docItem.signerNip}</div>
            )}
          </div>
        </div>
      </div>

      {/* HALAMAN LAMPIRAN */}
      {(docItem.attachments || []).map((att, aIdx) =>
        renderAttachmentBlock(att, aIdx)
      )}
    </div>
  );
};
