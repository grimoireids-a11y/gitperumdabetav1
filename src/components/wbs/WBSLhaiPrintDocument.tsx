import React, { useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  FileText,
} from 'lucide-react';
import {
  WBSAssignment,
  WBSReport,
  WBSResultReport,
  WBSTextAlign,
  WBSWorkPaper,
} from '../../types/audit';
import { LegalContentTable, LegalTableRow } from '../../types/legalProduct';
import { buildLegalBodySegments } from '../../lib/legalTableParser';
import { formatRupiahId } from '../../lib/riskAnalytics';

interface WBSLhaiPrintDocumentProps {
  result: WBSResultReport;
  linkedReport?: WBSReport;
  linkedAssignment?: WBSAssignment;
  linkedWorkPaper?: WBSWorkPaper;
  institutionName?: string;
}

const formatDateId = (iso?: string): string => {
  if (!iso) return '-';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
};

const getAlignClass = (align?: WBSTextAlign): string => {
  if (align === 'left') return 'text-left';
  if (align === 'center') return 'text-center';
  if (align === 'right') return 'text-right';
  return 'text-justify';
};

const isNumericLikeCell = (raw: string): boolean => {
  const s = raw.trim();
  if (!s) return false;
  return /^-?(Rp\.?\s*)?[\d.,]+(\s*(%|hari|bulan|tahun|rekening|unit))?$/i.test(s);
};

const renderInlineRich = (text: string): React.ReactNode => {
  // Supports **bold** and *italic*
  const tokens = text.split(/(\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g);
  if (tokens.length === 1) return text;
  return tokens.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
};

const renderMultilineCell = (text: string): React.ReactNode => {
  const lines = String(text || '').split('\n');
  return lines.map((line, i) => (
    <React.Fragment key={i}>
      {i > 0 && <br />}
      {renderInlineRich(line)}
    </React.Fragment>
  ));
};

const LhaiStructuredTable: React.FC<{
  caption?: string;
  headers: string[];
  rows: LegalTableRow[];
  tableCellAlignment: 'auto' | WBSTextAlign;
}> = ({ caption, headers, rows, tableCellAlignment }) => {
  return (
    <div className="my-3 overflow-x-auto">
      {caption && (
        <p className="text-[11px] font-bold text-slate-900 mb-1 text-center">
          {renderInlineRich(caption)}
        </p>
      )}
      <table className="w-full border-collapse border border-slate-500 text-[11px] leading-snug text-slate-900">
        <thead>
          <tr className="bg-slate-100 avoid-break">
            {headers.map((h, idx) => (
              <th
                key={idx}
                className="border border-slate-500 px-2.5 py-2 font-bold text-left align-top text-slate-900"
              >
                {renderMultilineCell(h)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rIdx) => {
            const firstCell = (row.cells?.[0] || '').trim().toLowerCase();
            const isTotalRow = firstCell === 'total' || firstCell === 'jumlah';
            return (
              <tr
                key={rIdx}
                className={`avoid-break ${isTotalRow ? 'bg-slate-50 font-semibold' : ''}`}
              >
                {headers.map((_, cIdx) => {
                  const val = row.cells?.[cIdx] || '';
                  let cellAlignCls = 'text-left';
                  if (tableCellAlignment === 'auto') {
                    cellAlignCls = isNumericLikeCell(val)
                      ? 'text-right font-mono tabular-nums'
                      : val.length > 48
                      ? 'text-justify'
                      : 'text-left';
                  } else {
                    cellAlignCls = getAlignClass(tableCellAlignment);
                  }
                  return (
                    <td
                      key={cIdx}
                      className={`border border-slate-500 px-2.5 py-1.5 align-top break-words ${cellAlignCls}`}
                    >
                      {renderMultilineCell(val)}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

const renderProseAndLists = (
  text: string,
  align: WBSTextAlign
): React.ReactNode => {
  const alignCls = getAlignClass(align);
  const rawBlocks = text.split(/\n\s*\n/).filter((b) => b.trim().length > 0);

  return rawBlocks.map((block, bIdx) => {
    const lines = block
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);

    // Check if lines are numbered items like "1. ..." or bulleted "- ..."
    const elements: React.ReactNode[] = [];
    let currentListItems: Array<{ marker: string; content: string }> = [];

    const flushList = (keySuffix: number) => {
      if (currentListItems.length === 0) return;
      elements.push(
        <div key={`list-${bIdx}-${keySuffix}`} className="space-y-1.5 pl-2">
          {currentListItems.map((item, i) => (
            <div key={i} className="flex items-start gap-2.5">
              <span className="font-normal shrink-0 min-w-[20px] text-right font-mono text-[11px] pt-[1px]">
                {item.marker}
              </span>
              <div className={`flex-1 leading-relaxed ${alignCls}`}>
                {renderInlineRich(item.content)}
              </div>
            </div>
          ))}
        </div>
      );
      currentListItems = [];
    };

    lines.forEach((line, lIdx) => {
      const trimmed = line.trim();
      const numMatch = trimmed.match(/^(\d+\.)\s+(.+)$/);
      const alphaMatch = trimmed.match(/^([a-z]\.)\s+(.+)$/);
      const bulletMatch = trimmed.match(/^([-•])\s+(.+)$/);

      if (numMatch) {
        currentListItems.push({ marker: numMatch[1], content: numMatch[2] });
      } else if (alphaMatch) {
        currentListItems.push({ marker: alphaMatch[1], content: alphaMatch[2] });
      } else if (bulletMatch) {
        currentListItems.push({ marker: '•', content: bulletMatch[2] });
      } else {
        flushList(lIdx);
        elements.push(
          <p key={`p-${bIdx}-${lIdx}`} className={`leading-relaxed ${alignCls}`}>
            {renderInlineRich(trimmed)}
          </p>
        );
      }
    });
    flushList(lines.length);

    return (
      <div key={bIdx} className="space-y-2">
        {elements}
      </div>
    );
  });
};

const RichSectionWithTables: React.FC<{
  text?: string;
  tables?: LegalContentTable[];
  align: WBSTextAlign;
  tableCellAlignment: 'auto' | WBSTextAlign;
}> = ({ text = '', tables, align, tableCellAlignment }) => {
  const segments = buildLegalBodySegments(text, tables);
  if (segments.length === 0 && !text.trim()) return null;

  return (
    <div className="space-y-2.5">
      {segments.map((seg, idx) => {
        if (seg.type === 'table') {
          return (
            <LhaiStructuredTable
              key={`tbl-${idx}`}
              caption={seg.caption}
              headers={seg.headers}
              rows={seg.rows}
              tableCellAlignment={tableCellAlignment}
            />
          );
        }
        return (
          <React.Fragment key={`txt-${idx}`}>
            {renderProseAndLists(seg.text, align)}
          </React.Fragment>
        );
      })}
    </div>
  );
};

export const WBSLhaiPrintDocument: React.FC<WBSLhaiPrintDocumentProps> = ({
  result,
  linkedReport,
  linkedAssignment,
  linkedWorkPaper,
  institutionName = 'Perusahaan Umum Daerah Air Minum Tirta Saiyo Kabupaten Pasaman',
}) => {
  const [liveAlign, setLiveAlign] = useState<WBSTextAlign>(
    result.textAlignment || 'justify'
  );
  const [liveTableAlign, setLiveTableAlign] = useState<'auto' | WBSTextAlign>(
    result.tableCellAlignment || 'auto'
  );
  const [livePageBreaks, setLivePageBreaks] = useState<boolean>(
    result.chapterPageBreaks !== false
  );

  const sectionAlign = (key: string): WBSTextAlign =>
    result.sectionAlignments?.[key] || liveAlign;

  const pageBreakCls = livePageBreaks ? 'page-break-before' : 'pt-4 border-t border-slate-200';

  const statusLabel = result.syncedFindingNumber
    ? `Menjadi Temuan 5C (${result.syncedFindingNumber}) — ${result.proofConclusion.toUpperCase()}`
    : `${result.proofConclusion.toUpperCase()}`;

  const kkaInfo = linkedWorkPaper
    ? `${linkedWorkPaper.kkaNumber} (Status: ${linkedWorkPaper.status})`
    : result.wbsWorkPaperNumber || '-';

  const stInfo = linkedAssignment
    ? `${linkedAssignment.letterNumber} (Tanggal ${formatDateId(linkedAssignment.letterDate)})`
    : result.wbsAssignmentNumber || '-';

  const recRows =
    result.recommendationRows && result.recommendationRows.length > 0
      ? result.recommendationRows
      : result.recommendationText
      ? [
          {
            id: 'rec-default',
            pic: result.recommendationPic || result.unitName,
            description: result.recommendationText,
            legalBasis: 'Ketentuan Peraturan Perusahaan & SOP Terkait',
            targetTimeline: result.recommendationTargetDate
              ? `Maks. s.d. ${formatDateId(result.recommendationTargetDate)}`
              : 'Segera',
          },
        ]
      : [];

  return (
    <div className="space-y-5 text-xs text-slate-900 leading-relaxed font-sans">
      {/* Live Print-Hidden Formatting Toolbar */}
      <div className="no-print print:hidden bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-emerald-700 shrink-0" />
          <span className="text-xs font-bold text-slate-800">
            Format Cetak LHAI WBS (Pratinjau — Tidak Ikut Tercetak):
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Paragraph alignment switcher */}
          <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-lg p-0.5">
            {(
              [
                { id: 'justify', label: 'Rata Kiri-Kanan', icon: AlignJustify },
                { id: 'left', label: 'Kiri', icon: AlignLeft },
                { id: 'center', label: 'Tengah', icon: AlignCenter },
                { id: 'right', label: 'Kanan', icon: AlignRight },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = liveAlign === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLiveAlign(opt.id)}
                  className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-emerald-700 text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <select
            value={liveTableAlign}
            onChange={(e) => setLiveTableAlign(e.target.value as 'auto' | WBSTextAlign)}
            className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-[11px] font-semibold text-slate-700"
            title="Perataan isi sel tabel"
          >
            <option value="auto">Tabel: Otomatis (Teks Justify, Angka Kanan)</option>
            <option value="justify">Tabel: Semua Rata Kiri-Kanan</option>
            <option value="left">Tabel: Semua Rata Kiri</option>
            <option value="center">Tabel: Semua Rata Tengah</option>
            <option value="right">Tabel: Semua Rata Kanan</option>
          </select>

          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={livePageBreaks}
              onChange={(e) => setLivePageBreaks(e.target.checked)}
              className="rounded border-slate-300 text-emerald-700"
            />
            <span>Pisah Halaman per BAB</span>
          </label>
        </div>
      </div>

      {/* ================================================================= */}
      {/* HALAMAN 1: JUDUL RESMI & TABEL ATRIBUT DOKUMEN (STANDARD LHAI)    */}
      {/* ================================================================= */}
      <div className="space-y-3">
        <div className="space-y-1 text-left">
          <h1 className="text-sm font-bold text-slate-950 uppercase tracking-wide">
            LAPORAN HASIL AUDIT INVESTIGATIF (LHAI)
          </h1>
          <h2 className="text-xs font-semibold text-slate-900 uppercase">
            PENANGANAN PENGADUAN <em>WHISTLEBLOWING SYSTEM</em> (WBS)
          </h2>
          <p className="text-xs font-semibold text-slate-900 uppercase">
            {result.title.toUpperCase().startsWith('ATAS ')
              ? result.title.toUpperCase()
              : `ATAS ${result.title.toUpperCase()}`}
          </p>
        </div>

        <table className="w-full border-collapse border border-slate-400 text-xs">
          <thead>
            <tr className="bg-slate-50">
              <th className="border border-slate-400 px-3 py-2 text-left font-semibold w-52 text-slate-900">
                Atribut Dokumen
              </th>
              <th className="border border-slate-400 px-3 py-2 text-left font-semibold text-slate-900">
                Keterangan
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-slate-400 px-3 py-2 align-top font-medium">
                Nomor Laporan
              </td>
              <td className="border border-slate-400 px-3 py-2 align-top font-mono font-semibold">
                {result.reportNumber}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-3 py-2 align-top font-medium">
                Tanggal Laporan
              </td>
              <td className="border border-slate-400 px-3 py-2 align-top">
                {formatDateId(result.reportDate)}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-3 py-2 align-top font-medium">
                Klasifikasi Dokumen
              </td>
              <td className="border border-slate-400 px-3 py-2 align-top font-bold text-red-700 text-sm tracking-wide uppercase">
                {result.documentClassification || 'RAHASIA — DISTRIBUSI TERBATAS'}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-3 py-2 align-top font-medium">
                Ditujukan Kepada
              </td>
              <td className="border border-slate-400 px-3 py-2 align-top">
                {result.addressedTo || `Direktur ${institutionName}`}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-3 py-2 align-top font-medium">
                Nomor Tiket Register WBS
              </td>
              <td className="border border-slate-400 px-3 py-2 align-top font-mono">
                {result.ticketNumber}
              </td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-3 py-2 align-top font-medium">
                Nomor Surat Perintah Tugas
              </td>
              <td className="border border-slate-400 px-3 py-2 align-top">{stInfo}</td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-3 py-2 align-top font-medium">
                Nomor Kertas Kerja Audit
              </td>
              <td className="border border-slate-400 px-3 py-2 align-top">{kkaInfo}</td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-3 py-2 align-top font-medium">
                Kategori Pelanggaran
              </td>
              <td className="border border-slate-400 px-3 py-2 align-top">{result.category}</td>
            </tr>
            <tr>
              <td className="border border-slate-400 px-3 py-2 align-top font-medium">
                Status Penanganan
              </td>
              <td className="border border-slate-400 px-3 py-2 align-top font-semibold">
                {statusLabel}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* ================================================================= */}
      {/* BAB I: RINGKASAN EKSEKUTIF                                        */}
      {/* ================================================================= */}
      <section className={`space-y-3 ${pageBreakCls}`}>
        <div className="text-center space-y-0.5 pb-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-950">BAB I</h2>
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-950">
            RINGKASAN EKSEKUTIF
          </h3>
        </div>
        <RichSectionWithTables
          text={result.executiveSummary}
          tables={result.executiveSummaryTables}
          align={sectionAlign('bab1')}
          tableCellAlignment={liveTableAlign}
        />
      </section>

      {/* ================================================================= */}
      {/* BAB II: PENDAHULUAN                                             */}
      {/* ================================================================= */}
      <section className={`space-y-4 ${pageBreakCls}`}>
        <div className="text-center space-y-0.5 pb-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-950">BAB II</h2>
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-950">
            PENDAHULUAN
          </h3>
        </div>

        {result.legalBasis?.trim() && (
          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-slate-950">
              2.1 Dasar Hukum dan Dasar Penugasan
            </h4>
            <RichSectionWithTables
              text={result.legalBasis}
              align={sectionAlign('bab2_legal')}
              tableCellAlignment={liveTableAlign}
            />
          </div>
        )}

        {result.objectiveAndScope?.trim() && (
          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-slate-950">
              2.2 Tujuan dan Ruang Lingkup Audit
            </h4>
            <RichSectionWithTables
              text={result.objectiveAndScope}
              align={sectionAlign('bab2_scope')}
              tableCellAlignment={liveTableAlign}
            />
          </div>
        )}

        {result.methodologyAndScopeLimitation?.trim() && (
          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-slate-950">
              2.3 Metodologi, Prosedur, dan Pembatasan Ruang Lingkup (<em>Scope Limitation</em>)
            </h4>
            <RichSectionWithTables
              text={result.methodologyAndScopeLimitation}
              align={sectionAlign('bab2_method')}
              tableCellAlignment={liveTableAlign}
            />
          </div>
        )}

        {result.teamAndConfidentiality?.trim() && (
          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-slate-950">
              2.4 Susunan Tim Pemeriksa dan Kerahasiaan
            </h4>
            <RichSectionWithTables
              text={result.teamAndConfidentiality}
              align={sectionAlign('bab2_team')}
              tableCellAlignment={liveTableAlign}
            />
          </div>
        )}

        {result.bab2Tables && result.bab2Tables.length > 0 && (
          <div className="space-y-2">
            {result.bab2Tables.map((tbl) => (
              <LhaiStructuredTable
                key={tbl.id}
                caption={tbl.caption}
                headers={tbl.headers}
                rows={tbl.rows}
                tableCellAlignment={liveTableAlign}
              />
            ))}
          </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* BAB III: URAIAN FAKTA, KRONOLOGI, DAN HASIL PENGUJIAN BUKTI       */}
      {/* ================================================================= */}
      <section className={`space-y-4 ${pageBreakCls}`}>
        <div className="text-center space-y-0.5 pb-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-950">BAB III</h2>
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-950">
            URAIAN FAKTA, KRONOLOGI, DAN HASIL PENGUJIAN BUKTI
          </h3>
        </div>

        {(result.chronology5W1H?.trim() || linkedReport?.chronology) && (
          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-slate-950">
              3.1 Kronologi Pengaduan dan Fakta Lapangan
            </h4>
            <RichSectionWithTables
              text={result.chronology5W1H?.trim() || linkedReport?.chronology || ''}
              align={sectionAlign('bab3_chrono')}
              tableCellAlignment={liveTableAlign}
            />
          </div>
        )}

        {(result.examinationFacts?.trim() ||
          (result.examinationTables && result.examinationTables.length > 0)) && (
          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-slate-950">
              3.2 Hasil Pengujian Komparatif Data dan Bukti Pemeriksaan
            </h4>
            <RichSectionWithTables
              text={result.examinationFacts}
              tables={result.examinationTables}
              align={sectionAlign('bab3_facts')}
              tableCellAlignment={liveTableAlign}
            />
          </div>
        )}

        {(result.patternAnalysis?.trim() ||
          (result.patternAnalysisTables && result.patternAnalysisTables.length > 0)) && (
          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-slate-950">
              3.3 Analisis Pola Penyimpangan dan Distribusi Keterlambatan / Anomali
            </h4>
            <RichSectionWithTables
              text={result.patternAnalysis}
              tables={result.patternAnalysisTables}
              align={sectionAlign('bab3_pattern')}
              tableCellAlignment={liveTableAlign}
            />
          </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* BAB IV: PEMBAHASAN TEMUAN AUDIT (KERANGKA 5C)                     */}
      {/* ================================================================= */}
      <section className={`space-y-4 ${pageBreakCls}`}>
        <div className="text-center space-y-0.5 pb-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-950">BAB IV</h2>
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-950">
            PEMBAHASAN TEMUAN AUDIT (KERANGKA 5C)
          </h3>
        </div>

        <div className="space-y-1.5">
          <h4 className="text-xs font-bold text-slate-950">
            4.1 Kondisi (<em>Condition</em>)
          </h4>
          <RichSectionWithTables
            text={result.condition}
            align={sectionAlign('bab4_cond')}
            tableCellAlignment={liveTableAlign}
          />
        </div>

        <div className="space-y-1.5">
          <h4 className="text-xs font-bold text-slate-950">
            4.2 Kriteria (<em>Criteria</em>)
          </h4>
          <RichSectionWithTables
            text={result.criteria}
            align={sectionAlign('bab4_crit')}
            tableCellAlignment={liveTableAlign}
          />
        </div>

        <div className="space-y-1.5">
          <h4 className="text-xs font-bold text-slate-950">
            4.3 Sebab (<em>Cause</em>)
          </h4>
          <RichSectionWithTables
            text={result.cause}
            align={sectionAlign('bab4_cause')}
            tableCellAlignment={liveTableAlign}
          />
        </div>

        <div className="space-y-1.5">
          <h4 className="text-xs font-bold text-slate-950">
            4.4 Akibat (<em>Effect</em>)
          </h4>
          <RichSectionWithTables
            text={result.consequence}
            align={sectionAlign('bab4_effect')}
            tableCellAlignment={liveTableAlign}
          />
          {result.potentialLoss > 0 && (
            <p className={`text-[11px] font-semibold text-slate-800 ${sectionAlign('bab4_effect') === 'justify' ? 'text-justify' : getAlignClass(sectionAlign('bab4_effect'))}`}>
              Estimasi Nilai Indikasi Kerugian / Penyimpangan Keuangan:{' '}
              <span className="font-mono font-bold text-rose-800">
                {formatRupiahId(result.potentialLoss)}
              </span>
            </p>
          )}
        </div>

        {result.auditorAnalysis?.trim() && (
          <div className="space-y-1.5">
            <h4 className="text-xs font-bold text-slate-950">
              4.5 Analisis Yuridis Pembuktian dan Opsi Sanksi
            </h4>
            <RichSectionWithTables
              text={result.auditorAnalysis}
              tables={result.bab4Tables}
              align={sectionAlign('bab4_legal')}
              tableCellAlignment={liveTableAlign}
            />
          </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* BAB V: SIMPULAN DAN REKOMENDASI                                   */}
      {/* ================================================================= */}
      <section className={`space-y-4 ${pageBreakCls}`}>
        <div className="text-center space-y-0.5 pb-1">
          <h2 className="text-xs font-bold uppercase tracking-wider text-slate-950">BAB V</h2>
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-950">
            SIMPULAN DAN REKOMENDASI
          </h3>
        </div>

        <div className="space-y-1.5">
          <h4 className="text-xs font-bold text-slate-950">
            5.1 Simpulan Audit Investigatif
          </h4>
          <RichSectionWithTables
            text={
              result.conclusions?.trim() ||
              `1. Pengaduan WBS Nomor Tiket ${result.ticketNumber} pada ${result.unitName} dinyatakan ${result.proofConclusion.toUpperCase()}.\n2. Nilai indikasi kerugian/penyimpangan keuangan yang teridentifikasi sebesar ${formatRupiahId(result.potentialLoss || 0)}.`
            }
            align={sectionAlign('bab5_conc')}
            tableCellAlignment={liveTableAlign}
          />
        </div>

        <div className="space-y-2">
          <h4 className="text-xs font-bold text-slate-950">5.2 Rekomendasi</h4>
          <p className={getAlignClass(sectionAlign('bab5_rec'))}>
            Satuan Pengawasan Intern merekomendasikan langkah tindak lanjut terukur kepada Manajemen sebagai berikut:
          </p>

          {recRows.length > 0 && (
            <table className="w-full border-collapse border border-slate-500 text-[11px] leading-snug text-slate-900">
              <thead>
                <tr className="bg-slate-100 avoid-break">
                  <th className="border border-slate-500 px-2 py-2 text-center w-9 font-bold">
                    No.
                  </th>
                  <th className="border border-slate-500 px-2.5 py-2 text-left w-36 font-bold">
                    Sasaran / Pihak Penanggung Jawab
                  </th>
                  <th className="border border-slate-500 px-2.5 py-2 text-left font-bold">
                    Uraian Rekomendasi Tindak Lanjut
                  </th>
                  <th className="border border-slate-500 px-2.5 py-2 text-left w-36 font-bold">
                    Dasar Acuan
                  </th>
                  <th className="border border-slate-500 px-2.5 py-2 text-left w-28 font-bold">
                    Target Waktu
                  </th>
                </tr>
              </thead>
              <tbody>
                {recRows.map((row, idx) => (
                  <tr key={row.id || idx} className="avoid-break">
                    <td className="border border-slate-500 px-2 py-2 text-center align-top font-mono">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-500 px-2.5 py-2 text-left align-top">
                      {renderMultilineCell(row.pic)}
                    </td>
                    <td
                      className={`border border-slate-500 px-2.5 py-2 align-top ${
                        liveTableAlign === 'auto'
                          ? 'text-justify'
                          : getAlignClass(liveTableAlign)
                      }`}
                    >
                      {renderMultilineCell(row.description)}
                    </td>
                    <td className="border border-slate-500 px-2.5 py-2 text-left align-top">
                      {renderMultilineCell(row.legalBasis)}
                    </td>
                    <td className="border border-slate-500 px-2.5 py-2 text-left align-top">
                      {renderMultilineCell(row.targetTimeline)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {result.bab5Tables && result.bab5Tables.length > 0 && (
            <div className="space-y-2 pt-1">
              {result.bab5Tables.map((tbl) => (
                <LhaiStructuredTable
                  key={tbl.id}
                  caption={tbl.caption}
                  headers={tbl.headers}
                  rows={tbl.rows}
                  tableCellAlignment={liveTableAlign}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ================================================================= */}
      {/* PENUTUP DAN LEMBAR PENGESAHAN                                     */}
      {/* ================================================================= */}
      <section className={`space-y-3 ${pageBreakCls}`}>
        <div className="text-center pb-1">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-950">
            PENUTUP DAN LEMBAR PENGESAHAN
          </h3>
        </div>
        <p className={`leading-relaxed ${getAlignClass(sectionAlign('closing'))}`}>
          {renderInlineRich(
            result.closingStatement?.trim() ||
              `Demikian Laporan Hasil Audit Investigatif ini disusun secara objektif, independen, dan dapat dipertanggungjawabkan untuk menjadi bahan pertimbangan pengambilan keputusan Direktur ${institutionName}. Seluruh isi laporan bersifat RAHASIA dan hanya diperuntukkan bagi pihak yang berwenang.`
          )}
        </p>
      </section>
    </div>
  );
};

interface WBSLhaiAfterSignatureFooterProps {
  result: WBSResultReport;
  linkedAssignment?: WBSAssignment;
  linkedWorkPaper?: WBSWorkPaper;
}

export const WBSLhaiAfterSignatureFooter: React.FC<WBSLhaiAfterSignatureFooterProps> = ({
  result,
  linkedAssignment,
  linkedWorkPaper,
}) => {
  const defaultAttachments = [
    linkedAssignment
      ? `Lampiran 1: Surat Perintah Tugas Penanganan WBS Nomor ${linkedAssignment.letterNumber} tanggal ${formatDateId(linkedAssignment.letterDate)}.`
      : result.wbsAssignmentNumber
      ? `Lampiran 1: Surat Perintah Tugas Penanganan WBS Nomor ${result.wbsAssignmentNumber}.`
      : 'Lampiran 1: Surat Perintah Tugas Penanganan WBS.',
    `Lampiran 2: Resume Laporan Pengaduan WBS Nomor LAMP-ST/${result.ticketNumber}.`,
    linkedWorkPaper
      ? `Lampiran 3: Kertas Kerja Pemeriksaan WBS Nomor ${linkedWorkPaper.kkaNumber} (Status: ${linkedWorkPaper.status}).`
      : 'Lampiran 3: Kertas Kerja Pemeriksaan WBS (KKA WBS).',
  ];

  const attachments =
    result.attachmentList && result.attachmentList.filter((a) => a.trim()).length > 0
      ? result.attachmentList.filter((a) => a.trim())
      : defaultAttachments;

  const ccList =
    result.ccRecipients && result.ccRecipients.filter((c) => c.trim()).length > 0
      ? result.ccRecipients.filter((c) => c.trim())
      : ['Dewan Pengawas'];

  return (
    <div className="space-y-6 text-xs text-slate-900 leading-relaxed avoid-break">
      {/* Daftar Lampiran */}
      <div className="space-y-1.5">
        <h4 className="text-xs font-bold uppercase text-slate-950">DAFTAR LAMPIRAN</h4>
        <div className="space-y-1 pl-2">
          {attachments.map((item, idx) => (
            <div key={idx} className="flex items-start gap-2">
              <span className="font-mono text-[11px] min-w-[18px] text-right">{idx + 1}.</span>
              <span className="flex-1 text-justify">{renderInlineRich(item)}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Tembusan */}
      <div className="space-y-1 pt-2">
        <p className="font-semibold text-slate-900">Tembusan :</p>
        <div className="space-y-0.5 pl-2">
          {ccList.map((cc, idx) => (
            <div key={idx} className="flex items-start gap-2">
              <span className="font-mono text-[11px] min-w-[18px] text-right">{idx + 1}.</span>
              <span>{cc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
