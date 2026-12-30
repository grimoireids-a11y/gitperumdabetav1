import React, { useEffect, useMemo, useState } from 'react';
import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  Lock,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import type { AppBrandingConfig } from '../../context/AppBrandingContext';
import type { AuditAssignment, OfficialSignatory, WBSAssignment } from '../../types/audit';
import type { Employee } from '../../types/hr';
import type { ClarificationCase } from '../../types/clarification';
import {
  DECLARATION_STATUS_META,
  getDefaultStatementsByScope,
  type IntegrityConfidentialityDeclaration,
  type IntegrityDeclarationScope,
  type IntegrityDeclarationSourceType,
  type IntegrityDeclarationStatus,
  type LetterKopOptions,
  type WitnessRequestLetter,
} from '../../types/witnessIntegrity';
import { formatIndonesianDate } from '../../lib/clarificationExport';
import {
  buildIntegrityDeclarationInnerHtml,
  exportIntegrityDeclarationWord,
  printIntegrityDeclarationPdf,
} from '../../lib/witnessIntegrityExport';

export interface DeclarationPrefillPayload {
  declarationScope: IntegrityDeclarationScope;
  sourceType: IntegrityDeclarationSourceType;
  linkedAssignmentId?: string;
  linkedAssignmentNumber?: string;
  linkedClarificationId?: string;
  linkedWitnessRequestId?: string;
  examinationTitle: string;
  examinationUnitName: string;
  declarantEmployeeId?: string;
  declarantName: string;
  declarantNip: string;
  declarantPosition: string;
  declarantUnit: string;
  roleInExamination: string;
}

interface IntegrityDeclarationTabProps {
  declarations: IntegrityConfidentialityDeclaration[];
  activeYear: number;
  canEdit: boolean;
  userDisplayName: string;
  branding: AppBrandingConfig;
  employees: Employee[];
  signatories: OfficialSignatory[];
  auditAssignments: AuditAssignment[];
  wbsAssignments: WBSAssignment[];
  clarificationCases: ClarificationCase[];
  witnessRequests: WitnessRequestLetter[];
  pendingPrefill: DeclarationPrefillPayload | null;
  onConsumePrefill: () => void;
}

const SCOPE_OPTIONS: IntegrityDeclarationScope[] = [
  'Tim Pemeriksa SPI',
  'Saksi Pemeriksaan',
  'Pihak Terkait / Pendamping',
];

const STATUS_OPTIONS: IntegrityDeclarationStatus[] = [
  'Draft',
  'Menunggu TTD',
  'Ditandatangani',
];

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function makeUid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function statusPillClass(tone: 'slate' | 'amber' | 'emerald'): string {
  switch (tone) {
    case 'emerald':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'amber':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

interface BatchMemberDraft {
  selected: boolean;
  name: string;
  nip: string;
  position: string;
  unit: string;
  roleInExamination: string;
}

export const IntegrityDeclarationTab: React.FC<IntegrityDeclarationTabProps> = ({
  declarations,
  activeYear,
  canEdit,
  userDisplayName,
  branding,
  employees,
  signatories,
  auditAssignments,
  wbsAssignments,
  clarificationCases,
  witnessRequests,
  pendingPrefill,
  onConsumePrefill,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [scopeFilter, setScopeFilter] = useState<IntegrityDeclarationScope | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<IntegrityDeclarationStatus | 'ALL'>('ALL');
  const [showAllYears, setShowAllYears] = useState(false);

  // Editor modal state
  const [editingDecl, setEditingDecl] =
    useState<IntegrityConfidentialityDeclaration | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Batch generate from SPT modal state
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchSourceType, setBatchSourceType] = useState<
    'audit_assignment' | 'wbs_assignment'
  >('audit_assignment');
  const [batchAssignmentId, setBatchAssignmentId] = useState('');
  const [batchDate, setBatchDate] = useState(todayIso());
  const [batchShowStamp, setBatchShowStamp] = useState(true);
  const [batchShowSupervisor, setBatchShowSupervisor] = useState(true);
  const [batchMembers, setBatchMembers] = useState<BatchMemberDraft[]>([]);
  const [batchSaving, setBatchSaving] = useState(false);

  // Preview modal state
  const [previewDecl, setPreviewDecl] =
    useState<IntegrityConfidentialityDeclaration | null>(null);
  const [kopOptions, setKopOptions] = useState<LetterKopOptions>({
    mode: 'digital',
    manualTopSpaceCm: 3.5,
  });

  // Delete inline confirm
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const defaultKepalaSpi = useMemo(
    () =>
      signatories.find((s) => /kepala\s*spi|satuan\s*pengawas/i.test(s.position || '')) ||
      signatories[0] ||
      null,
    [signatories]
  );

  const generateNextDocNumber = (offset = 0): string => {
    const yearDocs = declarations.filter((d) => d.year === activeYear);
    const seq = String(yearDocs.length + 1 + offset).padStart(3, '0');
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
    return `${seq}/SPI/PAKTA-NDA/${monthRoman}/${activeYear}`;
  };

  const buildEmptyDeclaration = (
    scope: IntegrityDeclarationScope = 'Tim Pemeriksa SPI'
  ): IntegrityConfidentialityDeclaration => {
    const now = new Date().toISOString();
    const defaults = getDefaultStatementsByScope(scope);
    return {
      id: makeUid('nda'),
      year: activeYear,
      documentNumber: generateNextDocNumber(),
      declarationDate: todayIso(),
      location: 'Lubuk Sikaping',
      declarationScope: scope,
      sourceType: 'manual',
      linkedAssignmentId: '',
      linkedAssignmentNumber: '',
      linkedAssignmentDate: '',
      linkedClarificationId: '',
      linkedWitnessRequestId: '',
      examinationTitle: '',
      examinationUnitName: '',
      declarantEmployeeId: '',
      declarantName: '',
      declarantNip: '',
      declarantPosition: '',
      declarantUnit: scope === 'Tim Pemeriksa SPI' ? 'Satuan Pengawasan Intern (SPI)' : '',
      roleInExamination:
        scope === 'Tim Pemeriksa SPI'
          ? 'Ketua / Anggota Tim Pemeriksa'
          : scope === 'Saksi Pemeriksaan'
            ? 'Saksi Pemeriksaan'
            : 'Pihak Terkait / Pendamping',
      conflictStatements: defaults.conflictStatements,
      confidentialityStatements: defaults.confidentialityStatements,
      closingStatement: defaults.closingStatement,
      showStampDutyBox: true,
      showSupervisorWitness: true,
      supervisorPosition: defaultKepalaSpi?.position || 'Kepala Satuan Pengawasan Intern',
      supervisorName: defaultKepalaSpi?.name || '',
      supervisorNip: defaultKepalaSpi?.nip || '',
      status: 'Draft',
      createdBy: userDisplayName,
      createdAt: now,
      updatedAt: now,
    };
  };

  // Handle cross-tab prefill from Witness Request Letter
  useEffect(() => {
    if (!pendingPrefill) return;
    const base = buildEmptyDeclaration(pendingPrefill.declarationScope);
    setEditingDecl({
      ...base,
      sourceType: pendingPrefill.sourceType,
      linkedAssignmentId: pendingPrefill.linkedAssignmentId || '',
      linkedAssignmentNumber: pendingPrefill.linkedAssignmentNumber || '',
      linkedClarificationId: pendingPrefill.linkedClarificationId || '',
      linkedWitnessRequestId: pendingPrefill.linkedWitnessRequestId || '',
      examinationTitle: pendingPrefill.examinationTitle,
      examinationUnitName: pendingPrefill.examinationUnitName,
      declarantEmployeeId: pendingPrefill.declarantEmployeeId || '',
      declarantName: pendingPrefill.declarantName,
      declarantNip: pendingPrefill.declarantNip,
      declarantPosition: pendingPrefill.declarantPosition,
      declarantUnit: pendingPrefill.declarantUnit,
      roleInExamination: pendingPrefill.roleInExamination,
    });
    setFormError(null);
    onConsumePrefill();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrefill]);

  const visibleDeclarations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return declarations
      .filter((d) => (showAllYears ? true : d.year === activeYear))
      .filter((d) => (scopeFilter === 'ALL' ? true : d.declarationScope === scopeFilter))
      .filter((d) => (statusFilter === 'ALL' ? true : d.status === statusFilter))
      .filter((d) => {
        if (!q) return true;
        return (
          (d.documentNumber || '').toLowerCase().includes(q) ||
          (d.declarantName || '').toLowerCase().includes(q) ||
          (d.declarantNip || '').toLowerCase().includes(q) ||
          (d.examinationTitle || '').toLowerCase().includes(q) ||
          (d.linkedAssignmentNumber || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.declarationDate || '').localeCompare(a.declarationDate || ''));
  }, [declarations, showAllYears, activeYear, scopeFilter, statusFilter, searchQuery]);

  const metrics = useMemo(() => {
    const scoped = showAllYears
      ? declarations
      : declarations.filter((d) => d.year === activeYear);
    return {
      total: scoped.length,
      auditorCount: scoped.filter((d) => d.declarationScope === 'Tim Pemeriksa SPI').length,
      witnessCount: scoped.filter((d) => d.declarationScope !== 'Tim Pemeriksa SPI').length,
      signedCount: scoped.filter((d) => d.status === 'Ditandatangani').length,
    };
  }, [declarations, showAllYears, activeYear]);

  const handleLinkSource = (
    sourceType: IntegrityDeclarationSourceType,
    recordId: string
  ) => {
    if (!editingDecl) return;
    if (sourceType === 'manual' || !recordId) {
      setEditingDecl({
        ...editingDecl,
        sourceType,
        linkedAssignmentId: '',
        linkedAssignmentNumber: '',
        linkedAssignmentDate: '',
        linkedClarificationId: '',
        linkedWitnessRequestId: '',
      });
      return;
    }

    if (sourceType === 'audit_assignment') {
      const spt = auditAssignments.find((a) => a.id === recordId);
      if (!spt) return;
      setEditingDecl({
        ...editingDecl,
        sourceType,
        linkedAssignmentId: spt.id,
        linkedAssignmentNumber: spt.letterNumber,
        linkedAssignmentDate: spt.letterDate || spt.startDate,
        linkedClarificationId: '',
        linkedWitnessRequestId: '',
        examinationTitle: spt.objectName,
        examinationUnitName: spt.unitName || editingDecl.examinationUnitName,
      });
      return;
    }

    if (sourceType === 'wbs_assignment') {
      const wbs = wbsAssignments.find((w) => w.id === recordId);
      if (!wbs) return;
      setEditingDecl({
        ...editingDecl,
        sourceType,
        linkedAssignmentId: wbs.id,
        linkedAssignmentNumber: wbs.letterNumber,
        linkedAssignmentDate: wbs.letterDate,
        linkedClarificationId: '',
        linkedWitnessRequestId: '',
        examinationTitle: wbs.assignmentTitle,
        examinationUnitName: wbs.unitName || editingDecl.examinationUnitName,
      });
      return;
    }

    if (sourceType === 'clarification') {
      const clar = clarificationCases.find((c) => c.id === recordId);
      if (!clar) return;
      setEditingDecl({
        ...editingDecl,
        sourceType,
        linkedAssignmentId: clar.assignmentId || '',
        linkedAssignmentNumber: clar.assignmentNumber || '',
        linkedAssignmentDate: clar.assignmentDate || '',
        linkedClarificationId: clar.id,
        linkedWitnessRequestId: '',
        examinationTitle: clar.topicTitle,
        examinationUnitName: clar.subjectUnitName || editingDecl.examinationUnitName,
      });
      return;
    }

    if (sourceType === 'witness_request') {
      const wr = witnessRequests.find((w) => w.id === recordId);
      if (!wr) return;
      setEditingDecl({
        ...editingDecl,
        sourceType,
        linkedAssignmentId: wr.linkedAssignmentId || '',
        linkedAssignmentNumber: wr.linkedAssignmentNumber || '',
        linkedClarificationId: wr.linkedClarificationId || '',
        linkedWitnessRequestId: wr.id,
        examinationTitle: wr.examinationTopic || wr.subject,
      });
    }
  };

  const handleScopeChange = (nextScope: IntegrityDeclarationScope) => {
    if (!editingDecl) return;
    const defaults = getDefaultStatementsByScope(nextScope);
    setEditingDecl({
      ...editingDecl,
      declarationScope: nextScope,
      roleInExamination:
        nextScope === 'Tim Pemeriksa SPI'
          ? 'Ketua / Anggota Tim Pemeriksa'
          : nextScope === 'Saksi Pemeriksaan'
            ? 'Saksi Pemeriksaan'
            : 'Pihak Terkait / Pendamping',
      conflictStatements: defaults.conflictStatements,
      confidentialityStatements: defaults.confidentialityStatements,
      closingStatement: defaults.closingStatement,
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
    if (!editingDecl) return;
    if (!editingDecl.declarantName.trim()) {
      setFormError('Nama lengkap yang membuat pernyataan wajib diisi.');
      return;
    }
    if (!editingDecl.examinationTitle.trim()) {
      setFormError('Judul / objek pemeriksaan wajib diisi.');
      return;
    }

    setSaving(true);
    setFormError(null);
    const now = new Date().toISOString();
    const payload: IntegrityConfidentialityDeclaration = stripUndefinedDeep({
      ...editingDecl,
      year:
        Number(editingDecl.declarationDate?.slice(0, 4)) ||
        editingDecl.year ||
        activeYear,
      conflictStatements: editingDecl.conflictStatements.filter(
        (s) => s.trim().length > 0
      ),
      confidentialityStatements: editingDecl.confidentialityStatements.filter(
        (s) => s.trim().length > 0
      ),
      signedAt:
        editingDecl.status === 'Ditandatangani'
          ? editingDecl.signedAt || todayIso()
          : editingDecl.signedAt || '',
      updatedAt: now,
    });

    try {
      await setDoc(doc(db, 'integrity_declarations', payload.id), payload);
      setEditingDecl(null);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `integrity_declarations/${payload.id}`
      );
      setFormError('Gagal menyimpan surat pernyataan. Silakan coba lagi.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatusUpdate = async (
    decl: IntegrityConfidentialityDeclaration,
    nextStatus: IntegrityDeclarationStatus
  ) => {
    if (!canEdit) return;
    const updated: IntegrityConfidentialityDeclaration = stripUndefinedDeep({
      ...decl,
      status: nextStatus,
      signedAt:
        nextStatus === 'Ditandatangani'
          ? decl.signedAt || todayIso()
          : decl.signedAt || '',
      updatedAt: new Date().toISOString(),
    });
    try {
      await setDoc(doc(db, 'integrity_declarations', decl.id), updated);
      if (previewDecl?.id === decl.id) {
        setPreviewDecl(updated);
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `integrity_declarations/${decl.id}`
      );
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteDoc(doc(db, 'integrity_declarations', id));
      setConfirmDeleteId(null);
      if (previewDecl?.id === id) setPreviewDecl(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `integrity_declarations/${id}`);
    } finally {
      setDeletingId(null);
    }
  };

  // Batch helpers
  const lookupPersonMeta = (rawName: string): { nip: string; position: string; unit: string } => {
    const clean = rawName.trim().toLowerCase();
    const emp = employees.find((e) => (e.fullName || '').trim().toLowerCase() === clean);
    if (emp) {
      return {
        nip: emp.nip || '',
        position: emp.position || '',
        unit: emp.unitName || 'Satuan Pengawasan Intern (SPI)',
      };
    }
    const sig = signatories.find((s) => (s.name || '').trim().toLowerCase() === clean);
    if (sig) {
      return {
        nip: sig.nip || '',
        position: sig.position || '',
        unit: sig.department || 'Satuan Pengawasan Intern (SPI)',
      };
    }
    return {
      nip: '',
      position: 'Auditor / Tim Pemeriksa SPI',
      unit: 'Satuan Pengawasan Intern (SPI)',
    };
  };

  const populateBatchMembersFromSpt = (
    srcType: 'audit_assignment' | 'wbs_assignment',
    id: string
  ) => {
    setBatchSourceType(srcType);
    setBatchAssignmentId(id);
    if (!id) {
      setBatchMembers([]);
      return;
    }

    const candidates: Array<{ name: string; role: string }> = [];
    if (srcType === 'audit_assignment') {
      const spt = auditAssignments.find((a) => a.id === id);
      if (!spt) return;
      if (spt.supervisor?.trim()) {
        candidates.push({ name: spt.supervisor.trim(), role: 'Pengendali Mutu / Penanggung Jawab' });
      }
      if (spt.teamLeader?.trim()) {
        candidates.push({ name: spt.teamLeader.trim(), role: 'Ketua Tim Pemeriksa' });
      }
      const members = Array.isArray(spt.teamMembers)
        ? spt.teamMembers
        : typeof spt.teamMembers === 'string'
          ? String(spt.teamMembers)
              .split(/[,;\n]+/)
              .map((s) => s.trim())
              .filter(Boolean)
          : [];
      members.forEach((m) => {
        if (m.trim()) candidates.push({ name: m.trim(), role: 'Anggota Tim Pemeriksa' });
      });
    } else {
      const wbs = wbsAssignments.find((w) => w.id === id);
      if (!wbs) return;
      if (wbs.supervisor?.trim()) {
        candidates.push({ name: wbs.supervisor.trim(), role: 'Pengendali Mutu WBS' });
      }
      if (wbs.teamLeader?.trim()) {
        candidates.push({ name: wbs.teamLeader.trim(), role: 'Ketua Tim Pemeriksa WBS' });
      }
      (wbs.teamMembers || '')
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((m) =>
          candidates.push({ name: m, role: 'Anggota Tim Pemeriksa WBS' })
        );
    }

    // Deduplicate by lowercase name
    const seen = new Set<string>();
    const drafts: BatchMemberDraft[] = [];
    candidates.forEach((c) => {
      const key = c.name.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      const meta = lookupPersonMeta(c.name);
      drafts.push({
        selected: true,
        name: c.name,
        nip: meta.nip,
        position: meta.position,
        unit: meta.unit,
        roleInExamination: c.role,
      });
    });
    setBatchMembers(drafts);
  };

  const handleBatchGenerate = async () => {
    const selected = batchMembers.filter((m) => m.selected && m.name.trim());
    if (!batchAssignmentId || selected.length === 0) return;

    let assignmentNumber = '';
    let assignmentDate = '';
    let examTitle = '';
    let examUnit = '';

    if (batchSourceType === 'audit_assignment') {
      const spt = auditAssignments.find((a) => a.id === batchAssignmentId);
      if (!spt) return;
      assignmentNumber = spt.letterNumber;
      assignmentDate = spt.letterDate || spt.startDate;
      examTitle = spt.objectName;
      examUnit = spt.unitName || '';
    } else {
      const wbs = wbsAssignments.find((w) => w.id === batchAssignmentId);
      if (!wbs) return;
      assignmentNumber = wbs.letterNumber;
      assignmentDate = wbs.letterDate;
      examTitle = wbs.assignmentTitle;
      examUnit = wbs.unitName || '';
    }

    setBatchSaving(true);
    const defaults = getDefaultStatementsByScope('Tim Pemeriksa SPI');
    const now = new Date().toISOString();
    const docYear = Number(batchDate?.slice(0, 4)) || activeYear;

    try {
      for (let i = 0; i < selected.length; i += 1) {
        const m = selected[i];
        const id = makeUid(`nda-${i}`);
        const payload: IntegrityConfidentialityDeclaration = stripUndefinedDeep({
          id,
          year: docYear,
          documentNumber: generateNextDocNumber(i),
          declarationDate: batchDate,
          location: 'Lubuk Sikaping',
          declarationScope: 'Tim Pemeriksa SPI',
          sourceType: batchSourceType,
          linkedAssignmentId: batchAssignmentId,
          linkedAssignmentNumber: assignmentNumber,
          linkedAssignmentDate: assignmentDate,
          examinationTitle: examTitle,
          examinationUnitName: examUnit,
          declarantName: m.name.trim(),
          declarantNip: m.nip.trim(),
          declarantPosition: m.position.trim(),
          declarantUnit: m.unit.trim() || 'Satuan Pengawasan Intern (SPI)',
          roleInExamination: m.roleInExamination,
          conflictStatements: [...defaults.conflictStatements],
          confidentialityStatements: [...defaults.confidentialityStatements],
          closingStatement: defaults.closingStatement,
          showStampDutyBox: batchShowStamp,
          showSupervisorWitness: batchShowSupervisor,
          supervisorPosition:
            defaultKepalaSpi?.position || 'Kepala Satuan Pengawasan Intern',
          supervisorName: defaultKepalaSpi?.name || '',
          supervisorNip: defaultKepalaSpi?.nip || '',
          status: 'Menunggu TTD',
          signedAt: '',
          createdBy: userDisplayName,
          createdAt: now,
          updatedAt: now,
        });
        await setDoc(doc(db, 'integrity_declarations', id), payload);
      }
      setShowBatchModal(false);
      setBatchAssignmentId('');
      setBatchMembers([]);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'integrity_declarations');
    } finally {
      setBatchSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Surat Pernyataan</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">{metrics.total}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {showAllYears ? 'Seluruh tahun' : `Tahun ${activeYear}`}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Tim Pemeriksa SPI</span>
            <UserCheck className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-indigo-700">{metrics.auditorCount}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Independensi & NDA Auditor</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Saksi & Pihak Terkait</span>
            <Lock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-700">{metrics.witnessCount}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Kerahasiaan keterangan saksi</div>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Ditandatangani / Arsip</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700">{metrics.signedCount}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Selesai tanda tangan manual</div>
        </div>
      </div>

      {/* Filter & Actions Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[210px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama penandatangan, NIP, nomor, SPT..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <select
            value={scopeFilter}
            onChange={(e) =>
              setScopeFilter(e.target.value as IntegrityDeclarationScope | 'ALL')
            }
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">Semua Kategori</option>
            {SCOPE_OPTIONS.map((sc) => (
              <option key={sc} value={sc}>
                {sc}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as IntegrityDeclarationStatus | 'ALL')
            }
            className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">Semua Status</option>
            {STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {DECLARATION_STATUS_META[st].label}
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
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setBatchDate(todayIso());
                setBatchAssignmentId('');
                setBatchMembers([]);
                setShowBatchModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-emerald-700 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 text-sm font-semibold transition-colors"
            >
              <Users className="w-4 h-4" />
              Buat Massal dari SPT
            </button>
            <button
              type="button"
              onClick={() => {
                setFormError(null);
                setEditingDecl(buildEmptyDeclaration('Tim Pemeriksa SPI'));
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              Buat Surat Pernyataan
            </button>
          </div>
        )}
      </div>

      {/* Declarations Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {visibleDeclarations.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto mb-3">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <h3 className="text-base font-semibold text-slate-900">
              Belum ada Surat Pernyataan Benturan Kepentingan & Kerahasiaan
            </h3>
            <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
              Buat pakta independensi bebas benturan kepentingan dan komitmen menjaga kerahasiaan
              pemeriksaan bagi Tim Pemeriksa SPI maupun Saksi Pemeriksaan.
            </p>
            {canEdit && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setEditingDecl(buildEmptyDeclaration('Tim Pemeriksa SPI'));
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold"
                >
                  <Plus className="w-4 h-4" />
                  Buat Surat Pernyataan
                </button>
                <button
                  type="button"
                  onClick={() => setShowBatchModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-emerald-700 text-emerald-800 bg-emerald-50 hover:bg-emerald-100 text-sm font-semibold"
                >
                  <Users className="w-4 h-4" />
                  Buat Massal dari Surat Tugas
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                  <th className="px-4 py-3">Yang Menyatakan</th>
                  <th className="px-4 py-3">Kategori & Peran</th>
                  <th className="px-4 py-3">Objek Pemeriksaan & SPT</th>
                  <th className="px-4 py-3">Nomor & Tanggal</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {visibleDeclarations.map((decl) => {
                  const meta =
                    DECLARATION_STATUS_META[decl.status] || DECLARATION_STATUS_META.Draft;
                  return (
                    <tr key={decl.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-semibold text-slate-900">{decl.declarantName}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {decl.declarantPosition || '-'}
                          {decl.declarantNip ? ` • NIP ${decl.declarantNip}` : ''}
                        </div>
                        {decl.declarantUnit && (
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            {decl.declarantUnit}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded border ${
                            decl.declarationScope === 'Tim Pemeriksa SPI'
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                              : decl.declarationScope === 'Saksi Pemeriksaan'
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}
                        >
                          {decl.declarationScope}
                        </span>
                        <div className="text-xs text-slate-600 mt-1">{decl.roleInExamination}</div>
                      </td>
                      <td className="px-4 py-3.5 align-top max-w-xs">
                        <div className="font-medium text-slate-900 line-clamp-2">
                          {decl.examinationTitle || '-'}
                        </div>
                        {decl.linkedAssignmentNumber && (
                          <div className="text-xs text-emerald-700 font-medium mt-1">
                            SPT: {decl.linkedAssignmentNumber}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        <div className="font-medium text-slate-800 text-xs">
                          {decl.documentNumber || '(Tanpa Nomor)'}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {formatIndonesianDate(decl.declarationDate)}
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
                        {confirmDeleteId === decl.id ? (
                          <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                            <span className="text-xs font-medium text-rose-700">Hapus?</span>
                            <button
                              type="button"
                              disabled={deletingId === decl.id}
                              onClick={() => handleDelete(decl.id)}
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
                              onClick={() => setPreviewDecl(decl)}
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
                                    setEditingDecl({ ...decl });
                                  }}
                                  title="Ubah Surat Pernyataan"
                                  className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(decl.id)}
                                  title="Hapus Surat Pernyataan"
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

      {/* SINGLE ADD / EDIT MODAL */}
      {editingDecl && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-emerald-900 text-white flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-lg font-bold flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-300" />
                  Surat Pernyataan Tidak Ada Benturan Kepentingan & Kerahasiaan Pemeriksaan
                </h2>
                <p className="text-xs text-emerald-200 mt-0.5">
                  Pakta independensi & non-disclosure agreement (NDA) resmi dengan ruang materai & tanda tangan manual.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingDecl(null)}
                className="p-1.5 rounded-lg text-emerald-200 hover:text-white hover:bg-emerald-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 flex-1">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-700 font-medium">
                  {formError}
                </div>
              )}

              {/* Section 1: Kategori & Koneksi Penugasan */}
              <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-3">
                <div className="text-sm font-bold text-emerald-900">
                  1. Kategori Penandatangan & Referensi Pemeriksaan
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kategori Pernyataan
                    </label>
                    <select
                      value={editingDecl.declarationScope}
                      onChange={(e) =>
                        handleScopeChange(e.target.value as IntegrityDeclarationScope)
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {SCOPE_OPTIONS.map((sc) => (
                        <option key={sc} value={sc}>
                          {sc}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Sumber Dokumen Terkait
                    </label>
                    <select
                      value={editingDecl.sourceType}
                      onChange={(e) =>
                        handleLinkSource(
                          e.target.value as IntegrityDeclarationSourceType,
                          ''
                        )
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="manual">Input Manual</option>
                      <option value="audit_assignment">Surat Perintah Tugas Audit (SPT)</option>
                      <option value="wbs_assignment">Surat Tugas WBS</option>
                      <option value="clarification">Register Pemanggilan & BAK</option>
                      <option value="witness_request">Surat Permintaan Saksi</option>
                    </select>
                  </div>

                  {editingDecl.sourceType === 'audit_assignment' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Pilih SPT Audit
                      </label>
                      <select
                        value={editingDecl.linkedAssignmentId || ''}
                        onChange={(e) =>
                          handleLinkSource('audit_assignment', e.target.value)
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">-- Pilih SPT Audit --</option>
                        {auditAssignments.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.letterNumber} — {a.objectName}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {editingDecl.sourceType === 'wbs_assignment' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Pilih SPT WBS
                      </label>
                      <select
                        value={editingDecl.linkedAssignmentId || ''}
                        onChange={(e) =>
                          handleLinkSource('wbs_assignment', e.target.value)
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">-- Pilih SPT WBS --</option>
                        {wbsAssignments.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.letterNumber} ({w.ticketNumber}) — {w.assignmentTitle}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {editingDecl.sourceType === 'clarification' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Pilih Kasus Klarifikasi
                      </label>
                      <select
                        value={editingDecl.linkedClarificationId || ''}
                        onChange={(e) => handleLinkSource('clarification', e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">-- Pilih Kasus Klarifikasi --</option>
                        {clarificationCases.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.caseCode} — {c.subjectName}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {editingDecl.sourceType === 'witness_request' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Pilih Surat Permintaan Saksi
                      </label>
                      <select
                        value={editingDecl.linkedWitnessRequestId || ''}
                        onChange={(e) =>
                          handleLinkSource('witness_request', e.target.value)
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="">-- Pilih Surat Saksi --</option>
                        {witnessRequests.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.letterNumber} — {w.examinationTopic}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nomor Surat Pernyataan (Opsional)
                    </label>
                    <input
                      type="text"
                      value={editingDecl.documentNumber}
                      onChange={(e) =>
                        setEditingDecl({ ...editingDecl, documentNumber: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tanggal Pernyataan
                    </label>
                    <input
                      type="date"
                      value={editingDecl.declarationDate}
                      onChange={(e) =>
                        setEditingDecl({ ...editingDecl, declarationDate: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Status Dokumen
                    </label>
                    <select
                      value={editingDecl.status}
                      onChange={(e) =>
                        setEditingDecl({
                          ...editingDecl,
                          status: e.target.value as IntegrityDeclarationStatus,
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {DECLARATION_STATUS_META[st].label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Objek / Judul Pemeriksaan *
                    </label>
                    <input
                      type="text"
                      value={editingDecl.examinationTitle}
                      onChange={(e) =>
                        setEditingDecl({ ...editingDecl, examinationTitle: e.target.value })
                      }
                      placeholder="Contoh: Audit Kepatuhan Pengelolaan Kas & Piutang Unit Pelayanan X"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Unit Objek Pemeriksaan
                    </label>
                    <input
                      type="text"
                      value={editingDecl.examinationUnitName}
                      onChange={(e) =>
                        setEditingDecl({
                          ...editingDecl,
                          examinationUnitName: e.target.value,
                        })
                      }
                      placeholder="Nama Unit / Bagian"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Identitas Penandatangan */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-1.5">
                  <h3 className="text-sm font-bold text-slate-900">
                    2. Identitas Yang Membuat Pernyataan
                  </h3>
                  <select
                    value=""
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      const emp = employees.find((x) => x.id === val);
                      if (emp) {
                        setEditingDecl({
                          ...editingDecl,
                          declarantEmployeeId: emp.id,
                          declarantName: emp.fullName,
                          declarantNip: emp.nip || '',
                          declarantPosition: emp.position || '',
                          declarantUnit: emp.unitName || '',
                        });
                      }
                    }}
                    className="px-2.5 py-1.5 text-xs border border-emerald-300 rounded-lg bg-emerald-50 text-emerald-900 font-medium"
                  >
                    <option value="">+ Isi Otomatis dari Master Pegawai...</option>
                    {employees
                      .filter((e) => e.isActive !== false)
                      .map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.fullName} — {emp.position} ({emp.unitName})
                        </option>
                      ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nama Lengkap *
                    </label>
                    <input
                      type="text"
                      value={editingDecl.declarantName}
                      onChange={(e) =>
                        setEditingDecl({ ...editingDecl, declarantName: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      NIP / Nomor Pegawai
                    </label>
                    <input
                      type="text"
                      value={editingDecl.declarantNip}
                      onChange={(e) =>
                        setEditingDecl({ ...editingDecl, declarantNip: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Jabatan
                    </label>
                    <input
                      type="text"
                      value={editingDecl.declarantPosition}
                      onChange={(e) =>
                        setEditingDecl({
                          ...editingDecl,
                          declarantPosition: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Unit Kerja / Bagian
                    </label>
                    <input
                      type="text"
                      value={editingDecl.declarantUnit}
                      onChange={(e) =>
                        setEditingDecl({ ...editingDecl, declarantUnit: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Peran dalam Pemeriksaan
                    </label>
                    <input
                      type="text"
                      value={editingDecl.roleInExamination}
                      onChange={(e) =>
                        setEditingDecl({
                          ...editingDecl,
                          roleInExamination: e.target.value,
                        })
                      }
                      placeholder="Mis. Ketua Tim Pemeriksa / Anggota Tim / Saksi Fakta"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nomor SPT Terkait (Opsional)
                    </label>
                    <input
                      type="text"
                      value={editingDecl.linkedAssignmentNumber || ''}
                      onChange={(e) =>
                        setEditingDecl({
                          ...editingDecl,
                          linkedAssignmentNumber: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: Bagian A — Bebas Benturan Kepentingan */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                  <h3 className="text-sm font-bold text-slate-900">
                    3. Bagian A — Pernyataan Bebas Benturan Kepentingan
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const d = getDefaultStatementsByScope(editingDecl.declarationScope);
                        setEditingDecl({
                          ...editingDecl,
                          conflictStatements: d.conflictStatements,
                        });
                      }}
                      className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset Standar
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingDecl({
                          ...editingDecl,
                          conflictStatements: [...editingDecl.conflictStatements, ''],
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Butir
                    </button>
                  </div>
                </div>
                <div className="space-y-2">
                  {editingDecl.conflictStatements.map((stmt, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="mt-2 text-xs font-bold text-slate-500 w-5 text-right">
                        {idx + 1}.
                      </span>
                      <textarea
                        rows={2}
                        value={stmt}
                        onChange={(e) => {
                          const next = [...editingDecl.conflictStatements];
                          next[idx] = e.target.value;
                          setEditingDecl({ ...editingDecl, conflictStatements: next });
                        }}
                        className="flex-1 px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = editingDecl.conflictStatements.filter(
                            (_, i) => i !== idx
                          );
                          setEditingDecl({ ...editingDecl, conflictStatements: next });
                        }}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg mt-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Section 4: Bagian B — Menjaga Kerahasiaan Pemeriksaan */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                  <h3 className="text-sm font-bold text-slate-900">
                    4. Bagian B — Pernyataan Menjaga Kerahasiaan Pemeriksaan (NDA)
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const d = getDefaultStatementsByScope(editingDecl.declarationScope);
                        setEditingDecl({
                          ...editingDecl,
                          confidentialityStatements: d.confidentialityStatements,
                        });
                      }}
                      className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Reset Standar
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingDecl({
                          ...editingDecl,
                          confidentialityStatements: [
                            ...editingDecl.confidentialityStatements,
                            '',
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Butir
                    </button>
                  </div>
                </div>
                <div className="space-y-2">
                  {editingDecl.confidentialityStatements.map((stmt, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="mt-2 text-xs font-bold text-slate-500 w-5 text-right">
                        {idx + 1}.
                      </span>
                      <textarea
                        rows={2}
                        value={stmt}
                        onChange={(e) => {
                          const next = [...editingDecl.confidentialityStatements];
                          next[idx] = e.target.value;
                          setEditingDecl({
                            ...editingDecl,
                            confidentialityStatements: next,
                          });
                        }}
                        className="flex-1 px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const next = editingDecl.confidentialityStatements.filter(
                            (_, i) => i !== idx
                          );
                          setEditingDecl({
                            ...editingDecl,
                            confidentialityStatements: next,
                          });
                        }}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg mt-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Section 5: Penutup, Materai & Pengesahan Manual */}
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-900 border-b border-slate-200 pb-1.5">
                  5. Penutup, Kotak Materai & Tanda Tangan Manual
                </h3>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Paragraf Penutup Pernyataan
                  </label>
                  <textarea
                    rows={2}
                    value={editingDecl.closingStatement}
                    onChange={(e) =>
                      setEditingDecl({ ...editingDecl, closingStatement: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingDecl.showStampDutyBox}
                      onChange={(e) =>
                        setEditingDecl({
                          ...editingDecl,
                          showStampDutyBox: e.target.checked,
                        })
                      }
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    Tampilkan Kotak Materai Rp 10.000
                  </label>
                  <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingDecl.showSupervisorWitness}
                      onChange={(e) =>
                        setEditingDecl({
                          ...editingDecl,
                          showSupervisorWitness: e.target.checked,
                        })
                      }
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    Sertakan Kolom Mengetahui (Kepala SPI)
                  </label>
                </div>

                {editingDecl.showSupervisorWitness && (
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Pilih Pejabat Mengetahui
                      </label>
                      <select
                        value=""
                        onChange={(e) => {
                          const s = signatories.find((x) => x.id === e.target.value);
                          if (!s) return;
                          setEditingDecl({
                            ...editingDecl,
                            supervisorPosition: s.position,
                            supervisorName: s.name,
                            supervisorNip: s.nip || '',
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
                        Jabatan Mengetahui
                      </label>
                      <input
                        type="text"
                        value={editingDecl.supervisorPosition || ''}
                        onChange={(e) =>
                          setEditingDecl({
                            ...editingDecl,
                            supervisorPosition: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Nama Mengetahui
                      </label>
                      <input
                        type="text"
                        value={editingDecl.supervisorName || ''}
                        onChange={(e) =>
                          setEditingDecl({
                            ...editingDecl,
                            supervisorName: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        NIP Mengetahui
                      </label>
                      <input
                        type="text"
                        value={editingDecl.supervisorNip || ''}
                        onChange={(e) =>
                          setEditingDecl({
                            ...editingDecl,
                            supervisorNip: e.target.value,
                          })
                        }
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setEditingDecl(null)}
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
                {saving ? 'Menyimpan...' : 'Simpan Surat Pernyataan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BATCH GENERATE FROM SPT MODAL */}
      {showBatchModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-emerald-900 text-white flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Users className="w-5 h-5 text-emerald-300" />
                  Buat Massal Surat Pernyataan dari Surat Tugas (SPT)
                </h2>
                <p className="text-xs text-emerald-200 mt-0.5">
                  Pilih SPT Audit atau SPT WBS untuk menerbitkan pakta independensi & kerahasiaan bagi seluruh tim pemeriksa sekaligus.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowBatchModal(false)}
                className="p-1.5 rounded-lg text-emerald-200 hover:text-white hover:bg-emerald-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Jenis Surat Tugas
                  </label>
                  <select
                    value={batchSourceType}
                    onChange={(e) =>
                      populateBatchMembersFromSpt(
                        e.target.value as 'audit_assignment' | 'wbs_assignment',
                        ''
                      )
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="audit_assignment">Surat Perintah Tugas Audit (SPT)</option>
                    <option value="wbs_assignment">Surat Tugas Penanganan WBS</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tanggal Pernyataan
                  </label>
                  <input
                    type="date"
                    value={batchDate}
                    onChange={(e) => setBatchDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pilih Surat Perintah Tugas
                </label>
                <select
                  value={batchAssignmentId}
                  onChange={(e) =>
                    populateBatchMembersFromSpt(batchSourceType, e.target.value)
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Pilih Surat Tugas --</option>
                  {batchSourceType === 'audit_assignment'
                    ? auditAssignments.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.letterNumber} — {a.objectName}
                        </option>
                      ))
                    : wbsAssignments.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.letterNumber} ({w.ticketNumber}) — {w.assignmentTitle}
                        </option>
                      ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-4 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs font-semibold text-slate-700">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={batchShowStamp}
                    onChange={(e) => setBatchShowStamp(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  Kotak Materai Rp 10.000
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={batchShowSupervisor}
                    onChange={(e) => setBatchShowSupervisor(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  Kolom Mengetahui Kepala SPI
                </label>
              </div>

              {batchMembers.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-slate-700">
                    Daftar Personel Tim Pemeriksa ({batchMembers.filter((m) => m.selected).length} dipilih):
                  </div>
                  {batchMembers.map((m, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={m.selected}
                            onChange={(e) => {
                              const next = [...batchMembers];
                              next[idx] = { ...m, selected: e.target.checked };
                              setBatchMembers(next);
                            }}
                            className="rounded border-slate-300 text-emerald-600"
                          />
                          {m.name}
                        </label>
                        <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                          {m.roleInExamination}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          placeholder="NIP"
                          value={m.nip}
                          onChange={(e) => {
                            const next = [...batchMembers];
                            next[idx] = { ...m, nip: e.target.value };
                            setBatchMembers(next);
                          }}
                          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                        <input
                          type="text"
                          placeholder="Jabatan"
                          value={m.position}
                          onChange={(e) => {
                            const next = [...batchMembers];
                            next[idx] = { ...m, position: e.target.value };
                            setBatchMembers(next);
                          }}
                          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                        <input
                          type="text"
                          placeholder="Unit Kerja"
                          value={m.unit}
                          onChange={(e) => {
                            const next = [...batchMembers];
                            next[idx] = { ...m, unit: e.target.value };
                            setBatchMembers(next);
                          }}
                          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-6 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
                  Pilih Surat Tugas di atas untuk memuat daftar Pengendali Mutu, Ketua Tim, dan Anggota Tim secara otomatis.
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowBatchModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={
                  batchSaving ||
                  !batchAssignmentId ||
                  batchMembers.filter((m) => m.selected).length === 0
                }
                onClick={handleBatchGenerate}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" />
                {batchSaving
                  ? 'Menerbitkan...'
                  : `Terbitkan ${batchMembers.filter((m) => m.selected).length} Surat Pernyataan`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PREVIEW & PRINT / WORD MODAL */}
      {previewDecl && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-5xl max-h-[94vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="text-sm font-bold truncate">
                  Pratinjau Surat Pernyataan — {previewDecl.declarantName}
                </div>
                <div className="text-xs text-slate-300 mt-0.5">
                  {previewDecl.declarationScope} • Tanda tangan manual & kotak materai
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
                  <option value="none">Tanpa Kop (Kertas Polos)</option>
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
                    printIntegrityDeclarationPdf(previewDecl, branding, kopOptions)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak / PDF
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportIntegrityDeclarationWord(previewDecl, branding, kopOptions)
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Word (.doc)
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDecl(null)}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {canEdit && (
              <div className="px-5 py-2.5 bg-emerald-50 border-b border-emerald-200 flex items-center justify-between gap-2 shrink-0">
                <div className="text-xs font-medium text-emerald-900">
                  Perbarui status penandatanganan manual dokumen ini:
                </div>
                <select
                  value={previewDecl.status}
                  onChange={(e) =>
                    handleQuickStatusUpdate(
                      previewDecl,
                      e.target.value as IntegrityDeclarationStatus
                    )
                  }
                  className="px-2.5 py-1 text-xs font-semibold border border-emerald-300 rounded-md bg-white text-slate-800"
                >
                  {STATUS_OPTIONS.map((st) => (
                    <option key={st} value={st}>
                      {DECLARATION_STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="p-5 sm:p-8 bg-slate-100 overflow-y-auto flex-1">
              <div
                className="bg-white shadow-lg border border-slate-200 mx-auto max-w-[21cm] min-h-[29.7cm] px-10 sm:px-14 py-12 text-slate-900"
                style={{
                  fontFamily: "'Times New Roman', Times, serif",
                  fontSize: '11pt',
                  lineHeight: 1.5,
                }}
                dangerouslySetInnerHTML={{
                  __html: buildIntegrityDeclarationInnerHtml(
                    previewDecl,
                    branding,
                    kopOptions
                  ),
                }}
              />
            </div>

            <div className="px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-between shrink-0">
              <div className="text-xs text-slate-500 flex items-center gap-1.5">
                <FileCheck2 className="w-4 h-4 text-emerald-600" />
                Format resmi A4 dengan ruang materai Rp 10.000 & tanda tangan manual.
              </div>
              <button
                type="button"
                onClick={() => setPreviewDecl(null)}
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
