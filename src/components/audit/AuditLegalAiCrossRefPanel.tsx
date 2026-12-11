import React, { useState, useEffect, useMemo } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import {
  Sparkles,
  Scale,
  BookOpen,
  CheckCircle2,
  Copy,
  Check,
  Loader2,
  X,
  AlertCircle,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  ArrowDownToLine,
  Link2,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { LegalProductDocument } from '../../types/legalProduct';
import { SOPDocument } from '../../types/sop';
import { Regulation } from '../../types/audit';
import {
  AuditLegalAiResult,
  AuditReportAiType,
  LegalCorpusItem,
  buildLegalCorpus,
  selectRelevantLegalCorpus,
  requestAuditLegalAssist,
} from '../../lib/legalAiContext';

export interface AuditLegalAiApplyPayload {
  legalBasisNarrative: string;
  enrichedAnalysis: string;
  executiveSummaryAddition: string;
  strategicRecommendations: string;
  complianceMatrixText: string;
  result: AuditLegalAiResult;
}

interface AuditLegalAiCrossRefPanelProps {
  reportType: AuditReportAiType;
  reportTitle: string;
  reportNumber?: string;
  unitName?: string;
  periodLabel?: string;
  contextSummary: string;
  findingsSummary?: string;
  buttonLabel?: string;
  buttonVariant?: 'primary' | 'secondary' | 'compact';
  externalCorpus?: LegalCorpusItem[];
  onApplyLegalBasis?: (text: string, result: AuditLegalAiResult) => void;
  onApplyAnalysis?: (text: string, result: AuditLegalAiResult) => void;
  onApplyExecutiveSummary?: (text: string, result: AuditLegalAiResult) => void;
  onApplyRecommendations?: (text: string, result: AuditLegalAiResult) => void;
  onApplyAll?: (payload: AuditLegalAiApplyPayload) => void;
  legalBasisLabel?: string;
  analysisLabel?: string;
  executiveSummaryLabel?: string;
  recommendationsLabel?: string;
}

function getComplianceBadgeClass(status: string): string {
  switch (status) {
    case 'Patuh':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'Perlu Perhatian':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'Indikasi Penyimpangan':
      return 'bg-rose-100 text-rose-800 border-rose-200';
    default:
      return 'bg-sky-100 text-sky-800 border-sky-200';
  }
}

export function formatComplianceMatrixAsText(result: AuditLegalAiResult): string {
  if (!result.complianceMapping?.length) return '';
  const lines = result.complianceMapping.map(
    (m, i) =>
      `${i + 1}. ${m.docNumber} — ${m.docTitle} (${m.docType})\n` +
      `   • Klausul/Langkah Relevan: ${m.relevantClause}\n` +
      `   • Status Kepatuhan: ${m.complianceStatus}\n` +
      `   • Relevansi Audit: ${m.auditRelevance}\n` +
      `   • Rekomendasi: ${m.recommendation}`
  );
  return `MATRIKS KETERKAITAN PRODUK HUKUM, PEDOMAN & SOP:\n${lines.join('\n')}`;
}

export const AuditLegalAiCrossRefPanel: React.FC<AuditLegalAiCrossRefPanelProps> = ({
  reportType,
  reportTitle,
  reportNumber,
  unitName,
  periodLabel,
  contextSummary,
  findingsSummary,
  buttonLabel = 'AI Kaitan Produk Hukum & SOP',
  buttonVariant = 'primary',
  externalCorpus,
  onApplyLegalBasis,
  onApplyAnalysis,
  onApplyExecutiveSummary,
  onApplyRecommendations,
  onApplyAll,
  legalBasisLabel = 'Dasar Hukum & Kriteria',
  analysisLabel = 'Analisis Kepatuhan & SPI',
  executiveSummaryLabel = 'Ringkasan Eksekutif',
  recommendationsLabel = 'Rekomendasi Strategis',
}) => {
  const [isOpen, setIsOpen] = useState(false);

  // Lazy Firestore subscriptions when externalCorpus is not passed
  const [legalProducts, setLegalProducts] = useState<LegalProductDocument[]>([]);
  const [sopDocs, setSopDocs] = useState<SOPDocument[]>([]);
  const [regulations, setRegulations] = useState<Regulation[]>([]);

  const [customFocus, setCustomFocus] = useState('');
  const [pinnedIds, setPinnedIds] = useState<string[]>([]);
  const [showPinList, setShowPinList] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AuditLegalAiResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [appliedBanner, setAppliedBanner] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || externalCorpus) return;

    const unsubLp = onSnapshot(collection(db, 'legal_products'), (snap) => {
      setLegalProducts(
        snap.docs.map((d) => ({ id: d.id, ...d.data() } as LegalProductDocument))
      );
    });
    const unsubSop = onSnapshot(collection(db, 'sop_documents'), (snap) => {
      setSopDocs(snap.docs.map((d) => ({ id: d.id, ...d.data() } as SOPDocument)));
    });
    const unsubReg = onSnapshot(collection(db, 'regulations'), (snap) => {
      setRegulations(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Regulation)));
    });

    return () => {
      unsubLp();
      unsubSop();
      unsubReg();
    };
  }, [isOpen, externalCorpus]);

  const corpus = useMemo(() => {
    if (externalCorpus) return externalCorpus;
    return buildLegalCorpus(legalProducts, sopDocs, regulations);
  }, [externalCorpus, legalProducts, sopDocs, regulations]);

  const counts = useMemo(() => {
    let legalCount = 0;
    let sopCount = 0;
    let regCount = 0;
    corpus.forEach((c) => {
      if (c.sourceType === 'SOP') sopCount++;
      else if (c.sourceType === 'LEGAL_PRODUCT') legalCount++;
      else regCount++;
    });
    return { legalCount, sopCount, regCount, total: corpus.length };
  }, [corpus]);

  const togglePin = (id: string) => {
    setPinnedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleRunAi = async () => {
    setErrorMsg(null);
    setAppliedBanner(null);
    setIsLoading(true);
    try {
      const queryText = [
        reportTitle,
        reportNumber,
        unitName,
        periodLabel,
        contextSummary,
        findingsSummary,
        customFocus,
      ]
        .filter(Boolean)
        .join(' ');

      const selectedCorpus = selectRelevantLegalCorpus(corpus, queryText, {
        pinnedIds,
        maxDetailed: 14,
      });

      const aiRes = await requestAuditLegalAssist({
        reportType,
        reportTitle: reportTitle || 'Laporan Audit SPI',
        reportNumber,
        unitName,
        periodLabel,
        contextSummary: contextSummary || reportTitle || 'Laporan pengawasan intern BUMD',
        findingsSummary,
        customFocus: customFocus.trim() || undefined,
        corpus: selectedCorpus,
      });

      setResult(aiRes);
    } catch (err: any) {
      console.error('Audit Legal AI Error:', err);
      setErrorMsg(
        err?.message ||
          'Gagal menganalisis keterkaitan Produk Hukum & SOP dengan AI. Silakan coba lagi.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const triggerAppliedNotice = (msg: string) => {
    setAppliedBanner(msg);
    setTimeout(() => setAppliedBanner(null), 3500);
  };

  const handleApplyAllClick = () => {
    if (!result) return;
    const matrixText = formatComplianceMatrixAsText(result);
    if (onApplyAll) {
      onApplyAll({
        legalBasisNarrative: result.legalBasisNarrative,
        enrichedAnalysis: result.enrichedAnalysis,
        executiveSummaryAddition: result.executiveSummaryAddition,
        strategicRecommendations: result.strategicRecommendations,
        complianceMatrixText: matrixText,
        result,
      });
    } else {
      onApplyLegalBasis?.(result.legalBasisNarrative, result);
      onApplyAnalysis?.(
        `${result.enrichedAnalysis}${matrixText ? `\n\n${matrixText}` : ''}`,
        result
      );
      onApplyExecutiveSummary?.(result.executiveSummaryAddition, result);
      onApplyRecommendations?.(result.strategicRecommendations, result);
    }
    triggerAppliedNotice(
      'Seluruh hasil analisis keterkaitan Produk Hukum & SOP berhasil diterapkan ke formulir laporan.'
    );
  };

  const btnClasses =
    buttonVariant === 'primary'
      ? 'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0d3824] to-[#1d4ed8] hover:from-[#09291a] hover:to-[#1e40af] rounded-lg shadow-xs transition-all'
      : buttonVariant === 'compact'
      ? 'inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-indigo-900 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors'
      : 'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-emerald-950 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors';

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={btnClasses}
        title="Analisis AI mengkaitkan laporan audit ini dengan seluruh Produk Hukum, Pedoman & SOP yang sudah diinput di aplikasi"
      >
        <Sparkles
          className={`w-3.5 h-3.5 ${
            buttonVariant === 'primary' ? 'text-amber-300' : 'text-indigo-600'
          }`}
        />
        <span>{buttonLabel}</span>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 bg-slate-900/65 backdrop-blur-xs">
          <div className="w-full max-w-4xl max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden text-left">
            {/* Header */}
            <div className="px-5 py-4 bg-gradient-to-r from-[#0d3824] via-[#114e33] to-[#1d4ed8] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-extrabold flex items-center gap-2">
                  <Scale className="w-4 h-4 text-amber-300" />
                  Asisten AI Keterkaitan Produk Hukum, Pedoman & SOP
                </h3>
                <p className="text-[11px] text-emerald-100/90 mt-0.5 line-clamp-1">
                  {reportTitle || 'Laporan Audit SPI'}
                  {unitName ? ` · ${unitName}` : ''}
                  {periodLabel ? ` · ${periodLabel}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-white/80 hover:text-white hover:bg-white/15 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
              {/* Connected Corpus Strip */}
              <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2.5">
                  <Link2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold text-emerald-950">
                      Basis Pengetahuan Hukum Aplikasi Terhubung ({counts.total} Dokumen)
                    </p>
                    <p className="text-[11px] text-emerald-900/80 mt-0.5">
                      <strong>{counts.legalCount}</strong> Produk Hukum & Pedoman ·{' '}
                      <strong>{counts.sopCount}</strong> SOP PermenPAN-RB ·{' '}
                      <strong>{counts.regCount}</strong> Katalog Regulasi SPI
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowPinList((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-emerald-300 rounded-lg text-[11px] font-bold text-emerald-900 hover:bg-emerald-50 shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Pin Dokumen Prioritas ({pinnedIds.length})</span>
                  {showPinList ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {showPinList && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl max-h-44 overflow-y-auto space-y-1.5">
                  <p className="text-[10px] font-bold text-slate-500">
                    Centang Produk Hukum, Pedoman, atau SOP tertentu agar wajib dibahas AI dalam
                    laporan ini:
                  </p>
                  {corpus.length === 0 ? (
                    <p className="text-[11px] text-slate-400">
                      Belum ada Produk Hukum atau SOP yang diinput di aplikasi.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {corpus.map((docItem) => {
                        const checked = pinnedIds.includes(docItem.id);
                        return (
                          <label
                            key={docItem.id}
                            className={`flex items-start gap-2 p-1.5 rounded border text-[11px] cursor-pointer ${
                              checked
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                                : 'bg-white border-slate-200 text-slate-700'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => togglePin(docItem.id)}
                              className="mt-0.5 accent-emerald-700"
                            />
                            <span className="leading-tight">
                              <strong className="font-mono text-[10px]">
                                {docItem.docNumber}
                              </strong>{' '}
                              <span className="text-[10px] text-slate-500">
                                ({docItem.categoryLabel})
                              </span>
                              <br />
                              {docItem.title}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Prompt Controls */}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={customFocus}
                  onChange={(e) => setCustomFocus(e.target.value)}
                  placeholder="Arahan fokus khusus (opsional), misal: kaitkan dengan SOP Penagihan, Perdir Pengadaan & PP 54/2017..."
                  className="flex-1 px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
                />
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleRunAi}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-extrabold text-white bg-gradient-to-r from-[#0d3824] to-[#1d4ed8] hover:from-[#09291a] hover:to-[#1e40af] disabled:opacity-60 rounded-xl shadow-sm shrink-0"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>AI Menganalisis...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-amber-300" />
                      <span>
                        {result
                          ? 'Analisis Ulang dengan AI'
                          : 'Analisis & Kaitkan Produk Hukum'}
                      </span>
                    </>
                  )}
                </button>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {appliedBanner && (
                <div className="p-3 rounded-xl bg-emerald-100 border border-emerald-300 text-emerald-950 font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{appliedBanner}</span>
                </div>
              )}

              {/* Results */}
              {result && (
                <div className="space-y-4 pt-1">
                  {/* Apply All Banner */}
                  {(onApplyAll ||
                    onApplyLegalBasis ||
                    onApplyAnalysis ||
                    onApplyExecutiveSummary ||
                    onApplyRecommendations) && (
                    <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="text-indigo-950">
                        <p className="font-extrabold">
                          Analisis AI Selesai — {result.complianceMapping?.length || 0} Produk
                          Hukum / Pedoman / SOP Dikaitkan
                        </p>
                        <p className="text-[11px] text-indigo-800/80">
                          Terapkan langsung seluruh hasil ke kolom laporan audit atau pilih bagian
                          tertentu di bawah ini.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleApplyAllClick}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-extrabold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-xs shrink-0"
                      >
                        <ArrowDownToLine className="w-3.5 h-3.5" />
                        <span>Terapkan Semua ke Laporan</span>
                      </button>
                    </div>
                  )}

                  {/* 1. Compliance Mapping Table */}
                  {result.complianceMapping && result.complianceMapping.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h4 className="font-extrabold text-slate-900 flex items-center gap-1.5">
                          <BookOpen className="w-4 h-4 text-emerald-700" />
                          Matriks Keterkaitan Peraturan, Pedoman & SOP (
                          {result.complianceMapping.length})
                        </h4>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy('matrix', formatComplianceMatrixAsText(result))
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 rounded"
                        >
                          {copiedKey === 'matrix' ? (
                            <Check className="w-3 h-3 text-emerald-700" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>Salin Matriks</span>
                        </button>
                      </div>

                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full text-left border-collapse text-[11px]">
                          <thead>
                            <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-200">
                              <th className="p-2.5">Produk Hukum / SOP</th>
                              <th className="p-2.5 w-32">Pasal / Langkah</th>
                              <th className="p-2.5 w-32">Status</th>
                              <th className="p-2.5">Relevansi & Rekomendasi</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 bg-white">
                            {result.complianceMapping.map((m, idx) => (
                              <tr key={idx}>
                                <td className="p-2.5 align-top">
                                  <p className="font-mono font-bold text-[10px] text-emerald-900">
                                    {m.docNumber}
                                  </p>
                                  <p className="font-bold text-slate-900 mt-0.5">{m.docTitle}</p>
                                  <span className="inline-block mt-1 px-1.5 py-0.5 text-[9px] font-semibold bg-slate-100 text-slate-600 rounded">
                                    {m.docType}
                                  </span>
                                </td>
                                <td className="p-2.5 align-top font-semibold text-slate-700">
                                  {m.relevantClause}
                                </td>
                                <td className="p-2.5 align-top">
                                  <span
                                    className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${getComplianceBadgeClass(
                                      m.complianceStatus
                                    )}`}
                                  >
                                    {m.complianceStatus}
                                  </span>
                                </td>
                                <td className="p-2.5 align-top space-y-1">
                                  <p className="text-slate-700 leading-relaxed">
                                    {m.auditRelevance}
                                  </p>
                                  <p className="text-emerald-900 font-medium">
                                    → {m.recommendation}
                                  </p>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* 2. Narasi Dasar Hukum */}
                  {result.legalBasisNarrative && (
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-extrabold text-slate-900">
                          Narasi Dasar Hukum & Kriteria Audit
                        </h4>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopy('legal', result.legalBasisNarrative)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-100"
                          >
                            {copiedKey === 'legal' ? (
                              <Check className="w-3 h-3 text-emerald-700" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>Salin</span>
                          </button>
                          {onApplyLegalBasis && (
                            <button
                              type="button"
                              onClick={() => {
                                onApplyLegalBasis(result.legalBasisNarrative, result);
                                triggerAppliedNotice(
                                  `Narasi dasar hukum diterapkan ke ${legalBasisLabel}.`
                                );
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded"
                            >
                              <ArrowDownToLine className="w-3 h-3" />
                              <span>Terapkan ke {legalBasisLabel}</span>
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-slate-700 whitespace-pre-line leading-relaxed">
                        {result.legalBasisNarrative}
                      </p>
                    </div>
                  )}

                  {/* 3. Analisis Kepatuhan */}
                  {result.enrichedAnalysis && (
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-extrabold text-slate-900">
                          Analisis Kepatuhan Regulasi & Pengendalian Intern
                        </h4>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleCopy('analysis', result.enrichedAnalysis)}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-100"
                          >
                            {copiedKey === 'analysis' ? (
                              <Check className="w-3 h-3 text-emerald-700" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>Salin</span>
                          </button>
                          {onApplyAnalysis && (
                            <button
                              type="button"
                              onClick={() => {
                                const matrixText = formatComplianceMatrixAsText(result);
                                onApplyAnalysis(
                                  `${result.enrichedAnalysis}${
                                    matrixText ? `\n\n${matrixText}` : ''
                                  }`,
                                  result
                                );
                                triggerAppliedNotice(
                                  `Analisis kepatuhan & matriks diterapkan ke ${analysisLabel}.`
                                );
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded"
                            >
                              <ArrowDownToLine className="w-3 h-3" />
                              <span>Terapkan ke {analysisLabel}</span>
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-slate-700 whitespace-pre-line leading-relaxed">
                        {result.enrichedAnalysis}
                      </p>
                    </div>
                  )}

                  {/* 4. Tambahan Ringkasan Eksekutif */}
                  {result.executiveSummaryAddition && (
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-extrabold text-slate-900">
                          Paragraf Kepatuhan untuk Ringkasan Eksekutif
                        </h4>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy('exec', result.executiveSummaryAddition)
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-100"
                          >
                            {copiedKey === 'exec' ? (
                              <Check className="w-3 h-3 text-emerald-700" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>Salin</span>
                          </button>
                          {onApplyExecutiveSummary && (
                            <button
                              type="button"
                              onClick={() => {
                                onApplyExecutiveSummary(
                                  result.executiveSummaryAddition,
                                  result
                                );
                                triggerAppliedNotice(
                                  `Ringkasan kepatuhan ditambahkan ke ${executiveSummaryLabel}.`
                                );
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded"
                            >
                              <ArrowDownToLine className="w-3 h-3" />
                              <span>Tambahkan ke {executiveSummaryLabel}</span>
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-slate-700 whitespace-pre-line leading-relaxed">
                        {result.executiveSummaryAddition}
                      </p>
                    </div>
                  )}

                  {/* 5. Rekomendasi Strategis */}
                  {result.strategicRecommendations && (
                    <div className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-extrabold text-emerald-950">
                          Rekomendasi Strategis Berbasis Produk Hukum & SOP
                        </h4>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy('rec', result.strategicRecommendations)
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-100"
                          >
                            {copiedKey === 'rec' ? (
                              <Check className="w-3 h-3 text-emerald-700" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>Salin</span>
                          </button>
                          {onApplyRecommendations && (
                            <button
                              type="button"
                              onClick={() => {
                                onApplyRecommendations(
                                  result.strategicRecommendations,
                                  result
                                );
                                triggerAppliedNotice(
                                  `Rekomendasi diterapkan ke ${recommendationsLabel}.`
                                );
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded"
                            >
                              <ArrowDownToLine className="w-3 h-3" />
                              <span>Terapkan ke {recommendationsLabel}</span>
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-slate-800 whitespace-pre-line leading-relaxed">
                        {result.strategicRecommendations}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end shrink-0">
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="px-4 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg"
              >
                Tutup Panel AI
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
