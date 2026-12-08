import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Eye,
  FilePlus2,
  GitBranch,
  Layers,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  SOPActor,
  SOPDocument,
  SOPGroup,
  SOPStatus,
  SOPStep,
  SOPSymbolType,
} from '../../types/sop';
import {
  buildOfficialSopPresets,
  buildSopDocNumber,
  computeTotalDurationSummary,
  getGroupMeta,
  SOP_GROUPS,
  SOP_SYMBOL_INFO,
} from '../../lib/sopEngine';
import { SOPPermenpanView } from './SOPPermenpanView';

interface SOPBuilderModalProps {
  initialSop: SOPDocument;
  isNew: boolean;
  existingCountInGroup: number;
  actorName: string;
  onClose: () => void;
  onSave: (sop: SOPDocument) => Promise<void>;
}

type BuilderTab = 'identitas' | 'unsur6' | 'flowchart' | 'pratinjau';

function renumberSteps(steps: SOPStep[]): SOPStep[] {
  return steps.map((s, idx) => ({
    ...s,
    stepNumber: idx + 1,
  }));
}

export const SOPBuilderModal: React.FC<SOPBuilderModalProps> = ({
  initialSop,
  isNew,
  existingCountInGroup,
  actorName,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<SOPDocument>(() => ({
    ...initialSop,
    actors: [...(initialSop.actors || [])].sort((a, b) => a.order - b.order),
    steps: renumberSteps([...(initialSop.steps || [])].sort((a, b) => a.stepNumber - b.stepNumber)),
    legalBasis: [...(initialSop.legalBasis || [])],
    executorQualifications: [...(initialSop.executorQualifications || [])],
    relatedSops: [...(initialSop.relatedSops || [])],
    equipmentAndTools: [...(initialSop.equipmentAndTools || [])],
    distributionUnits: [...(initialSop.distributionUnits || [])],
    relatedFormCodes: [...(initialSop.relatedFormCodes || [])],
    revisions: [...(initialSop.revisions || [])],
  }));

  const [activeTab, setActiveTab] = useState<BuilderTab>('identitas');
  const [showInlinePreview, setShowInlinePreview] = useState(false);
  const [newRevisionNote, setNewRevisionNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const computedSla = useMemo(
    () => computeTotalDurationSummary(draft.steps),
    [draft.steps]
  );

  const handleGroupChange = (newGroup: SOPGroup) => {
    const meta = getGroupMeta(newGroup);
    setDraft((prev) => ({
      ...prev,
      group: newGroup,
      ownerUnit: meta.ownerUnitDefault,
      sopNumber: isNew ? buildSopDocNumber(newGroup, existingCountInGroup + 1) : prev.sopNumber,
    }));
  };

  const handleApplyGroupTemplate = () => {
    const presets = buildOfficialSopPresets(actorName);
    const match = presets.find((p) => p.group === draft.group) || presets[0];
    if (!match) return;
    setDraft((prev) => ({
      ...match,
      id: prev.id,
      sopNumber: prev.sopNumber,
      status: prev.status,
      createdBy: prev.createdBy,
      createdByRole: prev.createdByRole,
      createdAt: prev.createdAt,
      updatedBy: actorName,
      updatedAt: new Date().toISOString(),
    }));
  };

  // Helper for string-array fields
  const updateListItem = (
    field: 'legalBasis' | 'executorQualifications' | 'relatedSops' | 'equipmentAndTools' | 'distributionUnits' | 'relatedFormCodes',
    index: number,
    value: string
  ) => {
    setDraft((prev) => {
      const copy = [...(prev[field] || [])];
      copy[index] = value;
      return { ...prev, [field]: copy };
    });
  };

  const addListItem = (
    field: 'legalBasis' | 'executorQualifications' | 'relatedSops' | 'equipmentAndTools' | 'distributionUnits' | 'relatedFormCodes',
    placeholder = ''
  ) => {
    setDraft((prev) => ({
      ...prev,
      [field]: [...(prev[field] || []), placeholder],
    }));
  };

  const removeListItem = (
    field: 'legalBasis' | 'executorQualifications' | 'relatedSops' | 'equipmentAndTools' | 'distributionUnits' | 'relatedFormCodes',
    index: number
  ) => {
    setDraft((prev) => ({
      ...prev,
      [field]: (prev[field] || []).filter((_, i) => i !== index),
    }));
  };

  // Actors management
  const addActor = () => {
    setDraft((prev) => {
      const nextOrder = prev.actors.length + 1;
      const newActor: SOPActor = {
        id: `act-${Date.now()}-${nextOrder}`,
        name: `Pelaksana ${nextOrder}`,
        shortLabel: `Pelaksana ${nextOrder}`,
        order: nextOrder,
      };
      return { ...prev, actors: [...prev.actors, newActor] };
    });
  };

  const updateActor = (id: string, patch: Partial<SOPActor>) => {
    setDraft((prev) => ({
      ...prev,
      actors: prev.actors.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    }));
  };

  const moveActor = (index: number, dir: -1 | 1) => {
    setDraft((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.actors.length) return prev;
      const copy = [...prev.actors];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return {
        ...prev,
        actors: copy.map((a, idx) => ({ ...a, order: idx + 1 })),
      };
    });
  };

  const removeActor = (id: string) => {
    if (draft.actors.length <= 2) {
      setErrorMsg('Minimal harus terdapat 2 kolom Pelaksana sesuai standar SOP.');
      return;
    }
    const fallbackActorId = draft.actors.find((a) => a.id !== id)?.id || '';
    setDraft((prev) => ({
      ...prev,
      actors: prev.actors
        .filter((a) => a.id !== id)
        .map((a, idx) => ({ ...a, order: idx + 1 })),
      steps: prev.steps.map((s) =>
        s.actorId === id ? { ...s, actorId: fallbackActorId } : s
      ),
    }));
  };

  // Steps management
  const addStep = (afterIndex?: number) => {
    setDraft((prev) => {
      const defaultActorId = prev.actors[0]?.id || '';
      const newStep: SOPStep = {
        id: `step-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        stepNumber: prev.steps.length + 1,
        activity: 'Melaksanakan aktivitas verifikasi / pengolahan dokumen.',
        symbolType: 'PROCESS',
        actorId: defaultActorId,
        mutuBaku: {
          kelengkapan: 'Dokumen dari tahap sebelumnya',
          waktu: '30 Menit',
          output: 'Dokumen terverifikasi',
        },
      };
      const copy = [...prev.steps];
      if (afterIndex !== undefined && afterIndex >= 0 && afterIndex < copy.length) {
        copy.splice(afterIndex + 1, 0, newStep);
      } else {
        copy.push(newStep);
      }
      return { ...prev, steps: renumberSteps(copy) };
    });
  };

  const updateStep = (stepId: string, patch: Partial<SOPStep>) => {
    setDraft((prev) => ({
      ...prev,
      steps: prev.steps.map((s) => (s.id === stepId ? { ...s, ...patch } : s)),
    }));
  };

  const moveStep = (index: number, dir: -1 | 1) => {
    setDraft((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.steps.length) return prev;
      const copy = [...prev.steps];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return { ...prev, steps: renumberSteps(copy) };
    });
  };

  const removeStep = (stepId: string) => {
    if (draft.steps.length <= 2) {
      setErrorMsg('SOP minimal harus memiliki 2 langkah (Mulai & Selesai).');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      steps: renumberSteps(prev.steps.filter((s) => s.id !== stepId)),
    }));
  };

  const handleAddRevisionLog = () => {
    if (!newRevisionNote.trim()) return;
    const today = new Date().toISOString().split('T')[0];
    setDraft((prev) => ({
      ...prev,
      revisionDate: today,
      revisions: [
        {
          id: `rev-${Date.now()}`,
          revisionNumber: prev.revisionNumber || '01',
          date: today,
          summary: newRevisionNote.trim(),
          updatedBy: actorName,
        },
        ...(prev.revisions || []),
      ],
    }));
    setNewRevisionNote('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!draft.sopNumber.trim() || !draft.title.trim()) {
      setErrorMsg('Nomor SOP dan Nama / Judul SOP wajib diisi.');
      setActiveTab('identitas');
      return;
    }
    if (draft.actors.length < 2 || draft.steps.length < 2) {
      setErrorMsg('Minimal harus terdapat 2 Aktor Pelaksana dan 2 Langkah Prosedur.');
      setActiveTab('flowchart');
      return;
    }

    setIsSaving(true);
    try {
      const cleaned: SOPDocument = {
        ...draft,
        legalBasis: draft.legalBasis.map((x) => x.trim()).filter(Boolean),
        executorQualifications: draft.executorQualifications.map((x) => x.trim()).filter(Boolean),
        relatedSops: draft.relatedSops.map((x) => x.trim()).filter(Boolean),
        equipmentAndTools: draft.equipmentAndTools.map((x) => x.trim()).filter(Boolean),
        distributionUnits: draft.distributionUnits.map((x) => x.trim()).filter(Boolean),
        relatedFormCodes: draft.relatedFormCodes.map((x) => x.trim()).filter(Boolean),
        steps: renumberSteps(draft.steps),
        estimatedTotalDurationLabel:
          draft.estimatedTotalDurationLabel?.trim() || computedSla,
        updatedBy: actorName,
        updatedAt: new Date().toISOString(),
        ...(draft.status === 'Berlaku / Disahkan' && !draft.approvedAt
          ? { approvedAt: new Date().toISOString() }
          : {}),
      };
      await onSave(cleaned);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan dokumen SOP.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/70">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-700">
              Penyusun SOP Standar PermenPAN-RB Nomor 35 Tahun 2012
            </div>
            <h3 className="text-base font-bold text-slate-900 truncate">
              {isNew ? 'Buat Dokumen SOP Baru' : `Sunting SOP: ${draft.sopNumber}`}
            </h3>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleApplyGroupTemplate}
              className="px-3 py-1.5 text-xs font-semibold border border-teal-300 text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              title="Isi formulir dengan template resmi sesuai kelompok yang dipilih"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Isi Template Kelompok
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-5 py-2 border-b border-slate-200 bg-white flex flex-wrap items-center gap-1.5">
          {[
            { id: 'identitas' as const, label: '1. Identitas & Pengesahan', icon: Layers },
            { id: 'unsur6' as const, label: '2. Enam Unsur PermenPAN-RB', icon: CheckCircle2 },
            { id: 'flowchart' as const, label: `3. Pelaksana & Flowchart (${draft.steps.length})`, icon: GitBranch },
            { id: 'pratinjau' as const, label: '4. Distribusi, Revisi & Pratinjau', icon: Eye },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <div className="mx-5 mt-3 px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-rose-600 hover:text-rose-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto flex flex-col">
          <div className="p-5 flex-1 space-y-5">
            {activeTab === 'identitas' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="md:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kelompok SOP Wajib (6 Kelompok Resmi) *
                  </label>
                  <select
                    value={draft.group}
                    onChange={(e) => handleGroupChange(e.target.value as SOPGroup)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    {SOP_GROUPS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.order}. {g.id}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Nomor SOP *</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      required
                      value={draft.sopNumber}
                      onChange={(e) => setDraft({ ...draft, sopNumber: e.target.value })}
                      className="flex-1 px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          sopNumber: buildSopDocNumber(p.group, existingCountInGroup + 1),
                        }))
                      }
                      className="px-2.5 py-2 border border-slate-300 rounded-lg text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      Auto Nomor
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Status Pengesahan SOP *
                  </label>
                  <select
                    value={draft.status}
                    onChange={(e) =>
                      setDraft({ ...draft, status: e.target.value as SOPStatus })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-teal-500"
                  >
                    <option value="Draft">Draft (Hanya Kepala SPI & Superadmin)</option>
                    <option value="Review Kepala SPI">
                      Review Kepala SPI (Hanya Kepala SPI & Superadmin)
                    </option>
                    <option value="Berlaku / Disahkan">
                      Berlaku / Disahkan (Terbuka untuk Semua Pegawai/Role)
                    </option>
                    <option value="Diarsipkan">Diarsipkan (Nonaktif)</option>
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama / Judul SOP *
                  </label>
                  <input
                    type="text"
                    required
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    placeholder="Contoh: Pelaksanaan Audit Kinerja dan Kepatuhan Operasional"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-medium focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nama Instansi / BUMD
                  </label>
                  <input
                    type="text"
                    value={draft.institutionName}
                    onChange={(e) => setDraft({ ...draft, institutionName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Unit Pengampu / Pemilik SOP
                  </label>
                  <input
                    type="text"
                    value={draft.ownerUnit}
                    onChange={(e) => setDraft({ ...draft, ownerUnit: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 md:col-span-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tgl. Pembuatan
                    </label>
                    <input
                      type="date"
                      value={draft.createdDate}
                      onChange={(e) => setDraft({ ...draft, createdDate: e.target.value })}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tgl. Revisi
                    </label>
                    <input
                      type="date"
                      value={draft.revisionDate}
                      onChange={(e) => setDraft({ ...draft, revisionDate: e.target.value })}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Revisi Ke-
                    </label>
                    <input
                      type="text"
                      value={draft.revisionNumber}
                      onChange={(e) => setDraft({ ...draft, revisionNumber: e.target.value })}
                      placeholder="00"
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tgl. Efektif
                    </label>
                    <input
                      type="date"
                      value={draft.effectiveDate}
                      onChange={(e) => setDraft({ ...draft, effectiveDate: e.target.value })}
                      className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Jabatan Pejabat Pengesah
                  </label>
                  <input
                    type="text"
                    value={draft.approvedByPosition}
                    onChange={(e) =>
                      setDraft({ ...draft, approvedByPosition: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nama Pengesah
                    </label>
                    <input
                      type="text"
                      value={draft.approvedByName}
                      onChange={(e) => setDraft({ ...draft, approvedByName: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      NIP / NIK Pengesah
                    </label>
                    <input
                      type="text"
                      value={draft.approvedByNip}
                      onChange={(e) => setDraft({ ...draft, approvedByNip: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Disusun / Diperiksa Oleh
                  </label>
                  <input
                    type="text"
                    value={draft.preparedByName}
                    onChange={(e) => setDraft({ ...draft, preparedByName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Estimasi Total Waktu (SLA)
                  </label>
                  <input
                    type="text"
                    value={draft.estimatedTotalDurationLabel || ''}
                    onChange={(e) =>
                      setDraft({ ...draft, estimatedTotalDurationLabel: e.target.value })
                    }
                    placeholder={`Otomatis: ${computedSla}`}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tujuan & Ruang Lingkup Ringkas SOP
                  </label>
                  <textarea
                    rows={2}
                    value={draft.summaryObjective}
                    onChange={(e) =>
                      setDraft({ ...draft, summaryObjective: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs"
                  />
                </div>
              </div>
            )}

            {activeTab === 'unsur6' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                {/* 1. Dasar Hukum */}
                <div className="border border-slate-200 rounded-xl p-3.5 space-y-2.5 bg-slate-50/40">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">1. Dasar Hukum</span>
                    <button
                      type="button"
                      onClick={() => addListItem('legalBasis', '')}
                      className="px-2 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-50 rounded border border-teal-200 inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> Tambah
                    </button>
                  </div>
                  {draft.legalBasis.map((item, idx) => (
                    <div key={idx} className="flex gap-1.5">
                      <input
                        type="text"
                        value={item}
                        onChange={(e) => updateListItem('legalBasis', idx, e.target.value)}
                        placeholder="Undang-undang / PP / Permen / Perdir..."
                        className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => removeListItem('legalBasis', idx)}
                        className="p-1.5 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* 2. Kualifikasi Pelaksana */}
                <div className="border border-slate-200 rounded-xl p-3.5 space-y-2.5 bg-slate-50/40">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">2. Kualifikasi Pelaksana</span>
                    <button
                      type="button"
                      onClick={() => addListItem('executorQualifications', '')}
                      className="px-2 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-50 rounded border border-teal-200 inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> Tambah
                    </button>
                  </div>
                  {draft.executorQualifications.map((item, idx) => (
                    <div key={idx} className="flex gap-1.5">
                      <input
                        type="text"
                        value={item}
                        onChange={(e) =>
                          updateListItem('executorQualifications', idx, e.target.value)
                        }
                        placeholder="Kompetensi / Pendidikan / Sertifikasi..."
                        className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => removeListItem('executorQualifications', idx)}
                        className="p-1.5 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* 3. Keterkaitan */}
                <div className="border border-slate-200 rounded-xl p-3.5 space-y-2.5 bg-slate-50/40">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">3. Keterkaitan dengan SOP Lain</span>
                    <button
                      type="button"
                      onClick={() => addListItem('relatedSops', '')}
                      className="px-2 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-50 rounded border border-teal-200 inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> Tambah
                    </button>
                  </div>
                  {draft.relatedSops.map((item, idx) => (
                    <div key={idx} className="flex gap-1.5">
                      <input
                        type="text"
                        value={item}
                        onChange={(e) => updateListItem('relatedSops', idx, e.target.value)}
                        placeholder="Nama / Nomor SOP terkait..."
                        className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => removeListItem('relatedSops', idx)}
                        className="p-1.5 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* 4. Peralatan / Perlengkapan */}
                <div className="border border-slate-200 rounded-xl p-3.5 space-y-2.5 bg-slate-50/40">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900">4. Peralatan / Perlengkapan</span>
                    <button
                      type="button"
                      onClick={() => addListItem('equipmentAndTools', '')}
                      className="px-2 py-1 text-[11px] font-semibold text-teal-700 hover:bg-teal-50 rounded border border-teal-200 inline-flex items-center gap-1"
                    >
                      <Plus className="w-3 h-3" /> Tambah
                    </button>
                  </div>
                  {draft.equipmentAndTools.map((item, idx) => (
                    <div key={idx} className="flex gap-1.5">
                      <input
                        type="text"
                        value={item}
                        onChange={(e) =>
                          updateListItem('equipmentAndTools', idx, e.target.value)
                        }
                        placeholder="Sistem informasi / formulir / alat kerja..."
                        className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => removeListItem('equipmentAndTools', idx)}
                        className="p-1.5 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* 5. Peringatan */}
                <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/40">
                  <label className="block font-bold text-slate-900 mb-1.5">
                    5. Peringatan (Risiko / Dampak bila SOP tidak dilaksanakan)
                  </label>
                  <textarea
                    rows={3}
                    value={draft.warnings}
                    onChange={(e) => setDraft({ ...draft, warnings: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                  />
                </div>

                {/* 6. Pencatatan dan Pendataan */}
                <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/40">
                  <label className="block font-bold text-slate-900 mb-1.5">
                    6. Pencatatan dan Pendataan (Media Arsip & Register)
                  </label>
                  <textarea
                    rows={3}
                    value={draft.recordingAndFiling}
                    onChange={(e) =>
                      setDraft({ ...draft, recordingAndFiling: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                  />
                </div>
              </div>
            )}

            {activeTab === 'flowchart' && (
              <div className="space-y-5 text-xs">
                {/* Bagian A: Kolom Pelaksana */}
                <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/50 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-slate-700" />
                      <div>
                        <div className="font-bold text-slate-900">
                          A. Kolom Pelaksana / Aktor Swimlane ({draft.actors.length})
                        </div>
                        <div className="text-[11px] text-slate-500">
                          Menentukan jumlah kolom Pelaksana pada diagram flowchart PermenPAN-RB 35/2012.
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={addActor}
                      className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Pelaksana
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {draft.actors.map((actor, idx) => (
                      <div
                        key={actor.id}
                        className="border border-slate-200 bg-white rounded-lg p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span className="font-semibold text-slate-700">Kolom #{idx + 1}</span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveActor(idx, -1)}
                              disabled={idx === 0}
                              className="p-1 rounded hover:bg-slate-100 disabled:opacity-30"
                              title="Geser kiri"
                            >
                              <ArrowUp className="w-3 h-3 -rotate-90" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveActor(idx, 1)}
                              disabled={idx === draft.actors.length - 1}
                              className="p-1 rounded hover:bg-slate-100 disabled:opacity-30"
                              title="Geser kanan"
                            >
                              <ArrowDown className="w-3 h-3 -rotate-90" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeActor(actor.id)}
                              className="p-1 rounded text-slate-400 hover:text-rose-600"
                              title="Hapus pelaksana"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <input
                          type="text"
                          value={actor.name}
                          onChange={(e) => updateActor(actor.id, { name: e.target.value })}
                          placeholder="Nama Lengkap Jabatan/Aktor"
                          className="w-full px-2 py-1 border border-slate-300 rounded text-xs font-medium"
                        />
                        <input
                          type="text"
                          value={actor.shortLabel || ''}
                          onChange={(e) =>
                            updateActor(actor.id, { shortLabel: e.target.value })
                          }
                          placeholder="Label Singkat Header Tabel"
                          className="w-full px-2 py-1 border border-slate-200 rounded text-[11px] text-slate-600"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Bagian B: Langkah Prosedur & Mutu Baku */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">
                        B. Langkah Aktivitas, Simbol Flowchart & Mutu Baku
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Total estimasi SLA: <span className="font-semibold text-slate-800">{computedSla}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowInlinePreview((v) => !v)}
                        className="px-3 py-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {showInlinePreview ? 'Tutup Pratinjau Flowchart' : 'Pratinjau Flowchart Live'}
                      </button>
                      <button
                        type="button"
                        onClick={() => addStep()}
                        className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" /> Tambah Langkah
                      </button>
                    </div>
                  </div>

                  {showInlinePreview && (
                    <div className="border border-teal-200 rounded-xl p-3 bg-slate-50">
                      <SOPPermenpanView
                        sop={draft}
                        showIdentitySection={false}
                        showDistributionSection={false}
                      />
                    </div>
                  )}

                  <div className="space-y-3">
                    {draft.steps.map((step, idx) => (
                      <div
                        key={step.id}
                        className="border border-slate-200 rounded-xl p-3.5 bg-white space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-md bg-slate-900 text-white text-xs font-bold flex items-center justify-center tabular-nums">
                              {idx + 1}
                            </span>
                            <span className="font-semibold text-slate-800">
                              {SOP_SYMBOL_INFO[step.symbolType].label}
                            </span>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => addStep(idx)}
                              className="px-2 py-1 text-[11px] font-medium text-teal-700 hover:bg-teal-50 rounded inline-flex items-center gap-1"
                              title="Sisipkan langkah baru di bawah baris ini"
                            >
                              <FilePlus2 className="w-3 h-3" /> Sisipkan
                            </button>
                            <button
                              type="button"
                              onClick={() => moveStep(idx, -1)}
                              disabled={idx === 0}
                              className="p-1.5 rounded hover:bg-slate-100 disabled:opacity-30"
                              title="Pindah ke atas"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveStep(idx, 1)}
                              disabled={idx === draft.steps.length - 1}
                              className="p-1.5 rounded hover:bg-slate-100 disabled:opacity-30"
                              title="Pindah ke bawah"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeStep(step.id)}
                              className="p-1.5 rounded text-slate-400 hover:text-rose-600"
                              title="Hapus langkah"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                          <div className="md:col-span-6">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Uraian Aktivitas / Kegiatan *
                            </label>
                            <textarea
                              rows={2}
                              value={step.activity}
                              onChange={(e) =>
                                updateStep(step.id, { activity: e.target.value })
                              }
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                            />
                          </div>

                          <div className="md:col-span-3">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Simbol Flowchart (PermenPAN-RB)
                            </label>
                            <select
                              value={step.symbolType}
                              onChange={(e) => {
                                const sym = e.target.value as SOPSymbolType;
                                updateStep(step.id, {
                                  symbolType: sym,
                                  ...(sym === 'DECISION'
                                    ? {
                                        branchYesLabel: step.branchYesLabel || 'Ya',
                                        branchYesTarget:
                                          step.branchYesTarget ??
                                          Math.min(draft.steps.length, idx + 2),
                                        branchNoLabel: step.branchNoLabel || 'Tidak',
                                        branchNoTarget: step.branchNoTarget ?? Math.max(1, idx),
                                      }
                                    : {}),
                                });
                              }}
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-medium"
                            >
                              {Object.entries(SOP_SYMBOL_INFO).map(([k, info]) => (
                                <option key={k} value={k}>
                                  {info.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="md:col-span-3">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Aktor Pelaksana (Kolom Swimlane)
                            </label>
                            <select
                              value={step.actorId}
                              onChange={(e) => updateStep(step.id, { actorId: e.target.value })}
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-medium"
                            >
                              {draft.actors.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          {step.symbolType === 'DECISION' && (
                            <div className="md:col-span-12 bg-amber-50/70 border border-amber-200 rounded-lg p-2.5 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                              <div>
                                <label className="block text-[10px] font-bold text-emerald-800 mb-1">
                                  Label Cabang Ya
                                </label>
                                <input
                                  type="text"
                                  value={step.branchYesLabel || 'Ya'}
                                  onChange={(e) =>
                                    updateStep(step.id, { branchYesLabel: e.target.value })
                                  }
                                  className="w-full px-2 py-1 border border-amber-300 rounded bg-white text-xs"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-emerald-800 mb-1">
                                  Lanjut ke Langkah #
                                </label>
                                <select
                                  value={step.branchYesTarget ?? idx + 2}
                                  onChange={(e) =>
                                    updateStep(step.id, {
                                      branchYesTarget: Number(e.target.value),
                                    })
                                  }
                                  className="w-full px-2 py-1 border border-amber-300 rounded bg-white text-xs"
                                >
                                  {draft.steps.map((_, tIdx) => (
                                    <option key={tIdx + 1} value={tIdx + 1} disabled={tIdx === idx}>
                                      Langkah {tIdx + 1}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-rose-800 mb-1">
                                  Label Cabang Tidak
                                </label>
                                <input
                                  type="text"
                                  value={step.branchNoLabel || 'Tidak'}
                                  onChange={(e) =>
                                    updateStep(step.id, { branchNoLabel: e.target.value })
                                  }
                                  className="w-full px-2 py-1 border border-amber-300 rounded bg-white text-xs"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-rose-800 mb-1">
                                  Arahkan / Kembalikan ke #
                                </label>
                                <select
                                  value={step.branchNoTarget ?? Math.max(1, idx)}
                                  onChange={(e) =>
                                    updateStep(step.id, {
                                      branchNoTarget: Number(e.target.value),
                                    })
                                  }
                                  className="w-full px-2 py-1 border border-amber-300 rounded bg-white text-xs"
                                >
                                  {draft.steps.map((_, tIdx) => (
                                    <option key={tIdx + 1} value={tIdx + 1} disabled={tIdx === idx}>
                                      Langkah {tIdx + 1}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          )}

                          <div className="md:col-span-3">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Mutu Baku: Kelengkapan
                            </label>
                            <input
                              type="text"
                              value={step.mutuBaku.kelengkapan}
                              onChange={(e) =>
                                updateStep(step.id, {
                                  mutuBaku: {
                                    ...step.mutuBaku,
                                    kelengkapan: e.target.value,
                                  },
                                })
                              }
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                            />
                          </div>
                          <div className="md:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Mutu Baku: Waktu
                            </label>
                            <input
                              type="text"
                              value={step.mutuBaku.waktu}
                              onChange={(e) =>
                                updateStep(step.id, {
                                  mutuBaku: { ...step.mutuBaku, waktu: e.target.value },
                                })
                              }
                              placeholder="30 Menit / 1 Hari Kerja"
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                            />
                          </div>
                          <div className="md:col-span-4">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Mutu Baku: Output
                            </label>
                            <input
                              type="text"
                              value={step.mutuBaku.output}
                              onChange={(e) =>
                                updateStep(step.id, {
                                  mutuBaku: { ...step.mutuBaku, output: e.target.value },
                                })
                              }
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                            />
                          </div>
                          <div className="md:col-span-3">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Keterangan
                            </label>
                            <input
                              type="text"
                              value={step.notes || ''}
                              onChange={(e) =>
                                updateStep(step.id, { notes: e.target.value })
                              }
                              placeholder="Opsional..."
                              className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'pratinjau' && (
              <div className="space-y-5 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Distribusi Unit */}
                  <div className="border border-slate-200 rounded-xl p-3.5 space-y-2 bg-slate-50/40">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">Unit Distribusi SOP</span>
                      <button
                        type="button"
                        onClick={() => addListItem('distributionUnits', '')}
                        className="text-[11px] font-semibold text-teal-700 hover:underline"
                      >
                        + Tambah
                      </button>
                    </div>
                    {draft.distributionUnits.map((u, idx) => (
                      <div key={idx} className="flex gap-1.5">
                        <input
                          type="text"
                          value={u}
                          onChange={(e) =>
                            updateListItem('distributionUnits', idx, e.target.value)
                          }
                          className="flex-1 px-2 py-1 border border-slate-300 rounded bg-white text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => removeListItem('distributionUnits', idx)}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Kode Formulir */}
                  <div className="border border-slate-200 rounded-xl p-3.5 space-y-2 bg-slate-50/40">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">Kode Formulir / Lampiran</span>
                      <button
                        type="button"
                        onClick={() => addListItem('relatedFormCodes', '')}
                        className="text-[11px] font-semibold text-teal-700 hover:underline"
                      >
                        + Tambah
                      </button>
                    </div>
                    {draft.relatedFormCodes.map((c, idx) => (
                      <div key={idx} className="flex gap-1.5">
                        <input
                          type="text"
                          value={c}
                          onChange={(e) =>
                            updateListItem('relatedFormCodes', idx, e.target.value)
                          }
                          className="flex-1 px-2 py-1 border border-slate-300 rounded bg-white font-mono text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => removeListItem('relatedFormCodes', idx)}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Riwayat Revisi */}
                  <div className="border border-slate-200 rounded-xl p-3.5 space-y-2 bg-slate-50/40">
                    <div className="font-bold text-slate-900">Catat Revisi Baru</div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newRevisionNote}
                        onChange={(e) => setNewRevisionNote(e.target.value)}
                        placeholder="Ringkasan perubahan..."
                        className="flex-1 px-2 py-1 border border-slate-300 rounded bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleAddRevisionLog}
                        className="px-2.5 py-1 bg-slate-800 text-white rounded text-[11px] font-semibold whitespace-nowrap shrink-0"
                      >
                        Catat
                      </button>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Total riwayat tercatat: {draft.revisions.length} entri
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-200 pt-4">
                  <div className="font-bold text-slate-900 mb-2">
                    Pratinjau Dokumen Lengkap Standar PermenPAN-RB No. 35 Tahun 2012
                  </div>
                  <SOPPermenpanView sop={draft} />
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <div className="text-[11px] text-slate-500">
              Estimasi SLA Otomatis: <span className="font-semibold text-slate-800">{computedSla}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Save className="w-4 h-4" />
                {isSaving ? 'Menyimpan...' : 'Simpan Dokumen SOP'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
