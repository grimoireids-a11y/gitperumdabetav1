import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  X,
  Calendar,
  Building2,
  CheckCircle2,
  Clock,
  AlertCircle,
  Wallet,
} from 'lucide-react';
import {
  BSC_PERSPECTIVE_ORDER,
  BSC_PERSPECTIVE_SHORT_LABELS,
  BscInitiative,
  BscInitiativeStatus,
  BscPerspectiveId,
  BscScorecard,
} from '../../types/bsc';
import { formatBscCurrency, formatBscNumber } from '../../lib/bscEngine';

interface Props {
  scorecard: BscScorecard;
  canEdit: boolean;
  unitOptions: string[];
  onInlineUpdateInitiative: (
    initiativeId: string,
    patch: Partial<Pick<BscInitiative, 'progressPct' | 'status'>>
  ) => void;
  onSaveInitiative: (initiative: BscInitiative) => void;
  onDeleteInitiative: (initiativeId: string) => void;
}

const INITIATIVE_STATUS_OPTIONS: BscInitiativeStatus[] = [
  'Direncanakan',
  'Berjalan',
  'Selesai',
  'Tertunda',
];

function getStatusTextClass(status: BscInitiativeStatus): string {
  switch (status) {
    case 'Selesai':
      return 'text-emerald-700 bg-emerald-50 border-emerald-200';
    case 'Berjalan':
      return 'text-sky-700 bg-sky-50 border-sky-200';
    case 'Tertunda':
      return 'text-rose-700 bg-rose-50 border-rose-200';
    default:
      return 'text-slate-600 bg-slate-50 border-slate-200';
  }
}

export const BscInitiativesView: React.FC<Props> = ({
  scorecard,
  canEdit,
  unitOptions,
  onInlineUpdateInitiative,
  onSaveInitiative,
  onDeleteInitiative,
}) => {
  const [perspectiveFilter, setPerspectiveFilter] = useState<'ALL' | BscPerspectiveId>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | BscInitiativeStatus>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editingInitiative, setEditingInitiative] = useState<BscInitiative | null>(null);
  const [formError, setFormError] = useState('');

  const objectivesById = useMemo(() => {
    const map = new Map<string, { code: string; title: string; perspectiveId: BscPerspectiveId }>();
    scorecard.objectives.forEach((o) => {
      map.set(o.id, { code: o.code, title: o.title, perspectiveId: o.perspectiveId });
    });
    return map;
  }, [scorecard.objectives]);

  const summary = useMemo(() => {
    const list = scorecard.initiatives;
    const total = list.length;
    const totalBudget = list.reduce((sum, i) => sum + (Number(i.budgetEstimate) || 0), 0);
    const avgProgress =
      total > 0
        ? list.reduce((sum, i) => sum + (Number(i.progressPct) || 0), 0) / total
        : 0;
    const selesai = list.filter((i) => i.status === 'Selesai').length;
    const berjalan = list.filter((i) => i.status === 'Berjalan').length;
    const tertunda = list.filter((i) => i.status === 'Tertunda').length;
    return { total, totalBudget, avgProgress, selesai, berjalan, tertunda };
  }, [scorecard.initiatives]);

  const filteredInitiatives = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return scorecard.initiatives.filter((item) => {
      if (perspectiveFilter !== 'ALL' && item.perspectiveId !== perspectiveFilter) {
        return false;
      }
      if (statusFilter !== 'ALL' && item.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const obj = objectivesById.get(item.objectiveId);
      return (
        item.code.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.picUnit.toLowerCase().includes(q) ||
        item.rkaLinkCode.toLowerCase().includes(q) ||
        item.deliverable.toLowerCase().includes(q) ||
        (obj && (obj.code.toLowerCase().includes(q) || obj.title.toLowerCase().includes(q)))
      );
    });
  }, [scorecard.initiatives, perspectiveFilter, statusFilter, searchTerm, objectivesById]);

  const openNewModal = () => {
    const defaultObj = scorecard.objectives[0];
    const nextNo = scorecard.initiatives.length + 1;
    const nextCode = `IN-${String(nextNo).padStart(2, '0')}`;
    setFormError('');
    setEditingInitiative({
      id: `init_${Date.now()}`,
      code: nextCode,
      objectiveId: defaultObj?.id || '',
      perspectiveId: defaultObj?.perspectiveId || 'KEUANGAN',
      title: '',
      description: '',
      picUnit: unitOptions[0] || 'Bagian Teknik',
      budgetEstimate: 0,
      rkaLinkCode: '',
      startDate: `${scorecard.year}-01-15`,
      endDate: `${scorecard.year}-12-15`,
      progressPct: 0,
      status: 'Direncanakan',
      deliverable: '',
    });
  };

  const handleModalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInitiative) return;
    if (!editingInitiative.code.trim() || !editingInitiative.title.trim()) {
      setFormError('Kode dan judul inisiatif strategis wajib diisi.');
      return;
    }
    const linkedObj = objectivesById.get(editingInitiative.objectiveId);
    const normalizedProgress = Math.max(
      0,
      Math.min(100, Number(editingInitiative.progressPct) || 0)
    );
    onSaveInitiative({
      ...editingInitiative,
      code: editingInitiative.code.trim().toUpperCase(),
      title: editingInitiative.title.trim(),
      description: editingInitiative.description.trim(),
      picUnit: editingInitiative.picUnit.trim() || 'Unit Kerja Terkait',
      rkaLinkCode: editingInitiative.rkaLinkCode.trim(),
      deliverable: editingInitiative.deliverable.trim(),
      budgetEstimate: Math.max(0, Number(editingInitiative.budgetEstimate) || 0),
      progressPct: normalizedProgress,
      perspectiveId: linkedObj ? linkedObj.perspectiveId : editingInitiative.perspectiveId,
    });
    setEditingInitiative(null);
    setFormError('');
  };

  return (
    <div className="space-y-5">
      {/* Top KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Inisiatif Strategis</span>
            <Clock className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{summary.total}</p>
          <p className="mt-1 text-xs text-slate-500">
            {summary.selesai} selesai · {summary.berjalan} berjalan · {summary.tertunda} tertunda
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Rata-Rata Progres Eksekusi</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
            {formatBscNumber(summary.avgProgress, 1)}%
          </p>
          <div className="mt-2 w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600 rounded-full transition-all"
              style={{ width: `${Math.min(100, Math.max(0, summary.avgProgress))}%` }}
            />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Estimasi Anggaran (RKA)</span>
            <Wallet className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 text-xl font-bold text-slate-900 tabular-nums truncate">
            {formatBscCurrency(summary.totalBudget)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Terkait program kerja tahun {scorecard.year}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Status Perhatian (Tertunda)</span>
            <AlertCircle className="w-4 h-4 text-rose-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {summary.tertunda}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary.tertunda === 0
              ? 'Seluruh program sesuai jadwal'
              : 'Memerlukan eskalasi Direksi / PIC'}
          </p>
        </div>
      </div>

      {/* Filter & Action Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[240px] flex-1 sm:flex-none">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari kode, judul program, PIC, RKA..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
              />
            </div>

            <select
              value={perspectiveFilter}
              onChange={(e) =>
                setPerspectiveFilter(e.target.value as 'ALL' | BscPerspectiveId)
              }
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
            >
              <option value="ALL">Semua Perspektif</option>
              {BSC_PERSPECTIVE_ORDER.map((pid) => (
                <option key={pid} value={pid}>
                  {BSC_PERSPECTIVE_SHORT_LABELS[pid]}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'ALL' | BscInitiativeStatus)
              }
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
            >
              <option value="ALL">Semua Status</option>
              {INITIATIVE_STATUS_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          {canEdit && (
            <button
              type="button"
              onClick={openNewModal}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Inisiatif Strategis</span>
            </button>
          )}
        </div>

        {/* Table */}
        <div className="overflow-x-auto -mx-4 px-4">
          <table className="w-full text-left border-collapse min-w-[960px]">
            <thead>
              <tr className="border-y border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                <th className="py-2.5 px-3 w-20">Kode</th>
                <th className="py-2.5 px-3">Program / Inisiatif & Keluaran</th>
                <th className="py-2.5 px-3 w-48">Sasaran & PIC</th>
                <th className="py-2.5 px-3 w-40 text-right">Anggaran & RKA</th>
                <th className="py-2.5 px-3 w-44">Progres Eksekusi</th>
                <th className="py-2.5 px-3 w-36">Status</th>
                {canEdit && <th className="py-2.5 px-3 w-24 text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {filteredInitiatives.length === 0 ? (
                <tr>
                  <td
                    colSpan={canEdit ? 7 : 6}
                    className="py-10 text-center text-slate-500"
                  >
                    Belum ada inisiatif strategis yang sesuai filter.
                  </td>
                </tr>
              ) : (
                filteredInitiatives.map((item) => {
                  const obj = objectivesById.get(item.objectiveId);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-3 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                        {item.code}
                      </td>
                      <td className="py-3 px-3 space-y-1">
                        <p className="font-semibold text-slate-900 leading-snug">{item.title}</p>
                        {item.description && (
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            {item.description}
                          </p>
                        )}
                        {item.deliverable && (
                          <p className="text-[11px] text-emerald-800">
                            <span className="font-semibold">Keluaran:</span> {item.deliverable}
                          </p>
                        )}
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 pt-0.5">
                          <Calendar className="w-3 h-3 shrink-0" />
                          <span className="tabular-nums">
                            {item.startDate || '—'} s.d. {item.endDate || '—'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 space-y-1">
                        <p className="font-medium text-slate-800">
                          {obj ? `${obj.code} · ${obj.title}` : 'Umum / Lintas Sasaran'}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {BSC_PERSPECTIVE_SHORT_LABELS[item.perspectiveId]}
                        </p>
                        <div className="flex items-center gap-1 text-[11px] text-slate-600">
                          <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                          <span>{item.picUnit}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right space-y-0.5">
                        <p className="font-semibold text-slate-900 tabular-nums">
                          {formatBscCurrency(item.budgetEstimate)}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {item.rkaLinkCode || 'Non-RKA'}
                        </p>
                      </td>
                      <td className="py-3 px-3 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-800 tabular-nums">
                            {item.progressPct}%
                          </span>
                          {canEdit && (
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={item.progressPct}
                              onChange={(e) => {
                                const val = Math.max(
                                  0,
                                  Math.min(100, Number(e.target.value) || 0)
                                );
                                onInlineUpdateInitiative(item.id, {
                                  progressPct: val,
                                  status:
                                    val === 100
                                      ? 'Selesai'
                                      : val > 0 && item.status === 'Direncanakan'
                                      ? 'Berjalan'
                                      : item.status,
                                });
                              }}
                              aria-label={`Progres ${item.code}`}
                              className="w-16 px-1.5 py-0.5 text-right text-xs tabular-nums border border-slate-300 rounded-md focus:outline-hidden focus:border-emerald-600"
                            />
                          )}
                        </div>
                        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              item.status === 'Tertunda'
                                ? 'bg-rose-500'
                                : item.progressPct >= 100
                                ? 'bg-emerald-600'
                                : 'bg-sky-600'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, item.progressPct))}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        {canEdit ? (
                          <select
                            value={item.status}
                            onChange={(e) => {
                              const nextSt = e.target.value as BscInitiativeStatus;
                              onInlineUpdateInitiative(item.id, {
                                status: nextSt,
                                progressPct: nextSt === 'Selesai' ? 100 : item.progressPct,
                              });
                            }}
                            className={`w-full px-2 py-1 text-[11px] font-semibold border rounded-md focus:outline-hidden ${getStatusTextClass(
                              item.status
                            )}`}
                          >
                            {INITIATIVE_STATUS_OPTIONS.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={`inline-block px-2 py-0.5 text-[11px] font-semibold border rounded-md ${getStatusTextClass(
                              item.status
                            )}`}
                          >
                            {item.status}
                          </span>
                        )}
                      </td>
                      {canEdit && (
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          {confirmDeleteId === item.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteInitiative(item.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 text-[11px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-md cursor-pointer"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-[11px] font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setFormError('');
                                  setEditingInitiative({ ...item });
                                }}
                                title="Ubah Inisiatif"
                                className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(item.id)}
                                title="Hapus Inisiatif"
                                className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Initiative Modal */}
      {editingInitiative && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">
                {scorecard.initiatives.some((i) => i.id === editingInitiative.id)
                  ? 'Ubah Inisiatif Strategis'
                  : 'Tambah Inisiatif Strategis'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingInitiative(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleModalSubmit} className="p-5 overflow-y-auto space-y-4 text-xs">
              {formError && (
                <div className="p-2.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kode Inisiatif
                  </label>
                  <input
                    type="text"
                    value={editingInitiative.code}
                    onChange={(e) =>
                      setEditingInitiative({ ...editingInitiative, code: e.target.value })
                    }
                    placeholder="IN-09"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:outline-hidden focus:border-emerald-600"
                    required
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Sasaran Strategis Terkait
                  </label>
                  <select
                    value={editingInitiative.objectiveId}
                    onChange={(e) => {
                      const objId = e.target.value;
                      const obj = objectivesById.get(objId);
                      setEditingInitiative({
                        ...editingInitiative,
                        objectiveId: objId,
                        perspectiveId: obj ? obj.perspectiveId : editingInitiative.perspectiveId,
                      });
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-hidden focus:border-emerald-600"
                  >
                    <option value="">-- Pilih Sasaran Strategis --</option>
                    {scorecard.objectives.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.code} · {o.title} ({BSC_PERSPECTIVE_SHORT_LABELS[o.perspectiveId]})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Judul Program / Inisiatif Strategis
                </label>
                <input
                  type="text"
                  value={editingInitiative.title}
                  onChange={(e) =>
                    setEditingInitiative({ ...editingInitiative, title: e.target.value })
                  }
                  placeholder="Contoh: Rehabilitasi Jaringan Pipa Distribusi Utama & Water Meter Induk"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:border-emerald-600"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Uraian Ruang Lingkup Kegiatan
                </label>
                <textarea
                  rows={2}
                  value={editingInitiative.description}
                  onChange={(e) =>
                    setEditingInitiative({ ...editingInitiative, description: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:border-emerald-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Unit Penanggung Jawab (PIC)
                  </label>
                  <input
                    type="text"
                    list="bsc-initiative-units"
                    value={editingInitiative.picUnit}
                    onChange={(e) =>
                      setEditingInitiative({ ...editingInitiative, picUnit: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:border-emerald-600"
                  />
                  <datalist id="bsc-initiative-units">
                    {unitOptions.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kode Tautan RKA / Program
                  </label>
                  <input
                    type="text"
                    value={editingInitiative.rkaLinkCode}
                    onChange={(e) =>
                      setEditingInitiative({ ...editingInitiative, rkaLinkCode: e.target.value })
                    }
                    placeholder="Contoh: RKA-TEK-02"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono focus:outline-hidden focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Estimasi Anggaran (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1000000}
                    value={editingInitiative.budgetEstimate}
                    onChange={(e) =>
                      setEditingInitiative({
                        ...editingInitiative,
                        budgetEstimate: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums focus:outline-hidden focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tanggal Mulai</label>
                  <input
                    type="date"
                    value={editingInitiative.startDate}
                    onChange={(e) =>
                      setEditingInitiative({ ...editingInitiative, startDate: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Selesai</label>
                  <input
                    type="date"
                    value={editingInitiative.endDate}
                    onChange={(e) =>
                      setEditingInitiative({ ...editingInitiative, endDate: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Progres Realisasi (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={editingInitiative.progressPct}
                    onChange={(e) =>
                      setEditingInitiative({
                        ...editingInitiative,
                        progressPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums focus:outline-hidden focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Status Pelaksanaan
                  </label>
                  <select
                    value={editingInitiative.status}
                    onChange={(e) =>
                      setEditingInitiative({
                        ...editingInitiative,
                        status: e.target.value as BscInitiativeStatus,
                      })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white focus:outline-hidden focus:border-emerald-600"
                  >
                    {INITIATIVE_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Target Keluaran (Deliverable)
                </label>
                <input
                  type="text"
                  value={editingInitiative.deliverable}
                  onChange={(e) =>
                    setEditingInitiative({ ...editingInitiative, deliverable: e.target.value })
                  }
                  placeholder="Contoh: NRW distribusi turun <= 25% & 100% water meter induk terkalibrasi"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-hidden focus:border-emerald-600"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingInitiative(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                >
                  Simpan Inisiatif
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
