import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  ArrowUp,
  ArrowDown,
  Minus,
  Link2,
} from 'lucide-react';
import {
  BSC_PERSPECTIVE_ORDER,
  BSC_PERSPECTIVE_SHORT_LABELS,
  BscLinkedModuleKey,
  BscMeasure,
  BscObjective,
  BscPerspectiveId,
  BscPolarity,
  BscScorecard,
  BscTrafficLight,
} from '../../types/bsc';
import { formatBscNumber } from '../../lib/bscEngine';

interface Props {
  scorecard: BscScorecard;
  canEdit: boolean;
  unitOptions: string[];
  onInlineUpdateMeasure: (
    measureId: string,
    patch: Partial<Pick<BscMeasure, 'target' | 'actual' | 'notes'>>
  ) => void;
  onSaveObjective: (obj: BscObjective) => void;
  onDeleteObjective: (objId: string) => void;
  onSaveMeasure: (measure: BscMeasure) => void;
  onDeleteMeasure: (measureId: string) => void;
}

const EVKIN_SYNC_KEY_OPTIONS: { value: string; label: string; module: BscLinkedModuleKey }[] = [
  { value: '', label: 'Manual (Tanpa Tautan Otomatis)', module: 'MANUAL' },
  { value: 'ROE', label: 'EVKIN SPI — Return on Equity (ROE)', module: 'EVKIN' },
  { value: 'BOPO', label: 'EVKIN SPI — Rasio Operasi (BOPO)', module: 'EVKIN' },
  { value: 'RASIO_KAS', label: 'EVKIN SPI — Rasio Kas (Cash Ratio)', module: 'EVKIN' },
  { value: 'EFEKTIVITAS_PENAGIHAN', label: 'EVKIN SPI — Efektivitas Penagihan', module: 'EVKIN' },
  { value: 'SOLVABILITAS', label: 'EVKIN SPI — Rasio Solvabilitas', module: 'EVKIN' },
  { value: 'CAKUPAN_TEKNIS', label: 'EVKIN SPI — Cakupan Pelayanan Teknis', module: 'EVKIN' },
  { value: 'PERTUMBUHAN_PELANGGAN', label: 'EVKIN SPI — Pertumbuhan Pelanggan', module: 'EVKIN' },
  { value: 'PENYELESAIAN_PENGADUAN', label: 'EVKIN SPI — Penyelesaian Pengaduan', module: 'EVKIN' },
  { value: 'KUALITAS_AIR', label: 'EVKIN SPI — Kualitas Air Pelanggan', module: 'EVKIN' },
  { value: 'KONSUMSI_DOMESTIK', label: 'EVKIN SPI — Konsumsi Air Domestik', module: 'EVKIN' },
  { value: 'EFISIENSI_PRODUKSI', label: 'EVKIN SPI — Efisiensi Produksi', module: 'EVKIN' },
  { value: 'NRW', label: 'EVKIN SPI — Kehilangan Air Distribusi (NRW)', module: 'EVKIN' },
  { value: 'JAM_OPERASI', label: 'EVKIN SPI — Jam Operasi Layanan', module: 'EVKIN' },
  { value: 'TEKANAN_AIR', label: 'EVKIN SPI — Tekanan Air >= 0,7 Bar', module: 'EVKIN' },
  { value: 'PENGGANTIAN_METER', label: 'EVKIN SPI — Penggantian / Kalibrasi Meter', module: 'EVKIN' },
  { value: 'RASIO_PEGAWAI', label: 'EVKIN SPI — Rasio Pegawai per 1.000 SR', module: 'EVKIN' },
  { value: 'RASIO_DIKLAT', label: 'EVKIN SPI — Rasio Diklat Pegawai', module: 'EVKIN' },
  { value: 'RASIO_BIAYA_DIKLAT', label: 'EVKIN SPI — Rasio Biaya Diklat', module: 'EVKIN' },
  { value: 'SKOR_PUPR', label: 'EVKIN SPI — Skor Kesehatan KemenPUPR', module: 'EVKIN' },
  { value: 'SKOR_KEPMENDAGRI', label: 'EVKIN SPI — Skor Kepmendagri 47/1999', module: 'EVKIN' },
  { value: 'SERAPAN_RKA', label: 'RKA — Tingkat Realisasi Anggaran RKA', module: 'RKA' },
  { value: 'MITIGASI_RISIKO', label: 'Risiko — Persentase Mitigasi Risiko Terkendali', module: 'RISK' },
  { value: 'TINDAK_LANJUT_AUDIT', label: 'Audit — Penyelesaian Tindak Lanjut Rekomendasi', module: 'FINDINGS' },
];

function getStatusMeta(status: BscTrafficLight): {
  label: string;
  textClass: string;
  dotClass: string;
} {
  switch (status) {
    case 'HIJAU':
      return { label: 'Tercapai', textClass: 'text-emerald-700', dotClass: 'bg-emerald-600' };
    case 'KUNING':
      return { label: 'Perhatian', textClass: 'text-amber-700', dotClass: 'bg-amber-500' };
    case 'MERAH':
      return { label: 'Kritis', textClass: 'text-rose-700', dotClass: 'bg-rose-600' };
    default:
      return { label: 'Belum Diisi', textClass: 'text-slate-500', dotClass: 'bg-slate-300' };
  }
}

function polarityLabel(polarity: BscPolarity) {
  if (polarity === 'MAXIMIZE') {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] text-slate-600" title="Semakin tinggi semakin baik">
        <ArrowUp className="w-3 h-3 text-emerald-700" />
        Max
      </span>
    );
  }
  if (polarity === 'MINIMIZE') {
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] text-slate-600" title="Semakin rendah semakin baik">
        <ArrowDown className="w-3 h-3 text-sky-700" />
        Min
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 text-[11px] text-slate-600" title="Mendekati target paling baik">
      <Minus className="w-3 h-3 text-amber-700" />
      Stabil
    </span>
  );
}

export const BscScorecardTable: React.FC<Props> = ({
  scorecard,
  canEdit,
  unitOptions,
  onInlineUpdateMeasure,
  onSaveObjective,
  onDeleteObjective,
  onSaveMeasure,
  onDeleteMeasure,
}) => {
  const [perspectiveFilter, setPerspectiveFilter] = useState<'ALL' | BscPerspectiveId>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | BscTrafficLight>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Inline delete confirmation states (no window.confirm)
  const [confirmDeleteObjId, setConfirmDeleteObjId] = useState<string | null>(null);
  const [confirmDeleteMeasureId, setConfirmDeleteMeasureId] = useState<string | null>(null);

  // Objective modal
  const [objModalOpen, setObjModalOpen] = useState(false);
  const [editingObj, setEditingObj] = useState<BscObjective | null>(null);

  // Measure modal
  const [measureModalOpen, setMeasureModalOpen] = useState(false);
  const [editingMeasure, setEditingMeasure] = useState<BscMeasure | null>(null);

  const visiblePerspectives = useMemo(() => {
    return BSC_PERSPECTIVE_ORDER.filter(
      (pid) => perspectiveFilter === 'ALL' || perspectiveFilter === pid
    );
  }, [perspectiveFilter]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const openNewObjective = (defaultPerspective: BscPerspectiveId = 'KEUANGAN') => {
    const prefixMap: Record<BscPerspectiveId, string> = {
      KEUANGAN: 'SS-K',
      PELANGGAN: 'SS-P',
      PROSES_INTERNAL: 'SS-I',
      PEMBELAJARAN_PERTUMBUHAN: 'SS-L',
    };
    const count =
      scorecard.objectives.filter((o) => o.perspectiveId === defaultPerspective).length + 1;
    setEditingObj({
      id: `obj-${Date.now()}`,
      code: `${prefixMap[defaultPerspective]}${count}`,
      perspectiveId: defaultPerspective,
      title: '',
      description: '',
      strategicTheme: scorecard.strategicThemes[0] || '',
      ownerUnitName: unitOptions[0] || 'Bagian Administrasi Umum dan Keuangan',
      causalParentIds: [],
      weightPct: 30,
      computedScore: 0,
      status: 'BELUM_DIISI',
    });
    setObjModalOpen(true);
  };

  const openNewMeasure = (objective?: BscObjective) => {
    const targetObj = objective || scorecard.objectives[0];
    const pid: BscPerspectiveId = targetObj?.perspectiveId || 'KEUANGAN';
    const prefixMap: Record<BscPerspectiveId, string> = {
      KEUANGAN: 'IK-K',
      PELANGGAN: 'IK-P',
      PROSES_INTERNAL: 'IK-I',
      PEMBELAJARAN_PERTUMBUHAN: 'IK-L',
    };
    const count = scorecard.measures.filter((m) => m.perspectiveId === pid).length + 1;
    setEditingMeasure({
      id: `m-${Date.now()}`,
      code: `${prefixMap[pid]}${count}`,
      objectiveId: targetObj?.id || '',
      perspectiveId: pid,
      name: '',
      formula: '',
      unit: '%',
      polarity: 'MAXIMIZE',
      weightPct: 50,
      baseline: 0,
      target: 100,
      actual: null,
      greenThresholdPct: 90,
      yellowThresholdPct: 75,
      frequency: 'Triwulanan',
      dataSource: 'Laporan Unit Kerja',
      linkedModuleKey: 'MANUAL',
      linkedEvkinKey: '',
      linkedKpiCode: '',
      ownerUnitName: targetObj?.ownerUnitName || unitOptions[0] || 'Bagian Teknik',
      achievementPct: 0,
      score: 0,
      status: 'BELUM_DIISI',
      notes: '',
    });
    setMeasureModalOpen(true);
  };

  const handleSubmitObjective = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingObj || !editingObj.title.trim()) return;
    onSaveObjective({
      ...editingObj,
      code: editingObj.code.trim() || 'SS-01',
      title: editingObj.title.trim(),
      description: editingObj.description.trim(),
      weightPct: Math.max(1, Number(editingObj.weightPct) || 0),
    });
    setObjModalOpen(false);
    setEditingObj(null);
  };

  const handleSubmitMeasure = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMeasure || !editingMeasure.name.trim() || !editingMeasure.objectiveId) return;
    const parentObj = scorecard.objectives.find((o) => o.id === editingMeasure.objectiveId);
    onSaveMeasure({
      ...editingMeasure,
      perspectiveId: parentObj?.perspectiveId || editingMeasure.perspectiveId,
      code: editingMeasure.code.trim() || 'IK-01',
      name: editingMeasure.name.trim(),
      weightPct: Math.max(1, Number(editingMeasure.weightPct) || 0),
    });
    setMeasureModalOpen(false);
    setEditingMeasure(null);
  };

  return (
    <div className="space-y-4">
      {/* Filter & Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Perspective Segmented Control */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 lg:pb-0">
            <button
              type="button"
              onClick={() => setPerspectiveFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                perspectiveFilter === 'ALL'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Semua Perspektif
            </button>
            {BSC_PERSPECTIVE_ORDER.map((pid) => (
              <button
                key={pid}
                type="button"
                onClick={() => setPerspectiveFilter(pid)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  perspectiveFilter === pid
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {BSC_PERSPECTIVE_SHORT_LABELS[pid]}
              </button>
            ))}
          </div>

          {/* Add Buttons */}
          {canEdit && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  openNewObjective(
                    perspectiveFilter === 'ALL' ? 'KEUANGAN' : perspectiveFilter
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Sasaran Strategis
              </button>
              <button
                type="button"
                disabled={scorecard.objectives.length === 0}
                onClick={() => openNewMeasure()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Indikator Ukuran
              </button>
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kode, sasaran strategis, indikator, atau unit kerja..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                { id: 'ALL', label: 'Semua Status' },
                { id: 'HIJAU', label: 'Tercapai' },
                { id: 'KUNING', label: 'Perhatian' },
                { id: 'MERAH', label: 'Kritis' },
                { id: 'BELUM_DIISI', label: 'Belum Diisi' },
              ] as const
            ).map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === st.id
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Perspectives & Objectives Tables */}
      {visiblePerspectives.map((pid) => {
        const pConfig = scorecard.perspectives.find((p) => p.id === pid);
        const pObjectives = scorecard.objectives.filter((o) => o.perspectiveId === pid);
        const pStatus = getStatusMeta(pConfig?.status || 'BELUM_DIISI');

        return (
          <div
            key={pid}
            className="bg-white border border-slate-200 rounded-xl overflow-hidden"
          >
            {/* Perspective Header Strip */}
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {pConfig?.name || BSC_PERSPECTIVE_SHORT_LABELS[pid]}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Bobot Perspektif {pConfig?.weightPct ?? 25}% · {pObjectives.length} Sasaran Strategis
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs tabular-nums">
                <div>
                  <span className="text-slate-500 mr-1.5">Skor Perspektif:</span>
                  <span className="font-bold text-slate-900">
                    {pConfig?.status === 'BELUM_DIISI'
                      ? '—'
                      : formatBscNumber(pConfig?.computedScore ?? 0, 2)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 mr-1.5">Kontribusi:</span>
                  <span className="font-bold text-emerald-700">
                    {pConfig?.status === 'BELUM_DIISI'
                      ? '—'
                      : formatBscNumber(pConfig?.weightedContribution ?? 0, 2)}
                  </span>
                </div>
                <span className={`font-semibold ${pStatus.textClass}`}>{pStatus.label}</span>
              </div>
            </div>

            {pObjectives.length === 0 ? (
              <div className="px-5 py-8 text-center text-xs text-slate-400">
                Belum ada sasaran strategis pada perspektif ini.
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {pObjectives.map((obj) => {
                  const objMeasures = scorecard.measures.filter((m) => {
                    if (m.objectiveId !== obj.id) return false;
                    if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
                    if (normalizedQuery) {
                      const hay =
                        `${obj.code} ${obj.title} ${obj.ownerUnitName} ${m.code} ${m.name} ${m.ownerUnitName} ${m.dataSource}`.toLowerCase();
                      return hay.includes(normalizedQuery);
                    }
                    return true;
                  });

                  const objMatchesSearch =
                    !normalizedQuery ||
                    `${obj.code} ${obj.title} ${obj.ownerUnitName}`
                      .toLowerCase()
                      .includes(normalizedQuery);

                  if (
                    (statusFilter !== 'ALL' || normalizedQuery) &&
                    objMeasures.length === 0 &&
                    !objMatchesSearch
                  ) {
                    return null;
                  }

                  const objStatus = getStatusMeta(obj.status);

                  return (
                    <div key={obj.id} className="bg-white">
                      {/* Objective Sub-Header */}
                      <div className="px-5 py-3 bg-white border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-mono font-bold text-emerald-800">
                              {obj.code}
                            </span>
                            <span className="font-semibold text-slate-900 truncate">
                              {obj.title}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Pemilik: {obj.ownerUnitName} · Bobot Sasaran: {obj.weightPct}% · Skor:{' '}
                            <span className={`font-semibold tabular-nums ${objStatus.textClass}`}>
                              {obj.status === 'BELUM_DIISI'
                                ? 'Belum Diisi'
                                : `${formatBscNumber(obj.computedScore, 1)} (${objStatus.label})`}
                            </span>
                          </div>
                        </div>

                        {canEdit && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => openNewMeasure(obj)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 hover:bg-slate-50 text-[11px] font-semibold text-emerald-700 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Plus className="w-3 h-3" />
                              Indikator
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingObj({ ...obj });
                                setObjModalOpen(true);
                              }}
                              className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                              title="Edit Sasaran Strategis"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {confirmDeleteObjId === obj.id ? (
                              <div className="flex items-center gap-1 text-[11px]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteObjective(obj.id);
                                    setConfirmDeleteObjId(null);
                                  }}
                                  className="px-2 py-1 rounded bg-rose-600 text-white font-semibold cursor-pointer"
                                >
                                  Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteObjId(null)}
                                  className="px-2 py-1 rounded border border-slate-200 text-slate-600 cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteObjId(obj.id)}
                                className="p-1.5 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                title="Hapus Sasaran Strategis"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Measures Table */}
                      {objMeasures.length === 0 ? (
                        <div className="px-5 py-4 text-xs text-slate-400">
                          Belum ada indikator ukuran pada sasaran ini.
                        </div>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-500 uppercase tracking-wider bg-slate-50/50">
                                <th className="py-2.5 pl-5 pr-3 w-20">Kode</th>
                                <th className="py-2.5 px-3 min-w-[240px]">Indikator Ukuran (KPI)</th>
                                <th className="py-2.5 px-2 text-center w-16">Arah</th>
                                <th className="py-2.5 px-2 text-right w-16">Bobot</th>
                                <th className="py-2.5 px-2 text-right w-28">Target</th>
                                <th className="py-2.5 px-2 text-right w-28">Realisasi</th>
                                <th className="py-2.5 px-2 text-right w-20">Capaian</th>
                                <th className="py-2.5 px-2 text-right w-16">Skor</th>
                                <th className="py-2.5 px-3 w-28">Status</th>
                                {canEdit && <th className="py-2.5 pl-2 pr-5 text-right w-20">Aksi</th>}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-xs">
                              {objMeasures.map((m) => {
                                const st = getStatusMeta(m.status);
                                return (
                                  <tr key={m.id} className="hover:bg-slate-50/70 transition-colors">
                                    <td className="py-2.5 pl-5 pr-3 font-mono font-semibold text-slate-700 align-top">
                                      {m.code}
                                    </td>
                                    <td className="py-2.5 px-3 align-top">
                                      <div className="font-semibold text-slate-900 leading-snug">
                                        {m.name}
                                      </div>
                                      <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                        {m.formula || m.dataSource}
                                      </div>
                                      <div className="text-[11px] text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2">
                                        <span>{m.ownerUnitName}</span>
                                        <span>·</span>
                                        <span>{m.frequency}</span>
                                        {m.linkedEvkinKey && (
                                          <>
                                            <span>·</span>
                                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                                              <Link2 className="w-3 h-3" />
                                              Sinkron {m.linkedModuleKey || 'EVKIN'}
                                            </span>
                                          </>
                                        )}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-2 text-center align-top">
                                      {polarityLabel(m.polarity)}
                                    </td>
                                    <td className="py-2.5 px-2 text-right tabular-nums text-slate-700 align-top">
                                      {m.weightPct}%
                                    </td>
                                    <td className="py-2.5 px-2 text-right tabular-nums align-top">
                                      {canEdit ? (
                                        <div className="flex items-center justify-end gap-1">
                                          <input
                                            type="number"
                                            step="any"
                                            value={m.target}
                                            onChange={(e) => {
                                              const v = parseFloat(e.target.value);
                                              onInlineUpdateMeasure(m.id, {
                                                target: Number.isFinite(v) ? v : 0,
                                              });
                                            }}
                                            className="w-20 text-right px-1.5 py-1 text-xs font-mono border border-slate-200 rounded bg-white focus:outline-none focus:border-emerald-600"
                                          />
                                          <span className="text-[10px] text-slate-400 w-7 text-left truncate">
                                            {m.unit}
                                          </span>
                                        </div>
                                      ) : (
                                        <span className="text-slate-800">
                                          {formatBscNumber(m.target, 2)} {m.unit}
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-2 text-right tabular-nums align-top">
                                      {canEdit ? (
                                        <div className="flex items-center justify-end gap-1">
                                          <input
                                            type="number"
                                            step="any"
                                            placeholder="—"
                                            value={m.actual === null ? '' : m.actual}
                                            onChange={(e) => {
                                              const raw = e.target.value.trim();
                                              if (raw === '') {
                                                onInlineUpdateMeasure(m.id, { actual: null });
                                              } else {
                                                const v = parseFloat(raw);
                                                if (Number.isFinite(v)) {
                                                  onInlineUpdateMeasure(m.id, { actual: v });
                                                }
                                              }
                                            }}
                                            className="w-20 text-right px-1.5 py-1 text-xs font-mono font-semibold border border-slate-200 rounded bg-white focus:outline-none focus:border-emerald-600"
                                          />
                                          <span className="text-[10px] text-slate-400 w-7 text-left truncate">
                                            {m.unit}
                                          </span>
                                        </div>
                                      ) : (
                                        <span className="font-semibold text-slate-900">
                                          {m.actual !== null
                                            ? `${formatBscNumber(m.actual, 2)} ${m.unit}`
                                            : '—'}
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-2.5 px-2 text-right tabular-nums text-slate-700 align-top">
                                      {m.status === 'BELUM_DIISI'
                                        ? '—'
                                        : `${formatBscNumber(m.achievementPct, 1)}%`}
                                    </td>
                                    <td className="py-2.5 px-2 text-right tabular-nums font-bold text-slate-900 align-top">
                                      {m.status === 'BELUM_DIISI'
                                        ? '—'
                                        : formatBscNumber(m.score, 1)}
                                    </td>
                                    <td className="py-2.5 px-3 align-top">
                                      <span
                                        className={`inline-flex items-center gap-1.5 font-semibold whitespace-nowrap ${st.textClass}`}
                                      >
                                        <span className={`w-2 h-2 rounded-full ${st.dotClass}`} />
                                        {st.label}
                                      </span>
                                    </td>
                                    {canEdit && (
                                      <td className="py-2.5 pl-2 pr-5 text-right align-top">
                                        {confirmDeleteMeasureId === m.id ? (
                                          <div className="inline-flex items-center gap-1">
                                            <button
                                              type="button"
                                              onClick={() => {
                                                onDeleteMeasure(m.id);
                                                setConfirmDeleteMeasureId(null);
                                              }}
                                              className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                                            >
                                              Hapus
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setConfirmDeleteMeasureId(null)}
                                              className="px-1.5 py-0.5 rounded border border-slate-200 text-slate-600 text-[10px] cursor-pointer"
                                            >
                                              Batal
                                            </button>
                                          </div>
                                        ) : (
                                          <div className="inline-flex items-center gap-1">
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setEditingMeasure({ ...m });
                                                setMeasureModalOpen(true);
                                              }}
                                              className="p-1 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                                              title="Edit Indikator"
                                            >
                                              <Pencil className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => setConfirmDeleteMeasureId(m.id)}
                                              className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                              title="Hapus Indikator"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          </div>
                                        )}
                                      </td>
                                    )}
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}

      {/* Objective Create / Edit Modal */}
      {objModalOpen && editingObj && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitObjective}
            className="bg-white rounded-xl border border-slate-200 w-full max-w-lg shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900">
                {scorecard.objectives.some((o) => o.id === editingObj.id)
                  ? 'Ubah Sasaran Strategis'
                  : 'Tambah Sasaran Strategis'}
              </h4>
              <button
                type="button"
                onClick={() => setObjModalOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3.5 max-h-[75vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kode</label>
                  <input
                    type="text"
                    required
                    value={editingObj.code}
                    onChange={(e) => setEditingObj({ ...editingObj, code: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                    placeholder="SS-K1"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Perspektif</label>
                  <select
                    value={editingObj.perspectiveId}
                    onChange={(e) =>
                      setEditingObj({
                        ...editingObj,
                        perspectiveId: e.target.value as BscPerspectiveId,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {BSC_PERSPECTIVE_ORDER.map((pid) => (
                      <option key={pid} value={pid}>
                        {BSC_PERSPECTIVE_SHORT_LABELS[pid]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nama Sasaran Strategis
                </label>
                <input
                  type="text"
                  required
                  value={editingObj.title}
                  onChange={(e) => setEditingObj({ ...editingObj, title: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  placeholder="Contoh: Penurunan Tingkat Kehilangan Air (NRW)"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Uraian Sasaran</label>
                <textarea
                  rows={3}
                  value={editingObj.description}
                  onChange={(e) => setEditingObj({ ...editingObj, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Unit Pemilik Sasaran
                  </label>
                  <input
                    type="text"
                    list="bsc-unit-options"
                    value={editingObj.ownerUnitName}
                    onChange={(e) =>
                      setEditingObj({ ...editingObj, ownerUnitName: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                  <datalist id="bsc-unit-options">
                    {unitOptions.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Bobot dalam Perspektif (%)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={editingObj.weightPct}
                    onChange={(e) =>
                      setEditingObj({
                        ...editingObj,
                        weightPct: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tema Strategis</label>
                <input
                  type="text"
                  list="bsc-theme-options"
                  value={editingObj.strategicTheme}
                  onChange={(e) =>
                    setEditingObj({ ...editingObj, strategicTheme: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
                <datalist id="bsc-theme-options">
                  {scorecard.strategicThemes.map((t) => (
                    <option key={t} value={t} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setObjModalOpen(false)}
                className="px-4 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-xs font-semibold text-white cursor-pointer"
              >
                Simpan Sasaran
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Measure Create / Edit Modal */}
      {measureModalOpen && editingMeasure && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitMeasure}
            className="bg-white rounded-xl border border-slate-200 w-full max-w-2xl shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900">
                {scorecard.measures.some((m) => m.id === editingMeasure.id)
                  ? 'Ubah Indikator Ukuran (KPI BSC)'
                  : 'Tambah Indikator Ukuran (KPI BSC)'}
              </h4>
              <button
                type="button"
                onClick={() => setMeasureModalOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 max-h-[75vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kode Indikator</label>
                  <input
                    type="text"
                    required
                    value={editingMeasure.code}
                    onChange={(e) =>
                      setEditingMeasure({ ...editingMeasure, code: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Sasaran Strategis Induk
                  </label>
                  <select
                    required
                    value={editingMeasure.objectiveId}
                    onChange={(e) => {
                      const obj = scorecard.objectives.find((o) => o.id === e.target.value);
                      setEditingMeasure({
                        ...editingMeasure,
                        objectiveId: e.target.value,
                        perspectiveId: obj?.perspectiveId || editingMeasure.perspectiveId,
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {scorecard.objectives.map((o) => (
                      <option key={o.id} value={o.id}>
                        [{o.code}] {o.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nama Indikator Ukuran
                </label>
                <input
                  type="text"
                  required
                  value={editingMeasure.name}
                  onChange={(e) =>
                    setEditingMeasure({ ...editingMeasure, name: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Rumus / Definisi Perhitungan
                </label>
                <input
                  type="text"
                  value={editingMeasure.formula}
                  onChange={(e) =>
                    setEditingMeasure({ ...editingMeasure, formula: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Satuan</label>
                  <input
                    type="text"
                    value={editingMeasure.unit}
                    onChange={(e) =>
                      setEditingMeasure({ ...editingMeasure, unit: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    placeholder="%, Rasio, Jam"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Polaritas</label>
                  <select
                    value={editingMeasure.polarity}
                    onChange={(e) =>
                      setEditingMeasure({
                        ...editingMeasure,
                        polarity: e.target.value as BscPolarity,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="MAXIMIZE">Maximize (Makin Tinggi Baik)</option>
                    <option value="MINIMIZE">Minimize (Makin Rendah Baik)</option>
                    <option value="STABILIZE">Stabilize (Mendekati Target)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bobot (%)</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={editingMeasure.weightPct}
                    onChange={(e) =>
                      setEditingMeasure({
                        ...editingMeasure,
                        weightPct: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Frekuensi</label>
                  <select
                    value={editingMeasure.frequency}
                    onChange={(e) =>
                      setEditingMeasure({
                        ...editingMeasure,
                        frequency: e.target.value as BscMeasure['frequency'],
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="Bulanan">Bulanan</option>
                    <option value="Triwulanan">Triwulanan</option>
                    <option value="Tahunan">Tahunan</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Baseline</label>
                  <input
                    type="number"
                    step="any"
                    value={editingMeasure.baseline}
                    onChange={(e) =>
                      setEditingMeasure({
                        ...editingMeasure,
                        baseline: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target</label>
                  <input
                    type="number"
                    step="any"
                    value={editingMeasure.target}
                    onChange={(e) =>
                      setEditingMeasure({
                        ...editingMeasure,
                        target: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Realisasi (Kosongkan jika belum ada)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={editingMeasure.actual === null ? '' : editingMeasure.actual}
                    onChange={(e) => {
                      const raw = e.target.value.trim();
                      setEditingMeasure({
                        ...editingMeasure,
                        actual: raw === '' ? null : parseFloat(raw),
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Ambang Hijau (Tercapai, %)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={editingMeasure.greenThresholdPct}
                    onChange={(e) =>
                      setEditingMeasure({
                        ...editingMeasure,
                        greenThresholdPct: Number(e.target.value) || 90,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Ambang Kuning (Perhatian, %)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={editingMeasure.yellowThresholdPct}
                    onChange={(e) =>
                      setEditingMeasure({
                        ...editingMeasure,
                        yellowThresholdPct: Number(e.target.value) || 75,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tautan Sinkronisasi Otomatis Modul
                  </label>
                  <select
                    value={editingMeasure.linkedEvkinKey || ''}
                    onChange={(e) => {
                      const opt = EVKIN_SYNC_KEY_OPTIONS.find((x) => x.value === e.target.value);
                      setEditingMeasure({
                        ...editingMeasure,
                        linkedEvkinKey: e.target.value || undefined,
                        linkedModuleKey: opt?.module || 'MANUAL',
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {EVKIN_SYNC_KEY_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kode KPI Korporat (Opsional)
                  </label>
                  <input
                    type="text"
                    value={editingMeasure.linkedKpiCode || ''}
                    onChange={(e) =>
                      setEditingMeasure({ ...editingMeasure, linkedKpiCode: e.target.value })
                    }
                    placeholder="Contoh: KPI-KEU-01"
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Unit Penanggung Jawab</label>
                  <input
                    type="text"
                    list="bsc-unit-options-m"
                    value={editingMeasure.ownerUnitName}
                    onChange={(e) =>
                      setEditingMeasure({ ...editingMeasure, ownerUnitName: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                  <datalist id="bsc-unit-options-m">
                    {unitOptions.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Sumber Data</label>
                  <input
                    type="text"
                    value={editingMeasure.dataSource}
                    onChange={(e) =>
                      setEditingMeasure({ ...editingMeasure, dataSource: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Catatan Evaluasi</label>
                <textarea
                  rows={2}
                  value={editingMeasure.notes}
                  onChange={(e) =>
                    setEditingMeasure({ ...editingMeasure, notes: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMeasureModalOpen(false)}
                className="px-4 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-xs font-semibold text-white cursor-pointer"
              >
                Simpan Indikator
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
