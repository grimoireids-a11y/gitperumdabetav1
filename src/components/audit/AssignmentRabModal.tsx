import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import {
  Calculator,
  Columns3,
  Eye,
  FileSpreadsheet,
  FileText,
  Pencil,
  Plus,
  Printer,
  Save,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import {
  AssignmentRab,
  AssignmentRabCustomColumn,
  AssignmentRabCustomColumnPosition,
  AssignmentRabCustomColumnType,
  AssignmentRabRow,
  OfficialSignatory,
} from '../../types/audit';
import {
  computeRabGrandTotal,
  computeRabRowAmount,
  createDefaultAssignmentRab,
  createEmptyRabRow,
  CreateDefaultRabInput,
  exportAssignmentRabExcel,
  exportAssignmentRabWord,
  formatRabDateIndo,
  formatRabNumber,
  printAssignmentRabPdf,
  terbilangRupiah,
} from '../../lib/rabExport';

interface SimpleEmployee {
  id: string;
  name: string;
  position?: string;
  nip?: string;
}

interface AssignmentRabModalProps {
  isOpen: boolean;
  onClose: () => void;
  letterNumber: string;
  initialRab?: AssignmentRab;
  defaultInput: CreateDefaultRabInput;
  canEdit: boolean;
  onSaveRab: (rab: AssignmentRab) => Promise<void>;
  onDeleteRab?: () => Promise<void>;
}

export const AssignmentRabModal: React.FC<AssignmentRabModalProps> = ({
  isOpen,
  onClose,
  letterNumber,
  initialRab,
  defaultInput,
  canEdit,
  onSaveRab,
  onDeleteRab,
}) => {
  const [rab, setRab] = useState<AssignmentRab>(() =>
    initialRab
      ? {
          ...initialRab,
          dasarList: initialRab.dasarList?.length ? [...initialRab.dasarList] : [''],
          personilList: initialRab.personilList?.length ? [...initialRab.personilList] : [''],
          customColumns: initialRab.customColumns ? [...initialRab.customColumns] : [],
          rows: initialRab.rows?.length
            ? initialRab.rows.map((r) => ({ ...r, customValues: { ...(r.customValues || {}) } }))
            : Array.from({ length: 6 }, (_, i) => createEmptyRabRow(i)),
        }
      : createDefaultAssignmentRab(defaultInput)
  );

  const [activeTab, setActiveTab] = useState<'editor' | 'preview'>(canEdit ? 'editor' : 'preview');
  const [saving, setSaving] = useState(false);
  const [confirmDeleteRab, setConfirmDeleteRab] = useState(false);

  // Add custom column inline form
  const [showAddColumnForm, setShowAddColumnForm] = useState(false);
  const [newColLabel, setNewColLabel] = useState('');
  const [newColType, setNewColType] = useState<AssignmentRabCustomColumnType>('text');
  const [newColPos, setNewColPos] = useState<AssignmentRabCustomColumnPosition>('after_total');

  // Reference pickers (one-time fetch on modal open)
  const [employees, setEmployees] = useState<SimpleEmployee[]>([]);
  const [signatories, setSignatories] = useState<OfficialSignatory[]>([]);
  const [selectedEmpId, setSelectedEmpId] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setRab(
      initialRab
        ? {
            ...initialRab,
            dasarList: initialRab.dasarList?.length ? [...initialRab.dasarList] : [''],
            personilList: initialRab.personilList?.length ? [...initialRab.personilList] : [''],
            customColumns: initialRab.customColumns ? [...initialRab.customColumns] : [],
            rows: initialRab.rows?.length
              ? initialRab.rows.map((r) => ({ ...r, customValues: { ...(r.customValues || {}) } }))
              : Array.from({ length: 6 }, (_, i) => createEmptyRabRow(i)),
          }
        : createDefaultAssignmentRab(defaultInput)
    );
    setConfirmDeleteRab(false);
    setShowAddColumnForm(false);
    setActiveTab(canEdit ? 'editor' : 'preview');
  }, [isOpen, initialRab, canEdit]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const loadRefs = async () => {
      try {
        const [empSnap, sigSnap] = await Promise.all([
          getDocs(query(collection(db, 'hr_employees'), limit(200))),
          getDocs(query(collection(db, 'official_signatories'), limit(50))),
        ]);
        if (!active) return;
        const empList: SimpleEmployee[] = empSnap.docs
          .map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              id: d.id,
              name: String(data.fullName || data.name || '').trim(),
              position: String(data.position || data.jabatan || '').trim(),
              nip: String(data.nip || data.employeeId || '').trim(),
            };
          })
          .filter((e) => e.name)
          .sort((a, b) => a.name.localeCompare(b.name));
        setEmployees(empList);

        const sigList = sigSnap.docs.map((d) => ({ id: d.id, ...d.data() } as OfficialSignatory));
        setSignatories(sigList);
      } catch (err) {
        console.error('Error loading RAB reference lists:', err);
      }
    };
    loadRefs();
    return () => {
      active = false;
    };
  }, [isOpen]);

  const beforePriceCols = useMemo(
    () => (rab.customColumns || []).filter((c) => c.position === 'before_unit_price'),
    [rab.customColumns]
  );
  const afterTotalCols = useMemo(
    () => (rab.customColumns || []).filter((c) => c.position === 'after_total'),
    [rab.customColumns]
  );

  const grandTotal = useMemo(() => computeRabGrandTotal(rab), [rab]);
  const computedTerbilang = useMemo(() => terbilangRupiah(grandTotal), [grandTotal]);
  const displayTerbilang =
    rab.terbilangOverride && rab.terbilangOverride.trim()
      ? rab.terbilangOverride.trim()
      : computedTerbilang;

  if (!isOpen) return null;

  // --- Dasar handlers ---
  const handleAddDasar = () => {
    setRab((prev) => ({ ...prev, dasarList: [...prev.dasarList, ''] }));
  };
  const handleChangeDasar = (idx: number, val: string) => {
    setRab((prev) => ({
      ...prev,
      dasarList: prev.dasarList.map((d, i) => (i === idx ? val : d)),
    }));
  };
  const handleRemoveDasar = (idx: number) => {
    setRab((prev) => ({
      ...prev,
      dasarList:
        prev.dasarList.length > 1 ? prev.dasarList.filter((_, i) => i !== idx) : [''],
    }));
  };

  // --- Personil handlers ---
  const handleAddPersonil = (initialName = '') => {
    setRab((prev) => {
      // If there's an empty slot and we're picking an employee, fill the first empty slot
      if (initialName) {
        const emptyIdx = prev.personilList.findIndex((p) => !p.trim());
        if (emptyIdx >= 0) {
          const copy = [...prev.personilList];
          copy[emptyIdx] = initialName;
          return { ...prev, personilList: copy };
        }
      }
      return { ...prev, personilList: [...prev.personilList, initialName] };
    });
  };
  const handleChangePersonil = (idx: number, val: string) => {
    setRab((prev) => ({
      ...prev,
      personilList: prev.personilList.map((p, i) => (i === idx ? val : p)),
    }));
  };
  const handleRemovePersonil = (idx: number) => {
    setRab((prev) => ({
      ...prev,
      personilList:
        prev.personilList.length > 1 ? prev.personilList.filter((_, i) => i !== idx) : [''],
    }));
  };

  // --- Row handlers ---
  const handleAddRow = () => {
    setRab((prev) => ({
      ...prev,
      rows: [...prev.rows, createEmptyRabRow(prev.rows.length)],
    }));
  };
  const handleUpdateRow = (rowId: string, patch: Partial<AssignmentRabRow>) => {
    setRab((prev) => ({
      ...prev,
      rows: prev.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)),
    }));
  };
  const handleUpdateRowCustomVal = (rowId: string, colId: string, value: string) => {
    setRab((prev) => ({
      ...prev,
      rows: prev.rows.map((r) =>
        r.id === rowId
          ? {
              ...r,
              customValues: {
                ...(r.customValues || {}),
                [colId]: value,
              },
            }
          : r
      ),
    }));
  };
  const handleRemoveRow = (rowId: string) => {
    setRab((prev) => ({
      ...prev,
      rows: prev.rows.length > 1 ? prev.rows.filter((r) => r.id !== rowId) : [createEmptyRabRow(0)],
    }));
  };

  // --- Custom Column handlers ---
  const handleCreateColumn = () => {
    const label = newColLabel.trim();
    if (!label) return;
    const newCol: AssignmentRabCustomColumn = {
      id: `col-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      label,
      type: newColType,
      position: newColPos,
      align: newColType === 'text' ? 'left' : 'center',
    };
    setRab((prev) => ({
      ...prev,
      customColumns: [...(prev.customColumns || []), newCol],
    }));
    setNewColLabel('');
    setNewColType('text');
    setNewColPos('after_total');
    setShowAddColumnForm(false);
  };

  const handleRenameColumn = (colId: string, label: string) => {
    setRab((prev) => ({
      ...prev,
      customColumns: (prev.customColumns || []).map((c) =>
        c.id === colId ? { ...c, label } : c
      ),
    }));
  };

  const handleDeleteColumn = (colId: string) => {
    setRab((prev) => ({
      ...prev,
      customColumns: (prev.customColumns || []).filter((c) => c.id !== colId),
      rows: prev.rows.map((r) => {
        if (!r.customValues || !(colId in r.customValues)) return r;
        const nextCustom = { ...r.customValues };
        delete nextCustom[colId];
        return { ...r, customValues: nextCustom };
      }),
    }));
  };

  const applySignatoryPreset = (
    target: 'checkedBy' | 'preparedBy' | 'approvedBy',
    sigId: string
  ) => {
    const found = signatories.find((s) => s.id === sigId);
    if (!found) return;
    setRab((prev) => ({
      ...prev,
      [target]: {
        ...prev[target],
        position: found.position ? `${found.position},` : prev[target].position,
        name: found.name,
        nip: found.nip || '',
      },
    }));
  };

  const handleSave = async () => {
    if (!canEdit) return;
    setSaving(true);
    try {
      const payload: AssignmentRab = {
        ...rab,
        enabled: true,
        updatedAt: new Date().toISOString(),
      };
      await onSaveRab(payload);
      onClose();
    } catch (err) {
      console.error('Failed to save RAB:', err);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmRemoveRab = async () => {
    if (!onDeleteRab) return;
    setSaving(true);
    try {
      await onDeleteRab();
      onClose();
    } catch (err) {
      console.error('Failed to remove RAB:', err);
    } finally {
      setSaving(false);
    }
  };

  const jumlahColSpanPreview = 4 + beforePriceCols.length;
  const totalColsPreview = 6 + beforePriceCols.length + afterTotalCols.length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-3 backdrop-blur-xs sm:p-5">
      <div className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Top Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#0d3824] to-[#105234] px-5 py-3.5 text-white">
          <div className="flex items-center gap-2.5">
            <Calculator className="h-5 w-5 text-emerald-300" />
            <div>
              <h3 className="text-sm font-bold">
                Rencana Anggaran Biaya (RAB) — SPT {letterNumber}
              </h3>
              <p className="text-[11px] text-emerald-200">
                Total Anggaran:{' '}
                <strong className="text-white tabular-nums">
                  {grandTotal > 0 ? `Rp ${formatRabNumber(grandTotal)}` : 'Rp -'}
                </strong>
                {' · '}
                {rab.rows.length} Baris · {6 + (rab.customColumns?.length || 0)} Kolom
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => printAssignmentRabPdf(rab, letterNumber)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/25"
              title="Cetak RAB ke PDF / Printer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Cetak PDF</span>
            </button>
            <button
              type="button"
              onClick={() => exportAssignmentRabWord(rab, letterNumber)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/25"
              title="Unduh Dokumen Word (.doc)"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Word</span>
            </button>
            <button
              type="button"
              onClick={() => exportAssignmentRabExcel(rab, letterNumber)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-white/25"
              title="Unduh Spreadsheet Excel (.xlsx)"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-emerald-200 hover:bg-white/10 hover:text-white"
              aria-label="Tutup"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('editor')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'editor'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
              <span>Editor Data &amp; Tabel RAB</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'preview'
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Pratinjau Format Cetak RAB</span>
            </button>
          </div>

          {canEdit && initialRab && onDeleteRab && (
            <div className="flex items-center gap-2">
              {!confirmDeleteRab ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteRab(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Hapus RAB dari SPT</span>
                </button>
              ) : (
                <div className="flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1 text-[11px]">
                  <span className="font-semibold text-rose-800">Hapus RAB ini?</span>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleConfirmRemoveRab}
                    className="rounded bg-rose-600 px-2 py-0.5 font-bold text-white hover:bg-rose-700"
                  >
                    Ya, Hapus
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteRab(false)}
                    className="rounded bg-white px-2 py-0.5 font-semibold text-slate-700 border border-slate-300 hover:bg-slate-100"
                  >
                    Batal
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'editor' ? (
            <div className="space-y-5 text-xs">
              {/* 1. Judul RAB */}
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <h4 className="mb-3 border-b border-slate-100 pb-2 text-xs font-bold uppercase tracking-wide text-slate-800">
                  1. Judul &amp; Informasi Perjalanan / Kegiatan
                </h4>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Judul Dokumen</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={rab.title}
                      onChange={(e) => setRab((p) => ({ ...p, title: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-bold uppercase disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Subjudul / Nama Kegiatan
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={rab.subtitle}
                      onChange={(e) => setRab((p) => ({ ...p, subtitle: e.target.value }))}
                      placeholder="PELATIHAN PEGAWAI PERUMDA AIR MINUM TIRTA SAIYO"
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-semibold uppercase disabled:opacity-70"
                    />
                  </div>
                </div>

                {/* Dasar (Dynamic numbered list) */}
                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <label className="font-bold text-slate-800">
                        Dasar ({rab.dasarList.length})
                      </label>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={handleAddDasar}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Tambah Dasar</span>
                        </button>
                      )}
                    </div>
                    <div className="space-y-2">
                      {rab.dasarList.map((item, idx) => (
                        <div key={`dasar-${idx}`} className="flex items-center gap-2">
                          <span className="w-6 shrink-0 text-right font-mono font-bold text-slate-600">
                            {idx + 1}.
                          </span>
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={item}
                            onChange={(e) => handleChangeDasar(idx, e.target.value)}
                            placeholder={`Uraian dasar ke-${idx + 1}...`}
                            className="flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                          />
                          {canEdit && rab.dasarList.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveDasar(idx)}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Hapus dasar ini"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Personil (Dynamic numbered list + HR employee picker) */}
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <label className="font-bold text-slate-800">
                        Personil ({rab.personilList.length})
                      </label>
                      {canEdit && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {employees.length > 0 && (
                            <div className="flex items-center gap-1">
                              <select
                                value={selectedEmpId}
                                onChange={(e) => {
                                  const empId = e.target.value;
                                  setSelectedEmpId('');
                                  const found = employees.find((emp) => emp.id === empId);
                                  if (found) {
                                    const label = found.position
                                      ? `${found.name} (${found.position})`
                                      : found.name;
                                    handleAddPersonil(label);
                                  }
                                }}
                                className="max-w-[170px] rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px]"
                              >
                                <option value="">+ Pilih Pegawai...</option>
                                {employees.map((emp) => (
                                  <option key={emp.id} value={emp.id}>
                                    {emp.name} {emp.position ? `- ${emp.position}` : ''}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => handleAddPersonil('')}
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-800"
                          >
                            <UserPlus className="h-3 w-3" />
                            <span>Tambah Personil</span>
                          </button>
                        </div>
                      )}
                    </div>
                    <div className="space-y-2">
                      {rab.personilList.map((item, idx) => (
                        <div key={`personil-${idx}`} className="flex items-center gap-2">
                          <span className="w-6 shrink-0 text-right font-mono font-bold text-slate-600">
                            {idx + 1}.
                          </span>
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={item}
                            onChange={(e) => handleChangePersonil(idx, e.target.value)}
                            placeholder={`Nama personil ke-${idx + 1}...`}
                            className="flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                          />
                          {canEdit && rab.personilList.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemovePersonil(idx)}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              title="Hapus personil ini"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Tujuan, Berangkat, Kembali, Kendaraan */}
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Tujuan</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={rab.destination}
                      onChange={(e) => setRab((p) => ({ ...p, destination: e.target.value }))}
                      placeholder="Contoh: Padang"
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Berangkat</label>
                    <input
                      type="date"
                      disabled={!canEdit}
                      value={rab.departureDate}
                      onChange={(e) => setRab((p) => ({ ...p, departureDate: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 tabular-nums disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Kembali</label>
                    <input
                      type="date"
                      disabled={!canEdit}
                      value={rab.returnDate}
                      onChange={(e) => setRab((p) => ({ ...p, returnDate: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 tabular-nums disabled:opacity-70"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">Kendaraan</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={rab.vehicle}
                      onChange={(e) => setRab((p) => ({ ...p, vehicle: e.target.value }))}
                      placeholder="Lubuk Sikaping - Padang PP (Kendaraan Dinas Roda 4 BA 1109 DL)"
                      className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 disabled:opacity-70"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Tabel Rincian Biaya Berkolom */}
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                      2. Tabel Rincian Anggaran Biaya (Berkolom)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Jumlah Nilai dihitung otomatis dari Volume × Nilai Satuan (serta kolom pengali jika ditambahkan).
                    </p>
                  </div>
                  {canEdit && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddColumnForm((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                      >
                        <Columns3 className="h-3.5 w-3.5" />
                        <span>+ Tambah Kolom</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleAddRow}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Tambah Baris</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Inline Add Column Panel */}
                {canEdit && showAddColumnForm && (
                  <div className="mb-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-bold text-emerald-900">
                        Tambah Kolom Baru pada Tabel RAB
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowAddColumnForm(false)}
                        className="text-slate-500 hover:text-slate-700"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-4">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                          Nama Header Kolom
                        </label>
                        <input
                          type="text"
                          value={newColLabel}
                          onChange={(e) => setNewColLabel(e.target.value)}
                          placeholder="Contoh: Jml Hari / Keterangan / Kode Rek"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                          Jenis Kolom
                        </label>
                        <select
                          value={newColType}
                          onChange={(e) => {
                            const nextType = e.target.value as AssignmentRabCustomColumnType;
                            setNewColType(nextType);
                            if (nextType === 'multiplier') {
                              setNewColPos('before_unit_price');
                            }
                          }}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="text">Teks / Keterangan</option>
                          <option value="multiplier">Angka Pengali (× Jumlah Nilai)</option>
                          <option value="number">Angka (Informasi Saja)</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-slate-700">
                          Posisi Kolom
                        </label>
                        <select
                          value={newColPos}
                          onChange={(e) =>
                            setNewColPos(e.target.value as AssignmentRabCustomColumnPosition)
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="before_unit_price">Sebelum Nilai Satuan (Rp.)</option>
                          <option value="after_total">Setelah Jumlah Nilai (Rp.)</option>
                        </select>
                      </div>
                      <div className="flex items-end">
                        <button
                          type="button"
                          onClick={handleCreateColumn}
                          disabled={!newColLabel.trim()}
                          className="w-full rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-40"
                        >
                          Tambahkan Kolom
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Active Custom Columns Manager */}
                {(rab.customColumns || []).length > 0 && (
                  <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                    <span className="text-[11px] font-bold text-slate-600">Kolom Tambahan:</span>
                    {(rab.customColumns || []).map((col) => (
                      <div
                        key={col.id}
                        className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px]"
                      >
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={col.label}
                          onChange={(e) => handleRenameColumn(col.id, e.target.value)}
                          className="w-24 border-b border-transparent bg-transparent font-semibold text-slate-800 focus:border-emerald-500 focus:outline-none"
                        />
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                          {col.type === 'multiplier'
                            ? '× Pengali'
                            : col.type === 'number'
                            ? 'Angka'
                            : 'Teks'}
                        </span>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleDeleteColumn(col.id)}
                            className="text-slate-400 hover:text-rose-600"
                            title={`Hapus kolom ${col.label}`}
                          >
                            <X className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Datalist for common Satuan */}
                <datalist id="rab-satuan-options">
                  <option value="OH" />
                  <option value="Hari" />
                  <option value="Orang" />
                  <option value="Paket" />
                  <option value="PP" />
                  <option value="Malam" />
                  <option value="Liter" />
                  <option value="Kali" />
                  <option value="Unit" />
                </datalist>

                {/* Dynamic Spreadsheet Table */}
                <div className="overflow-x-auto rounded-lg border border-slate-300">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-900">
                        <th className="w-11 border-b border-r border-slate-300 px-2 py-2 text-center font-bold">
                          No.
                        </th>
                        <th className="min-w-[220px] border-b border-r border-slate-300 px-2 py-2 text-center font-bold">
                          Uraian
                        </th>
                        <th className="w-24 border-b border-r border-slate-300 px-2 py-2 text-center font-bold">
                          Satuan
                        </th>
                        <th className="w-24 border-b border-r border-slate-300 px-2 py-2 text-center font-bold">
                          Volume
                        </th>
                        {beforePriceCols.map((col) => (
                          <th
                            key={col.id}
                            className="min-w-[110px] border-b border-r border-slate-300 bg-emerald-50/70 px-2 py-2 text-center font-bold text-emerald-950"
                          >
                            {col.label}
                            {col.type === 'multiplier' && (
                              <span className="block text-[9px] font-normal text-emerald-700">
                                (× pengali)
                              </span>
                            )}
                          </th>
                        ))}
                        <th className="w-36 border-b border-r border-slate-300 px-2 py-2 text-center font-bold">
                          Nilai Satuan (Rp.)
                        </th>
                        <th className="w-36 border-b border-r border-slate-300 px-2 py-2 text-center font-bold">
                          Jumlah Nilai (Rp.)
                        </th>
                        {afterTotalCols.map((col) => (
                          <th
                            key={col.id}
                            className="min-w-[140px] border-b border-r border-slate-300 bg-emerald-50/70 px-2 py-2 text-center font-bold text-emerald-950"
                          >
                            {col.label}
                          </th>
                        ))}
                        {canEdit && (
                          <th className="w-10 border-b border-slate-300 px-1 py-2 text-center font-bold">
                            #
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {rab.rows.map((row, idx) => {
                        const rowAmount = computeRabRowAmount(row, rab.customColumns);
                        return (
                          <tr
                            key={row.id}
                            className="border-b border-dashed border-slate-300 hover:bg-slate-50/60"
                          >
                            <td className="border-r border-slate-300 px-2 py-1.5 text-center font-mono text-slate-600">
                              {idx + 1}
                            </td>
                            <td className="border-r border-slate-300 p-1">
                              <input
                                type="text"
                                disabled={!canEdit}
                                value={row.description}
                                onChange={(e) =>
                                  handleUpdateRow(row.id, { description: e.target.value })
                                }
                                placeholder="Uraian biaya (mis. Uang Harian, BBM, Penginapan...)"
                                className="w-full rounded px-2 py-1 text-xs focus:bg-emerald-50/40 focus:outline-none disabled:bg-transparent"
                              />
                            </td>
                            <td className="border-r border-slate-300 p-1">
                              <input
                                type="text"
                                list="rab-satuan-options"
                                disabled={!canEdit}
                                value={row.unit}
                                onChange={(e) =>
                                  handleUpdateRow(row.id, { unit: e.target.value })
                                }
                                placeholder="OH / Hari"
                                className="w-full rounded px-2 py-1 text-center text-xs focus:bg-emerald-50/40 focus:outline-none disabled:bg-transparent"
                              />
                            </td>
                            <td className="border-r border-slate-300 p-1">
                              <input
                                type="number"
                                min={0}
                                step="any"
                                disabled={!canEdit}
                                value={row.volume || ''}
                                onChange={(e) =>
                                  handleUpdateRow(row.id, {
                                    volume: e.target.value === '' ? 0 : Number(e.target.value),
                                  })
                                }
                                placeholder="0"
                                className="w-full rounded px-2 py-1 text-center text-xs tabular-nums focus:bg-emerald-50/40 focus:outline-none disabled:bg-transparent"
                              />
                            </td>
                            {beforePriceCols.map((col) => (
                              <td
                                key={col.id}
                                className="border-r border-slate-300 bg-emerald-50/20 p-1"
                              >
                                <input
                                  type={col.type === 'text' ? 'text' : 'number'}
                                  min={col.type === 'text' ? undefined : 0}
                                  step={col.type === 'text' ? undefined : 'any'}
                                  disabled={!canEdit}
                                  value={row.customValues?.[col.id] ?? ''}
                                  onChange={(e) =>
                                    handleUpdateRowCustomVal(row.id, col.id, e.target.value)
                                  }
                                  placeholder={col.type === 'multiplier' ? '1' : '...'}
                                  className={`w-full rounded px-2 py-1 text-xs focus:bg-white focus:outline-none ${
                                    col.type === 'text' ? 'text-left' : 'text-center tabular-nums'
                                  }`}
                                />
                              </td>
                            ))}
                            <td className="border-r border-slate-300 p-1">
                              <input
                                type="number"
                                min={0}
                                step="any"
                                disabled={!canEdit}
                                value={row.unitPrice || ''}
                                onChange={(e) =>
                                  handleUpdateRow(row.id, {
                                    unitPrice: e.target.value === '' ? 0 : Number(e.target.value),
                                  })
                                }
                                placeholder="0"
                                className="w-full rounded px-2 py-1 text-right text-xs tabular-nums focus:bg-emerald-50/40 focus:outline-none disabled:bg-transparent"
                              />
                            </td>
                            <td className="border-r border-slate-300 bg-slate-50 px-2.5 py-1.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                              {rowAmount > 0 ? formatRabNumber(rowAmount) : '-'}
                            </td>
                            {afterTotalCols.map((col) => (
                              <td
                                key={col.id}
                                className="border-r border-slate-300 bg-emerald-50/20 p-1"
                              >
                                <input
                                  type={col.type === 'text' ? 'text' : 'number'}
                                  disabled={!canEdit}
                                  value={row.customValues?.[col.id] ?? ''}
                                  onChange={(e) =>
                                    handleUpdateRowCustomVal(row.id, col.id, e.target.value)
                                  }
                                  placeholder="..."
                                  className={`w-full rounded px-2 py-1 text-xs focus:bg-white focus:outline-none ${
                                    col.type === 'text' ? 'text-left' : 'text-right tabular-nums'
                                  }`}
                                />
                              </td>
                            ))}
                            {canEdit && (
                              <td className="px-1 py-1 text-center">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveRow(row.id)}
                                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                  title="Hapus baris"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-800 bg-slate-100 font-bold text-slate-900">
                        <td className="border-r border-slate-300 px-2 py-2" />
                        <td
                          colSpan={jumlahColSpanPreview}
                          className="border-r border-slate-300 px-3 py-2 text-center"
                        >
                          Jumlah
                        </td>
                        <td className="border-r border-slate-300 px-2.5 py-2 text-right font-mono tabular-nums">
                          {formatRabNumber(grandTotal)}
                        </td>
                        {afterTotalCols.map((col) => (
                          <td key={col.id} className="border-r border-slate-300" />
                        ))}
                        {canEdit && <td />}
                      </tr>
                      <tr className="border-t border-slate-300 bg-white">
                        <td className="border-r border-slate-300 px-2 py-2" />
                        <td
                          colSpan={totalColsPreview - 1 + (canEdit ? 1 : 0)}
                          className="px-3 py-2"
                        >
                          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center">
                            <span className="shrink-0 font-bold text-slate-900">Terbilang :</span>
                            <input
                              type="text"
                              disabled={!canEdit}
                              value={rab.terbilangOverride || ''}
                              onChange={(e) =>
                                setRab((p) => ({ ...p, terbilangOverride: e.target.value }))
                              }
                              placeholder={`Otomatis: ${computedTerbilang}`}
                              className="flex-1 rounded border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs italic text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none"
                            />
                          </div>
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* 3. Pengesahan / Tanda Tangan Manual (3 Pejabat) */}
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                    3. Pengesahan &amp; Tanda Tangan Manual (3 Pejabat)
                  </h4>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={rab.place}
                      onChange={(e) => setRab((p) => ({ ...p, place: e.target.value }))}
                      placeholder="Lubuk Sikaping"
                      className="w-36 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs"
                    />
                    <input
                      type="date"
                      disabled={!canEdit}
                      value={rab.documentDate}
                      onChange={(e) => setRab((p) => ({ ...p, documentDate: e.target.value }))}
                      className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  {(
                    [
                      {
                        key: 'checkedBy',
                        title: 'Kiri — Diperiksa Oleh',
                        defaultHeader: 'Diperiksa Oleh :',
                        defaultPos: 'Kabid. Umum & Keuangan,',
                      },
                      {
                        key: 'preparedBy',
                        title: 'Kanan — Dibuat Oleh',
                        defaultHeader: 'Dibuat Oleh :',
                        defaultPos: 'Kepala Satuan Pengawasan Intern,',
                      },
                      {
                        key: 'approvedBy',
                        title: 'Tengah Bawah — Diketahui Oleh',
                        defaultHeader: 'Diketahui Oleh :',
                        defaultPos: 'Direktur,',
                      },
                    ] as const
                  ).map((cfg) => {
                    const sigObj = rab[cfg.key];
                    return (
                      <div
                        key={cfg.key}
                        className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-slate-800">{cfg.title}</span>
                          {canEdit && signatories.length > 0 && (
                            <select
                              value=""
                              onChange={(e) => applySignatoryPreset(cfg.key, e.target.value)}
                              className="max-w-[130px] rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px]"
                            >
                              <option value="">Isi dari Master...</option>
                              {signatories.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name} ({s.position})
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={sigObj.headerLabel}
                          onChange={(e) =>
                            setRab((p) => ({
                              ...p,
                              [cfg.key]: { ...p[cfg.key], headerLabel: e.target.value },
                            }))
                          }
                          placeholder={cfg.defaultHeader}
                          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        />
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={sigObj.position}
                          onChange={(e) =>
                            setRab((p) => ({
                              ...p,
                              [cfg.key]: { ...p[cfg.key], position: e.target.value },
                            }))
                          }
                          placeholder={cfg.defaultPos}
                          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs"
                        />
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={sigObj.name}
                          onChange={(e) =>
                            setRab((p) => ({
                              ...p,
                              [cfg.key]: { ...p[cfg.key], name: e.target.value },
                            }))
                          }
                          placeholder="Nama Pejabat"
                          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold"
                        />
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={sigObj.nip || ''}
                          onChange={(e) =>
                            setRab((p) => ({
                              ...p,
                              [cfg.key]: { ...p[cfg.key], nip: e.target.value },
                            }))
                          }
                          placeholder="NIP (opsional)"
                          className="w-full rounded border border-slate-300 bg-white px-2.5 py-1 text-[11px]"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            /* Exact Visual Print Preview matching uploaded template */
            <div className="mx-auto max-w-4xl rounded-xl border border-slate-300 bg-white p-8 font-sans text-[13px] text-black shadow-sm">
              {/* Centered Bold Header */}
              <div className="mb-5 text-center leading-snug">
                <div className="text-[15px] font-bold uppercase tracking-wide">
                  {rab.title || 'RENCANA ANGGARAN BIAYA (RAB)'}
                </div>
                <div className="text-[14px] font-bold uppercase">{rab.subtitle}</div>
              </div>

              {/* Metadata Block */}
              <table className="mb-4 w-full border-collapse text-[12.5px] leading-snug">
                <tbody>
                  {(rab.dasarList.length > 0 ? rab.dasarList : ['']).map((d, idx) => (
                    <tr key={`pv-dasar-${idx}`}>
                      <td className="w-28 align-top">{idx === 0 ? 'Dasar' : ''}</td>
                      <td className="w-4 text-center align-top">{idx === 0 ? ':' : ''}</td>
                      <td className="w-6 align-top">{idx + 1}.</td>
                      <td className="align-top">{d}</td>
                    </tr>
                  ))}
                  {(rab.personilList.length > 0 ? rab.personilList : ['']).map((p, idx) => (
                    <tr key={`pv-pers-${idx}`}>
                      <td className="align-top">{idx === 0 ? 'Personil' : ''}</td>
                      <td className="text-center align-top">{idx === 0 ? ':' : ''}</td>
                      <td className="align-top">{idx + 1}.</td>
                      <td className="align-top">{p}</td>
                    </tr>
                  ))}
                  <tr>
                    <td className="align-top">Tujuan</td>
                    <td className="text-center align-top">:</td>
                    <td colSpan={2} className="align-top">
                      {rab.destination || '-'}
                    </td>
                  </tr>
                  <tr>
                    <td className="align-top">Berangkat</td>
                    <td className="text-center align-top">:</td>
                    <td colSpan={2} className="align-top">
                      {formatRabDateIndo(rab.departureDate)}
                    </td>
                  </tr>
                  <tr>
                    <td className="align-top">Kembali</td>
                    <td className="text-center align-top">:</td>
                    <td colSpan={2} className="align-top">
                      {formatRabDateIndo(rab.returnDate)}
                    </td>
                  </tr>
                  <tr>
                    <td className="align-top">Kendaraan</td>
                    <td className="text-center align-top">:</td>
                    <td colSpan={2} className="align-top">
                      {rab.vehicle || '-'}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Budget Table matching exact screenshot styling */}
              <div className="overflow-x-auto">
                <table className="w-full border-collapse border-[1.5px] border-black text-[12.5px]">
                  <thead>
                    <tr>
                      <th className="w-10 border border-b-[1.5px] border-black px-2 py-2 text-center font-bold">
                        No.
                      </th>
                      <th className="border border-b-[1.5px] border-black px-2 py-2 text-center font-bold">
                        Uraian
                      </th>
                      <th className="w-20 border border-b-[1.5px] border-black px-2 py-2 text-center font-bold">
                        Satuan
                      </th>
                      <th className="w-20 border border-b-[1.5px] border-black px-2 py-2 text-center font-bold">
                        Volume
                      </th>
                      {beforePriceCols.map((c) => (
                        <th
                          key={c.id}
                          className="border border-b-[1.5px] border-black px-2 py-2 text-center font-bold"
                        >
                          {c.label}
                        </th>
                      ))}
                      <th className="w-32 border border-b-[1.5px] border-black px-2 py-2 text-center font-bold leading-tight">
                        Nilai Satuan
                        <br />
                        (Rp.)
                      </th>
                      <th className="w-32 border border-b-[1.5px] border-black px-2 py-2 text-center font-bold leading-tight">
                        Jumlah Nilai
                        <br />
                        (Rp.)
                      </th>
                      {afterTotalCols.map((c) => (
                        <th
                          key={c.id}
                          className="border border-b-[1.5px] border-black px-2 py-2 text-center font-bold"
                        >
                          {c.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rab.rows.map((row, idx) => {
                      const isLast = idx === rab.rows.length - 1;
                      const rowAmount = computeRabRowAmount(row, rab.customColumns);
                      const bottomBorder = isLast
                        ? 'border-b-[1.5px] border-b-black'
                        : 'border-b border-dashed border-b-black';
                      return (
                        <tr key={row.id} className="h-7">
                          <td className={`border-x border-black px-2 py-1 text-center ${bottomBorder}`}>
                            {idx + 1}
                          </td>
                          <td className={`border-x border-black px-2 py-1 text-left ${bottomBorder}`}>
                            {row.description}
                          </td>
                          <td className={`border-x border-black px-2 py-1 text-center ${bottomBorder}`}>
                            {row.unit}
                          </td>
                          <td className={`border-x border-black px-2 py-1 text-center tabular-nums ${bottomBorder}`}>
                            {row.volume || ''}
                          </td>
                          {beforePriceCols.map((c) => (
                            <td
                              key={c.id}
                              className={`border-x border-black px-2 py-1 ${
                                c.type === 'text' ? 'text-left' : 'text-center tabular-nums'
                              } ${bottomBorder}`}
                            >
                              {row.customValues?.[c.id] ?? ''}
                            </td>
                          ))}
                          <td className={`border-x border-black px-2 py-1 text-right tabular-nums ${bottomBorder}`}>
                            {row.unitPrice ? formatRabNumber(row.unitPrice) : ''}
                          </td>
                          <td className={`border-x border-black px-2 py-1 text-right tabular-nums ${bottomBorder}`}>
                            {rowAmount > 0 ? formatRabNumber(rowAmount) : ''}
                          </td>
                          {afterTotalCols.map((c) => (
                            <td
                              key={c.id}
                              className={`border-x border-black px-2 py-1 ${
                                c.type === 'text' ? 'text-left' : 'text-right tabular-nums'
                              } ${bottomBorder}`}
                            >
                              {row.customValues?.[c.id] ?? ''}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-[1.5px] border-black font-bold">
                      <td className="border border-black px-2 py-1.5" />
                      <td
                        colSpan={jumlahColSpanPreview}
                        className="border border-black px-2 py-1.5 text-center"
                      >
                        Jumlah
                      </td>
                      <td className="border border-black px-2 py-1.5 text-right tabular-nums">
                        {formatRabNumber(grandTotal)}
                      </td>
                      {afterTotalCols.map((c) => (
                        <td key={c.id} className="border border-black px-2 py-1.5" />
                      ))}
                    </tr>
                    <tr className="border-t border-black">
                      <td className="border border-black px-2 py-1.5" />
                      <td
                        colSpan={totalColsPreview - 1}
                        className="border border-black px-2 py-1.5 text-left"
                      >
                        <strong className="mr-4">Terbilang</strong>
                        <span className="italic">{displayTerbilang}</span>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Exact 3-person manual signature section */}
              <div className="mt-7 text-[12.5px]">
                <div className="grid grid-cols-2 gap-6 text-center">
                  <div>
                    <div className="h-5">&nbsp;</div>
                    <div>{rab.checkedBy.headerLabel || 'Diperiksa Oleh :'}</div>
                    <div>{rab.checkedBy.position || 'Kabid. Umum & Keuangan,'}</div>
                    <div className="h-16" aria-label="Ruang Tanda Tangan Manual" />
                    <div className="font-bold">{rab.checkedBy.name || 'nama'}</div>
                    {rab.checkedBy.nip && (
                      <div className="text-[11px]">NIP. {rab.checkedBy.nip}</div>
                    )}
                  </div>
                  <div>
                    <div>
                      {rab.place || 'Lubuk Sikaping'}, {formatRabDateIndo(rab.documentDate)}
                    </div>
                    <div>{rab.preparedBy.headerLabel || 'Dibuat Oleh :'}</div>
                    <div>{rab.preparedBy.position || 'Jabatan'}</div>
                    <div className="h-16" aria-label="Ruang Tanda Tangan Manual" />
                    <div className="font-bold">{rab.preparedBy.name || 'nama'}</div>
                    {rab.preparedBy.nip && (
                      <div className="text-[11px]">NIP. {rab.preparedBy.nip}</div>
                    )}
                  </div>
                </div>

                <div className="mt-6 text-center">
                  <div>{rab.approvedBy.headerLabel || 'Diketahui Oleh :'}</div>
                  <div>{rab.approvedBy.position || 'Direktur,'}</div>
                  <div className="h-16" aria-label="Ruang Tanda Tangan Manual" />
                  <div className="font-bold">{rab.approvedBy.name || 'nama'}</div>
                  {rab.approvedBy.nip && (
                    <div className="text-[11px]">NIP. {rab.approvedBy.nip}</div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3">
          <div className="text-xs text-slate-600">
            Total RAB:{' '}
            <strong className="font-mono text-slate-900 tabular-nums">
              {grandTotal > 0 ? `Rp ${formatRabNumber(grandTotal)}` : 'Rp -'}
            </strong>
            {grandTotal > 0 && (
              <span className="ml-2 italic text-slate-500">({displayTerbilang})</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Tutup
            </button>
            {canEdit && (
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-emerald-800 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{saving ? 'Menyimpan...' : 'Simpan RAB ke Surat Tugas'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
