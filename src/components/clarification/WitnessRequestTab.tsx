import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import {
  CheckCircle2,
  ClipboardList,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  FilePlus2,
  FileText,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type { AppBrandingConfig } from '../../context/AppBrandingContext';
import type { AuditAssignment, OfficialSignatory, WBSAssignment } from '../../types/audit';
import type { Employee } from '../../types/hr';
import type { ClarificationCase } from '../../types/clarification';
import {
  DEFAULT_WITNESS_COPIES_TO,
  DEFAULT_WITNESS_LEGAL_BASIS,
  WITNESS_ROLE_OPTIONS,
  WITNESS_STATUS_META,
  type LetterKopOptions,
  type WitnessRequestClassification,
  type WitnessRequestItem,
  type WitnessRequestLetter,
  type WitnessRequestSourceType,
  type WitnessRequestStatus,
  type WitnessRoleCategory,
} from '../../types/witnessIntegrity';
import { formatIndonesianDate } from '../../lib/clarificationExport';
import {
  buildWitnessRequestInnerHtml,
  exportWitnessRequestLetterWord,
  printWitnessRequestLetterPdf,
} from '../../lib/witnessIntegrityExport';

interface WitnessRequestTabProps {
  letters: WitnessRequestLetter[];
  activeYear: number;
  canEdit: boolean;
  userDisplayName: string;
  branding: AppBrandingConfig;
  employees: Employee[];
  signatories: OfficialSignatory[];
  auditAssignments: AuditAssignment[];
  wbsAssignments: WBSAssignment[];
  clarificationCases: ClarificationCase[];
  onCreateDeclarationForWitness: (
    letter: WitnessRequestLetter,
    witness: WitnessRequestItem
  ) => void;
}

const CLASSIFICATION_OPTIONS: WitnessRequestClassification[] = [
  'Biasa',
  'Penting',
  'Rahasia',
  'Sangat Rahasia',
];

const STATUS_OPTIONS: WitnessRequestStatus[] = [
  'Draft',
  'Diajukan ke Direktur',
  'Disetujui Direktur',
  'Selesai',
  'Dibatalkan',
];

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function statusPillClass(tone: 'slate' | 'amber' | 'sky' | 'emerald' | 'rose'): string {
  switch (tone) {
    case 'emerald':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'amber':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'sky':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    case 'rose':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

function makeUid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export const WitnessRequestTab: React.FC<WitnessRequestTabProps> = ({
  letters,
  activeYear,
  canEdit,
  userDisplayName,
  branding,
  employees,
  signatories,
  auditAssignments,
  wbsAssignments,
  clarificationCases,
  onCreateDeclarationForWitness,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<WitnessRequestStatus | 'ALL'>('ALL');
  const [showAllYears, setShowAllYears] = useState(false);

  // Modal & editor states
  const [editingLetter, setEditingLetter] = useState<WitnessRequestLetter | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [employeePickerQuery, setEmployeePickerQuery] = useState('');
  const [showEmployeePicker, setShowEmployeePicker] = useState(false);

  // Preview modal state
  const [previewLetter, setPreviewLetter] = useState<WitnessRequestLetter | null>(null);
  const [kopOptions, setKopOptions] = useState<LetterKopOptions>({
    mode: 'digital',
    manualTopSpaceCm: 3.5,
  });

  // Inline delete confirm state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const defaultDirector = useMemo(
    () =>
      signatories.find((s) => /direktur/i.test(s.position || '')) || null,
    [signatories]
  );

  const defaultKepalaSpi = useMemo(
    () =>
      signatories.find((s) => /kepala\s*spi|satuan\s*pengawas/i.test(s.position || '')) ||
      signatories[0] ||
      null,
    [signatories]
  );

  const visibleLetters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return letters
      .filter((l) => (showAllYears ? true : l.year === activeYear))
      .filter((l) => (statusFilter === 'ALL' ? true : l.status === statusFilter))
      .filter((l) => {
        if (!q) return true;
        const witnessNames = (l.witnesses || []).map((w) => w.name).join(' ');
        return (
          (l.letterNumber || '').toLowerCase().includes(q) ||
          (l.subject || '').toLowerCase().includes(q) ||
          (l.examinationTopic || '').toLowerCase().includes(q) ||
          (l.linkedAssignmentNumber || '').toLowerCase().includes(q) ||
          witnessNames.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.letterDate || '').localeCompare(a.letterDate || ''));
  }, [letters, showAllYears, activeYear, statusFilter, searchQuery]);

  const metrics = useMemo(() => {
    const scoped = showAllYears ? letters : letters.filter((l) => l.year === activeYear);
    return {
      total: scoped.length,
      submitted: scoped.filter((l) => l.status === 'Diajukan ke Direktur').length,
      approved: scoped.filter(
        (l) => l.status === 'Disetujui Direktur' || l.status === 'Selesai'
      ).length,
      totalWitnesses: scoped.reduce((sum, l) => sum + (l.witnesses?.length || 0), 0),
    };
  }, [letters, showAllYears, activeYear]);

  const filteredEmployees = useMemo(() => {
    const q = employeePickerQuery.trim().toLowerCase();
    return employees
      .filter((e) => e.isActive !== false)
      .filter((e) => {
        if (!q) return true;
        return (
          (e.fullName || '').toLowerCase().includes(q) ||
          (e.nip || '').toLowerCase().includes(q) ||
          (e.position || '').toLowerCase().includes(q) ||
          (e.unitName || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 30);
  }, [employees, employeePickerQuery]);

  const generateNextLetterNumber = (): string => {
    const yearDocs = letters.filter((l) => l.year === activeYear);
    const seq = String(yearDocs.length + 1).padStart(3, '0');
    const monthRoman = [
      'I',
      'II',
      'III',
      'IV',
      'V',
      'VI',
      'VII',
      'VIII',
      'IX',
      'X',
      'XI',
      'XII',
    ][new Date().getMonth()];
    return `${seq}/SPI/SAKSI/${monthRoman}/${activeYear}`;
  };

  const handleOpenNew = () => {
    const now = new Date().toISOString();
    const institutionShort =
      branding.institutionName || 'Perumda Air Minum Tirta Saiyo';
    const draft: WitnessRequestLetter = {
      id: makeUid('wr'),
      year: activeYear,
      letterNumber: generateNextLetterNumber(),
      letterDate: todayIso(),
      location: 'Lubuk Sikaping',
      classification: 'Rahasia',
      attachmentText: '1 (satu) berkas',
      subject: 'Permohonan Penunjukan dan Menghadirkan Saksi Pemeriksaan',
      recipientTitle: `Direktur ${institutionShort}`,
      recipientName: defaultDirector?.name || '',
      recipientPlace: 'Tempat',
      sourceType: 'manual',
      linkedAssignmentId: '',
      linkedAssignmentNumber: '',
      linkedClarificationId: '',
      linkedCaseCode: '',
      linkedCaseTitle: '',
      legalBasis: [...DEFAULT_WITNESS_LEGAL_BASIS],
      backgroundNarrative:
        'Dalam rangka pelaksanaan tugas pengawasan intern dan pengumpulan bukti serta fakta pemeriksaan secara objektif, independen, dan akuntabel oleh Satuan Pengawasan Intern (SPI), dipandang perlu untuk meminta keterangan dari pegawai yang mengetahui secara langsung maupun administratif atas permasalahan yang sedang diperiksa.',
      examinationTopic: '',
      scheduleDate: addDaysIso(2),
      scheduleTime: '09.00 WIB s.d. Selesai',
      schedulePlace: 'Ruang Rapat Satuan Pengawasan Intern (SPI)',
      requiredDocuments:
        'Dokumen pendukung, catatan kerja, bukti transaksi, atau berkas lain yang relevan dengan materi pemeriksaan.',
      witnesses: [],
      closingNarrative:
        'Sebagai bentuk penerapan prinsip independensi dan tata kelola pemeriksaan yang baik, setiap saksi yang hadir akan diminta menandatangani Surat Pernyataan Tidak Ada Benturan Kepentingan serta Menjaga Kerahasiaan Pemeriksaan. Demikian permohonan ini kami sampaikan, atas perhatian dan perkenan Bapak/Ibu Direktur kami ucapkan terima kasih.',
      copiesTo: [...DEFAULT_WITNESS_COPIES_TO],
      signatoryPosition: defaultKepalaSpi?.position || 'Kepala Satuan Pengawasan Intern',
      signatoryName: defaultKepalaSpi?.name || '',
      signatoryNip: defaultKepalaSpi?.nip || '',
      includeDirectorDispositionBox: true,
      directorDispositionNote: '',
      directorApprovedDate: '',
      status: 'Draft',
      createdBy: userDisplayName,
      createdAt: now,
      updatedAt: now,
    };
    setFormError(null);
    setShowEmployeePicker(false);
    setEditingLetter(draft);
  };

  const handleLinkSourceRecord = (
    sourceType: WitnessRequestSourceType,
    recordId: string
  ) => {
    if (!editingLetter) return;

    if (sourceType === 'manual' || !recordId) {
      setEditingLetter({
        ...editingLetter,
        sourceType,
        linkedAssignmentId: '',
        linkedAssignmentNumber: '',
        linkedClarificationId: '',
        linkedCaseCode: '',
        linkedCaseTitle: '',
      });
      return;
    }

    if (sourceType === 'audit_assignment') {
      const spt = auditAssignments.find((a) => a.id === recordId);
      if (!spt) return;
      const basisSpt = `Surat Perintah Tugas Nomor ${spt.letterNumber} tanggal ${formatIndonesianDate(
        spt.letterDate || spt.startDate
      )} tentang ${spt.objectName}.`;
      const existingBasis = editingLetter.legalBasis.filter(
        (b) => !b.startsWith('Surat Perintah Tugas Nomor')
      );
      setEditingLetter({
        ...editingLetter,
        sourceType,
        linkedAssignmentId: spt.id,
        linkedAssignmentNumber: spt.letterNumber,
        linkedClarificationId: '',
        linkedCaseCode: '',
        linkedCaseTitle: spt.objectName,
        examinationTopic: spt.objectName || editingLetter.examinationTopic,
        legalBasis: [...existingBasis, basisSpt],
      });
      return;
    }

    if (sourceType === 'wbs_assignment') {
      const wbs = wbsAssignments.find((w) => w.id === recordId);
      if (!wbs) return;
      const basisWbs = `Surat Perintah Tugas Penanganan WBS Nomor ${wbs.letterNumber} tanggal ${formatIndonesianDate(
        wbs.letterDate
      )} tentang ${wbs.assignmentTitle}.`;
      const existingBasis = editingLetter.legalBasis.filter(
        (b) => !b.startsWith('Surat Perintah Tugas')
      );
      setEditingLetter({
        ...editingLetter,
        sourceType,
        classification: wbs.confidentialityLevel || 'Sangat Rahasia',
        linkedAssignmentId: wbs.id,
        linkedAssignmentNumber: wbs.letterNumber,
        linkedClarificationId: '',
        linkedCaseCode: wbs.ticketNumber,
        linkedCaseTitle: wbs.assignmentTitle,
        examinationTopic: wbs.assignmentTitle || editingLetter.examinationTopic,
        legalBasis: [...existingBasis, basisWbs],
      });
      return;
    }

    if (sourceType === 'clarification') {
      const clar = clarificationCases.find((c) => c.id === recordId);
      if (!clar) return;
      const basisClar = clar.assignmentNumber
        ? `Surat Perintah Tugas Nomor ${clar.assignmentNumber}${
            clar.assignmentDate ? ` tanggal ${formatIndonesianDate(clar.assignmentDate)}` : ''
          } terkait Klarifikasi ${clar.caseCode} (${clar.topicTitle}).`
        : `Register Klarifikasi SPI Nomor ${clar.caseCode} mengenai ${clar.topicTitle}.`;
      const existingBasis = editingLetter.legalBasis.filter(
        (b) =>
          !b.startsWith('Surat Perintah Tugas') &&
          !b.startsWith('Register Klarifikasi SPI')
      );
      const bakWitnesses = clar.bak?.witnesses || [];
      const importedWitnesses: WitnessRequestItem[] =
        editingLetter.witnesses.length === 0 && bakWitnesses.length > 0
          ? bakWitnesses.map((w) => ({
              id: makeUid('wit'),
              employeeId: w.employeeId,
              name: w.name,
              nip: w.nip || '',
              position: w.position || '',
              unitName: w.unitName || '',
              witnessRole:
                w.roleInSession === 'Atasan Langsung'
                  ? 'Atasan Langsung / Kepala Unit'
                  : 'Saksi Fakta',
              testimonyFocus: `Memberikan keterangan saksi terkait klarifikasi ${clar.topicTitle}.`,
            }))
          : editingLetter.witnesses;

      setEditingLetter({
        ...editingLetter,
        sourceType,
        linkedAssignmentId: clar.assignmentId || '',
        linkedAssignmentNumber: clar.assignmentNumber || '',
        linkedClarificationId: clar.id,
        linkedCaseCode: clar.caseCode,
        linkedCaseTitle: clar.topicTitle,
        examinationTopic: clar.topicTitle || editingLetter.examinationTopic,
        legalBasis: [...existingBasis, basisClar],
        witnesses: importedWitnesses,
      });
    }
  };

  const handleAddEmployeeAsWitness = (emp: Employee) => {
    if (!editingLetter) return;
    const alreadyExists = editingLetter.witnesses.some(
      (w) =>
        (w.employeeId && w.employeeId === emp.id) ||
        (w.nip && emp.nip && w.nip === emp.nip)
    );
    if (alreadyExists) return;

    const newItem: WitnessRequestItem = {
      id: makeUid('wit'),
      employeeId: emp.id,
      name: emp.fullName,
      nip: emp.nip || '',
      position: emp.position || '',
      unitName: emp.unitName || '',
      witnessRole: 'Saksi Fakta',
      testimonyFocus: '',
    };
    setEditingLetter({
      ...editingLetter,
      witnesses: [...editingLetter.witnesses, newItem],
    });
  };

  const handleAddBlankWitness = () => {
    if (!editingLetter) return;
    setEditingLetter({
      ...editingLetter,
      witnesses: [
        ...editingLetter.witnesses,
        {
          id: makeUid('wit'),
          name: '',
          nip: '',
          position: '',
          unitName: '',
          witnessRole: 'Saksi Fakta',
          testimonyFocus: '',
        },
      ],
    });
  };

  const handleUpdateWitness = (
    id: string,
    patch: Partial<WitnessRequestItem>
  ) => {
    if (!editingLetter) return;
    setEditingLetter({
      ...editingLetter,
      witnesses: editingLetter.witnesses.map((w) =>
        w.id === id ? { ...w, ...patch } : w
      ),
    });
  };

  const handleRemoveWitness = (id: string) => {
    if (!editingLetter) return;
    setEditingLetter({
      ...editingLetter,
      witnesses: editingLetter.witnesses.filter((w) => w.id !== id),
    });
  };

  const stripUndefinedDeep = <T,>(value: T): T => {
    if (Array.isArray(value)) {
      return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
    }
    if (value && typeof value === 'object') {
      const cleaned: Record<string, unknown> = {};
      Object.entries(value as Record<string, unknown>).forEach(([k, v]) => {
        if (v !== undefined) {
          cleaned[k] = stripUndefinedDeep(v);
        }
      });
      return cleaned as T;
    }
    return value;
  };

  const handleSave = async () => {
    if (!editingLetter) return;
    if (!editingLetter.letterNumber.trim()) {
      setFormError('Nomor surat wajib diisi.');
      return;
    }
    if (!editingLetter.examinationTopic.trim()) {
      setFormError('Topik / objek pemeriksaan wajib diisi.');
      return;
    }
    if (editingLetter.witnesses.length === 0) {
      setFormError('Tambahkan minimal 1 (satu) orang saksi yang diminta.');
      return;
    }
    const invalidWitness = editingLetter.witnesses.find((w) => !w.name.trim());
    if (invalidWitness) {
      setFormError('Nama lengkap setiap saksi pada daftar wajib diisi.');
      return;
    }

    setSaving(true);
    setFormError(null);
    const now = new Date().toISOString();
    const payload: WitnessRequestLetter = stripUndefinedDeep({
      ...editingLetter,
      year:
        Number(editingLetter.letterDate?.slice(0, 4)) ||
        editingLetter.year ||
        activeYear,
      legalBasis: editingLetter.legalBasis.filter((b) => b.trim().length > 0),
      copiesTo: editingLetter.copiesTo.filter((c) => c.trim().length > 0),
      updatedAt: now,
    });

    try {
      await setDoc(doc(db, 'witness_requests', payload.id), payload);
      setEditingLetter(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `witness_requests/${payload.id}`);
      setFormError('Gagal menyimpan surat permintaan saksi. Silakan coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusUpdate = async (
    letter: WitnessRequestLetter,
    nextStatus: WitnessRequestStatus
  ) => {
    if (!canEdit) return;
    const now = new Date().toISOString();
    const updated: WitnessRequestLetter = stripUndefinedDeep({
      ...letter,
      status: nextStatus,
      directorApprovedDate:
        nextStatus === 'Disetujui Direktur' && !letter.directorApprovedDate
          ? todayIso()
          : letter.directorApprovedDate || '',
      updatedAt: now,
    });
    try {
      await setDoc(doc(db, 'witness_requests', letter.id), updated);
      if (previewLetter?.id === letter.id) {
        setPreviewLetter(updated);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `witness_requests/${letter.id}`);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteDoc(doc(db, 'witness_requests', id));
      setConfirmDeleteId(null);
      if (previewLetter?.id === id) setPreviewLetter(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `witness_requests/${id}`);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Surat Permintaan</span>
            <FileText className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{metrics.total}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {showAllYears ? 'Seluruh tahun' : `Tahun ${activeYear}`}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Diajukan ke Direktur</span>
            <Send className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-700">{metrics.submitted}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Menunggu disposisi Direktur</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Disetujui / Selesai</span>
            <CheckCircle2 className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-sky-700">{metrics.approved}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Disposisi disetujui & terlaksana</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Saksi Diminta</span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-indigo-700">{metrics.totalWitnesses}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Personel saksi pemeriksaan</div>
        </div>
      </div>

      {/* Filter & Action Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nomor surat, topik, SPT, atau nama saksi..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as WitnessRequestStatus | 'ALL')}
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          >
            <option value="ALL">Semua Status</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {WITNESS_STATUS_META[st].label}
              </option>
            ))}
          </select>
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 px-2.5 py-2 rounded-lg border border-slate-200 bg-slate-50 cursor-pointer">
            <input
              type="checkbox"
              checked={showAllYears}
              onChange={(e) => setShowAllYears(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            Semua Tahun
          </label>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={handleOpenNew}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            Buat Surat Permintaan Saksi
          </button>
        )}
      </div>

      {/* Register Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {visibleLetters.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto mb-3">
              <Users className="w-6 h-6" />
            </div>
            <h3 className="text-base font-semibold text-slate-900">
              Belum ada Surat Permintaan Saksi kepada Direktur
            </h3>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              Buat surat permohonan resmi kepada Direktur untuk menghadirkan pegawai sebagai saksi
              pemeriksaan, terhubung langsung dengan Surat Tugas (SPT) atau register klarifikasi.
            </p>
            {canEdit && (
              <button
                type="button"
                onClick={handleOpenNew}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold"
              >
                <Plus className="w-4 h-4" />
                Buat Surat Pertama
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  <th className="px-4 py-3">Nomor & Tanggal Surat</th>
                  <th className="px-4 py-3">Objek Pemeriksaan & Referensi</th>
                  <th className="px-4 py-3">Daftar Saksi Diminta</th>
                  <th className="px-4 py-3">Jadwal Pemeriksaan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {visibleLetters.map((letter) => {
                  const meta = WITNESS_STATUS_META[letter.status] || WITNESS_STATUS_META.Draft;
                  return (
                    <tr key={letter.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <div className="font-semibold text-slate-900">{letter.letterNumber}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {formatIndonesianDate(letter.letterDate)}
                        </div>
                        <span className="inline-block mt-1 px-2 py-0.5 text-[10px] font-semibold rounded border border-slate-200 bg-slate-100 text-slate-700">
                          {letter.classification}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 align-top max-w-xs">
                        <div className="font-medium text-slate-900 line-clamp-2">
                          {letter.examinationTopic || letter.subject}
                        </div>
                        {letter.linkedAssignmentNumber && (
                          <div className="text-xs text-emerald-700 font-medium mt-1">
                            SPT: {letter.linkedAssignmentNumber}
                          </div>
                        )}
                        {letter.linkedCaseCode && (
                          <div className="text-xs text-slate-500 mt-0.5">
                            Ref: {letter.linkedCaseCode}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-semibold text-slate-800 text-xs mb-1">
                          {letter.witnesses.length} Saksi:
                        </div>
                        <div className="space-y-1">
                          {letter.witnesses.slice(0, 3).map((w) => (
                            <div key={w.id} className="text-xs text-slate-600 flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                              <span className="font-medium text-slate-800">{w.name}</span>
                              <span className="text-slate-400">({w.witnessRole})</span>
                            </div>
                          ))}
                          {letter.witnesses.length > 3 && (
                            <div className="text-[11px] text-slate-400">
                              +{letter.witnesses.length - 3} saksi lainnya
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <div className="font-medium text-slate-800 text-xs">
                          {formatIndonesianDate(letter.scheduleDate)}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">{letter.scheduleTime}</div>
                        <div className="text-[11px] text-slate-400 truncate max-w-[170px] mt-0.5">
                          {letter.schedulePlace}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold border ${statusPillClass(
                            meta.tone
                          )}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                        {confirmDeleteId === letter.id ? (
                          <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                            <span className="text-xs font-medium text-rose-700">Hapus?</span>
                            <button
                              type="button"
                              disabled={deletingId === letter.id}
                              onClick={() => handleDelete(letter.id)}
                              className="px-2 py-0.5 text-xs font-semibold bg-rose-600 text-white rounded hover:bg-rose-700"
                            >
                              Ya
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-0.5 text-xs font-medium bg-white text-slate-600 border border-slate-300 rounded hover:bg-slate-50"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setPreviewLetter(letter)}
                              title="Pratinjau & Cetak / Word"
                              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-50 transition-colors"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            {canEdit && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFormError(null);
                                    setShowEmployeePicker(false);
                                    setEditingLetter({ ...letter });
                                  }}
                                  title="Ubah Surat"
                                  className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(letter.id)}
                                  title="Hapus Surat"
                                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ADD / EDIT MODAL */}
      {editingLetter && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-emerald-900 text-white flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <FilePlus2 className="w-5 h-5 text-emerald-300" />
                  Surat Permintaan Saksi kepada Direktur
                </h2>
                <p className="text-xs text-emerald-200 mt-0.5">
                  Lengkapi identitas surat, referensi penugasan, daftar saksi, jadwal pemeriksaan & penandatangan manual.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingLetter(null)}
                className="p-1.5 rounded-lg text-emerald-200 hover:text-white hover:bg-emerald-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700 font-medium">
                  {formError}
                </div>
              )}

              {/* Section 1: Koneksi Dokumen Penugasan */}
              <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-3">
                <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
                  <ClipboardList className="w-4 h-4 text-emerald-700" />
                  1. Koneksi ke Surat Tugas / Register Klarifikasi (Opsional)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Sumber Pemeriksaan
                    </label>
                    <select
                      value={editingLetter.sourceType}
                      onChange={(e) =>
                        handleLinkSourceRecord(
                          e.target.value as WitnessRequestSourceType,
                          ''
                        )
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="manual">Input Manual (Mandiri)</option>
                      <option value="audit_assignment">Surat Perintah Tugas Audit (SPT)</option>
                      <option value="wbs_assignment">Surat Tugas Penanganan WBS</option>
                      <option value="clarification">Register Pemanggilan & BAK Klarifikasi</option>
                    </select>
                  </div>

                  {editingLetter.sourceType === 'audit_assignment' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Pilih Surat Perintah Tugas Audit
                      </label>
                      <select
                        value={editingLetter.linkedAssignmentId || ''}
                        onChange={(e) =>
                          handleLinkSourceRecord('audit_assignment', e.target.value)
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">-- Pilih SPT Audit --</option>
                        {auditAssignments.map((spt) => (
                          <option key={spt.id} value={spt.id}>
                            {spt.letterNumber} — {spt.objectName}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {editingLetter.sourceType === 'wbs_assignment' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Pilih Surat Tugas WBS
                      </label>
                      <select
                        value={editingLetter.linkedAssignmentId || ''}
                        onChange={(e) =>
                          handleLinkSourceRecord('wbs_assignment', e.target.value)
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">-- Pilih SPT WBS --</option>
                        {wbsAssignments.map((wbs) => (
                          <option key={wbs.id} value={wbs.id}>
                            {wbs.letterNumber} ({wbs.ticketNumber}) — {wbs.assignmentTitle}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {editingLetter.sourceType === 'clarification' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Pilih Kasus Pemanggilan / BAK Klarifikasi
                      </label>
                      <select
                        value={editingLetter.linkedClarificationId || ''}
                        onChange={(e) =>
                          handleLinkSourceRecord('clarification', e.target.value)
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">-- Pilih Kasus Klarifikasi --</option>
                        {clarificationCases.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.caseCode} — {c.subjectName} ({c.topicTitle})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {/* Section 2: Metadata Surat & Tujuan */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-1.5">
                  2. Identitas & Tujuan Surat
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nomor Surat *
                    </label>
                    <input
                      type="text"
                      value={editingLetter.letterNumber}
                      onChange={(e) =>
                        setEditingLetter({ ...editingLetter, letterNumber: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tanggal Surat *
                    </label>
                    <input
                      type="date"
                      value={editingLetter.letterDate}
                      onChange={(e) =>
                        setEditingLetter({ ...editingLetter, letterDate: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Sifat Surat
                    </label>
                    <select
                      value={editingLetter.classification}
                      onChange={(e) =>
                        setEditingLetter({
                          ...editingLetter,
                          classification: e.target.value as WitnessRequestClassification,
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {CLASSIFICATION_OPTIONS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tempat Surat
                    </label>
                    <input
                      type="text"
                      value={editingLetter.location}
                      onChange={(e) =>
                        setEditingLetter({ ...editingLetter, location: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Lampiran
                    </label>
                    <input
                      type="text"
                      value={editingLetter.attachmentText}
                      onChange={(e) =>
                        setEditingLetter({ ...editingLetter, attachmentText: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Status Surat
                    </label>
                    <select
                      value={editingLetter.status}
                      onChange={(e) =>
                        setEditingLetter({
                          ...editingLetter,
                          status: e.target.value as WitnessRequestStatus,
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {WITNESS_STATUS_META[st].label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Perihal / Hal Surat
                    </label>
                    <input
                      type="text"
                      value={editingLetter.subject}
                      onChange={(e) =>
                        setEditingLetter({ ...editingLetter, subject: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Objek / Topik Pemeriksaan *
                    </label>
                    <input
                      type="text"
                      value={editingLetter.examinationTopic}
                      onChange={(e) =>
                        setEditingLetter({ ...editingLetter, examinationTopic: e.target.value })
                      }
                      placeholder="Contoh: Pemeriksaan Khusus Selisih Penagihan Rekening Air Unit X"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Jabatan Tujuan (Kepada Yth.)
                    </label>
                    <input
                      type="text"
                      value={editingLetter.recipientTitle}
                      onChange={(e) =>
                        setEditingLetter({ ...editingLetter, recipientTitle: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Nama Direktur (Opsional)
                      </label>
                      <input
                        type="text"
                        value={editingLetter.recipientName}
                        onChange={(e) =>
                          setEditingLetter({ ...editingLetter, recipientName: e.target.value })
                        }
                        placeholder="Nama Direktur"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Nomor SPT Terkait
                      </label>
                      <input
                        type="text"
                        value={editingLetter.linkedAssignmentNumber || ''}
                        onChange={(e) =>
                          setEditingLetter({
                            ...editingLetter,
                            linkedAssignmentNumber: e.target.value,
                          })
                        }
                        placeholder="Nomor SPT (jika ada)"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Section 3: Latar Belakang & Dasar Hukum */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-1.5">
                  3. Paragraf Pembuka & Dasar Pelaksanaan
                </h3>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Narasi Pembuka Permohonan
                  </label>
                  <textarea
                    rows={3}
                    value={editingLetter.backgroundNarrative}
                    onChange={(e) =>
                      setEditingLetter({
                        ...editingLetter,
                        backgroundNarrative: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Dasar Hukum / Dasar Pelaksanaan
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setEditingLetter({
                            ...editingLetter,
                            legalBasis: [...DEFAULT_WITNESS_LEGAL_BASIS],
                          })
                        }
                        className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset Standar
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingLetter({
                            ...editingLetter,
                            legalBasis: [...editingLetter.legalBasis, ''],
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Tambah Dasar
                      </button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {editingLetter.legalBasis.map((basis, idx) => (
                      <div key={idx} className="flex items-start gap-2">
                        <span className="mt-2 text-xs font-bold text-slate-500 w-5 text-right">
                          {idx + 1}.
                        </span>
                        <input
                          type="text"
                          value={basis}
                          onChange={(e) => {
                            const next = [...editingLetter.legalBasis];
                            next[idx] = e.target.value;
                            setEditingLetter({ ...editingLetter, legalBasis: next });
                          }}
                          className="flex-1 px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = editingLetter.legalBasis.filter((_, i) => i !== idx);
                            setEditingLetter({ ...editingLetter, legalBasis: next });
                          }}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg mt-0.5"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Section 4: Daftar Saksi yang Diminta */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1.5">
                  <h3 className="text-sm font-bold text-slate-900">
                    4. Daftar Saksi yang Diminta ({editingLetter.witnesses.length} Orang)
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowEmployeePicker((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Pilih dari Master Pegawai
                    </button>
                    <button
                      type="button"
                      onClick={handleAddBlankWitness}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Saksi Manual
                    </button>
                  </div>
                </div>

                {showEmployeePicker && (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Search className="w-4 h-4 text-slate-400" />
                      <input
                        type="text"
                        value={employeePickerQuery}
                        onChange={(e) => setEmployeePickerQuery(e.target.value)}
                        placeholder="Cari nama pegawai, NIP, jabatan, atau unit kerja..."
                        className="flex-1 px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowEmployeePicker(false)}
                        className="text-xs font-medium text-slate-500 hover:text-slate-800 px-2"
                      >
                        Tutup
                      </button>
                    </div>
                    <div className="max-h-44 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-2">
                      {filteredEmployees.length === 0 ? (
                        <div className="text-xs text-slate-500 col-span-2 py-3 text-center">
                          Pegawai tidak ditemukan.
                        </div>
                      ) : (
                        filteredEmployees.map((emp) => {
                          const picked = editingLetter.witnesses.some(
                            (w) => w.employeeId === emp.id || (w.nip && emp.nip && w.nip === emp.nip)
                          );
                          return (
                            <button
                              key={emp.id}
                              type="button"
                              disabled={picked}
                              onClick={() => handleAddEmployeeAsWitness(emp)}
                              className={`text-left p-2.5 rounded-lg border text-xs transition-colors ${
                                picked
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 cursor-default'
                                  : 'bg-white border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/40'
                              }`}
                            >
                              <div className="font-semibold text-slate-900 flex items-center justify-between">
                                <span>{emp.fullName}</span>
                                {picked && <span className="text-[10px] font-bold">Sudah Dipilih</span>}
                              </div>
                              <div className="text-slate-500 mt-0.5">
                                {emp.position} • {emp.unitName} {emp.nip ? `• NIP ${emp.nip}` : ''}
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}

                {editingLetter.witnesses.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
                    Belum ada saksi ditambahkan. Klik <strong>Pilih dari Master Pegawai</strong> atau{' '}
                    <strong>Tambah Saksi Manual</strong>.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {editingLetter.witnesses.map((w, idx) => (
                      <div
                        key={w.id}
                        className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-emerald-800">
                            Saksi #{idx + 1}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveWitness(w.id)}
                            className="inline-flex items-center gap-1 text-xs text-rose-600 hover:text-rose-800"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Hapus
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                          <input
                            type="text"
                            placeholder="Nama Lengkap *"
                            value={w.name}
                            onChange={(e) => handleUpdateWitness(w.id, { name: e.target.value })}
                            className="px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                          />
                          <input
                            type="text"
                            placeholder="NIP / No. Pegawai"
                            value={w.nip}
                            onChange={(e) => handleUpdateWitness(w.id, { nip: e.target.value })}
                            className="px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                          />
                          <input
                            type="text"
                            placeholder="Jabatan"
                            value={w.position}
                            onChange={(e) =>
                              handleUpdateWitness(w.id, { position: e.target.value })
                            }
                            className="px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                          />
                          <input
                            type="text"
                            placeholder="Unit Kerja / Bagian"
                            value={w.unitName}
                            onChange={(e) =>
                              handleUpdateWitness(w.id, { unitName: e.target.value })
                            }
                            className="px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                          />
                          <select
                            value={w.witnessRole}
                            onChange={(e) =>
                              handleUpdateWitness(w.id, {
                                witnessRole: e.target.value as WitnessRoleCategory,
                              })
                            }
                            className="px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                          >
                            {WITNESS_ROLE_OPTIONS.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </div>
                        <input
                          type="text"
                          placeholder="Materi / Fokus keterangan yang dibutuhkan dari saksi ini..."
                          value={w.testimonyFocus}
                          onChange={(e) =>
                            handleUpdateWitness(w.id, { testimonyFocus: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Section 5: Jadwal & Tempat */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-1.5">
                  5. Jadwal, Tempat Pemeriksaan & Dokumen yang Dibawa
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tanggal Pemeriksaan Saksi
                    </label>
                    <input
                      type="date"
                      value={editingLetter.scheduleDate}
                      onChange={(e) =>
                        setEditingLetter({ ...editingLetter, scheduleDate: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Waktu
                    </label>
                    <input
                      type="text"
                      value={editingLetter.scheduleTime}
                      onChange={(e) =>
                        setEditingLetter({ ...editingLetter, scheduleTime: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tempat
                    </label>
                    <input
                      type="text"
                      value={editingLetter.schedulePlace}
                      onChange={(e) =>
                        setEditingLetter({ ...editingLetter, schedulePlace: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Dokumen / Berkas yang Diminta untuk Dibawa Saksi
                  </label>
                  <textarea
                    rows={2}
                    value={editingLetter.requiredDocuments}
                    onChange={(e) =>
                      setEditingLetter({ ...editingLetter, requiredDocuments: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Paragraf Penutup
                  </label>
                  <textarea
                    rows={2}
                    value={editingLetter.closingNarrative}
                    onChange={(e) =>
                      setEditingLetter({ ...editingLetter, closingNarrative: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Section 6: Penandatangan Manual, Disposisi Direktur & Tembusan */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-1.5">
                  6. Penandatangan (TTD Manual), Kotak Disposisi Direktur & Tembusan
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ambil dari Pejabat
                    </label>
                    <select
                      value=""
                      onChange={(e) => {
                        const found = signatories.find((s) => s.id === e.target.value);
                        if (!found) return;
                        setEditingLetter({
                          ...editingLetter,
                          signatoryPosition: found.position,
                          signatoryName: found.name,
                          signatoryNip: found.nip || '',
                        });
                      }}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="">-- Pilih Pejabat --</option>
                      {signatories.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.position})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Jabatan Penandatangan
                    </label>
                    <input
                      type="text"
                      value={editingLetter.signatoryPosition}
                      onChange={(e) =>
                        setEditingLetter({
                          ...editingLetter,
                          signatoryPosition: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nama Penandatangan
                    </label>
                    <input
                      type="text"
                      value={editingLetter.signatoryName}
                      onChange={(e) =>
                        setEditingLetter({ ...editingLetter, signatoryName: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      NIP Penandatangan
                    </label>
                    <input
                      type="text"
                      value={editingLetter.signatoryNip}
                      onChange={(e) =>
                        setEditingLetter({ ...editingLetter, signatoryNip: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingLetter.includeDirectorDispositionBox}
                      onChange={(e) =>
                        setEditingLetter({
                          ...editingLetter,
                          includeDirectorDispositionBox: e.target.checked,
                        })
                      }
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    Sertakan Kotak Lembar Disposisi / Persetujuan Direktur pada dokumen cetak
                  </label>
                  {editingLetter.includeDirectorDispositionBox && (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                      <div className="md:col-span-2">
                        <input
                          type="text"
                          placeholder="Catatan disposisi Direktur (opsional — kosongkan jika diisi tulis tangan saat cetak)"
                          value={editingLetter.directorDispositionNote || ''}
                          onChange={(e) =>
                            setEditingLetter({
                              ...editingLetter,
                              directorDispositionNote: e.target.value,
                            })
                          }
                          className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                      <input
                        type="date"
                        value={editingLetter.directorApprovedDate || ''}
                        onChange={(e) =>
                          setEditingLetter({
                            ...editingLetter,
                            directorApprovedDate: e.target.value,
                          })
                        }
                        className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-700">
                      Tembusan Surat
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingLetter({
                          ...editingLetter,
                          copiesTo: [...editingLetter.copiesTo, ''],
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md bg-slate-100 text-slate-700 hover:bg-slate-200"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Tembusan
                    </button>
                  </div>
                  <div className="space-y-2">
                    {editingLetter.copiesTo.map((cp, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-500 w-5 text-right">
                          {idx + 1}.
                        </span>
                        <input
                          type="text"
                          value={cp}
                          onChange={(e) => {
                            const next = [...editingLetter.copiesTo];
                            next[idx] = e.target.value;
                            setEditingLetter({ ...editingLetter, copiesTo: next });
                          }}
                          className="flex-1 px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const next = editingLetter.copiesTo.filter((_, i) => i !== idx);
                            setEditingLetter({ ...editingLetter, copiesTo: next });
                          }}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setEditingLetter(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Menyimpan...' : 'Simpan Surat Permintaan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PREVIEW & PRINT / WORD MODAL */}
      {previewLetter && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden">
            {/* Top Bar */}
            <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">
                  Pratinjau Surat Permintaan Saksi — {previewLetter.letterNumber}
                </div>
                <div className="text-xs text-slate-300 mt-0.5">
                  Tanda tangan manual (basah) • Cetak PDF atau ekspor Word (.doc)
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={kopOptions.mode}
                  onChange={(e) =>
                    setKopOptions({
                      ...kopOptions,
                      mode: e.target.value as LetterKopOptions['mode'],
                    })
                  }
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs text-white"
                >
                  <option value="digital">Kop Surat Digital (Logo)</option>
                  <option value="manual">Kop Manual (Kertas Berkop)</option>
                  <option value="none">Tanpa Kop</option>
                </select>
                {kopOptions.mode === 'manual' && (
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-200 bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-700">
                    <span>Tinggi Kop:</span>
                    <input
                      type="number"
                      step={0.5}
                      min={1}
                      max={7}
                      value={kopOptions.manualTopSpaceCm}
                      onChange={(e) =>
                        setKopOptions({
                          ...kopOptions,
                          manualTopSpaceCm: Number(e.target.value) || 3.5,
                        })
                      }
                      className="w-12 px-1 py-0.5 bg-slate-900 border border-slate-600 rounded text-center text-xs text-white"
                    />
                    <span>cm</span>
                  </label>
                )}
                <button
                  type="button"
                  onClick={() =>
                    printWitnessRequestLetterPdf(previewLetter, branding, kopOptions)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak / PDF
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportWitnessRequestLetterWord(previewLetter, branding, kopOptions)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Word (.doc)
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewLetter(null)}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Action Ribbon: Status & 1-click Generate Witness NDA */}
            <div className="px-5 py-3 bg-emerald-50 border-b border-emerald-200 flex flex-col md:flex-row md:items-center justify-between gap-2.5 shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-emerald-900">
                  Buat Surat Pernyataan Kerahasiaan untuk Saksi:
                </span>
                {previewLetter.witnesses.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      setPreviewLetter(null);
                      onCreateDeclarationForWitness(previewLetter, w);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100 text-xs font-semibold shadow-2xs"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    {w.name}
                  </button>
                ))}
              </div>
              {canEdit && (
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-slate-600">Status:</span>
                  <select
                    value={previewLetter.status}
                    onChange={(e) =>
                      handleQuickStatusUpdate(
                        previewLetter,
                        e.target.value as WitnessRequestStatus
                      )
                    }
                    className="px-2.5 py-1 text-xs font-semibold border border-emerald-300 rounded-md bg-white text-slate-800"
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {WITNESS_STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* A4 Document Sheet */}
            <div className="p-5 sm:p-8 bg-slate-100 overflow-y-auto flex-1">
              <div
                className="bg-white shadow-lg border border-slate-200 mx-auto max-w-[21cm] min-h-[29.7cm] px-10 sm:px-14 py-12 text-slate-900"
                style={{ fontFamily: "'Times New Roman', Times, serif", fontSize: '11pt', lineHeight: 1.5 }}
                dangerouslySetInnerHTML={{
                  __html: buildWitnessRequestInnerHtml(previewLetter, branding, kopOptions),
                }}
              />
            </div>

            {/* Bottom bar */}
            <div className="px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-between shrink-0">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-emerald-600" />
                Format resmi A4 dengan ruang tanda tangan manual.
              </div>
              <button
                type="button"
                onClick={() => setPreviewLetter(null)}
                className="px-4 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Tutup Pratinjau
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
