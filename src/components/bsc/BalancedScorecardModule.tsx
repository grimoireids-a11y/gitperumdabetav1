import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from 'firebase/firestore';
import {
  BarChart3,
  GitBranch,
  Table2,
  Rocket,
  Sliders,
  RefreshCw,
  Save,
  Printer,
  FileText,
  FileSpreadsheet,
  RotateCcw,
  FilePlus2,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ArrowRight,
  Building2,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useFiscalYear } from '../../context/FiscalYearContext';
import { useAppBranding } from '../../context/AppBrandingContext';
import { useRolePermissions } from '../../context/RolePermissionsContext';
import {
  BSC_PERSPECTIVE_ORDER,
  BSC_PERSPECTIVE_SHORT_LABELS,
  BscInitiative,
  BscMeasure,
  BscObjective,
  BscPeriodType,
  BscScorecard,
  BscTrafficLight,
} from '../../types/bsc';
import {
  BSC_MONTH_NAMES,
  formatBscCurrency,
  formatBscNumber,
  getBscDocId,
  pullCrossModuleDataIntoBsc,
  recalculateBscScorecard,
} from '../../lib/bscEngine';
import {
  createBlankBscScorecard,
  createDefaultBscTemplate,
} from '../../data/bscTemplate';
import {
  exportBscToExcel,
  exportBscToPrintPdf,
  exportBscToWord,
} from '../../lib/bscExport';
import { BscStrategyMapView } from './BscStrategyMapView';
import { BscScorecardTable } from './BscScorecardTable';
import { BscInitiativesView } from './BscInitiativesView';
import { BscSettingsVisionView } from './BscSettingsVisionView';

type BscWorkspaceTab =
  | 'overview'
  | 'strategy_map'
  | 'scorecard'
  | 'initiatives'
  | 'settings';

const DEFAULT_UNITS = [
  'Direksi',
  'Bagian Administrasi Umum dan Keuangan',
  'Bagian Hubungan Langganan',
  'Bagian Teknik',
  'Satuan Pengawasan Intern (SPI)',
  'Unit Pelayanan Lubuk Sikaping',
  'Unit Pelayanan Rao',
  'Unit Pelayanan Panti',
  'Unit Pelayanan Bonjol',
  'Unit Pelayanan Simpati',
  'Unit Pelayanan Tigo Nagari',
];

function getTrafficLightTextClass(status: BscTrafficLight): string {
  switch (status) {
    case 'HIJAU':
      return 'text-emerald-700';
    case 'KUNING':
      return 'text-amber-700';
    case 'MERAH':
      return 'text-rose-700';
    default:
      return 'text-slate-500';
  }
}

function getTrafficLightBarColor(status: BscTrafficLight): string {
  switch (status) {
    case 'HIJAU':
      return '#059669';
    case 'KUNING':
      return '#d97706';
    case 'MERAH':
      return '#e11d48';
    default:
      return '#94a3b8';
  }
}

function getTrafficLightLabel(status: BscTrafficLight): string {
  switch (status) {
    case 'HIJAU':
      return 'Tercapai';
    case 'KUNING':
      return 'Perhatian';
    case 'MERAH':
      return 'Kritis';
    default:
      return 'Belum Diisi';
  }
}

export const BalancedScorecardModule: React.FC = () => {
  const { userProfile } = useAuth();
  const { activeYear } = useFiscalYear();
  const { branding } = useAppBranding();
  const { canEditFeature } = useRolePermissions();

  const canEdit = canEditFeature('balanced_scorecard');
  const actorName = userProfile?.displayName || userProfile?.email || 'Kepala SPI';

  const [periodType, setPeriodType] = useState<BscPeriodType>('TAHUNAN');
  const [periodValue, setPeriodValue] = useState<number>(0);
  const [activeSubTab, setActiveSubTab] = useState<BscWorkspaceTab>('overview');

  const [scorecard, setScorecard] = useState<BscScorecard>(() =>
    createDefaultBscTemplate(activeYear, 'TAHUNAN', 0, actorName)
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [isUnsavedNew, setIsUnsavedNew] = useState<boolean>(false);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [unitOptions, setUnitOptions] = useState<string[]>(DEFAULT_UNITS);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);
  const [confirmAction, setConfirmAction] = useState<'template' | 'blank' | null>(null);

  const docId = useMemo(
    () => getBscDocId(activeYear, periodType, periodValue),
    [activeYear, periodType, periodValue]
  );

  // Load master units once
  useEffect(() => {
    let mounted = true;
    getDocs(collection(db, 'units'))
      .then((snap) => {
        if (!mounted || snap.empty) return;
        const names = snap.docs
          .map((d) => String((d.data() as Record<string, unknown>).name || '').trim())
          .filter(Boolean);
        if (names.length > 0) {
          const merged = Array.from(new Set([...names, ...DEFAULT_UNITS]));
          setUnitOptions(merged);
        }
      })
      .catch(() => {
        // Fallback to DEFAULT_UNITS silently
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Load scorecard for active year & period
  useEffect(() => {
    let active = true;
    setLoading(true);
    setConfirmAction(null);
    const ref = doc(db, 'bsc_scorecards', docId);
    getDoc(ref)
      .then((snap) => {
        if (!active) return;
        if (snap.exists()) {
          const raw = snap.data() as BscScorecard;
          setScorecard(recalculateBscScorecard(raw));
          setIsUnsavedNew(false);
          setIsDirty(false);
        } else {
          // Pre-load ready-to-use Perumda Tirta Saiyo template as unsaved draft
          setScorecard(
            createDefaultBscTemplate(activeYear, periodType, periodValue, actorName)
          );
          setIsUnsavedNew(true);
          setIsDirty(true);
        }
      })
      .catch((err) => {
        if (!active) return;
        console.error('Gagal memuat Balanced Scorecard:', err);
        setScorecard(
          createDefaultBscTemplate(activeYear, periodType, periodValue, actorName)
        );
        setIsUnsavedNew(true);
        setFeedback({
          type: 'error',
          message: 'Gagal memuat dokumen dari database. Menampilkan templat lokal sementara.',
        });
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [docId, activeYear, periodType, periodValue, actorName]);

  const mutateScorecard = useCallback(
    (updater: (prev: BscScorecard) => BscScorecard) => {
      setScorecard((prev) => {
        const next = updater(prev);
        return recalculateBscScorecard({
          ...next,
          updatedAt: new Date().toISOString(),
          updatedBy: actorName,
        });
      });
      setIsDirty(true);
    },
    [actorName]
  );

  const handleSaveToFirestore = async () => {
    if (!canEdit) return;
    setSaving(true);
    setFeedback(null);
    const path = `bsc_scorecards/${docId}`;
    try {
      const payload = recalculateBscScorecard({
        ...scorecard,
        id: docId,
        year: activeYear,
        periodType,
        periodValue: periodType === 'TAHUNAN' ? 0 : periodValue,
        updatedAt: new Date().toISOString(),
        updatedBy: actorName,
      });
      await setDoc(doc(db, 'bsc_scorecards', docId), payload);
      setScorecard(payload);
      setIsUnsavedNew(false);
      setIsDirty(false);
      setFeedback({
        type: 'success',
        message: `Balanced Scorecard (${payload.periodLabel}) berhasil disimpan ke database.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: 'Gagal menyimpan Balanced Scorecard. Periksa koneksi atau izin akses.',
      });
      handleFirestoreError(err, OperationType.WRITE, path);
    } finally {
      setSaving(false);
    }
  };

  const handleSyncCrossModules = async () => {
    if (!canEdit) return;
    setSyncing(true);
    setFeedback(null);
    try {
      const result = await pullCrossModuleDataIntoBsc(scorecard, activeYear, actorName);
      setScorecard(result.scorecard);
      setIsDirty(true);
      if (result.updatedCount > 0) {
        setFeedback({
          type: 'success',
          message: `${result.updatedCount} indikator berhasil disinkronkan dari ${result.sourcesSummary.join(', ')}. Klik Simpan untuk menetapkan perubahan.`,
        });
      } else {
        setFeedback({
          type: 'info',
          message:
            result.sourcesSummary.length > 0
              ? `Sumber diperiksa (${result.sourcesSummary.join(', ')}), namun belum ada kode indikator baru yang cocok untuk diperbarui.`
              : `Belum ditemukan data EVKIN SPI, KPI Korporat, RKA, Risiko, atau Tindak Lanjut untuk Tahun ${activeYear}.`,
        });
      }
    } catch (err) {
      console.error('Error syncing BSC modules:', err);
      setFeedback({
        type: 'error',
        message: 'Terjadi kendala saat menarik data lintas modul.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleApplyTemplate = () => {
    const fresh = createDefaultBscTemplate(activeYear, periodType, periodValue, actorName);
    setScorecard(fresh);
    setIsDirty(true);
    setConfirmAction(null);
    setFeedback({
      type: 'info',
      message:
        'Templat standar Perumda Air Minum Tirta Saiyo (12 Sasaran, 22 KPI, 8 Inisiatif) dimuat. Klik Simpan untuk menyimpannya.',
    });
  };

  const handleResetBlank = () => {
    const blank = createBlankBscScorecard(activeYear, periodType, periodValue, actorName);
    setScorecard(blank);
    setIsDirty(true);
    setConfirmAction(null);
    setFeedback({
      type: 'info',
      message: 'Dokumen dikosongkan menjadi struktur awal 4 perspektif. Klik Simpan jika ingin menyimpan.',
    });
  };

  // Handlers passed to child views
  const handleUpdateObjectiveLinks = (objectiveId: string, causalParentIds: string[]) => {
    mutateScorecard((prev) => ({
      ...prev,
      objectives: prev.objectives.map((o) =>
        o.id === objectiveId ? { ...o, causalParentIds } : o
      ),
    }));
  };

  const handleInlineUpdateMeasure = (
    measureId: string,
    patch: Partial<Pick<BscMeasure, 'target' | 'actual' | 'notes'>>
  ) => {
    mutateScorecard((prev) => ({
      ...prev,
      measures: prev.measures.map((m) => (m.id === measureId ? { ...m, ...patch } : m)),
    }));
  };

  const handleSaveObjective = (obj: BscObjective) => {
    mutateScorecard((prev) => {
      const exists = prev.objectives.some((o) => o.id === obj.id);
      return {
        ...prev,
        objectives: exists
          ? prev.objectives.map((o) => (o.id === obj.id ? obj : o))
          : [...prev.objectives, obj],
      };
    });
  };

  const handleDeleteObjective = (objId: string) => {
    mutateScorecard((prev) => ({
      ...prev,
      objectives: prev.objectives
        .filter((o) => o.id !== objId)
        .map((o) => ({
          ...o,
          causalParentIds: o.causalParentIds.filter((pid) => pid !== objId),
        })),
      measures: prev.measures.filter((m) => m.objectiveId !== objId),
      initiatives: prev.initiatives.filter((i) => i.objectiveId !== objId),
    }));
  };

  const handleSaveMeasure = (measure: BscMeasure) => {
    mutateScorecard((prev) => {
      const exists = prev.measures.some((m) => m.id === measure.id);
      return {
        ...prev,
        measures: exists
          ? prev.measures.map((m) => (m.id === measure.id ? measure : m))
          : [...prev.measures, measure],
      };
    });
  };

  const handleDeleteMeasure = (measureId: string) => {
    mutateScorecard((prev) => ({
      ...prev,
      measures: prev.measures.filter((m) => m.id !== measureId),
    }));
  };

  const handleInlineUpdateInitiative = (
    initiativeId: string,
    patch: Partial<Pick<BscInitiative, 'progressPct' | 'status'>>
  ) => {
    mutateScorecard((prev) => ({
      ...prev,
      initiatives: prev.initiatives.map((i) =>
        i.id === initiativeId ? { ...i, ...patch } : i
      ),
    }));
  };

  const handleSaveInitiative = (initiative: BscInitiative) => {
    mutateScorecard((prev) => {
      const exists = prev.initiatives.some((i) => i.id === initiative.id);
      return {
        ...prev,
        initiatives: exists
          ? prev.initiatives.map((i) => (i.id === initiative.id ? initiative : i))
          : [...prev.initiatives, initiative],
      };
    });
  };

  const handleDeleteInitiative = (initiativeId: string) => {
    mutateScorecard((prev) => ({
      ...prev,
      initiatives: prev.initiatives.filter((i) => i.id !== initiativeId),
    }));
  };

  // Analytics derived for Executive Overview
  const analytics = useMemo(() => {
    const greenCount = scorecard.measures.filter((m) => m.status === 'HIJAU').length;
    const yellowCount = scorecard.measures.filter((m) => m.status === 'KUNING').length;
    const redCount = scorecard.measures.filter((m) => m.status === 'MERAH').length;
    const emptyCount = scorecard.measures.filter((m) => m.status === 'BELUM_DIISI').length;

    const avgInitProgress =
      scorecard.initiatives.length > 0
        ? scorecard.initiatives.reduce((s, i) => s + (Number(i.progressPct) || 0), 0) /
          scorecard.initiatives.length
        : 0;

    const totalBudget = scorecard.initiatives.reduce(
      (s, i) => s + (Number(i.budgetEstimate) || 0),
      0
    );

    const priorityMeasures = [...scorecard.measures]
      .filter((m) => m.status === 'MERAH' || m.status === 'KUNING')
      .sort((a, b) => a.score - b.score)
      .slice(0, 6);

    // Unit cascading summary
    const unitMap = new Map<
      string,
      {
        unit: string;
        objectives: number;
        measures: number;
        scoreSum: number;
        evaluatedMeasures: number;
        initiatives: number;
        initProgressSum: number;
      }
    >();

    const ensureUnit = (name: string) => {
      const key = name.trim() || 'Unit Kerja Umum';
      let entry = unitMap.get(key);
      if (!entry) {
        entry = {
          unit: key,
          objectives: 0,
          measures: 0,
          scoreSum: 0,
          evaluatedMeasures: 0,
          initiatives: 0,
          initProgressSum: 0,
        };
        unitMap.set(key, entry);
      }
      return entry;
    };

    scorecard.objectives.forEach((o) => {
      ensureUnit(o.ownerUnitName).objectives += 1;
    });
    scorecard.measures.forEach((m) => {
      const entry = ensureUnit(m.ownerUnitName);
      entry.measures += 1;
      if (m.status !== 'BELUM_DIISI') {
        entry.evaluatedMeasures += 1;
        entry.scoreSum += m.score;
      }
    });
    scorecard.initiatives.forEach((i) => {
      const entry = ensureUnit(i.picUnit);
      entry.initiatives += 1;
      entry.initProgressSum += Number(i.progressPct) || 0;
    });

    const unitCascading = Array.from(unitMap.values())
      .map((u) => ({
        unit: u.unit,
        objectives: u.objectives,
        measures: u.measures,
        avgScore: u.evaluatedMeasures > 0 ? u.scoreSum / u.evaluatedMeasures : null,
        initiatives: u.initiatives,
        avgInitProgress: u.initiatives > 0 ? u.initProgressSum / u.initiatives : null,
      }))
      .sort((a, b) => b.measures + b.objectives - (a.measures + a.objectives));

    return {
      greenCount,
      yellowCount,
      redCount,
      emptyCount,
      avgInitProgress,
      totalBudget,
      priorityMeasures,
      unitCascading,
    };
  }, [scorecard]);

  const exportBranding = useMemo(
    () => ({
      institutionName: branding.institutionName,
      address: branding.address || branding.officeAddress,
      logoUrl: branding.logoType === 'image' ? branding.logoUrl : undefined,
    }),
    [branding]
  );

  // Radial arc gauge geometry for Total BSC Score (0..100)
  const gaugeRadius = 46;
  const gaugeCircumference = 2 * Math.PI * gaugeRadius;
  const gaugeClamped = Math.max(0, Math.min(100, scorecard.totalScore));
  const gaugeDashOffset = gaugeCircumference * (1 - gaugeClamped / 100);
  const gaugeStrokeColor =
    gaugeClamped >= 90
      ? '#059669'
      : gaugeClamped >= 75
      ? '#0284c7'
      : gaugeClamped >= 60
      ? '#d97706'
      : '#e11d48';

  const workspaceTabs: {
    id: BscWorkspaceTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'overview', label: 'Ringkasan Eksekutif', icon: BarChart3 },
    { id: 'strategy_map', label: 'Peta Strategi', icon: GitBranch },
    { id: 'scorecard', label: 'Matriks Scorecard & KPI', icon: Table2 },
    { id: 'initiatives', label: 'Inisiatif Strategis', icon: Rocket },
    { id: 'settings', label: 'Visi, Misi & Bobot', icon: Sliders },
  ];

  return (
    <div className="space-y-5">
      {/* Header & Period / Export Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <h2 className="text-lg font-bold text-slate-900 tracking-tight truncate">
              {scorecard.title}
            </h2>
            <p className="text-xs text-slate-600">
              {scorecard.periodLabel} · {scorecard.strategicHorizon} · Status:{' '}
              <span className="font-semibold text-slate-800">{scorecard.approvalStatus}</span>
              {scorecard.syncMeta?.lastSyncedAt && (
                <>
                  {' '}
                  · Sinkronisasi terakhir:{' '}
                  <span className="tabular-nums">
                    {new Intl.DateTimeFormat('id-ID', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    }).format(new Date(scorecard.syncMeta.lastSyncedAt))}
                  </span>
                </>
              )}
            </p>
          </div>

          {/* Period Selectors */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
              {(['TAHUNAN', 'TRIWULAN', 'BULANAN'] as BscPeriodType[]).map((pt) => (
                <button
                  key={pt}
                  type="button"
                  onClick={() => {
                    setPeriodType(pt);
                    setPeriodValue(pt === 'TAHUNAN' ? 0 : 1);
                  }}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    periodType === pt
                      ? 'bg-white text-emerald-800 shadow-2xs border border-slate-200/80'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {pt === 'TAHUNAN'
                    ? 'Tahunan'
                    : pt === 'TRIWULAN'
                    ? 'Triwulan'
                    : 'Bulanan'}
                </button>
              ))}
            </div>

            {periodType === 'TRIWULAN' && (
              <select
                value={periodValue}
                onChange={(e) => setPeriodValue(Number(e.target.value))}
                className="px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:border-emerald-600"
              >
                <option value={1}>Triwulan I</option>
                <option value={2}>Triwulan II</option>
                <option value={3}>Triwulan III</option>
                <option value={4}>Triwulan IV</option>
              </select>
            )}

            {periodType === 'BULANAN' && (
              <select
                value={periodValue}
                onChange={(e) => setPeriodValue(Number(e.target.value))}
                className="px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:border-emerald-600"
              >
                {BSC_MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx + 1}>
                    {name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Action Buttons Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={handleSyncCrossModules}
                  disabled={syncing || loading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  <span>{syncing ? 'Menarik Data...' : 'Tarik Data Lintas Modul'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmAction('template')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5 text-slate-500" />
                  <span>Muat Templat BUMD</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmAction('blank')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                  <span>Reset Kosong</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveToFirestore}
                  disabled={saving || loading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  <span>{saving ? 'Menyimpan...' : isDirty ? 'Simpan Perubahan' : 'Simpan'}</span>
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportBscToPrintPdf(scorecard, exportBranding)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>Cetak PDF</span>
            </button>
            <button
              type="button"
              onClick={() => exportBscToWord(scorecard, exportBranding)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-sky-600" />
              <span>Word</span>
            </button>
            <button
              type="button"
              onClick={() => exportBscToExcel(scorecard)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              <span>Excel</span>
            </button>
          </div>
        </div>

        {/* Inline Confirm Strip for Template / Reset (no window.confirm) */}
        {confirmAction && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                {confirmAction === 'template'
                  ? 'Muat ulang Templat Standar Perumda Air Minum Tirta Saiyo? Data draf periode ini akan diganti sampai Anda klik Simpan.'
                  : 'Kosongkan seluruh sasaran, KPI, dan inisiatif untuk periode ini?'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={confirmAction === 'template' ? handleApplyTemplate : handleResetBlank}
                className="px-3 py-1 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 rounded-md cursor-pointer"
              >
                Ya, Lanjutkan
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-3 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
              >
                Batal
              </button>
            </div>
          </div>
        )}

        {/* Unsaved Draft Info Strip */}
        {isUnsavedNew && !loading && !confirmAction && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
            <span>
              Dokumen periode <strong>{scorecard.periodLabel}</strong> belum tersimpan di database.
              Templat siap pakai Perumda Air Minum Tirta Saiyo telah dimuat agar dapat langsung disesuaikan atau disimpan.
            </span>
          </div>
        )}

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`flex items-center justify-between gap-2 px-3.5 py-2 rounded-lg border text-xs font-medium ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : feedback.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-sky-50 border-sky-200 text-sky-800'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-[11px] font-semibold underline cursor-pointer shrink-0"
            >
              Tutup
            </button>
          </div>
        )}
      </div>

      {/* Workspace Navigation Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200">
        {workspaceTabs.map((t) => {
          const Icon = t.icon;
          const isActive = activeSubTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveSubTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'border-emerald-700 text-emerald-800 bg-white'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Loading Indicator */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 flex flex-col items-center justify-center gap-2 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
          <p className="text-xs font-medium">Memuat Balanced Scorecard {scorecard.periodLabel}...</p>
        </div>
      ) : (
        <>
          {/* TAB 1: RINGKASAN EKSEKUTIF */}
          {activeSubTab === 'overview' && (
            <div className="space-y-5">
              {/* Top Executive Score & KPI Distribution */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Radial Gauge Card */}
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex items-center gap-5">
                  <div className="relative w-28 h-28 shrink-0">
                    <svg viewBox="0 0 112 112" className="w-full h-full -rotate-90">
                      <circle
                        cx="56"
                        cy="56"
                        r={gaugeRadius}
                        fill="none"
                        stroke="#e2e8f0"
                        strokeWidth="10"
                      />
                      <circle
                        cx="56"
                        cy="56"
                        r={gaugeRadius}
                        fill="none"
                        stroke={gaugeStrokeColor}
                        strokeWidth="10"
                        strokeLinecap="round"
                        strokeDasharray={gaugeCircumference}
                        strokeDashoffset={gaugeDashOffset}
                      />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-2xl font-bold text-slate-900 tabular-nums leading-none">
                        {formatBscNumber(scorecard.totalScore, 1)}
                      </span>
                      <span className="text-[10px] font-medium text-slate-500 mt-1">
                        dari 100
                      </span>
                    </div>
                  </div>
                  <div className="min-w-0 space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Skor Balanced Scorecard
                    </p>
                    <p className="text-xl font-bold text-slate-900">
                      Predikat: {scorecard.overallPredicate}
                    </p>
                    <p className="text-xs text-slate-600 line-clamp-2">{scorecard.vision}</p>
                  </div>
                </div>

                {/* Measure Traffic Light Distribution */}
                <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Status Indikator Ukuran (KPI)
                    </p>
                    <span className="text-xs font-semibold text-slate-700 tabular-nums">
                      {scorecard.measures.length} KPI
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-3 my-3">
                    <div>
                      <p className="text-2xl font-bold text-emerald-700 tabular-nums">
                        {analytics.greenCount}
                      </p>
                      <p className="text-[11px] font-medium text-slate-600">Tercapai</p>
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-amber-700 tabular-nums">
                        {analytics.yellowCount}
                      </p>
                      <p className="text-[11px] font-medium text-slate-600">Perhatian</p>
                    </div>
                    <div>
                      <p className="text-2xl font-bold text-rose-700 tabular-nums">
                        {analytics.redCount}
                      </p>
                      <p className="text-[11px] font-medium text-slate-600">Kritis</p>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {scorecard.objectives.length} sasaran strategis · {analytics.emptyCount} belum terisi
                  </p>
                </div>

                {/* Initiatives Snapshot */}
                <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Inisiatif Strategis
                    </p>
                    <span className="text-xs font-semibold text-slate-700 tabular-nums">
                      {scorecard.initiatives.length} Program
                    </span>
                  </div>
                  <div className="my-2">
                    <p className="text-2xl font-bold text-slate-900 tabular-nums">
                      {formatBscNumber(analytics.avgInitProgress, 1)}%
                    </p>
                    <div className="mt-1.5 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full"
                        style={{
                          width: `${Math.min(100, Math.max(0, analytics.avgInitProgress))}%`,
                        }}
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 truncate tabular-nums">
                    Anggaran: {formatBscCurrency(analytics.totalBudget)}
                  </p>
                </div>
              </div>

              {/* 4 Perspective Breakdown Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {BSC_PERSPECTIVE_ORDER.map((pid) => {
                  const p = scorecard.perspectives.find((item) => item.id === pid);
                  if (!p) return null;
                  const objCount = scorecard.objectives.filter(
                    (o) => o.perspectiveId === pid
                  ).length;
                  const measCount = scorecard.measures.filter(
                    (m) => m.perspectiveId === pid
                  ).length;
                  return (
                    <div
                      key={pid}
                      className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-slate-900">{p.shortName}</p>
                          <p className="text-[11px] text-slate-500">
                            Bobot {formatBscNumber(p.weightPct, 0)}% · {objCount} Sasaran · {measCount} KPI
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-semibold whitespace-nowrap ${getTrafficLightTextClass(
                            p.status
                          )}`}
                        >
                          {getTrafficLightLabel(p.status)}
                        </span>
                      </div>

                      <div className="flex items-baseline justify-between">
                        <span className="text-2xl font-bold text-slate-900 tabular-nums">
                          {formatBscNumber(p.computedScore, 1)}
                        </span>
                        <span className="text-xs text-slate-500 tabular-nums">
                          Kontribusi: <strong className="text-slate-800">{formatBscNumber(p.weightedContribution, 2)}</strong>
                        </span>
                      </div>

                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(100, Math.max(0, p.computedScore))}%`,
                            backgroundColor: getTrafficLightBarColor(p.status),
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pure SVG Horizontal Perspective Comparison Chart */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Perbandingan Skor Aktual vs Target (100) per Perspektif
                    </h3>
                    <p className="text-xs text-slate-500">
                      Garis putus-putus menandakan ambang capaian ideal (90) dan batas perhatian (75)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('strategy_map')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                  >
                    <span>Lihat Peta Strategi</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="w-full overflow-x-auto">
                  <svg
                    viewBox="0 0 760 190"
                    className="w-full min-w-[540px] h-auto"
                    role="img"
                    aria-label="Grafik perbandingan skor 4 perspektif Balanced Scorecard"
                  >
                    {/* Reference grid lines at 0, 50, 75, 90, 100 */}
                    {[0, 25, 50, 75, 90, 100].map((tick) => {
                      const x = 190 + (tick / 100) * 470;
                      const isThreshold = tick === 75 || tick === 90;
                      return (
                        <g key={tick}>
                          <line
                            x1={x}
                            y1={12}
                            x2={x}
                            y2={158}
                            stroke={isThreshold ? '#cbd5e1' : '#f1f5f9'}
                            strokeWidth={isThreshold ? 1.2 : 1}
                            strokeDasharray={isThreshold ? '4 3' : undefined}
                          />
                          <text
                            x={x}
                            y={176}
                            textAnchor="middle"
                            fontSize="10"
                            fill="#64748b"
                          >
                            {tick}
                          </text>
                        </g>
                      );
                    })}

                    {BSC_PERSPECTIVE_ORDER.map((pid, idx) => {
                      const p = scorecard.perspectives.find((item) => item.id === pid);
                      const score = p?.computedScore || 0;
                      const y = 24 + idx * 34;
                      const barW = Math.max(0, Math.min(470, (score / 100) * 470));
                      const barColor = getTrafficLightBarColor(p?.status || 'BELUM_DIISI');
                      return (
                        <g key={pid}>
                          <text
                            x={180}
                            y={y + 13}
                            textAnchor="end"
                            fontSize="11"
                            fontWeight="600"
                            fill="#1e293b"
                          >
                            {BSC_PERSPECTIVE_SHORT_LABELS[pid]}
                          </text>
                          <rect
                            x={190}
                            y={y}
                            width={470}
                            height={18}
                            rx={4}
                            fill="#f1f5f9"
                          />
                          <rect
                            x={190}
                            y={y}
                            width={barW}
                            height={18}
                            rx={4}
                            fill={barColor}
                          />
                          <text
                            x={670}
                            y={y + 13}
                            textAnchor="start"
                            fontSize="11"
                            fontWeight="700"
                            fill="#0f172a"
                          >
                            {formatBscNumber(score, 1)} ({formatBscNumber(p?.weightedContribution || 0, 1)})
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              </div>

              {/* Two-column Analytical Section */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Priority Improvement Indicators */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Indikator Prioritas Perbaikan
                      </h3>
                      <p className="text-xs text-slate-500">
                        KPI berstatus Kritis atau Perhatian dengan skor terendah
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSubTab('scorecard')}
                      className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap cursor-pointer"
                    >
                      Kelola KPI
                    </button>
                  </div>

                  {analytics.priorityMeasures.length === 0 ? (
                    <p className="text-xs text-slate-500 py-6 text-center">
                      Tidak ada indikator berstatus Kritis atau Perhatian pada periode ini.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {analytics.priorityMeasures.map((m) => (
                        <div
                          key={m.id}
                          className="py-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">
                              {m.code} · {m.name}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {BSC_PERSPECTIVE_SHORT_LABELS[m.perspectiveId]} · Target{' '}
                              {formatBscNumber(m.target, 2)} {m.unit} · Realisasi{' '}
                              {formatBscNumber(m.actual, 2)} {m.unit}
                            </p>
                          </div>
                          <div className="text-right shrink-0">
                            <p
                              className={`font-bold tabular-nums ${getTrafficLightTextClass(
                                m.status
                              )}`}
                            >
                              {formatBscNumber(m.score, 1)}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {getTrafficLightLabel(m.status)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Cascading Alignment per Unit Kerja */}
                <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Penyelarasan (Cascading) per Unit Kerja
                    </h3>
                    <p className="text-xs text-slate-500">
                      Distribusi sasaran strategis, skor KPI rata-rata, dan progres inisiatif per unit
                    </p>
                  </div>

                  {analytics.unitCascading.length === 0 ? (
                    <p className="text-xs text-slate-500 py-6 text-center">
                      Belum ada pemetaan unit kerja pada sasaran maupun indikator.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-[11px] text-slate-500 font-semibold">
                            <th className="py-2 pr-2">Unit Kerja</th>
                            <th className="py-2 px-2 text-right">SS / KPI</th>
                            <th className="py-2 px-2 text-right">Rata Skor</th>
                            <th className="py-2 pl-2 text-right">Inisiatif</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {analytics.unitCascading.map((u) => (
                            <tr key={u.unit}>
                              <td className="py-2 pr-2 font-medium text-slate-800">
                                <div className="flex items-center gap-1.5">
                                  <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span className="truncate max-w-[200px]" title={u.unit}>
                                    {u.unit}
                                  </span>
                                </div>
                              </td>
                              <td className="py-2 px-2 text-right tabular-nums text-slate-600">
                                {u.objectives} / {u.measures}
                              </td>
                              <td className="py-2 px-2 text-right font-semibold tabular-nums text-slate-900">
                                {u.avgScore === null ? '—' : formatBscNumber(u.avgScore, 1)}
                              </td>
                              <td className="py-2 pl-2 text-right tabular-nums text-slate-600">
                                {u.initiatives === 0
                                  ? '—'
                                  : `${u.initiatives} (${formatBscNumber(u.avgInitProgress, 0)}%)`}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PETA STRATEGI */}
          {activeSubTab === 'strategy_map' && (
            <BscStrategyMapView
              scorecard={scorecard}
              canEdit={canEdit}
              onUpdateObjectiveLinks={handleUpdateObjectiveLinks}
              onSelectObjectiveForEdit={() => setActiveSubTab('scorecard')}
            />
          )}

          {/* TAB 3: MATRIKS SCORECARD & KPI */}
          {activeSubTab === 'scorecard' && (
            <BscScorecardTable
              scorecard={scorecard}
              canEdit={canEdit}
              unitOptions={unitOptions}
              onInlineUpdateMeasure={handleInlineUpdateMeasure}
              onSaveObjective={handleSaveObjective}
              onDeleteObjective={handleDeleteObjective}
              onSaveMeasure={handleSaveMeasure}
              onDeleteMeasure={handleDeleteMeasure}
            />
          )}

          {/* TAB 4: INISIATIF STRATEGIS */}
          {activeSubTab === 'initiatives' && (
            <BscInitiativesView
              scorecard={scorecard}
              canEdit={canEdit}
              unitOptions={unitOptions}
              onInlineUpdateInitiative={handleInlineUpdateInitiative}
              onSaveInitiative={handleSaveInitiative}
              onDeleteInitiative={handleDeleteInitiative}
            />
          )}

          {/* TAB 5: VISI, MISI & BOBOT */}
          {activeSubTab === 'settings' && (
            <BscSettingsVisionView
              scorecard={scorecard}
              canEdit={canEdit}
              onChange={mutateScorecard}
            />
          )}
        </>
      )}
    </div>
  );
};
