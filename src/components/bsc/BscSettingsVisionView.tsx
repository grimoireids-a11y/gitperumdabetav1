import React from 'react';
import { Plus, Trash2, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  BscApprovalStatus,
  BscPerspectiveId,
  BscScorecard,
} from '../../types/bsc';

interface Props {
  scorecard: BscScorecard;
  canEdit: boolean;
  onChange: (updater: (prev: BscScorecard) => BscScorecard) => void;
}

export const BscSettingsVisionView: React.FC<Props> = ({
  scorecard,
  canEdit,
  onChange,
}) => {
  const totalWeight = scorecard.perspectives.reduce(
    (sum, p) => sum + (Number(p.weightPct) || 0),
    0
  );
  const weightIsValid = Math.abs(totalWeight - 100) < 0.01;

  const updatePerspectiveWeight = (pid: BscPerspectiveId, nextWeight: number) => {
    onChange((prev) => ({
      ...prev,
      perspectives: prev.perspectives.map((p) =>
        p.id === pid ? { ...p, weightPct: Math.max(0, Math.min(100, nextWeight)) } : p
      ),
    }));
  };

  const updatePerspectiveDesc = (pid: BscPerspectiveId, description: string) => {
    onChange((prev) => ({
      ...prev,
      perspectives: prev.perspectives.map((p) =>
        p.id === pid ? { ...p, description } : p
      ),
    }));
  };

  return (
    <div className="space-y-5">
      {/* Identity, Vision & Mission */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="border-b border-slate-100 pb-3">
          <h3 className="text-sm font-bold text-slate-900">
            Identitas Dokumen, Visi, Misi &amp; Tema Strategis
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Selaraskan Balanced Scorecard dengan Rencana Bisnis (Renbis) dan RKAP perusahaan.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="md:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">
              Judul Dokumen Balanced Scorecard
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={scorecard.title}
              onChange={(e) => onChange((prev) => ({ ...prev, title: e.target.value }))}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Horizon Perencanaan
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={scorecard.strategicHorizon}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, strategicHorizon: e.target.value }))
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg disabled:bg-slate-50"
              placeholder="Rencana Bisnis 2025–2029"
            />
          </div>
        </div>

        <div className="text-xs">
          <label className="block font-semibold text-slate-700 mb-1">Visi Perusahaan</label>
          <textarea
            rows={2}
            disabled={!canEdit}
            value={scorecard.vision}
            onChange={(e) => onChange((prev) => ({ ...prev, vision: e.target.value }))}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg disabled:bg-slate-50"
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          {/* Mission List */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="font-semibold text-slate-700">Misi Perusahaan</label>
              {canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    onChange((prev) => ({ ...prev, mission: [...prev.mission, ''] }))
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Misi
                </button>
              )}
            </div>
            <div className="space-y-2">
              {scorecard.mission.map((mItem, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <span className="font-mono text-slate-400 pt-2 w-5 text-right shrink-0">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={mItem}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        mission: prev.mission.map((x, i) =>
                          i === idx ? e.target.value : x
                        ),
                      }))
                    }
                    className="flex-1 px-3 py-1.5 border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() =>
                        onChange((prev) => ({
                          ...prev,
                          mission: prev.mission.filter((_, i) => i !== idx),
                        }))
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      title="Hapus baris misi"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Strategic Themes */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="font-semibold text-slate-700">Tema Strategis (Pilar Utama)</label>
              {canEdit && (
                <button
                  type="button"
                  onClick={() =>
                    onChange((prev) => ({
                      ...prev,
                      strategicThemes: [...prev.strategicThemes, ''],
                    }))
                  }
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Tema
                </button>
              )}
            </div>
            <div className="space-y-2">
              {scorecard.strategicThemes.map((theme, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <span className="font-mono text-slate-400 w-5 text-right shrink-0">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={theme}
                    onChange={(e) =>
                      onChange((prev) => ({
                        ...prev,
                        strategicThemes: prev.strategicThemes.map((x, i) =>
                          i === idx ? e.target.value : x
                        ),
                      }))
                    }
                    className="flex-1 px-3 py-1.5 border border-slate-200 rounded-lg disabled:bg-slate-50"
                  />
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() =>
                        onChange((prev) => ({
                          ...prev,
                          strategicThemes: prev.strategicThemes.filter((_, i) => i !== idx),
                        }))
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      title="Hapus tema"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Perspective Weights Configuration */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Bobot 4 Perspektif Balanced Scorecard
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Total bobot keempat perspektif harus berjumlah tepat 100%.
            </p>
          </div>
          <div
            className={`inline-flex items-center gap-1.5 text-xs font-bold tabular-nums ${
              weightIsValid ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {weightIsValid ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <AlertTriangle className="w-4 h-4" />
            )}
            Total Bobot: {totalWeight}% {weightIsValid ? '(Valid)' : '(Harus 100%)'}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {scorecard.perspectives.map((p) => (
            <div key={p.id} className="border border-slate-200 rounded-lg p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="font-bold text-slate-900">{p.name}</div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    disabled={!canEdit}
                    value={p.weightPct}
                    onChange={(e) =>
                      updatePerspectiveWeight(p.id, parseFloat(e.target.value) || 0)
                    }
                    className="w-16 text-right px-2 py-1 border border-slate-200 rounded-md font-mono font-bold disabled:bg-slate-50"
                  />
                  <span className="text-slate-500 font-semibold">%</span>
                </div>
              </div>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={p.description}
                onChange={(e) => updatePerspectiveDesc(p.id, e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-md text-slate-600 disabled:bg-slate-50"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Signatories & Approval Status */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="border-b border-slate-100 pb-3">
          <h3 className="text-sm font-bold text-slate-900">
            Status Pengesahan &amp; Pejabat Penandatangan Laporan
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Status Dokumen BSC
            </label>
            <select
              disabled={!canEdit}
              value={scorecard.approvalStatus}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  approvalStatus: e.target.value as BscApprovalStatus,
                }))
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white disabled:bg-slate-50"
            >
              <option value="Draft">Draft</option>
              <option value="Review Direksi / SPI">Review Direksi / SPI</option>
              <option value="Disahkan">Disahkan</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Disusun Oleh (Nama)
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={scorecard.preparedBy}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, preparedBy: e.target.value }))
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Jabatan Penyusun
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={scorecard.preparedTitle}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, preparedTitle: e.target.value }))
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg disabled:bg-slate-50"
            />
          </div>
          <div className="md:col-start-2">
            <label className="block font-semibold text-slate-700 mb-1">
              Disahkan Oleh (Nama)
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={scorecard.approvedBy}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, approvedBy: e.target.value }))
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg disabled:bg-slate-50"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Jabatan Pengesah
            </label>
            <input
              type="text"
              disabled={!canEdit}
              value={scorecard.approvedTitle}
              onChange={(e) =>
                onChange((prev) => ({ ...prev, approvedTitle: e.target.value }))
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg disabled:bg-slate-50"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
