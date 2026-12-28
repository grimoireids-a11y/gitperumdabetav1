import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Compass,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Grid2x2,
  Layers,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import {
  AuditAssignment,
  Finding,
  PKPT,
  Recommendation,
  RiskRegister,
  Unit,
} from '../../types/audit';
import {
  SWOT_ASPECT_META,
  SwotAnalysisResult,
  SwotAspectId,
  SwotCustomOverlayDoc,
  SwotFactor,
  SwotFactorOverride,
  SwotHealthStatus,
  SwotManualFactorInput,
  SwotQuadrant,
  TowsStrategyType,
} from '../../types/swot';
import {
  fetchAndComputeSwotAnalysis,
  getSwotDocId,
  loadSwotCustomOverlay,
  saveSwotCustomOverlay,
} from '../../lib/swotEngine';
import { exportSwotToExcel, printSwotReportPdf } from '../../lib/swotExport';

interface DashboardSwotSectionProps {
  selectedYear: number;
  selectedUnit: string;
  unitsList: Unit[];
  pkptList: PKPT[];
  findingsList: Finding[];
  recommendationsList: Recommendation[];
  risksList: RiskRegister[];
  assignmentsList: AuditAssignment[];
  onNavigateTo: (tab: any) => void;
  canEdit: boolean;
  actorName: string;
  institutionName?: string;
}

type SwotSubTab = 'matrix' | 'quadrant' | 'aspects' | 'tows';

const ALL_ASPECT_IDS = Object.keys(SWOT_ASPECT_META) as SwotAspectId[];

const QUADRANT_CONFIG: Record<
  SwotQuadrant,
  {
    code: SwotQuadrant;
    title: string;
    subtitle: string;
    dotClass: string;
    headerBg: string;
    scoreText: string;
    borderAccent: string;
  }
> = {
  S: {
    code: 'S',
    title: 'Kekuatan (Strengths)',
    subtitle: 'Faktor internal positif',
    dotClass: 'bg-emerald-600',
    headerBg: 'bg-emerald-50/60',
    scoreText: 'text-emerald-800',
    borderAccent: 'border-emerald-200',
  },
  W: {
    code: 'W',
    title: 'Kelemahan (Weaknesses)',
    subtitle: 'Faktor internal yang perlu dibenahi',
    dotClass: 'bg-rose-600',
    headerBg: 'bg-rose-50/60',
    scoreText: 'text-rose-800',
    borderAccent: 'border-rose-200',
  },
  O: {
    code: 'O',
    title: 'Peluang (Opportunities)',
    subtitle: 'Faktor eksternal & ruang penguatan',
    dotClass: 'bg-sky-600',
    headerBg: 'bg-sky-50/60',
    scoreText: 'text-sky-800',
    borderAccent: 'border-sky-200',
  },
  T: {
    code: 'T',
    title: 'Ancaman (Threats)',
    subtitle: 'Risiko eksternal & tekanan kepatuhan',
    dotClass: 'bg-amber-600',
    headerBg: 'bg-amber-50/60',
    scoreText: 'text-amber-800',
    borderAccent: 'border-amber-200',
  },
};

const TOWS_CONFIG: Record<
  TowsStrategyType,
  {
    label: string;
    mode: string;
    quadrantMatch: 'I' | 'II' | 'III' | 'IV';
    dotClass: string;
    headerBg: string;
    titleText: string;
  }
> = {
  SO: {
    label: 'Strategi SO — Agresif',
    mode: 'Optimalkan Kekuatan untuk Meraih Peluang',
    quadrantMatch: 'I',
    dotClass: 'bg-emerald-600',
    headerBg: 'bg-emerald-50/50',
    titleText: 'text-emerald-900',
  },
  WO: {
    label: 'Strategi WO — Pembenahan',
    mode: 'Benahi Kelemahan dengan Memanfaatkan Peluang',
    quadrantMatch: 'III',
    dotClass: 'bg-sky-600',
    headerBg: 'bg-sky-50/50',
    titleText: 'text-sky-900',
  },
  ST: {
    label: 'Strategi ST — Diversifikasi',
    mode: 'Gunakan Kekuatan untuk Menangkal Ancaman',
    quadrantMatch: 'II',
    dotClass: 'bg-amber-600',
    headerBg: 'bg-amber-50/50',
    titleText: 'text-amber-900',
  },
  WT: {
    label: 'Strategi WT — Defensif',
    mode: 'Minimalkan Kelemahan dan Kendalikan Ancaman',
    quadrantMatch: 'IV',
    dotClass: 'bg-rose-600',
    headerBg: 'bg-rose-50/50',
    titleText: 'text-rose-900',
  },
};

function healthStatusStyle(status: SwotHealthStatus): { dot: string; text: string; bar: string } {
  switch (status) {
    case 'Kuat':
      return { dot: 'bg-emerald-600', text: 'text-emerald-700', bar: 'bg-emerald-600' };
    case 'Cukup':
      return { dot: 'bg-sky-600', text: 'text-sky-700', bar: 'bg-sky-600' };
    case 'Perlu Perhatian':
      return { dot: 'bg-amber-500', text: 'text-amber-700', bar: 'bg-amber-500' };
    case 'Kritis':
      return { dot: 'bg-rose-600', text: 'text-rose-700', bar: 'bg-rose-600' };
    default:
      return { dot: 'bg-slate-400', text: 'text-slate-500', bar: 'bg-slate-300' };
  }
}

function priorityTextColor(priority: 'Tinggi' | 'Sedang' | 'Rendah'): string {
  if (priority === 'Tinggi') return 'text-rose-700';
  if (priority === 'Sedang') return 'text-amber-700';
  return 'text-slate-500';
}

function fmtSigned(val: number): string {
  const prefix = val > 0 ? '+' : '';
  return `${prefix}${val.toLocaleString('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtDecimal(val: number, digits = 2): string {
  return val.toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

const EMPTY_MANUAL_FORM: Omit<SwotManualFactorInput, 'id'> = {
  quadrant: 'S',
  aspectId: 'keuangan_rka',
  title: '',
  description: '',
  metricLabel: '',
  metricValue: '',
  rawWeight: 6,
  rating: 3,
  priority: 'Sedang',
};

export const DashboardSwotSection: React.FC<DashboardSwotSectionProps> = ({
  selectedYear,
  selectedUnit,
  unitsList,
  pkptList,
  findingsList,
  recommendationsList,
  risksList,
  assignmentsList,
  onNavigateTo,
  canEdit,
  actorName,
  institutionName = 'Perumda Air Minum Tirta Saiyo Kabupaten Pasaman',
}) => {
  const [result, setResult] = useState<SwotAnalysisResult | null>(null);
  const [overlayDoc, setOverlayDoc] = useState<SwotCustomOverlayDoc | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshTick, setRefreshTick] = useState<number>(0);

  const [activeSubTab, setActiveSubTab] = useState<SwotSubTab>('matrix');
  const [aspectFilter, setAspectFilter] = useState<SwotAspectId | 'ALL'>('ALL');
  const [quadrantFilter, setQuadrantFilter] = useState<SwotQuadrant | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Editable overrides & executive notes
  const [draftOverrides, setDraftOverrides] = useState<Record<string, SwotFactorOverride>>({});
  const [draftNotes, setDraftNotes] = useState<string>('');
  const [hasUnsavedWeights, setHasUnsavedWeights] = useState<boolean>(false);
  const [hasUnsavedNotes, setHasUnsavedNotes] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Manual factor modal
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingFactorId, setEditingFactorId] = useState<string | null>(null);
  const [manualForm, setManualForm] = useState<Omit<SwotManualFactorInput, 'id'>>(EMPTY_MANUAL_FORM);
  const [formError, setFormError] = useState<string | null>(null);

  const dashboardDataSignature = `${selectedYear}|${selectedUnit}|${unitsList.length}|${pkptList.length}|${findingsList.length}|${recommendationsList.length}|${risksList.length}|${assignmentsList.length}|${refreshTick}`;

  const runAnalysis = useCallback(async () => {
    setLoading(true);
    try {
      const [computed, overlay] = await Promise.all([
        fetchAndComputeSwotAnalysis({
          year: selectedYear,
          selectedUnitId: selectedUnit,
          unitsList,
          pkptList,
          findingsList,
          recommendationsList,
          risksList,
          assignmentsList,
        }),
        loadSwotCustomOverlay(selectedYear),
      ]);
      setResult(computed);
      setOverlayDoc(overlay);
      setDraftOverrides(overlay?.overrides || {});
      setDraftNotes(overlay?.executiveNotes || '');
      setHasUnsavedWeights(false);
      setHasUnsavedNotes(false);
    } catch (err) {
      console.error('Gagal menghitung Analisa SWOT:', err);
    } finally {
      setLoading(false);
    }
  }, [
    selectedYear,
    selectedUnit,
    unitsList,
    pkptList,
    findingsList,
    recommendationsList,
    risksList,
    assignmentsList,
  ]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (active) {
        void runAnalysis();
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [dashboardDataSignature, runAnalysis]);

  const showNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => {
      setStatusNotice((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const persistOverlay = async (
    nextCustomFactors: SwotManualFactorInput[],
    nextOverrides: Record<string, SwotFactorOverride>,
    nextNotes: string,
    successMsg: string
  ) => {
    if (!canEdit) return;
    setIsSaving(true);
    try {
      const payload: SwotCustomOverlayDoc = {
        id: getSwotDocId(selectedYear),
        year: selectedYear,
        customFactors: nextCustomFactors,
        overrides: nextOverrides,
        executiveNotes: nextNotes,
        updatedAt: new Date().toISOString(),
        updatedBy: actorName || 'Kepala SPI',
      };
      await saveSwotCustomOverlay(payload);
      setOverlayDoc(payload);
      setDraftOverrides(nextOverrides);
      setDraftNotes(nextNotes);
      setHasUnsavedWeights(false);
      setHasUnsavedNotes(false);
      setRefreshTick((t) => t + 1);
      showNotice(successMsg);
    } catch (err) {
      console.error('Gagal menyimpan penyesuaian SWOT:', err);
      showNotice('Gagal menyimpan perubahan ke database.');
    } finally {
      setIsSaving(false);
    }
  };

  const hiddenFactorCount = useMemo(() => {
    const ov = overlayDoc?.overrides || {};
    return Object.values(ov).filter((v) => v?.hidden).length;
  }, [overlayDoc]);

  const filteredFactors = useMemo(() => {
    if (!result) return [];
    const q = searchQuery.trim().toLowerCase();
    return result.factors.filter((f) => {
      if (aspectFilter !== 'ALL' && f.aspectId !== aspectFilter) return false;
      if (quadrantFilter !== 'ALL' && f.quadrant !== quadrantFilter) return false;
      if (q) {
        const hay = `${f.title} ${f.description} ${f.aspectLabel} ${f.metricLabel} ${f.metricValue}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [result, aspectFilter, quadrantFilter, searchQuery]);

  const factorsByQuadrant = useMemo(() => {
    const grouped: Record<SwotQuadrant, SwotFactor[]> = { S: [], W: [], O: [], T: [] };
    filteredFactors.forEach((f) => {
      grouped[f.quadrant].push(f);
    });
    return grouped;
  }, [filteredFactors]);

  const openAddModal = () => {
    setEditingFactorId(null);
    setManualForm(EMPTY_MANUAL_FORM);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (factor: SwotFactor) => {
    const existing = overlayDoc?.customFactors?.find((c) => c.id === factor.id);
    setEditingFactorId(factor.id);
    setManualForm({
      quadrant: existing?.quadrant || factor.quadrant,
      aspectId: existing?.aspectId || factor.aspectId,
      title: existing?.title || factor.title,
      description: existing?.description || factor.description,
      metricLabel: existing?.metricLabel || factor.metricLabel,
      metricValue: existing?.metricValue || factor.metricValue,
      rawWeight: existing?.rawWeight ?? factor.rawWeight,
      rating: existing?.rating ?? factor.rating,
      priority: existing?.priority || factor.priority,
    });
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSaveManualFactor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualForm.title.trim()) {
      setFormError('Judul faktor SWOT wajib diisi.');
      return;
    }
    if (!manualForm.description.trim()) {
      setFormError('Uraian kondisi atau bukti singkat wajib diisi.');
      return;
    }

    const currentCustoms = [...(overlayDoc?.customFactors || [])];
    const nowIso = new Date().toISOString();

    if (editingFactorId) {
      const idx = currentCustoms.findIndex((c) => c.id === editingFactorId);
      const updatedItem: SwotManualFactorInput = {
        id: editingFactorId,
        quadrant: manualForm.quadrant,
        aspectId: manualForm.aspectId,
        title: manualForm.title.trim(),
        description: manualForm.description.trim(),
        metricLabel: manualForm.metricLabel?.trim() || 'Catatan Strategis',
        metricValue: manualForm.metricValue?.trim() || 'Manual SPI',
        rawWeight: Math.min(10, Math.max(1, Number(manualForm.rawWeight) || 5)),
        rating: Math.min(4, Math.max(1, Number(manualForm.rating) || 3)),
        priority: manualForm.priority,
        createdBy: actorName,
        updatedAt: nowIso,
      };
      if (idx >= 0) currentCustoms[idx] = updatedItem;
      else currentCustoms.push(updatedItem);
    } else {
      currentCustoms.push({
        id: `manual_${Date.now()}`,
        quadrant: manualForm.quadrant,
        aspectId: manualForm.aspectId,
        title: manualForm.title.trim(),
        description: manualForm.description.trim(),
        metricLabel: manualForm.metricLabel?.trim() || 'Catatan Strategis',
        metricValue: manualForm.metricValue?.trim() || 'Manual SPI',
        rawWeight: Math.min(10, Math.max(1, Number(manualForm.rawWeight) || 5)),
        rating: Math.min(4, Math.max(1, Number(manualForm.rating) || 3)),
        priority: manualForm.priority,
        createdBy: actorName,
        updatedAt: nowIso,
      });
    }

    setIsModalOpen(false);
    await persistOverlay(
      currentCustoms,
      overlayDoc?.overrides || {},
      overlayDoc?.executiveNotes || '',
      editingFactorId ? 'Faktor SWOT manual berhasil diperbarui.' : 'Faktor SWOT manual berhasil ditambahkan.'
    );
  };

  const handleDeleteManualFactor = async (factorId: string) => {
    const nextCustoms = (overlayDoc?.customFactors || []).filter((c) => c.id !== factorId);
    const nextOverrides = { ...(overlayDoc?.overrides || {}) };
    delete nextOverrides[factorId];
    await persistOverlay(
      nextCustoms,
      nextOverrides,
      overlayDoc?.executiveNotes || '',
      'Faktor SWOT manual dihapus.'
    );
  };

  const handleHideAutoFactor = async (factorId: string) => {
    const nextOverrides = {
      ...(overlayDoc?.overrides || {}),
      [factorId]: {
        ...(overlayDoc?.overrides?.[factorId] || {}),
        hidden: true,
      },
    };
    await persistOverlay(
      overlayDoc?.customFactors || [],
      nextOverrides,
      overlayDoc?.executiveNotes || '',
      'Faktor otomatis disembunyikan dari perhitungan SWOT.'
    );
  };

  const handleRestoreHiddenFactors = async () => {
    const nextOverrides: Record<string, SwotFactorOverride> = {};
    Object.entries(overlayDoc?.overrides || {}).forEach(([id, val]) => {
      if (val.rawWeight !== undefined || val.rating !== undefined) {
        nextOverrides[id] = { rawWeight: val.rawWeight, rating: val.rating };
      }
    });
    await persistOverlay(
      overlayDoc?.customFactors || [],
      nextOverrides,
      overlayDoc?.executiveNotes || '',
      'Semua faktor tersembunyi ditampilkan kembali.'
    );
  };

  const handleInlineOverrideChange = (
    factorId: string,
    field: 'rawWeight' | 'rating',
    value: number
  ) => {
    setDraftOverrides((prev) => ({
      ...prev,
      [factorId]: {
        ...(prev[factorId] || {}),
        [field]: value,
      },
    }));
    setHasUnsavedWeights(true);
  };

  const handleSaveWeights = async () => {
    await persistOverlay(
      overlayDoc?.customFactors || [],
      draftOverrides,
      overlayDoc?.executiveNotes || '',
      'Bobot dan rating IFAS/EFAS berhasil disimpan.'
    );
  };

  const handleResetWeights = async () => {
    await persistOverlay(
      overlayDoc?.customFactors || [],
      {},
      overlayDoc?.executiveNotes || '',
      'Bobot, rating, dan visibilitas faktor dikembalikan ke bawaan.'
    );
  };

  const handleSaveExecutiveNotes = async () => {
    await persistOverlay(
      overlayDoc?.customFactors || [],
      overlayDoc?.overrides || {},
      draftNotes.trim(),
      'Catatan eksekutif SWOT berhasil disimpan.'
    );
  };

  // SVG Quadrant Chart calculations
  const chartGeometry = useMemo(() => {
    const w = 360;
    const h = 300;
    const padL = 44;
    const padR = 24;
    const padT = 24;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const cx = padL + plotW / 2;
    const cy = padT + plotH / 2;
    const maxAxis = 4;

    const ax = result ? Math.max(-maxAxis, Math.min(maxAxis, result.axisX)) : 0;
    const ay = result ? Math.max(-maxAxis, Math.min(maxAxis, result.axisY)) : 0;
    const px = cx + (ax / maxAxis) * (plotW / 2);
    const py = cy - (ay / maxAxis) * (plotH / 2);

    return { w, h, padL, padR, padT, padB, plotW, plotH, cx, cy, px, py, ax, ay };
  }, [result]);

  const ifasFactors = useMemo(
    () => (result ? result.factors.filter((f) => f.quadrant === 'S' || f.quadrant === 'W') : []),
    [result]
  );

  const efasFactors = useMemo(
    () => (result ? result.factors.filter((f) => f.quadrant === 'O' || f.quadrant === 'T') : []),
    [result]
  );

  const quadrantBadgeColor = useMemo(() => {
    if (!result) return 'text-slate-700';
    switch (result.quadrantPosition) {
      case 'I':
        return 'text-emerald-800';
      case 'II':
        return 'text-amber-800';
      case 'III':
        return 'text-sky-800';
      case 'IV':
        return 'text-rose-800';
    }
  }, [result]);

  return (
    <section
      id="dashboard-swot-section"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      {/* Top Section Header */}
      <div className="px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-emerald-700 shrink-0" />
            <h3 className="text-sm font-bold text-slate-900 tracking-tight">
              Analisa SWOT Terpadu Lintas 11 Aspek
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Sintesis otomatis IFAS/EFAS, posisi kuadran strategi, dan matriks TOWS dari seluruh modul ·{' '}
            {selectedYear === 0 ? 'Semua Tahun' : `Tahun ${selectedYear}`}
            {result ? ` · ${result.unitScopeLabel}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {statusNotice && (
            <span className="text-xs font-medium text-emerald-700 mr-1 flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              {statusNotice}
            </span>
          )}

          <button
            type="button"
            onClick={() => setRefreshTick((t) => t + 1)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Perbarui</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Faktor Manual</span>
            </button>
          )}

          {result && (
            <>
              <button
                type="button"
                onClick={() => exportSwotToExcel(result)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-700" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={() => printSwotReportPdf(result, institutionName, actorName)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-slate-600" />
                <span>Cetak PDF</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Executive Summary KPI Strip */}
      {loading && !result ? (
        <div className="p-8 text-center text-xs text-slate-500">
          Menghimpun dan menganalisa data dari 11 aspek operasional & pengawasan...
        </div>
      ) : result ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200 bg-slate-50/40">
            <div className="px-5 py-3.5">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                Posisi Kuadran Strategi
              </p>
              <p className={`text-base font-bold mt-1 tabular-nums ${quadrantBadgeColor}`}>
                {result.quadrantCode} · {result.quadrantStrategyMode}
              </p>
              <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                Koordinat X: {fmtSigned(result.axisX)} · Y: {fmtSigned(result.axisY)}
              </p>
            </div>

            <div className="px-5 py-3.5">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                Skor Internal (IFAS)
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-base font-bold text-slate-900 tabular-nums">
                  {fmtDecimal(result.ifasTotalScore)}
                </span>
                <span
                  className={`text-xs font-semibold tabular-nums ${
                    result.axisX >= 0 ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  Net {fmtSigned(result.axisX)}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                Kekuatan {fmtDecimal(result.strengthScore)} · Kelemahan {fmtDecimal(result.weaknessScore)}
              </p>
            </div>

            <div className="px-5 py-3.5">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                Skor Eksternal (EFAS)
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-base font-bold text-slate-900 tabular-nums">
                  {fmtDecimal(result.efasTotalScore)}
                </span>
                <span
                  className={`text-xs font-semibold tabular-nums ${
                    result.axisY >= 0 ? 'text-sky-700' : 'text-amber-700'
                  }`}
                >
                  Net {fmtSigned(result.axisY)}
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                Peluang {fmtDecimal(result.opportunityScore)} · Ancaman {fmtDecimal(result.threatScore)}
              </p>
            </div>

            <div className="px-5 py-3.5">
              <p className="text-[11px] font-medium text-slate-500 uppercase tracking-wider">
                Indeks Kesiapan & Cakupan
              </p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-base font-bold text-slate-900 tabular-nums">
                  {result.overallReadinessScore}%
                </span>
                <span className="text-xs text-slate-500 tabular-nums">
                  {result.activeAspectsCount}/{result.totalAspectsCount} Aspek Aktif
                </span>
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                {result.totalRecordsAnalyzed.toLocaleString('id-ID')} rekaman · {result.factors.length} faktor SWOT
              </p>
            </div>
          </div>

          {/* Sub-Navigation Bar */}
          <div className="px-5 border-b border-slate-200 flex items-center justify-between gap-4 overflow-x-auto">
            <div className="flex items-center gap-1 -mb-px">
              {[
                { id: 'matrix' as SwotSubTab, label: 'Matriks SWOT (S-W-O-T)', icon: Grid2x2 },
                { id: 'quadrant' as SwotSubTab, label: 'Kuadran & Tabel IFAS/EFAS', icon: Target },
                { id: 'aspects' as SwotSubTab, label: 'Kesehatan 11 Aspek', icon: Layers },
                { id: 'tows' as SwotSubTab, label: 'Matriks Strategi TOWS', icon: Compass },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeSubTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveSubTab(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-3 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'border-emerald-700 text-emerald-800'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {canEdit && hiddenFactorCount > 0 && (
              <button
                type="button"
                onClick={handleRestoreHiddenFactors}
                disabled={isSaving}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Tampilkan {hiddenFactorCount} faktor tersembunyi</span>
              </button>
            )}
          </div>

          {/* TAB 1: MATRIKS SWOT (S-W-O-T) */}
          {activeSubTab === 'matrix' && (
            <div className="p-5 space-y-4">
              {/* Filter Toolbar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={aspectFilter}
                    onChange={(e) => setAspectFilter(e.target.value as SwotAspectId | 'ALL')}
                    className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
                  >
                    <option value="ALL">Semua 11 Aspek ({result.factors.length})</option>
                    {result.aspects.map((a) => {
                      const total = a.counts.S + a.counts.W + a.counts.O + a.counts.T;
                      return (
                        <option key={a.aspectId} value={a.aspectId}>
                          {a.shortLabel} ({total})
                        </option>
                      );
                    })}
                  </select>

                  <div className="inline-flex items-center border border-slate-300 rounded-lg overflow-hidden bg-white">
                    {(['ALL', 'S', 'W', 'O', 'T'] as const).map((qKey) => {
                      const active = quadrantFilter === qKey;
                      const label =
                        qKey === 'ALL'
                          ? 'Semua'
                          : qKey === 'S'
                          ? 'S · Kekuatan'
                          : qKey === 'W'
                          ? 'W · Kelemahan'
                          : qKey === 'O'
                          ? 'O · Peluang'
                          : 'T · Ancaman';
                      return (
                        <button
                          key={qKey}
                          type="button"
                          onClick={() => setQuadrantFilter(qKey)}
                          className={`px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-slate-900 text-white'
                              : 'text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="relative w-full md:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari faktor, metrik, aspek..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
                  />
                </div>
              </div>

              {/* 2x2 SWOT Grid */}
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {(['S', 'W', 'O', 'T'] as SwotQuadrant[])
                  .filter((q) => quadrantFilter === 'ALL' || quadrantFilter === q)
                  .map((qKey) => {
                    const cfg = QUADRANT_CONFIG[qKey];
                    const list = factorsByQuadrant[qKey];
                    const totalScore =
                      qKey === 'S'
                        ? result.strengthScore
                        : qKey === 'W'
                        ? result.weaknessScore
                        : qKey === 'O'
                        ? result.opportunityScore
                        : result.threatScore;

                    return (
                      <div
                        key={qKey}
                        className={`border ${cfg.borderAccent} rounded-xl overflow-hidden bg-white flex flex-col`}
                      >
                        <div
                          className={`px-4 py-3 border-b ${cfg.borderAccent} ${cfg.headerBg} flex items-center justify-between gap-2`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className={`w-2 h-2 rounded-full ${cfg.dotClass} shrink-0`} />
                            <div className="min-w-0">
                              <h4 className="text-xs font-bold text-slate-900 truncate">
                                {cfg.title}
                              </h4>
                              <p className="text-[11px] text-slate-500 truncate">{cfg.subtitle}</p>
                            </div>
                          </div>
                          <div className="text-right shrink-0 tabular-nums">
                            <p className={`text-xs font-bold ${cfg.scoreText}`}>
                              Skor {fmtDecimal(totalScore)}
                            </p>
                            <p className="text-[11px] text-slate-500">{list.length} faktor</p>
                          </div>
                        </div>

                        {list.length === 0 ? (
                          <div className="p-6 text-center text-xs text-slate-400">
                            Tidak ada faktor yang cocok dengan filter saat ini.
                          </div>
                        ) : (
                          <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                            {list.map((factor) => (
                              <div
                                key={factor.id}
                                className="px-4 py-3 hover:bg-slate-50/70 transition-colors"
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs font-semibold text-slate-900 leading-snug">
                                      {factor.title}
                                    </p>
                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                      {SWOT_ASPECT_META[factor.aspectId]?.shortLabel ||
                                        factor.aspectLabel}{' '}
                                      ·{' '}
                                      <span className={`font-medium ${priorityTextColor(factor.priority)}`}>
                                        Prioritas {factor.priority}
                                      </span>{' '}
                                      · {factor.isAuto ? 'Otomatis' : 'Manual SPI'}
                                    </p>
                                  </div>
                                  <div className="text-right shrink-0 tabular-nums">
                                    <p className="text-xs font-bold text-slate-900">
                                      {fmtDecimal(factor.weightedScore)}
                                    </p>
                                    <p className="text-[10px] text-slate-500">
                                      {fmtDecimal(factor.weight, 2)} × R{factor.rating}
                                    </p>
                                  </div>
                                </div>

                                <p className="text-[11px] text-slate-600 mt-1.5 leading-relaxed">
                                  {factor.description}
                                </p>

                                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                  <span className="text-slate-600 tabular-nums">
                                    <span className="text-slate-400">{factor.metricLabel}:</span>{' '}
                                    <strong className="text-slate-800">{factor.metricValue}</strong>
                                  </span>

                                  <div className="flex items-center gap-2 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => onNavigateTo(factor.navigateTab)}
                                      className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 whitespace-nowrap cursor-pointer"
                                    >
                                      <span>Buka Modul</span>
                                      <ArrowUpRight className="w-3 h-3" />
                                    </button>

                                    {canEdit && !factor.isAuto && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => openEditModal(factor)}
                                          className="text-slate-400 hover:text-slate-700 cursor-pointer"
                                          title="Edit faktor manual"
                                        >
                                          <Edit3 className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteManualFactor(factor.id)}
                                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                          title="Hapus faktor manual"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </>
                                    )}

                                    {canEdit && factor.isAuto && (
                                      <button
                                        type="button"
                                        onClick={() => handleHideAutoFactor(factor.id)}
                                        className="text-slate-400 hover:text-slate-700 cursor-pointer"
                                        title="Sembunyikan faktor ini dari perhitungan"
                                      >
                                        <EyeOff className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* TAB 2: KUADRAN & TABEL IFAS/EFAS */}
          {activeSubTab === 'quadrant' && (
            <div className="p-5 space-y-6">
              {/* Top Row: SVG Quadrant Chart + Strategic Posture & Notes */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 border border-slate-200 rounded-xl p-4 bg-white">
                  <div className="mb-2">
                    <h4 className="text-xs font-bold text-slate-900">
                      Diagram Cartesius Kuadran Strategi
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Titik potong X = (S − W) dan Y = (O − T) pada skala −4 s.d. +4
                    </p>
                  </div>

                  <svg
                    viewBox={`0 0 ${chartGeometry.w} ${chartGeometry.h}`}
                    className="w-full h-auto max-w-[380px] mx-auto block"
                    role="img"
                    aria-label="Diagram Cartesius Kuadran Strategi SWOT"
                  >
                    {/* 4 Quadrant Backgrounds */}
                    <rect
                      x={chartGeometry.cx}
                      y={chartGeometry.padT}
                      width={chartGeometry.plotW / 2}
                      height={chartGeometry.plotH / 2}
                      fill={result.quadrantPosition === 'I' ? '#d1fae5' : '#ecfdf5'}
                    />
                    <rect
                      x={chartGeometry.cx}
                      y={chartGeometry.cy}
                      width={chartGeometry.plotW / 2}
                      height={chartGeometry.plotH / 2}
                      fill={result.quadrantPosition === 'II' ? '#fef3c7' : '#fffbeb'}
                    />
                    <rect
                      x={chartGeometry.padL}
                      y={chartGeometry.padT}
                      width={chartGeometry.plotW / 2}
                      height={chartGeometry.plotH / 2}
                      fill={result.quadrantPosition === 'III' ? '#dbeafe' : '#eff6ff'}
                    />
                    <rect
                      x={chartGeometry.padL}
                      y={chartGeometry.cy}
                      width={chartGeometry.plotW / 2}
                      height={chartGeometry.plotH / 2}
                      fill={result.quadrantPosition === 'IV' ? '#ffe4e6' : '#fff1f2'}
                    />

                    {/* Subtle Grid Lines */}
                    {[-3, -2, -1, 1, 2, 3].map((step) => {
                      const gx = chartGeometry.cx + (step / 4) * (chartGeometry.plotW / 2);
                      const gy = chartGeometry.cy - (step / 4) * (chartGeometry.plotH / 2);
                      return (
                        <g key={step}>
                          <line
                            x1={gx}
                            y1={chartGeometry.padT}
                            x2={gx}
                            y2={chartGeometry.h - chartGeometry.padB}
                            stroke="#cbd5e1"
                            strokeWidth="0.6"
                            strokeDasharray="3 3"
                          />
                          <line
                            x1={chartGeometry.padL}
                            y1={gy}
                            x2={chartGeometry.w - chartGeometry.padR}
                            y2={gy}
                            stroke="#cbd5e1"
                            strokeWidth="0.6"
                            strokeDasharray="3 3"
                          />
                        </g>
                      );
                    })}

                    {/* Outer Frame & Axes */}
                    <rect
                      x={chartGeometry.padL}
                      y={chartGeometry.padT}
                      width={chartGeometry.plotW}
                      height={chartGeometry.plotH}
                      fill="none"
                      stroke="#94a3b8"
                      strokeWidth="1"
                    />
                    <line
                      x1={chartGeometry.padL}
                      y1={chartGeometry.cy}
                      x2={chartGeometry.w - chartGeometry.padR}
                      y2={chartGeometry.cy}
                      stroke="#334155"
                      strokeWidth="1.4"
                    />
                    <line
                      x1={chartGeometry.cx}
                      y1={chartGeometry.padT}
                      x2={chartGeometry.cx}
                      y2={chartGeometry.h - chartGeometry.padB}
                      stroke="#334155"
                      strokeWidth="1.4"
                    />

                    {/* Quadrant Labels */}
                    <text
                      x={chartGeometry.cx + chartGeometry.plotW / 4}
                      y={chartGeometry.padT + 18}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="#065f46"
                    >
                      KUADRAN I · SO
                    </text>
                    <text
                      x={chartGeometry.cx + chartGeometry.plotW / 4}
                      y={chartGeometry.padT + 29}
                      textAnchor="middle"
                      fontSize="8"
                      fill="#047857"
                    >
                      Agresif / Ekspansi
                    </text>

                    <text
                      x={chartGeometry.cx + chartGeometry.plotW / 4}
                      y={chartGeometry.h - chartGeometry.padB - 19}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="#92400e"
                    >
                      KUADRAN II · ST
                    </text>
                    <text
                      x={chartGeometry.cx + chartGeometry.plotW / 4}
                      y={chartGeometry.h - chartGeometry.padB - 8}
                      textAnchor="middle"
                      fontSize="8"
                      fill="#b45309"
                    >
                      Diversifikasi
                    </text>

                    <text
                      x={chartGeometry.padL + chartGeometry.plotW / 4}
                      y={chartGeometry.padT + 18}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="#1e40af"
                    >
                      KUADRAN III · WO
                    </text>
                    <text
                      x={chartGeometry.padL + chartGeometry.plotW / 4}
                      y={chartGeometry.padT + 29}
                      textAnchor="middle"
                      fontSize="8"
                      fill="#1d4ed8"
                    >
                      Pembenahan
                    </text>

                    <text
                      x={chartGeometry.padL + chartGeometry.plotW / 4}
                      y={chartGeometry.h - chartGeometry.padB - 19}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="#9f1239"
                    >
                      KUADRAN IV · WT
                    </text>
                    <text
                      x={chartGeometry.padL + chartGeometry.plotW / 4}
                      y={chartGeometry.h - chartGeometry.padB - 8}
                      textAnchor="middle"
                      fontSize="8"
                      fill="#be123c"
                    >
                      Defensif
                    </text>

                    {/* Origin & Plotted Vector */}
                    <circle cx={chartGeometry.cx} cy={chartGeometry.cy} r="2.5" fill="#475569" />
                    <line
                      x1={chartGeometry.cx}
                      y1={chartGeometry.cy}
                      x2={chartGeometry.px}
                      y2={chartGeometry.py}
                      stroke="#0f172a"
                      strokeWidth="2"
                    />
                    <circle
                      cx={chartGeometry.px}
                      cy={chartGeometry.py}
                      r="6"
                      fill="#047857"
                      stroke="#ffffff"
                      strokeWidth="2"
                    />

                    {/* Point Coordinate Label */}
                    <text
                      x={chartGeometry.px + (chartGeometry.ax >= 0 ? -8 : 8)}
                      y={chartGeometry.py + (chartGeometry.ay >= 0 ? -10 : 16)}
                      textAnchor={chartGeometry.ax >= 0 ? 'end' : 'start'}
                      fontSize="9.5"
                      fontWeight="700"
                      fill="#0f172a"
                    >
                      ({fmtSigned(result.axisX)}, {fmtSigned(result.axisY)})
                    </text>

                    {/* Axis Titles */}
                    <text
                      x={chartGeometry.cx}
                      y={chartGeometry.h - 8}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="#334155"
                    >
                      Sumbu X · IFAS (Kekuatan − Kelemahan)
                    </text>
                    <text
                      x="14"
                      y={chartGeometry.cy}
                      textAnchor="middle"
                      fontSize="9"
                      fontWeight="700"
                      fill="#334155"
                      transform={`rotate(-90 14 ${chartGeometry.cy})`}
                    >
                      Sumbu Y · EFAS (Peluang − Ancaman)
                    </text>
                  </svg>
                </div>

                {/* Strategic Posture & Executive Notes */}
                <div className="lg:col-span-7 border border-slate-200 rounded-xl p-5 bg-white flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Diagnosa Posisi Strategis
                      </p>
                      <h4 className={`text-base font-bold mt-0.5 ${quadrantBadgeColor}`}>
                        {result.quadrantCode} — {result.quadrantTitle}
                      </h4>
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                        {result.quadrantRecommendation}
                      </p>
                    </div>

                    {/* 4 Score Comparison Bars */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
                      {[
                        { label: 'Kekuatan (S)', val: result.strengthScore, bar: 'bg-emerald-600' },
                        { label: 'Kelemahan (W)', val: result.weaknessScore, bar: 'bg-rose-600' },
                        { label: 'Peluang (O)', val: result.opportunityScore, bar: 'bg-sky-600' },
                        { label: 'Ancaman (T)', val: result.threatScore, bar: 'bg-amber-600' },
                      ].map((item) => (
                        <div key={item.label} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-600">{item.label}</span>
                            <span className="font-bold text-slate-900 tabular-nums">
                              {fmtDecimal(item.val)}
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full ${item.bar}`}
                              style={{ width: `${Math.min(100, (item.val / 4) * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Executive Notes */}
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-slate-800">
                        Catatan Eksekutif & Arahan Tindak Lanjut SPI
                      </label>
                      {canEdit && hasUnsavedNotes && (
                        <button
                          type="button"
                          onClick={handleSaveExecutiveNotes}
                          disabled={isSaving}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer disabled:opacity-50"
                        >
                          <Save className="w-3 h-3" />
                          <span>Simpan Catatan</span>
                        </button>
                      )}
                    </div>

                    {canEdit ? (
                      <textarea
                        rows={3}
                        value={draftNotes}
                        onChange={(e) => {
                          setDraftNotes(e.target.value);
                          setHasUnsavedNotes(true);
                        }}
                        placeholder="Tuliskan catatan pimpinan atau arahan strategis Kepala SPI untuk dilampirkan pada laporan SWOT resmi..."
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:outline-hidden focus:bg-white focus:ring-1 focus:ring-emerald-600"
                      />
                    ) : (
                      <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">
                        {result.executiveNotes ||
                          'Belum ada catatan eksekutif tambahan dari Kepala SPI untuk periode ini.'}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Weight & Rating Action Bar (if canEdit) */}
              {canEdit && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                  <span className="text-slate-600">
                    Kepala SPI / Admin dapat menyesuaikan <strong>Bobot Relatif (1–10)</strong> dan{' '}
                    <strong>Rating (1–4)</strong> pada tabel IFAS/EFAS di bawah; bobot dinormalisasi otomatis agar total = 1,00.
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    {hasUnsavedWeights && (
                      <button
                        type="button"
                        onClick={handleSaveWeights}
                        disabled={isSaving}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Simpan Bobot & Rating</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleResetWeights}
                      disabled={isSaving}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset Bawaan</span>
                    </button>
                  </div>
                </div>
              )}

              {/* IFAS & EFAS Tables */}
              {[
                {
                  title: 'Tabel IFAS — Faktor Strategis Internal (Kekuatan & Kelemahan)',
                  rows: ifasFactors,
                  totalScore: result.ifasTotalScore,
                  netLabel: 'Selisih Sumbu X (S − W)',
                  netVal: result.axisX,
                },
                {
                  title: 'Tabel EFAS — Faktor Strategis Eksternal (Peluang & Ancaman)',
                  rows: efasFactors,
                  totalScore: result.efasTotalScore,
                  netLabel: 'Selisih Sumbu Y (O − T)',
                  netVal: result.axisY,
                },
              ].map((tbl) => (
                <div
                  key={tbl.title}
                  className="border border-slate-200 rounded-xl overflow-hidden bg-white"
                >
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-slate-900">{tbl.title}</h4>
                    <span className="text-xs font-semibold text-slate-700 tabular-nums">
                      Total {fmtDecimal(tbl.totalScore)} · {tbl.netLabel}: {fmtSigned(tbl.netVal)}
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] text-slate-500 bg-white">
                          <th className="py-2.5 px-3 text-center font-semibold w-12">Tipe</th>
                          <th className="py-2.5 px-3 text-left font-semibold">Faktor & Bukti</th>
                          <th className="py-2.5 px-3 text-left font-semibold w-36">Aspek</th>
                          <th className="py-2.5 px-3 text-center font-semibold w-28">Bobot (1–10)</th>
                          <th className="py-2.5 px-3 text-right font-semibold w-24">Normal</th>
                          <th className="py-2.5 px-3 text-center font-semibold w-24">Rating (1–4)</th>
                          <th className="py-2.5 px-3 text-right font-semibold w-20">Skor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {tbl.rows.map((f) => {
                          const currentRawWeight = draftOverrides[f.id]?.rawWeight ?? f.rawWeight;
                          const currentRating = draftOverrides[f.id]?.rating ?? f.rating;
                          const typeColor =
                            f.quadrant === 'S'
                              ? 'text-emerald-700'
                              : f.quadrant === 'W'
                              ? 'text-rose-700'
                              : f.quadrant === 'O'
                              ? 'text-sky-700'
                              : 'text-amber-700';

                          return (
                            <tr key={f.id} className="hover:bg-slate-50/70">
                              <td className={`py-2.5 px-3 text-center font-bold ${typeColor}`}>
                                {f.quadrant}
                              </td>
                              <td className="py-2.5 px-3">
                                <p className="font-semibold text-slate-900">{f.title}</p>
                                <p className="text-[11px] text-slate-500 tabular-nums">
                                  {f.metricLabel}: {f.metricValue}
                                </p>
                              </td>
                              <td className="py-2.5 px-3 text-slate-600">
                                {SWOT_ASPECT_META[f.aspectId]?.shortLabel || f.aspectLabel}
                              </td>
                              <td className="py-2.5 px-3 text-center tabular-nums">
                                {canEdit ? (
                                  <select
                                    value={currentRawWeight}
                                    onChange={(e) =>
                                      handleInlineOverrideChange(
                                        f.id,
                                        'rawWeight',
                                        Number(e.target.value)
                                      )
                                    }
                                    className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white text-slate-800"
                                  >
                                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
                                      <option key={v} value={v}>
                                        {v}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  f.rawWeight
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-700 tabular-nums">
                                {fmtDecimal(f.weight, 3)}
                              </td>
                              <td className="py-2.5 px-3 text-center tabular-nums">
                                {canEdit ? (
                                  <select
                                    value={currentRating}
                                    onChange={(e) =>
                                      handleInlineOverrideChange(
                                        f.id,
                                        'rating',
                                        Number(e.target.value)
                                      )
                                    }
                                    className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white text-slate-800"
                                  >
                                    {[1, 2, 3, 4].map((v) => (
                                      <option key={v} value={v}>
                                        {v}
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  f.rating
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-slate-900 tabular-nums">
                                {fmtDecimal(f.weightedScore)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* TAB 3: KESEHATAN 11 ASPEK */}
          {activeSubTab === 'aspects' && (
            <div className="p-5">
              <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500">
                        <th className="py-2.5 px-3 text-center font-semibold w-10">No</th>
                        <th className="py-2.5 px-4 text-left font-semibold">Aspek Evaluasi</th>
                        <th className="py-2.5 px-3 text-left font-semibold w-32">Status</th>
                        <th className="py-2.5 px-3 text-left font-semibold w-36">Indeks (0–100)</th>
                        <th className="py-2.5 px-3 text-left font-semibold w-52">Metrik Utama</th>
                        <th className="py-2.5 px-3 text-center font-semibold w-28">S / W / O / T</th>
                        <th className="py-2.5 px-3 text-right font-semibold w-28">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {result.aspects.map((aspect, idx) => {
                        const st = healthStatusStyle(aspect.status);
                        return (
                          <tr key={aspect.aspectId} className="hover:bg-slate-50/70">
                            <td className="py-3 px-3 text-center text-slate-400 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-slate-900">{aspect.label}</p>
                              <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                                {aspect.keySummary}
                              </p>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span className={`inline-flex items-center gap-1.5 font-semibold ${st.text}`}>
                                <span className={`w-2 h-2 rounded-full ${st.dot}`} />
                                {aspect.status}
                              </span>
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900 tabular-nums w-7">
                                  {aspect.healthScore}
                                </span>
                                <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className={`h-full ${st.bar}`}
                                    style={{ width: `${aspect.healthScore}%` }}
                                  />
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <p className="font-semibold text-slate-800 tabular-nums">
                                {aspect.primaryMetricValue}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate max-w-[210px]">
                                {aspect.primaryMetricLabel} · {aspect.secondaryMetricText}
                              </p>
                            </td>
                            <td className="py-3 px-3 text-center tabular-nums whitespace-nowrap">
                              <span className="text-emerald-700 font-semibold">{aspect.counts.S}</span>
                              <span className="text-slate-300 mx-1">/</span>
                              <span className="text-rose-700 font-semibold">{aspect.counts.W}</span>
                              <span className="text-slate-300 mx-1">/</span>
                              <span className="text-sky-700 font-semibold">{aspect.counts.O}</span>
                              <span className="text-slate-300 mx-1">/</span>
                              <span className="text-amber-700 font-semibold">{aspect.counts.T}</span>
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => onNavigateTo(aspect.navigateTab)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                              >
                                <span>Buka</span>
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: MATRIKS STRATEGI TOWS */}
          {activeSubTab === 'tows' && (
            <div className="p-5 space-y-4">
              <div className="px-4 py-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Berdasarkan posisi saat ini di{' '}
                  <strong className={quadrantBadgeColor}>
                    {result.quadrantCode} ({result.quadrantStrategyMode})
                  </strong>
                  , kelompok strategi utama yang diprioritaskan adalah{' '}
                  <strong>
                    {result.quadrantPosition === 'I'
                      ? 'Strategi SO'
                      : result.quadrantPosition === 'II'
                      ? 'Strategi ST'
                      : result.quadrantPosition === 'III'
                      ? 'Strategi WO'
                      : 'Strategi WT'}
                  </strong>
                  .
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {result.towsStrategies.length} strategi lintas aspek dirumuskan
                </span>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {(['SO', 'WO', 'ST', 'WT'] as TowsStrategyType[]).map((type) => {
                  const cfg = TOWS_CONFIG[type];
                  const isPrimaryQuadrant = result.quadrantPosition === cfg.quadrantMatch;
                  const items = result.towsStrategies.filter((t) => t.type === type);

                  return (
                    <div
                      key={type}
                      className={`rounded-xl overflow-hidden bg-white border ${
                        isPrimaryQuadrant ? 'border-slate-900' : 'border-slate-200'
                      }`}
                    >
                      <div
                        className={`px-4 py-3 border-b border-slate-200 ${cfg.headerBg} flex items-center justify-between gap-2`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-2 h-2 rounded-full ${cfg.dotClass} shrink-0`} />
                          <div className="min-w-0">
                            <h4 className={`text-xs font-bold ${cfg.titleText}`}>{cfg.label}</h4>
                            <p className="text-[11px] text-slate-600 truncate">{cfg.mode}</p>
                          </div>
                        </div>
                        {isPrimaryQuadrant && (
                          <span className="text-[11px] font-bold text-slate-900 whitespace-nowrap shrink-0">
                            Fokus Kuadran Aktif
                          </span>
                        )}
                      </div>

                      <div className="divide-y divide-slate-100">
                        {items.map((item) => (
                          <div key={item.id} className="p-4 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <span className="text-[11px] font-mono font-bold text-slate-500 mr-1.5">
                                  {item.code}
                                </span>
                                <span className="text-xs font-bold text-slate-900">
                                  {item.title}
                                </span>
                              </div>
                              <span className="text-[11px] font-semibold text-slate-600 whitespace-nowrap shrink-0">
                                {item.priority}
                              </span>
                            </div>

                            <p className="text-[11px] text-slate-600 leading-relaxed">
                              {item.rationale}
                            </p>

                            <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-700 pt-1">
                              {item.actionSteps.map((step, i) => (
                                <li key={i} className="leading-snug">
                                  {step}
                                </li>
                              ))}
                            </ol>

                            <div className="pt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                              <span>
                                Penanggung Jawab:{' '}
                                <strong className="text-slate-700">{item.ownerUnit}</strong>
                              </span>
                              <span>
                                {item.relatedAspects
                                  .map((aid) => SWOT_ASPECT_META[aid]?.shortLabel || aid)
                                  .join(' · ')}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="p-8 text-center text-xs text-slate-500">
          Data analisa SWOT belum tersedia. Klik Perbarui untuk memuat ulang.
        </div>
      )}

      {/* INLINE MODAL: TAMBAH / EDIT FAKTOR MANUAL SWOT */}
      {isModalOpen && canEdit && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900">
                {editingFactorId ? 'Edit Faktor SWOT Manual' : 'Tambah Faktor SWOT Manual'}
              </h4>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveManualFactor} className="p-5 space-y-3.5 text-xs">
              {formError && (
                <div className="px-3 py-2 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kelompok SWOT
                  </label>
                  <select
                    value={manualForm.quadrant}
                    onChange={(e) =>
                      setManualForm((prev) => ({
                        ...prev,
                        quadrant: e.target.value as SwotQuadrant,
                      }))
                    }
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-slate-800"
                  >
                    <option value="S">Kekuatan (Strengths / IFAS)</option>
                    <option value="W">Kelemahan (Weaknesses / IFAS)</option>
                    <option value="O">Peluang (Opportunities / EFAS)</option>
                    <option value="T">Ancaman (Threats / EFAS)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Aspek Terkait
                  </label>
                  <select
                    value={manualForm.aspectId}
                    onChange={(e) =>
                      setManualForm((prev) => ({
                        ...prev,
                        aspectId: e.target.value as SwotAspectId,
                      }))
                    }
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-slate-800"
                  >
                    {ALL_ASPECT_IDS.map((aid) => (
                      <option key={aid} value={aid}>
                        {SWOT_ASPECT_META[aid].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Judul Faktor Strategis
                </label>
                <input
                  type="text"
                  value={manualForm.title}
                  onChange={(e) =>
                    setManualForm((prev) => ({ ...prev, title: e.target.value }))
                  }
                  placeholder="Contoh: Dukungan Penyertaan Modal Pemda untuk Jaringan Pipa Baru"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-800"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Uraian Kondisi / Bukti Pendukung
                </label>
                <textarea
                  rows={3}
                  value={manualForm.description}
                  onChange={(e) =>
                    setManualForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="Jelaskan fakta lapangan, dasar regulasi, atau dampak strategis terhadap perusahaan..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-800"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Label Indikator / Bukti
                  </label>
                  <input
                    type="text"
                    value={manualForm.metricLabel || ''}
                    onChange={(e) =>
                      setManualForm((prev) => ({ ...prev, metricLabel: e.target.value }))
                    }
                    placeholder="Contoh: Target APBD / Perda"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nilai / Status Bukti
                  </label>
                  <input
                    type="text"
                    value={manualForm.metricValue || ''}
                    onChange={(e) =>
                      setManualForm((prev) => ({ ...prev, metricValue: e.target.value }))
                    }
                    placeholder="Contoh: Rp 2,5 M / Tahap Pembahasan"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Bobot Relatif (1–10)
                  </label>
                  <select
                    value={manualForm.rawWeight}
                    onChange={(e) =>
                      setManualForm((prev) => ({ ...prev, rawWeight: Number(e.target.value) }))
                    }
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-slate-800"
                  >
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Rating (1–4)
                  </label>
                  <select
                    value={manualForm.rating}
                    onChange={(e) =>
                      setManualForm((prev) => ({ ...prev, rating: Number(e.target.value) }))
                    }
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-slate-800"
                  >
                    <option value={1}>1 — Rendah</option>
                    <option value={2}>2 — Sedang</option>
                    <option value={3}>3 — Kuat / Penting</option>
                    <option value={4}>4 — Sangat Dominan</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Prioritas
                  </label>
                  <select
                    value={manualForm.priority}
                    onChange={(e) =>
                      setManualForm((prev) => ({
                        ...prev,
                        priority: e.target.value as 'Tinggi' | 'Sedang' | 'Rendah',
                      }))
                    }
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white text-slate-800"
                  >
                    <option value="Tinggi">Tinggi</option>
                    <option value="Sedang">Sedang</option>
                    <option value="Rendah">Rendah</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? 'Menyimpan...' : editingFactorId ? 'Simpan Perubahan' : 'Tambahkan Faktor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
};
