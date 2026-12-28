import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Download,
  ExternalLink,
  Eye,
  FileBadge,
  FileCheck2,
  FileSignature,
  FileSpreadsheet,
  FileText,
  Mail,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useFiscalYear } from '../../context/FiscalYearContext';
import { useRolePermissions } from '../../context/RolePermissionsContext';
import { useAppBranding } from '../../context/AppBrandingContext';
import type {
  AuditAssignment,
  Finding,
  Investigation,
  OfficialSignatory,
  Unit,
  WBSAssignment,
  WBSReport,
} from '../../types/audit';
import type { Employee } from '../../types/hr';
import {
  CLARIFICATION_SOURCE_LABELS,
  CLARIFICATION_STATUS_META,
  DEFAULT_LEGAL_BASES,
  STANDARD_CLARIFICATION_QA_TEMPLATES,
  type BakConclusionStatus,
  type ClarificationCase,
  type ClarificationEvidenceItem,
  type ClarificationExaminer,
  type ClarificationQaItem,
  type ClarificationSourceType,
  type ClarificationStatus,
  type ClarificationSummonRecord,
  type ClarificationWitness,
  type EvidenceConfirmationStatus,
  type SubjectSignatureStatus,
  type SummonAttendanceStatus,
  type SummonDeliveryMethod,
} from '../../types/clarification';
import {
  exportBakDocumentWord,
  exportBakInvestigationReportWord,
  exportClarificationRegisterExcel,
  exportSummonLetterWord,
  formatIndonesianDate,
  formatIndonesianDayName,
  formatLegalSpelledDate,
  getStageRoman,
  printBakDocumentPdf,
  printBakInvestigationReportPdf,
  printSummonLetterPdf,
} from '../../lib/clarificationExport';

type WorkspaceStep = 'identitas' | 'pemanggilan' | 'pelaksanaan' | 'bak';

const ATTENDANCE_OPTIONS: SummonAttendanceStatus[] = [
  'Menunggu Jadwal',
  'Diterima Karyawan',
  'Hadir',
  'Tidak Hadir (Izin/Sakit)',
  'Tidak Hadir (Tanpa Keterangan)',
  'Menolak Hadir',
];

const DELIVERY_OPTIONS: SummonDeliveryMethod[] = [
  'Diserahkan Langsung',
  'Melalui Atasan Unit',
  'Surat Resmi Tertutup',
  'Pesan / Email Dinas',
];

const EVIDENCE_RESPONSE_OPTIONS: EvidenceConfirmationStatus[] = [
  'Diakui',
  'Diakui Sebagian',
  'Dibantah',
  'Tidak Mengetahui',
];

const CONCLUSION_OPTIONS: BakConclusionStatus[] = [
  'Terbukti / Diakui',
  'Terbukti Sebagian',
  'Tidak Terbukti',
  'Perlu Audit / Pendalaman Lanjutan',
];

const SUBJECT_SIGNATURE_OPTIONS: SubjectSignatureStatus[] = [
  'Bersedia Menandatangani',
  'Menolak Menandatangani',
  'Tidak Hadir (Tanpa Keterangan)',
];

const WITNESS_ROLE_OPTIONS: ClarificationWitness['roleInSession'][] = [
  'Saksi 1',
  'Saksi 2',
  'Saksi Tambahan',
  'Pendamping',
  'Atasan Langsung',
];

const EXAMINER_ROLE_OPTIONS: ClarificationExaminer['roleInTeam'][] = [
  'Pengendali Mutu',
  'Ketua Tim Pemeriksa',
  'Anggota Pemeriksa',
  'Notulis / Sekretaris',
];

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysIso(isoDate: string, days: number): string {
  const parts = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  const base = parts
    ? new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]))
    : new Date();
  base.setDate(base.getDate() + days);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function pad3(n: number): string {
  return String(Math.max(1, n)).padStart(3, '0');
}

function statusBadgeClass(tone: 'slate' | 'amber' | 'sky' | 'emerald' | 'rose'): string {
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

interface ClarificationModuleProps {
  onNavigateToInvestigations?: () => void;
}

export const ClarificationModule: React.FC<ClarificationModuleProps> = ({
  onNavigateToInvestigations,
}) => {
  const { userProfile } = useAuth();
  const { activeYear } = useFiscalYear();
  const { canEditFeature } = useRolePermissions();
  const { branding } = useAppBranding();

  const isEmployeePortal = userProfile?.role === 'KARYAWAN';
  const canEdit = !isEmployeePortal && canEditFeature('employee_clarifications');

  // Primary register data
  const [cases, setCases] = useState<ClarificationCase[]>([]);
  const [loading, setLoading] = useState(true);

  // Reference lookup data
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [signatories, setSignatories] = useState<OfficialSignatory[]>([]);
  const [wbsReports, setWbsReports] = useState<WBSReport[]>([]);
  const [assignments, setAssignments] = useState<AuditAssignment[]>([]);
  const [wbsAssignments, setWbsAssignments] = useState<WBSAssignment[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [investigations, setInvestigations] = useState<Investigation[]>([]);

  // Register filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ClarificationStatus | 'ALL'>('ALL');
  const [showAllYears, setShowAllYears] = useState(false);

  // Workspace state
  const [activeCase, setActiveCase] = useState<ClarificationCase | null>(null);
  const [workspaceStep, setWorkspaceStep] = useState<WorkspaceStep>('identitas');
  const [activeSummonStage, setActiveSummonStage] = useState<1 | 2 | 3>(1);
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [witnessSearch, setWitnessSearch] = useState('');
  const [showSummonPreview, setShowSummonPreview] = useState(false);
  const [showBakPreview, setShowBakPreview] = useState(true);
  const [saving, setSaving] = useState(false);

  // Convert BAK to Investigation Report (LHI/LHAI) modal state
  const [showPromoteModal, setShowPromoteModal] = useState(false);
  const [promoting, setPromoting] = useState(false);
  const [promoteForm, setPromoteForm] = useState<{
    caseNumber: string;
    title: string;
    estimatedLoss: number;
    riskLevel: Investigation['riskLevel'];
    status: Investigation['status'];
    suspectedModus: string;
    chronology: string;
    initialAnalysis: string;
    decision: string;
    leadInvestigator: string;
  }>({
    caseNumber: '',
    title: '',
    estimatedLoss: 0,
    riskLevel: 'Tinggi',
    status: 'Audit Investigatif',
    suspectedModus: '',
    chronology: '',
    initialAnalysis: '',
    decision: '',
    leadInvestigator: '',
  });

  // Inline toast & confirmation modal (zero browser alert/confirm)
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ClarificationCase | null>(null);

  const showNotice = (type: 'success' | 'error' | 'info', message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  // Real-time bounded listener on employee_clarifications
  useEffect(() => {
    setLoading(true);
    const qCases = query(collection(db, 'employee_clarifications'), limit(250));
    const unsub = onSnapshot(
      qCases,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...(d.data() as ClarificationCase), id: d.id }))
          .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
        setCases(list);
        setLoading(false);
      },
      (err) => {
        console.error('Error loading employee_clarifications:', err);
        setLoading(false);
        showNotice('error', 'Gagal memuat register pemanggilan klarifikasi.');
      }
    );
    return () => unsub();
  }, []);

  // One-time bounded lookup fetches for employees, units, signatories, and cross-module cases
  useEffect(() => {
    let active = true;
    const loadReferences = async () => {
      try {
        const sigSnap = await getDocs(query(collection(db, 'signatories'), limit(50)));
        if (!active) return;
        setSignatories(sigSnap.docs.map((d) => ({ ...(d.data() as OfficialSignatory), id: d.id })));

        if (isEmployeePortal) return;

        const [empSnap, unitSnap, wbsSnap, assignSnap, wbsAssignSnap, findSnap, invSnap] = await Promise.all([
          getDocs(query(collection(db, 'hr_employees'), limit(300))),
          getDocs(query(collection(db, 'units'), limit(100))),
          getDocs(query(collection(db, 'wbs_reports'), limit(150))),
          getDocs(query(collection(db, 'audit_assignments'), limit(150))),
          getDocs(query(collection(db, 'wbs_assignments'), limit(150))),
          getDocs(query(collection(db, 'findings'), limit(150))),
          getDocs(query(collection(db, 'investigations'), limit(150))),
        ]);
        if (!active) return;

        setEmployees(
          empSnap.docs
            .map((d) => ({ ...(d.data() as Employee), id: d.id }))
            .sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''))
        );
        setUnits(unitSnap.docs.map((d) => ({ ...(d.data() as Unit), id: d.id })));
        setWbsReports(wbsSnap.docs.map((d) => ({ ...(d.data() as WBSReport), id: d.id })));
        setAssignments(assignSnap.docs.map((d) => ({ ...(d.data() as AuditAssignment), id: d.id })));
        setWbsAssignments(wbsAssignSnap.docs.map((d) => ({ ...(d.data() as WBSAssignment), id: d.id })));
        setFindings(findSnap.docs.map((d) => ({ ...(d.data() as Finding), id: d.id })));
        setInvestigations(invSnap.docs.map((d) => ({ ...(d.data() as Investigation), id: d.id })));
      } catch (err) {
        console.warn('Reference data fetch warning:', err);
      }
    };
    loadReferences();
    return () => {
      active = false;
    };
  }, [isEmployeePortal]);

  // Default Head of SPI signatory
  const defaultHeadSignatory = useMemo(() => {
    return (
      signatories.find((s) => (s.position || '').toLowerCase().includes('kepala') && (s.position || '').toLowerCase().includes('spi')) ||
      signatories.find((s) => (s.position || '').toLowerCase().includes('kepala satuan pengawasan')) ||
      signatories[0]
    );
  }, [signatories]);

  const resolveSignatory = (item: ClarificationCase): OfficialSignatory | undefined => {
    if (item.signatoryHeadId) {
      const found = signatories.find((s) => s.id === item.signatoryHeadId);
      if (found) return found;
    }
    return defaultHeadSignatory;
  };

  // Scope cases: KARYAWAN only sees cases addressed to themselves
  const scopedCases = useMemo(() => {
    if (!isEmployeePortal) return cases;
    if (!userProfile) return [];
    const uid = userProfile.uid;
    const empId = userProfile.employeeId;
    const nip = (userProfile.nip || '').trim().toLowerCase();
    const displayName = (userProfile.displayName || '').trim().toLowerCase();

    return cases.filter((c) => {
      if (uid && c.subjectUserUid && c.subjectUserUid === uid) return true;
      if (empId && c.subjectEmployeeId && c.subjectEmployeeId === empId) return true;
      if (nip && c.subjectNip && c.subjectNip.trim().toLowerCase() === nip) return true;
      if (displayName && c.subjectName && c.subjectName.trim().toLowerCase() === displayName) return true;
      return false;
    });
  }, [cases, isEmployeePortal, userProfile]);

  const yearScopedCases = useMemo(() => {
    if (showAllYears || isEmployeePortal) return scopedCases;
    return scopedCases.filter((c) => c.year === activeYear);
  }, [scopedCases, showAllYears, isEmployeePortal, activeYear]);

  const filteredCases = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return yearScopedCases.filter((c) => {
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        (c.caseCode || '').toLowerCase().includes(q) ||
        (c.subjectName || '').toLowerCase().includes(q) ||
        (c.subjectNip || '').toLowerCase().includes(q) ||
        (c.subjectUnitName || '').toLowerCase().includes(q) ||
        (c.topicTitle || '').toLowerCase().includes(q) ||
        (c.sourceRefNumber || '').toLowerCase().includes(q) ||
        (c.assignmentNumber || '').toLowerCase().includes(q) ||
        (c.linkedInvestigationNumber || '').toLowerCase().includes(q) ||
        (c.bak?.bakNumber || '').toLowerCase().includes(q)
      );
    });
  }, [yearScopedCases, statusFilter, searchQuery]);

  // Summary metrics
  const metrics = useMemo(() => {
    const total = yearScopedCases.length;
    const inSummons = yearScopedCases.filter(
      (c) => c.status === 'PEMANGGILAN_1' || c.status === 'PEMANGGILAN_2' || c.status === 'PEMANGGILAN_3'
    ).length;
    const inSession = yearScopedCases.filter(
      (c) => c.status === 'PROSES_KLARIFIKASI' || c.status === 'BAK_DRAFT'
    ).length;
    const completedBak = yearScopedCases.filter(
      (c) => c.status === 'BAK_FINAL' || c.status === 'TIDAK_HADIR_FINAL'
    ).length;
    return { total, inSummons, inSession, completedBak };
  }, [yearScopedCases]);

  // Create a brand-new case with Panggilan I pre-initialized
  const handleCreateNewCase = () => {
    const seq = cases.filter((c) => c.year === activeYear).length + 1;
    const seqStr = pad3(seq);
    const today = todayIso();
    const defaultScheduleDate = addDaysIso(today, 2);
    const nowIso = new Date().toISOString();

    const firstSummon: ClarificationSummonRecord = {
      id: `sum_${Date.now()}_1`,
      stage: 1,
      letterNumber: `${seqStr}/SP-KLAR-I/SPI/${activeYear}`,
      letterDate: today,
      sifat: 'RAHASIA — PRIBADI',
      lampiran: '-',
      perihal: 'Pemanggilan Klarifikasi I (Kesatu)',
      scheduledDate: defaultScheduleDate,
      scheduledTime: '09:00 WIB',
      location: 'Ruang Rapat Satuan Pengawasan Intern (SPI) Kantor Pusat',
      agendaSummary: '',
      requiredDocuments: [
        'Kartu Identitas Pegawai / KTP Asli',
        'Dokumen / catatan transaksi / bukti pendukung yang relevan dengan pokok klarifikasi',
      ],
      deliveryMethod: 'Diserahkan Langsung',
      deliveredDate: '',
      receivedBy: '',
      attendanceStatus: 'Menunggu Jadwal',
      attendanceNote: '',
      createdAt: nowIso,
    };

    const defaultExaminers: ClarificationExaminer[] = [
      {
        id: `ex_${Date.now()}_1`,
        name: userProfile?.displayName || defaultHeadSignatory?.name || 'Tim Pemeriksa SPI',
        nip: userProfile?.nip || defaultHeadSignatory?.nip || '-',
        position: userProfile?.position || 'Auditor Intern SPI',
        roleInTeam: 'Ketua Tim Pemeriksa',
      },
    ];

    const newCase: ClarificationCase = {
      id: `klar_${Date.now()}`,
      year: activeYear,
      caseCode: `KLAR-${activeYear}-${seqStr}`,
      sourceType: 'WBS',
      sourceRefId: '',
      sourceRefNumber: '',
      sourceRefTitle: '',
      assignmentSource: 'MANUAL',
      assignmentId: '',
      assignmentNumber: '',
      assignmentDate: '',
      assignmentTitle: '',
      assignmentSupervisor: '',
      assignmentTeamLeader: '',
      assignmentTeamMembers: '',
      subjectEmployeeId: '',
      subjectUserUid: '',
      subjectName: '',
      subjectNip: '',
      subjectPosition: '',
      subjectUnitId: '',
      subjectUnitName: '',
      subjectEmploymentStatus: '',
      subjectPhone: '',
      subjectAddress: '',
      topicTitle: '',
      allegationSummary: '',
      legalBases: [...DEFAULT_LEGAL_BASES],
      examiners: defaultExaminers,
      signatoryHeadId: defaultHeadSignatory?.id || '',
      signatoryHeadName: defaultHeadSignatory?.name || 'Kepala Satuan Pengawasan Intern',
      signatoryHeadNip: defaultHeadSignatory?.nip || '-',
      signatoryHeadPosition: defaultHeadSignatory?.position || 'Kepala Satuan Pengawasan Intern',
      summons: [firstSummon],
      bak: {
        bakNumber: `BAK/${seqStr}/SPI/${activeYear}`,
        bakDate: defaultScheduleDate,
        startTime: '09:00',
        endTime: '11:00',
        location: 'Ruang Rapat Satuan Pengawasan Intern (SPI) Kantor Pusat',
        healthAndWillingnessStatement:
          'Pihak yang Diklarifikasi menyatakan berada dalam keadaan sehat jasmani dan rohani, serta bersedia memberikan keterangan dengan sebenar-benarnya tanpa tekanan atau paksaan dari pihak mana pun.',
        openingNarrative: '',
        qaItems: [],
        evidenceItems: [],
        witnesses: [],
        summaryFacts: '',
        regulationAnalysis: '',
        conclusionStatus: 'Perlu Audit / Pendalaman Lanjutan',
        conclusionNarrative: '',
        recommendations: [
          'Melaporkan hasil Berita Acara Klarifikasi ini kepada Direktur sebagai bahan pertimbangan tindak lanjut sesuai ketentuan Peraturan Direktur tentang Kepegawaian.',
        ],
        closingNarrative:
          'Demikian Berita Acara Klarifikasi ini dibuat dengan sebenarnya atas dasar sumpah/janji jabatan dan keterangan yang disampaikan secara sadar tanpa paksaan dari pihak mana pun, telah dibacakan kembali di hadapan para pihak, dan ditandatangani sebagai bukti yang sah.',
        subjectSignatureStatus: 'Bersedia Menandatangani',
        subjectRefusalReason: '',
        textAlignment: 'justify',
      },
      status: 'DRAFT',
      ccRecipients: [
        'Direktur Perumda Air Minum Tirta Saiyo Kabupaten Pasaman (sebagai laporan)',
        'Kepala Bagian / Kepala Unit terkait',
        'Arsip SPI',
      ],
      createdBy: userProfile?.displayName || 'SPI',
      createdByUid: userProfile?.uid || '',
      createdAt: nowIso,
      updatedAt: nowIso,
      updatedBy: userProfile?.displayName || 'SPI',
    };

    setActiveCase(newCase);
    setWorkspaceStep('identitas');
    setActiveSummonStage(1);
    setEmployeeSearch('');
    setShowSummonPreview(false);
  };

  const handleOpenCase = (item: ClarificationCase, initialStep?: WorkspaceStep) => {
    const cloned: ClarificationCase = JSON.parse(JSON.stringify(item));
    setActiveCase(cloned);
    const latestStage = cloned.summons.length > 0 ? cloned.summons[cloned.summons.length - 1].stage : 1;
    setActiveSummonStage(latestStage);
    if (initialStep) {
      setWorkspaceStep(initialStep);
    } else if (isEmployeePortal) {
      setWorkspaceStep(
        cloned.status === 'BAK_FINAL' || cloned.status === 'TIDAK_HADIR_FINAL' ? 'bak' : 'pemanggilan'
      );
    } else {
      setWorkspaceStep('identitas');
    }
    setEmployeeSearch('');
    setShowSummonPreview(false);
  };

  const persistCase = async (updatedCase: ClarificationCase, successMessage?: string): Promise<boolean> => {
    if (!updatedCase.subjectName.trim()) {
      showNotice('error', 'Nama karyawan yang akan dipanggil/diklarifikasi wajib diisi.');
      setWorkspaceStep('identitas');
      return false;
    }
    if (!updatedCase.topicTitle.trim()) {
      showNotice('error', 'Pokok permasalahan / materi klarifikasi wajib diisi.');
      setWorkspaceStep('identitas');
      return false;
    }

    setSaving(true);
    try {
      const payload: ClarificationCase = {
        ...updatedCase,
        updatedAt: new Date().toISOString(),
        updatedBy: userProfile?.displayName || 'SPI',
      };
      await setDoc(doc(db, 'employee_clarifications', payload.id), payload, { merge: true });
      setActiveCase(payload);
      showNotice('success', successMessage || 'Berkas pemanggilan & klarifikasi berhasil disimpan.');
      return true;
    } catch (err) {
      console.error('Failed to save clarification case:', err);
      showNotice('error', 'Gagal menyimpan berkas ke database. Coba beberapa saat lagi.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCase = async () => {
    if (!deleteTarget) return;
    try {
      await deleteDoc(doc(db, 'employee_clarifications', deleteTarget.id));
      if (activeCase?.id === deleteTarget.id) {
        setActiveCase(null);
      }
      showNotice('success', `Berkas ${deleteTarget.caseCode} berhasil dihapus.`);
    } catch (err) {
      console.error('Failed to delete clarification case:', err);
      showNotice('error', 'Gagal menghapus berkas.');
    } finally {
      setDeleteTarget(null);
    }
  };

  // Update helpers for activeCase
  const patchCase = (patch: Partial<ClarificationCase>) => {
    setActiveCase((prev) => (prev ? { ...prev, ...patch } : prev));
  };

  const patchBak = (patch: Partial<ClarificationCase['bak']>) => {
    setActiveCase((prev) => (prev ? { ...prev, bak: { ...prev.bak, ...patch } } : prev));
  };

  const activeSummon = useMemo(() => {
    if (!activeCase) return null;
    return activeCase.summons.find((s) => s.stage === activeSummonStage) || activeCase.summons[0] || null;
  }, [activeCase, activeSummonStage]);

  const patchActiveSummon = (patch: Partial<ClarificationSummonRecord>) => {
    if (!activeCase || !activeSummon) return;
    const nextSummons = activeCase.summons.map((s) =>
      s.stage === activeSummon.stage ? { ...s, ...patch } : s
    );
    patchCase({ summons: nextSummons });
  };

  // Pick employee from hr_employees
  const handleSelectEmployee = (emp: Employee) => {
    patchCase({
      subjectEmployeeId: emp.id,
      subjectUserUid: emp.linkedUserUid || '',
      subjectName: emp.fullName,
      subjectNip: emp.nip || '',
      subjectPosition: emp.position || '',
      subjectUnitId: emp.unitId || '',
      subjectUnitName: emp.unitName || '',
      subjectEmploymentStatus: emp.employmentStatus || '',
      subjectPhone: emp.phone || '',
      subjectAddress: emp.address || '',
    });
    setEmployeeSearch('');
  };

  // Pick cross-module reference (and auto-link matching Surat Perintah Tugas)
  const handleSelectCrossModuleRef = (refId: string) => {
    if (!activeCase) return;
    if (!refId) {
      patchCase({ sourceRefId: '', sourceRefNumber: '', sourceRefTitle: '' });
      return;
    }

    if (activeCase.sourceType === 'WBS') {
      const w = wbsReports.find((x) => x.id === refId);
      if (w) {
        const matchedWbsAssign = wbsAssignments.find(
          (wa) => wa.id === w.linkedAssignmentId || wa.wbsReportId === w.id || wa.ticketNumber === w.ticketNumber
        );
        patchCase({
          sourceRefId: w.id,
          sourceRefNumber: w.ticketNumber,
          sourceRefTitle: w.title,
          topicTitle: activeCase.topicTitle || w.title,
          allegationSummary: activeCase.allegationSummary || w.chronology || '',
          subjectUnitName: activeCase.subjectUnitName || w.reportedUnitName || '',
          ...(matchedWbsAssign
            ? {
                assignmentSource: 'WBS_ASSIGNMENT' as const,
                assignmentId: matchedWbsAssign.id,
                assignmentNumber: matchedWbsAssign.letterNumber,
                assignmentDate: matchedWbsAssign.letterDate || matchedWbsAssign.startDate || '',
                assignmentTitle: matchedWbsAssign.assignmentTitle,
                assignmentSupervisor: matchedWbsAssign.supervisor || '',
                assignmentTeamLeader: matchedWbsAssign.teamLeader || '',
                assignmentTeamMembers: matchedWbsAssign.teamMembers || '',
              }
            : w.linkedAssignmentNumber
            ? {
                assignmentSource: 'MANUAL' as const,
                assignmentNumber: w.linkedAssignmentNumber,
              }
            : {}),
        });
      }
    } else if (activeCase.sourceType === 'AUDIT_REGULER') {
      const a = assignments.find((x) => x.id === refId);
      if (a) {
        patchCase({
          sourceRefId: a.id,
          sourceRefNumber: a.letterNumber,
          sourceRefTitle: a.objectName,
          topicTitle: activeCase.topicTitle || `Klarifikasi Audit: ${a.objectName}`,
          subjectUnitName: activeCase.subjectUnitName || a.unitName || '',
          assignmentSource: 'AUDIT_ASSIGNMENT',
          assignmentId: a.id,
          assignmentNumber: a.letterNumber,
          assignmentDate: a.letterDate || a.startDate || '',
          assignmentTitle: a.objectName,
          assignmentSupervisor: a.supervisor || '',
          assignmentTeamLeader: a.teamLeader || '',
          assignmentTeamMembers: a.teamMembers || '',
        });
      }
    } else if (activeCase.sourceType === 'TEMUAN_5C') {
      const f = findings.find((x) => x.id === refId);
      if (f) {
        const matchedAssign = assignments.find((a) => a.id === f.assignmentId);
        patchCase({
          sourceRefId: f.id,
          sourceRefNumber: f.findingNumber,
          sourceRefTitle: f.title,
          topicTitle: activeCase.topicTitle || f.title,
          allegationSummary: activeCase.allegationSummary || f.condition || '',
          subjectUnitName: activeCase.subjectUnitName || f.unitName || '',
          ...(matchedAssign
            ? {
                assignmentSource: 'AUDIT_ASSIGNMENT' as const,
                assignmentId: matchedAssign.id,
                assignmentNumber: matchedAssign.letterNumber,
                assignmentDate: matchedAssign.letterDate || matchedAssign.startDate || '',
                assignmentTitle: matchedAssign.objectName,
                assignmentSupervisor: matchedAssign.supervisor || '',
                assignmentTeamLeader: matchedAssign.teamLeader || '',
                assignmentTeamMembers: matchedAssign.teamMembers || '',
              }
            : {}),
        });
      }
    } else if (activeCase.sourceType === 'AUDIT_INVESTIGATIF') {
      const inv = investigations.find((x) => x.id === refId);
      if (inv) {
        patchCase({
          sourceRefId: inv.id,
          sourceRefNumber: inv.caseNumber,
          sourceRefTitle: inv.title,
          topicTitle: activeCase.topicTitle || inv.title,
          allegationSummary: activeCase.allegationSummary || inv.chronology || inv.suspectedModus || '',
          subjectUnitName: activeCase.subjectUnitName || inv.unitName || '',
          ...(inv.assignmentNumber
            ? {
                assignmentSource: 'MANUAL' as const,
                assignmentNumber: inv.assignmentNumber,
                assignmentDate: inv.assignmentDate || '',
              }
            : {}),
        });
      }
    }
  };

  // Select Surat Perintah Tugas (SPT) explicitly from Audit Reguler / WBS / Manual
  const handleSelectAssignment = (
    source: 'AUDIT_ASSIGNMENT' | 'WBS_ASSIGNMENT' | 'MANUAL',
    assignmentId: string
  ) => {
    if (!activeCase) return;
    if (source === 'MANUAL' || !assignmentId) {
      patchCase({
        assignmentSource: source,
        assignmentId: '',
        ...(source !== 'MANUAL'
          ? {
              assignmentNumber: '',
              assignmentDate: '',
              assignmentTitle: '',
              assignmentSupervisor: '',
              assignmentTeamLeader: '',
              assignmentTeamMembers: '',
            }
          : {}),
      });
      return;
    }

    if (source === 'AUDIT_ASSIGNMENT') {
      const a = assignments.find((x) => x.id === assignmentId);
      if (a) {
        patchCase({
          assignmentSource: 'AUDIT_ASSIGNMENT',
          assignmentId: a.id,
          assignmentNumber: a.letterNumber,
          assignmentDate: a.letterDate || a.startDate || '',
          assignmentTitle: a.objectName,
          assignmentSupervisor: a.supervisor || '',
          assignmentTeamLeader: a.teamLeader || '',
          assignmentTeamMembers: a.teamMembers || '',
          subjectUnitName: activeCase.subjectUnitName || a.unitName || '',
        });
      }
    } else if (source === 'WBS_ASSIGNMENT') {
      const wa = wbsAssignments.find((x) => x.id === assignmentId);
      if (wa) {
        patchCase({
          assignmentSource: 'WBS_ASSIGNMENT',
          assignmentId: wa.id,
          assignmentNumber: wa.letterNumber,
          assignmentDate: wa.letterDate || wa.startDate || '',
          assignmentTitle: wa.assignmentTitle,
          assignmentSupervisor: wa.supervisor || '',
          assignmentTeamLeader: wa.teamLeader || '',
          assignmentTeamMembers: wa.teamMembers || '',
          subjectUnitName: activeCase.subjectUnitName || wa.unitName || '',
        });
      }
    }
  };

  // Sync Tim Pemeriksa & Dasar Hukum from linked SPT
  const handleSyncTeamAndLegalFromAssignment = () => {
    if (!activeCase) return;
    if (!activeCase.assignmentNumber?.trim()) {
      showNotice('error', 'Pilih atau isi Nomor Surat Perintah Tugas (SPT) terlebih dahulu.');
      return;
    }

    const sptLabel = `Surat Perintah Tugas (SPT) Nomor ${activeCase.assignmentNumber.trim()}${
      activeCase.assignmentDate ? ` tanggal ${formatIndonesianDate(activeCase.assignmentDate)}` : ''
    }${activeCase.assignmentTitle ? ` tentang ${activeCase.assignmentTitle}` : ''}.`;

    const existingBases = activeCase.legalBases.filter(
      (b) => !b.toLowerCase().includes(activeCase.assignmentNumber!.trim().toLowerCase())
    );
    const nextLegalBases = [...existingBases, sptLabel];

    const findEmpNip = (name: string): { nip: string; position: string } => {
      const lower = name.trim().toLowerCase();
      const match = employees.find((e) => (e.fullName || '').trim().toLowerCase() === lower);
      return { nip: match?.nip || '-', position: match?.position || 'Auditor Intern SPI' };
    };

    const syncedExaminers: ClarificationExaminer[] = [];
    const seenNames = new Set<string>();
    const pushExaminer = (rawName: string, roleInTeam: ClarificationExaminer['roleInTeam'], defaultPos: string) => {
      const clean = rawName.trim();
      if (!clean || clean === '-' || clean.toLowerCase() === 'tidak ada') return;
      const key = clean.toLowerCase();
      if (seenNames.has(key)) return;
      seenNames.add(key);
      const empInfo = findEmpNip(clean);
      syncedExaminers.push({
        id: `ex_spt_${Date.now()}_${syncedExaminers.length + 1}`,
        name: clean,
        nip: empInfo.nip,
        position: empInfo.position || defaultPos,
        roleInTeam,
      });
    };

    if (activeCase.assignmentSupervisor) {
      pushExaminer(activeCase.assignmentSupervisor, 'Pengendali Mutu', 'Pengendali Mutu SPI');
    }
    if (activeCase.assignmentTeamLeader) {
      pushExaminer(activeCase.assignmentTeamLeader, 'Ketua Tim Pemeriksa', 'Ketua Tim Pemeriksa SPI');
    }
    if (activeCase.assignmentTeamMembers) {
      activeCase.assignmentTeamMembers
        .split(/[,;\n]+/)
        .map((m) => m.trim())
        .filter(Boolean)
        .forEach((memberName) => {
          pushExaminer(memberName, 'Anggota Pemeriksa', 'Auditor Intern SPI');
        });
    }

    patchCase({
      legalBases: nextLegalBases,
      ...(syncedExaminers.length > 0 ? { examiners: syncedExaminers } : {}),
    });
    showNotice(
      'success',
      syncedExaminers.length > 0
        ? `SPT & ${syncedExaminers.length} personil Tim Pemeriksa berhasil disinkronkan ke berkas BAK.`
        : 'Dasar Surat Perintah Tugas berhasil ditambahkan ke Dasar Hukum BAK.'
    );
  };

  // Issue / Update current summon status and save
  const handleIssueOrUpdateSummon = async () => {
    if (!activeCase || !activeSummon) return;
    let nextStatus: ClarificationStatus = activeCase.status;
    if (activeSummon.attendanceStatus === 'Hadir') {
      nextStatus =
        activeCase.status === 'BAK_FINAL' || activeCase.status === 'BAK_DRAFT'
          ? activeCase.status
          : 'PROSES_KLARIFIKASI';
    } else if (activeCase.status !== 'BAK_FINAL' && activeCase.status !== 'TIDAK_HADIR_FINAL') {
      nextStatus =
        activeSummon.stage === 1
          ? 'PEMANGGILAN_1'
          : activeSummon.stage === 2
          ? 'PEMANGGILAN_2'
          : 'PEMANGGILAN_3';
    }

    const updated: ClarificationCase = {
      ...activeCase,
      status: nextStatus,
      bak: {
        ...activeCase.bak,
        bakDate:
          activeSummon.attendanceStatus === 'Hadir' && activeSummon.scheduledDate
            ? activeSummon.scheduledDate
            : activeCase.bak.bakDate,
        location: activeCase.bak.location || activeSummon.location,
      },
    };
    await persistCase(
      updated,
      `Surat Pemanggilan ${getStageRoman(activeSummon.stage)} berhasil disimpan (${CLARIFICATION_STATUS_META[nextStatus].shortLabel}).`
    );
  };

  // Escalate to Panggilan II or Panggilan III (Terakhir) — works from both Step 2 and Register
  const handleEscalateSummon = async (nextStage: 2 | 3, targetCase?: ClarificationCase) => {
    const baseCase: ClarificationCase | null = targetCase
      ? JSON.parse(JSON.stringify(targetCase))
      : activeCase;
    if (!baseCase) return;

    if (nextStage === 3 && !baseCase.summons.some((s) => s.stage === 2)) {
      showNotice('error', 'Terbitkan Pemanggilan II (Kedua) terlebih dahulu sebelum menerbitkan Pemanggilan Terakhir.');
      return;
    }

    if (baseCase.summons.some((s) => s.stage === nextStage)) {
      setActiveCase(baseCase);
      setWorkspaceStep('pemanggilan');
      setActiveSummonStage(nextStage);
      return;
    }

    // Ensure prior stage records non-attendance if still pending when escalating
    const updatedPriorSummons = baseCase.summons.map((s) => {
      if (
        s.stage === nextStage - 1 &&
        (s.attendanceStatus === 'Menunggu Jadwal' || s.attendanceStatus === 'Diterima Karyawan')
      ) {
        return {
          ...s,
          attendanceStatus: 'Tidak Hadir (Tanpa Keterangan)' as SummonAttendanceStatus,
          attendanceNote:
            s.attendanceNote ||
            `Dieskalasi ke Pemanggilan ${nextStage === 2 ? 'II (Kedua)' : 'III (Terakhir)'} karena belum memenuhi panggilan.`,
        };
      }
      return s;
    });

    const prevSummon = updatedPriorSummons[updatedPriorSummons.length - 1];
    const previousSummonRefs = updatedPriorSummons
      .filter((s) => s.stage < nextStage)
      .map(
        (s) =>
          `Panggilan ${s.stage === 1 ? 'I' : 'II'} No. ${s.letterNumber} tgl ${formatIndonesianDate(
            s.letterDate
          )} (Jadwal: ${formatIndonesianDate(s.scheduledDate)} — Status: ${s.attendanceStatus})`
      );

    const seqMatch = /-(\d{3})$/.exec(baseCase.caseCode);
    const seqStr = seqMatch ? seqMatch[1] : '001';
    const roman = nextStage === 2 ? 'II' : 'III';
    const today = todayIso();
    const defaultReason =
      nextStage === 2
        ? `Karyawan tidak memenuhi jadwal Pemanggilan I (${prevSummon?.attendanceStatus || 'Tidak Hadir'}), sehingga diterbitkan Pemanggilan II.`
        : `Karyawan tidak memenuhi Pemanggilan I dan Pemanggilan II (${prevSummon?.attendanceStatus || 'Tidak Hadir'}), sehingga diterbitkan Pemanggilan III (Terakhir/Final).`;

    const newRecord: ClarificationSummonRecord = {
      id: `sum_${Date.now()}_${nextStage}`,
      stage: nextStage,
      letterNumber: `${seqStr}/SP-KLAR-${roman}/SPI/${baseCase.year}`,
      letterDate: today,
      sifat: nextStage === 3 ? 'SANGAT PENTING — RAHASIA — TERAKHIR' : 'PENTING — RAHASIA — PRIBADI',
      lampiran: '-',
      perihal:
        nextStage === 2
          ? 'Pemanggilan Klarifikasi II (Kedua)'
          : 'Pemanggilan Klarifikasi III (Terakhir / Final)',
      scheduledDate: addDaysIso(today, 2),
      scheduledTime: prevSummon?.scheduledTime || '09:00 WIB',
      location: prevSummon?.location || 'Ruang Rapat Satuan Pengawasan Intern (SPI) Kantor Pusat',
      agendaSummary: prevSummon?.agendaSummary || baseCase.allegationSummary || baseCase.topicTitle,
      requiredDocuments: prevSummon?.requiredDocuments?.length
        ? [...prevSummon.requiredDocuments]
        : ['Kartu Identitas Pegawai / KTP Asli', 'Dokumen pendukung terkait pokok klarifikasi'],
      deliveryMethod: 'Diserahkan Langsung',
      deliveredDate: '',
      receivedBy: '',
      attendanceStatus: 'Menunggu Jadwal',
      attendanceNote: '',
      previousSummonRefs,
      escalationReason: defaultReason,
      isFinalSummon: nextStage === 3,
      createdAt: new Date().toISOString(),
    };

    const nextStatus: ClarificationStatus = nextStage === 2 ? 'PEMANGGILAN_2' : 'PEMANGGILAN_3';
    const updated: ClarificationCase = {
      ...baseCase,
      summons: [...updatedPriorSummons, newRecord],
      status: nextStatus,
    };

    setActiveCase(updated);
    setWorkspaceStep('pemanggilan');
    setActiveSummonStage(nextStage);
    await persistCase(
      updated,
      nextStage === 2
        ? 'Surat Pemanggilan II (Kedua) berhasil diterbitkan.'
        : 'Surat Pemanggilan III (Terakhir / Final) berhasil diterbitkan.'
    );
  };

  // Open modal to convert BAK result into Laporan Hasil Investigasi (LHI / LHAI)
  const openPromoteModal = () => {
    if (!activeCase) return;
    const seqMatch = /-(\d{3})$/.exec(activeCase.caseCode);
    const seqStr = seqMatch ? seqMatch[1] : pad3(investigations.length + 1);
    const existingInv = activeCase.linkedInvestigationId
      ? investigations.find((x) => x.id === activeCase.linkedInvestigationId)
      : undefined;

    const summonLine = activeCase.summons
      .map(
        (s) =>
          `Panggilan ${s.stage === 3 ? 'III (Terakhir)' : s.stage === 2 ? 'II' : 'I'}: ${s.letterNumber} [${s.attendanceStatus}]`
      )
      .join('; ');

    const defaultAnalysisParts = [
      activeCase.assignmentNumber
        ? `Dasar Penugasan: Surat Perintah Tugas (SPT) Nomor ${activeCase.assignmentNumber}${
            activeCase.assignmentDate ? ` tanggal ${formatIndonesianDate(activeCase.assignmentDate)}` : ''
          }.`
        : '',
      `Berita Acara Klarifikasi (BAK): Nomor ${activeCase.bak.bakNumber} tanggal ${formatIndonesianDate(
        activeCase.bak.bakDate
      )} terhadap ${activeCase.subjectName} (${activeCase.subjectPosition || '-'} — ${activeCase.subjectUnitName || '-'}).`,
      `Riwayat Pemanggilan (${activeCase.summons.length} tahap): ${summonLine || '-'}.`,
      `Pembuktian: ${activeCase.bak.qaItems.length} butir tanya-jawab, ${activeCase.bak.evidenceItems.length} alat bukti dikonfirmasi, ${activeCase.bak.witnesses.length} saksi/pendamping (syarat formil Pasal 59 ayat (2) Perdir No. 01/2023).`,
      activeCase.bak.regulationAnalysis ? `Analisis Ketentuan: ${activeCase.bak.regulationAnalysis}` : '',
      activeCase.bak.conclusionNarrative
        ? `Simpulan BAK (${activeCase.bak.conclusionStatus}): ${activeCase.bak.conclusionNarrative}`
        : `Status Simpulan BAK: ${activeCase.bak.conclusionStatus}.`,
    ].filter(Boolean);

    const defaultDecision =
      activeCase.bak.recommendations.filter((r) => r.trim()).length > 0
        ? activeCase.bak.recommendations
            .filter((r) => r.trim())
            .map((r, i) => `${i + 1}. ${r}`)
            .join('\n')
        : 'Melanjutkan ke tahap penyusunan Laporan Hasil Investigasi (LHI) dan penyampaian rekomendasi sanksi/perbaikan pengendalian kepada Direktur.';

    const defaultStatus: Investigation['status'] =
      existingInv?.status ||
      (activeCase.status === 'BAK_FINAL' || activeCase.status === 'TIDAK_HADIR_FINAL'
        ? 'Laporan Akhir'
        : 'Audit Investigatif');

    const defaultRisk: Investigation['riskLevel'] =
      existingInv?.riskLevel ||
      activeCase.investigationRiskLevel ||
      (activeCase.bak.conclusionStatus === 'Terbukti / Diakui' ? 'Kritis' : 'Tinggi');

    setPromoteForm({
      caseNumber:
        existingInv?.caseNumber ||
        activeCase.linkedInvestigationNumber ||
        `LHI-KLAR/${seqStr}/SPI/${activeCase.year}`,
      title: existingInv?.title || activeCase.topicTitle || `Hasil Klarifikasi — ${activeCase.subjectName}`,
      estimatedLoss: existingInv?.estimatedLoss ?? activeCase.investigationEstimatedLoss ?? 0,
      riskLevel: defaultRisk,
      status: defaultStatus,
      suspectedModus:
        existingInv?.suspectedModus ||
        activeCase.topicTitle ||
        `Dugaan pelanggaran oleh ${activeCase.subjectName}`,
      chronology: existingInv?.chronology || activeCase.bak.summaryFacts || activeCase.allegationSummary || '',
      initialAnalysis: existingInv?.initialAnalysis || defaultAnalysisParts.join('\n'),
      decision: existingInv?.decision || defaultDecision,
      leadInvestigator:
        existingInv?.leadInvestigator ||
        activeCase.examiners.find((e) => e.roleInTeam === 'Ketua Tim Pemeriksa')?.name ||
        activeCase.examiners[0]?.name ||
        activeCase.signatoryHeadName ||
        'Tim Pemeriksa SPI',
    });
    setShowPromoteModal(true);
  };

  // Upsert Investigation record from BAK & link back to employee_clarifications
  const handleSaveInvestigationFromBak = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCase) return;
    if (!promoteForm.caseNumber.trim() || !promoteForm.title.trim()) {
      showNotice('error', 'Nomor Laporan Investigasi (LHI) dan Judul Kasus wajib diisi.');
      return;
    }

    setPromoting(true);
    try {
      const invId = activeCase.linkedInvestigationId || `inv_bak_${activeCase.id}`;
      const nowIso = new Date().toISOString();
      const summonSummary = activeCase.summons
        .map(
          (s) =>
            `Panggilan ${s.stage === 3 ? 'III (Terakhir)' : s.stage === 2 ? 'II' : 'I'}: ${
              s.letterNumber
            } (${s.attendanceStatus})`
        )
        .join(' | ');

      const invPayload: Investigation = {
        id: invId,
        caseNumber: promoteForm.caseNumber.trim(),
        title: promoteForm.title.trim(),
        source:
          activeCase.sourceType === 'WBS'
            ? `WBS & BAK (${activeCase.sourceRefNumber || activeCase.bak.bakNumber})`
            : `Hasil BAK (${activeCase.bak.bakNumber})`,
        receiptDate: activeCase.bak.bakDate || todayIso(),
        unitId: activeCase.subjectUnitId || '',
        unitName: activeCase.subjectUnitName || '-',
        suspectedModus: promoteForm.suspectedModus.trim() || activeCase.topicTitle,
        estimatedLoss: Number(promoteForm.estimatedLoss) || 0,
        riskLevel: promoteForm.riskLevel,
        chronology: promoteForm.chronology.trim() || activeCase.allegationSummary || '-',
        initialAnalysis: promoteForm.initialAnalysis.trim() || '-',
        decision: promoteForm.decision.trim() || '-',
        status: promoteForm.status,
        isConfidential: true,
        leadInvestigator: promoteForm.leadInvestigator.trim() || activeCase.signatoryHeadName,
        createdAt: nowIso,
        assignmentNumber: activeCase.assignmentNumber || '',
        assignmentDate: activeCase.assignmentDate || '',
        bakNumber: activeCase.bak.bakNumber || '',
        bakDate: activeCase.bak.bakDate || '',
        clarificationCaseId: activeCase.id,
        clarificationCaseCode: activeCase.caseCode,
        subjectName: activeCase.subjectName,
        subjectPosition: activeCase.subjectPosition || '',
        summonSummary,
      };

      await setDoc(doc(db, 'investigations', invId), invPayload, { merge: true });

      const updatedCase: ClarificationCase = {
        ...activeCase,
        linkedInvestigationId: invId,
        linkedInvestigationNumber: invPayload.caseNumber,
        linkedInvestigationStatus: invPayload.status,
        promotedToInvestigationAt: nowIso,
        promotedToInvestigationBy: userProfile?.displayName || 'SPI',
        investigationEstimatedLoss: invPayload.estimatedLoss,
        investigationRiskLevel: invPayload.riskLevel,
      };

      const saved = await persistCase(
        updatedCase,
        `Hasil BAK berhasil dikonversi & disinkronkan ke Laporan Hasil Investigasi (${invPayload.caseNumber}).`
      );
      if (saved) {
        setInvestigations((prev) => {
          const exists = prev.some((x) => x.id === invId);
          return exists ? prev.map((x) => (x.id === invId ? invPayload : x)) : [invPayload, ...prev];
        });
        setShowPromoteModal(false);
      }
    } catch (err) {
      console.error('Failed to convert BAK to Investigation:', err);
      showNotice('error', 'Gagal menyimpan Laporan Hasil Investigasi ke database.');
    } finally {
      setPromoting(false);
    }
  };

  // Load 6 standard clarification questions
  const handleLoadStandardQa = () => {
    if (!activeCase) return;
    const existingCount = activeCase.bak.qaItems.length;
    const newItems: ClarificationQaItem[] = STANDARD_CLARIFICATION_QA_TEMPLATES.map((tpl, idx) => ({
      id: `qa_${Date.now()}_${idx}`,
      order: existingCount + idx + 1,
      question: tpl.question,
      answer: tpl.answerPlaceholder,
      evidenceRef: '',
      ruleRef: tpl.ruleRef || '',
    }));
    patchBak({ qaItems: [...activeCase.bak.qaItems, ...newItems] });
    showNotice('info', '6 butir pertanyaan standar klarifikasi berhasil ditambahkan.');
  };

  const handleAddQaRow = () => {
    if (!activeCase) return;
    const nextOrder = activeCase.bak.qaItems.length + 1;
    patchBak({
      qaItems: [
        ...activeCase.bak.qaItems,
        {
          id: `qa_${Date.now()}`,
          order: nextOrder,
          question: '',
          answer: '',
          evidenceRef: '',
          ruleRef: '',
        },
      ],
    });
  };

  const handleMoveQa = (idx: number, dir: -1 | 1) => {
    if (!activeCase) return;
    const arr = [...activeCase.bak.qaItems];
    const target = idx + dir;
    if (target < 0 || target >= arr.length) return;
    [arr[idx], arr[target]] = [arr[target], arr[idx]];
    patchBak({ qaItems: arr.map((q, i) => ({ ...q, order: i + 1 })) });
  };

  const handleAddEvidence = () => {
    if (!activeCase) return;
    const code = `B-${pad3(activeCase.bak.evidenceItems.length + 1)}`;
    const next: ClarificationEvidenceItem = {
      id: `ev_${Date.now()}`,
      code,
      title: '',
      description: '',
      responseStatus: 'Diakui',
      notes: '',
    };
    patchBak({ evidenceItems: [...activeCase.bak.evidenceItems, next] });
  };

  const handleAddWitness = (emp?: Employee) => {
    if (!activeCase) return;
    const count = activeCase.bak.witnesses.length;
    const defaultRole: ClarificationWitness['roleInSession'] =
      count === 0 ? 'Saksi 1' : count === 1 ? 'Saksi 2' : 'Saksi Tambahan';
    const w: ClarificationWitness = {
      id: `wit_${Date.now()}`,
      employeeId: emp?.id || '',
      name: emp?.fullName || '',
      nip: emp?.nip || '',
      position: emp?.position || '',
      unitName: emp?.unitName || '',
      roleInSession: defaultRole,
      statementSummary: '',
      signed: false,
    };
    patchBak({ witnesses: [...activeCase.bak.witnesses, w] });
    setWitnessSearch('');
  };

  // Finalize BAK or BA Ketidakhadiran
  const handleFinalizeBak = async (mode: 'BAK_FINAL' | 'TIDAK_HADIR_FINAL') => {
    if (!activeCase) return;
    if (mode === 'BAK_FINAL' && activeCase.bak.qaItems.length === 0 && !activeCase.bak.summaryFacts.trim()) {
      showNotice('error', 'Lengkapi minimal 1 tanya-jawab atau Ringkasan Fakta sebelum menerbitkan BAK resmi.');
      return;
    }

    const nowIso = new Date().toISOString();
    const nextSignatureStatus: SubjectSignatureStatus =
      mode === 'TIDAK_HADIR_FINAL'
        ? 'Tidak Hadir (Tanpa Keterangan)'
        : activeCase.bak.subjectSignatureStatus;

    const updated: ClarificationCase = {
      ...activeCase,
      status: mode,
      bak: {
        ...activeCase.bak,
        subjectSignatureStatus: nextSignatureStatus,
        issuedAt: nowIso,
        issuedBy: userProfile?.displayName || 'Kepala SPI',
      },
    };
    await persistCase(
      updated,
      mode === 'BAK_FINAL'
        ? `Berita Acara Klarifikasi (${updated.bak.bakNumber}) resmi diterbitkan dan siap dicetak.`
        : `Berita Acara Ketidakhadiran (${updated.bak.bakNumber}) resmi diterbitkan.`
    );
  };

  const filteredEmployeeSuggestions = useMemo(() => {
    const q = employeeSearch.trim().toLowerCase();
    if (!q) return employees.slice(0, 8);
    return employees
      .filter(
        (e) =>
          (e.fullName || '').toLowerCase().includes(q) ||
          (e.nip || '').toLowerCase().includes(q) ||
          (e.unitName || '').toLowerCase().includes(q) ||
          (e.position || '').toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [employees, employeeSearch]);

  const filteredWitnessSuggestions = useMemo(() => {
    const q = witnessSearch.trim().toLowerCase();
    if (!q) return [];
    return employees
      .filter(
        (e) =>
          (e.fullName || '').toLowerCase().includes(q) ||
          (e.nip || '').toLowerCase().includes(q) ||
          (e.unitName || '').toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [employees, witnessSearch]);

  const formalWitnessCount = useMemo(() => {
    if (!activeCase) return 0;
    return activeCase.bak.witnesses.filter(
      (w) => w.roleInSession === 'Saksi 1' || w.roleInSession === 'Saksi 2' || w.roleInSession === 'Saksi Tambahan'
    ).length;
  }, [activeCase]);

  const canEmployeeViewBak = (item: ClarificationCase) => {
    if (!isEmployeePortal) return true;
    return item.status === 'BAK_FINAL' || item.status === 'TIDAK_HADIR_FINAL';
  };

  // =========================================================================
  // RENDER: CASE WORKSPACE VIEW (4-STEP WORKFLOW)
  // =========================================================================
  if (activeCase) {
    const statusMeta = CLARIFICATION_STATUS_META[activeCase.status];
    const headSig = resolveSignatory(activeCase);
    const latestSummon = activeCase.summons[activeCase.summons.length - 1];
    const bakReadyForEmployee = canEmployeeViewBak(activeCase);

    const steps: Array<{ id: WorkspaceStep; num: string; label: string; disabled?: boolean }> = [
      { id: 'identitas', num: '1', label: 'Identitas & Dasar Kasus' },
      { id: 'pemanggilan', num: '2', label: `Surat Pemanggilan (${activeCase.summons.length})` },
      { id: 'pelaksanaan', num: '3', label: `Pelaksanaan & Tanya-Jawab (${activeCase.bak.qaItems.length})`, disabled: isEmployeePortal && !bakReadyForEmployee },
      { id: 'bak', num: '4', label: 'Berita Acara Klarifikasi (BAK)', disabled: isEmployeePortal && !bakReadyForEmployee },
    ];

    return (
      <div className="space-y-4">
        {/* Toast Banner */}
        {toast && (
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
              toast.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : toast.type === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : 'border-sky-200 bg-sky-50 text-sky-800'
            }`}
          >
            <span className="font-medium">{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="shrink-0 rounded p-1 hover:bg-black/5"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Top Workspace Header */}
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-start gap-3">
              <button
                type="button"
                onClick={() => setActiveCase(null)}
                className="mt-0.5 inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Register
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-slate-500 tabular-nums">
                    {activeCase.caseCode}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${statusBadgeClass(
                      statusMeta.tone
                    )}`}
                  >
                    {statusMeta.label}
                  </span>
                </div>
                <h2 className="mt-1 truncate text-base font-bold text-slate-900">
                  {activeCase.subjectName || 'Karyawan Belum Dipilih'}{' '}
                  {activeCase.subjectUnitName ? (
                    <span className="font-normal text-slate-500">— {activeCase.subjectUnitName}</span>
                  ) : null}
                </h2>
                <p className="truncate text-xs text-slate-500">
                  {activeCase.topicTitle || 'Pokok permasalahan belum diisi'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {latestSummon && (
                <button
                  type="button"
                  onClick={() => printSummonLetterPdf(activeCase, latestSummon, branding, headSig)}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5 text-slate-500" />
                  PDF Panggilan {latestSummon.stage === 1 ? 'I' : latestSummon.stage === 2 ? 'II' : 'III'}
                </button>
              )}
              {bakReadyForEmployee && (
                <>
                  <button
                    type="button"
                    onClick={() => printBakDocumentPdf(activeCase, branding, headSig)}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5 text-emerald-600" />
                    Cetak PDF BAK
                  </button>
                  <button
                    type="button"
                    onClick={() => exportBakDocumentWord(activeCase, branding, headSig)}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5 text-sky-600" />
                    Word BAK
                  </button>
                </>
              )}
              {canEdit && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => persistCase(activeCase)}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {saving ? 'Menyimpan...' : 'Simpan Berkas'}
                </button>
              )}
            </div>
          </div>

          {/* 4-Step Horizontal Stepper Tabs */}
          <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-200 pt-3">
            {steps.map((s) => {
              const isActive = workspaceStep === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={s.disabled}
                  onClick={() => setWorkspaceStep(s.id)}
                  className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                    isActive
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : s.disabled
                      ? 'cursor-not-allowed border-slate-100 bg-slate-50 text-slate-400'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span
                    className={`inline-flex h-5 w-5 items-center justify-center rounded-md text-[11px] font-bold tabular-nums ${
                      isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {s.num}
                  </span>
                  {s.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* =============================================================== */}
        {/* STEP 1: IDENTITAS KARYAWAN & DASAR KASUS                        */}
        {/* =============================================================== */}
        {workspaceStep === 'identitas' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left Column: Employee Identity & Case Reference */}
            <div className="space-y-4 lg:col-span-7">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">1. Identitas Karyawan yang Dipanggil</h3>
                    <p className="text-xs text-slate-500">
                      Pilih dari Master Pegawai agar data NIP, jabatan, unit kerja, dan akses Portal Karyawan terhubung otomatis.
                    </p>
                  </div>
                </div>

                {canEdit && employees.length > 0 && (
                  <div className="mt-4">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Cari &amp; Pilih dari Master Pegawai ({employees.length} pegawai)
                    </label>
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={employeeSearch}
                        onChange={(e) => setEmployeeSearch(e.target.value)}
                        placeholder="Ketik nama pegawai, NIP, jabatan, atau unit kerja..."
                        className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
                      />
                    </div>
                    {employeeSearch.trim() !== '' && (
                      <div className="mt-1.5 max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white divide-y divide-slate-100">
                        {filteredEmployeeSuggestions.length > 0 ? (
                          filteredEmployeeSuggestions.map((emp) => (
                            <button
                              key={emp.id}
                              type="button"
                              onClick={() => handleSelectEmployee(emp)}
                              className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs hover:bg-slate-50"
                            >
                              <div>
                                <div className="font-semibold text-slate-900">{emp.fullName}</div>
                                <div className="text-[11px] text-slate-500">
                                  {emp.position || '-'} · {emp.unitName || '-'}
                                </div>
                              </div>
                              <span className="shrink-0 font-mono text-[11px] text-slate-500 tabular-nums">
                                {emp.nip || '-'}
                              </span>
                            </button>
                          ))
                        ) : (
                          <div className="px-3 py-2 text-xs text-slate-500">
                            Pegawai tidak ditemukan. Anda tetap dapat mengisi identitas secara manual di bawah.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Nama Lengkap *</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeCase.subjectName}
                      onChange={(e) => patchCase({ subjectName: e.target.value })}
                      placeholder="Nama lengkap karyawan"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">NIP / Nomor Pegawai</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeCase.subjectNip}
                      onChange={(e) => patchCase({ subjectNip: e.target.value })}
                      placeholder="Nomor Induk Pegawai"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Jabatan</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeCase.subjectPosition}
                      onChange={(e) => patchCase({ subjectPosition: e.target.value })}
                      placeholder="Contoh: Staf Penagihan"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Unit Kerja / Bagian</label>
                    <input
                      type="text"
                      list="clarification-unit-list"
                      disabled={!canEdit}
                      value={activeCase.subjectUnitName}
                      onChange={(e) => patchCase({ subjectUnitName: e.target.value })}
                      placeholder="Contoh: Unit Pelayanan Rao"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                    />
                    <datalist id="clarification-unit-list">
                      {units.map((u) => (
                        <option key={u.id} value={u.name} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Status Kepegawaian</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeCase.subjectEmploymentStatus || ''}
                      onChange={(e) => patchCase({ subjectEmploymentStatus: e.target.value })}
                      placeholder="Pegawai Tetap / Kontrak / Honorer"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">No. Telepon / HP</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeCase.subjectPhone || ''}
                      onChange={(e) => patchCase({ subjectPhone: e.target.value })}
                      placeholder="08xxxxxxxxxx"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Alamat Domisili</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeCase.subjectAddress || ''}
                      onChange={(e) => patchCase({ subjectAddress: e.target.value })}
                      placeholder="Alamat lengkap karyawan (opsional)"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="border-b border-slate-200 pb-3 text-sm font-bold text-slate-900">
                  2. Sumber &amp; Pokok Permasalahan Klarifikasi
                </h3>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Sumber Kasus</label>
                    <select
                      disabled={!canEdit}
                      value={activeCase.sourceType}
                      onChange={(e) =>
                        patchCase({
                          sourceType: e.target.value as ClarificationSourceType,
                          sourceRefId: '',
                        })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                    >
                      {(Object.keys(CLARIFICATION_SOURCE_LABELS) as ClarificationSourceType[]).map((k) => (
                        <option key={k} value={k}>
                          {CLARIFICATION_SOURCE_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Tautkan Data Lintas Modul (Opsional)
                    </label>
                    {activeCase.sourceType === 'WBS' && (
                      <select
                        disabled={!canEdit}
                        value={activeCase.sourceRefId || ''}
                        onChange={(e) => handleSelectCrossModuleRef(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                      >
                        <option value="">-- Pilih Tiket WBS --</option>
                        {wbsReports.map((w) => (
                          <option key={w.id} value={w.id}>
                            {w.ticketNumber} — {w.title}
                          </option>
                        ))}
                      </select>
                    )}
                    {activeCase.sourceType === 'AUDIT_REGULER' && (
                      <select
                        disabled={!canEdit}
                        value={activeCase.sourceRefId || ''}
                        onChange={(e) => handleSelectCrossModuleRef(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                      >
                        <option value="">-- Pilih Surat Tugas Audit --</option>
                        {assignments.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.letterNumber} — {a.objectName}
                          </option>
                        ))}
                      </select>
                    )}
                    {activeCase.sourceType === 'TEMUAN_5C' && (
                      <select
                        disabled={!canEdit}
                        value={activeCase.sourceRefId || ''}
                        onChange={(e) => handleSelectCrossModuleRef(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                      >
                        <option value="">-- Pilih Temuan 5C --</option>
                        {findings.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.findingNumber} — {f.title}
                          </option>
                        ))}
                      </select>
                    )}
                    {activeCase.sourceType === 'AUDIT_INVESTIGATIF' && (
                      <select
                        disabled={!canEdit}
                        value={activeCase.sourceRefId || ''}
                        onChange={(e) => handleSelectCrossModuleRef(e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                      >
                        <option value="">-- Pilih Kasus Investigasi --</option>
                        {investigations.map((inv) => (
                          <option key={inv.id} value={inv.id}>
                            {inv.caseNumber} — {inv.title}
                          </option>
                        ))}
                      </select>
                    )}
                    {(activeCase.sourceType === 'DISIPLIN_SDM' || activeCase.sourceType === 'LAINNYA') && (
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={activeCase.sourceRefNumber || ''}
                        onChange={(e) => patchCase({ sourceRefNumber: e.target.value })}
                        placeholder="No. surat disposisi / memo internal"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                      />
                    )}
                  </div>

                  {activeCase.sourceType !== 'DISIPLIN_SDM' && activeCase.sourceType !== 'LAINNYA' && (
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Nomor Referensi (WBS / ST / Temuan / Kasus)
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={activeCase.sourceRefNumber || ''}
                        onChange={(e) => patchCase({ sourceRefNumber: e.target.value })}
                        placeholder="Contoh: WBS-2026-165638 / ST-WBS/001/SPI/2026"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 disabled:bg-slate-50"
                      />
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Pokok Permasalahan / Dugaan yang Diklarifikasi *
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeCase.topicTitle}
                      onChange={(e) => patchCase({ topicTitle: e.target.value })}
                      placeholder="Contoh: Dugaan Penundaan Penyetoran Dana Tagihan Pelanggan Unit Pelayanan Rao"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Ringkasan Kronologi &amp; Materi Klarifikasi
                    </label>
                    <textarea
                      rows={4}
                      disabled={!canEdit}
                      value={activeCase.allegationSummary}
                      onChange={(e) => patchCase({ allegationSummary: e.target.value })}
                      placeholder="Uraikan secara objektif pokok peristiwa, rentang waktu, dokumen/transaksi yang akan dikonfirmasi kepada karyawan..."
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                    />
                  </div>
                </div>
              </div>

              {/* 2B. Keterkaitan Surat Perintah Tugas (SPT) */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                      <FileBadge className="h-4 w-4 text-slate-700" />
                      2B. Keterkaitan Surat Perintah Tugas (SPT)
                    </h3>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Tautkan Surat Tugas Audit Reguler atau Surat Tugas WBS sebagai dasar hukum Surat Pemanggilan, BAK, dan LHI.
                    </p>
                  </div>
                  {canEdit && activeCase.assignmentNumber && (
                    <button
                      type="button"
                      onClick={handleSyncTeamAndLegalFromAssignment}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Sinkronkan Tim &amp; Dasar Hukum dari SPT
                    </button>
                  )}
                </div>

                <div className="mt-4 space-y-3">
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: 'AUDIT_ASSIGNMENT', label: `Surat Tugas Audit (${assignments.length})` },
                        { id: 'WBS_ASSIGNMENT', label: `Surat Tugas WBS (${wbsAssignments.length})` },
                        { id: 'MANUAL', label: 'Input Manual SPT' },
                      ] as const
                    ).map((opt) => {
                      const active = (activeCase.assignmentSource || 'MANUAL') === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={!canEdit}
                          onClick={() => handleSelectAssignment(opt.id, '')}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          } disabled:opacity-60`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  {activeCase.assignmentSource === 'AUDIT_ASSIGNMENT' && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Pilih Surat Perintah Tugas (Audit Reguler)
                      </label>
                      <select
                        disabled={!canEdit}
                        value={activeCase.assignmentId || ''}
                        onChange={(e) => handleSelectAssignment('AUDIT_ASSIGNMENT', e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                      >
                        <option value="">-- Pilih Surat Tugas Audit --</option>
                        {assignments.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.letterNumber} — {a.objectName} ({a.unitName})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {activeCase.assignmentSource === 'WBS_ASSIGNMENT' && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Pilih Surat Perintah Tugas Penanganan WBS
                      </label>
                      <select
                        disabled={!canEdit}
                        value={activeCase.assignmentId || ''}
                        onChange={(e) => handleSelectAssignment('WBS_ASSIGNMENT', e.target.value)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                      >
                        <option value="">-- Pilih Surat Tugas WBS --</option>
                        {wbsAssignments.map((wa) => (
                          <option key={wa.id} value={wa.id}>
                            {wa.letterNumber} — {wa.assignmentTitle} (Tiket: {wa.ticketNumber})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Nomor Surat Perintah Tugas (SPT)
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={activeCase.assignmentNumber || ''}
                        onChange={(e) => patchCase({ assignmentNumber: e.target.value })}
                        placeholder="Contoh: ST-WBS/001/SPI/2026 atau 005/ST/SPI/2026"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 disabled:bg-slate-50"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Tanggal Surat Perintah Tugas
                      </label>
                      <input
                        type="date"
                        disabled={!canEdit}
                        value={activeCase.assignmentDate || ''}
                        onChange={(e) => patchCase({ assignmentDate: e.target.value })}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 tabular-nums disabled:bg-slate-50"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Judul / Objek Penugasan dalam SPT
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={activeCase.assignmentTitle || ''}
                        onChange={(e) => patchCase({ assignmentTitle: e.target.value })}
                        placeholder="Contoh: Audit Investigatif Dugaan Penahanan Dana Penagihan Unit Rao"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                      />
                    </div>
                  </div>

                  {(activeCase.assignmentSupervisor ||
                    activeCase.assignmentTeamLeader ||
                    activeCase.assignmentTeamMembers) && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-[11px] text-slate-700">
                      <div className="font-semibold text-slate-900">Susunan Tim dari SPT Terpilih:</div>
                      <div className="mt-1 grid grid-cols-1 gap-1 sm:grid-cols-3">
                        <div>Pengendali Mutu: <strong>{activeCase.assignmentSupervisor || '-'}</strong></div>
                        <div>Ketua Tim: <strong>{activeCase.assignmentTeamLeader || '-'}</strong></div>
                        <div>Anggota: <strong>{activeCase.assignmentTeamMembers || '-'}</strong></div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right Column: Legal Bases, Examiners, Signatory, CC */}
            <div className="space-y-4 lg:col-span-5">
              {/* Examiners */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <h3 className="text-sm font-bold text-slate-900">3. Tim Pemeriksa / Pengklarifikasi</h3>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() =>
                        patchCase({
                          examiners: [
                            ...activeCase.examiners,
                            {
                              id: `ex_${Date.now()}`,
                              name: '',
                              nip: '',
                              position: 'Auditor Intern SPI',
                              roleInTeam: 'Anggota Pemeriksa',
                            },
                          ],
                        })
                      }
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tambah
                    </button>
                  )}
                </div>

                <div className="mt-3 space-y-2.5">
                  {activeCase.examiners.map((ex, idx) => (
                    <div key={ex.id} className="rounded-lg border border-slate-200 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-500">Pemeriksa #{idx + 1}</span>
                        {canEdit && activeCase.examiners.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              patchCase({
                                examiners: activeCase.examiners.filter((x) => x.id !== ex.id),
                              })
                            }
                            className="text-rose-600 hover:text-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={ex.name}
                          onChange={(e) =>
                            patchCase({
                              examiners: activeCase.examiners.map((x) =>
                                x.id === ex.id ? { ...x, name: e.target.value } : x
                              ),
                            })
                          }
                          placeholder="Nama Pemeriksa"
                          className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs disabled:bg-slate-50"
                        />
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={ex.nip}
                          onChange={(e) =>
                            patchCase({
                              examiners: activeCase.examiners.map((x) =>
                                x.id === ex.id ? { ...x, nip: e.target.value } : x
                              ),
                            })
                          }
                          placeholder="NIP"
                          className="rounded-md border border-slate-200 px-2.5 py-1.5 font-mono text-xs disabled:bg-slate-50"
                        />
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={ex.position}
                          onChange={(e) =>
                            patchCase({
                              examiners: activeCase.examiners.map((x) =>
                                x.id === ex.id ? { ...x, position: e.target.value } : x
                              ),
                            })
                          }
                          placeholder="Jabatan"
                          className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs disabled:bg-slate-50"
                        />
                        <select
                          disabled={!canEdit}
                          value={ex.roleInTeam}
                          onChange={(e) =>
                            patchCase({
                              examiners: activeCase.examiners.map((x) =>
                                x.id === ex.id
                                  ? { ...x, roleInTeam: e.target.value as ClarificationExaminer['roleInTeam'] }
                                  : x
                              ),
                            })
                          }
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-50"
                        >
                          {EXAMINER_ROLE_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Pejabat Penandatangan */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="border-b border-slate-200 pb-3 text-sm font-bold text-slate-900">
                  4. Pejabat Penandatangan Surat &amp; Pengesahan BAK
                </h3>
                <div className="mt-3 space-y-2.5">
                  {signatories.length > 0 && canEdit && (
                    <select
                      value={activeCase.signatoryHeadId || ''}
                      onChange={(e) => {
                        const found = signatories.find((s) => s.id === e.target.value);
                        if (found) {
                          patchCase({
                            signatoryHeadId: found.id,
                            signatoryHeadName: found.name,
                            signatoryHeadNip: found.nip,
                            signatoryHeadPosition: found.position,
                          });
                        }
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                    >
                      <option value="">-- Pilih dari Master Pejabat Penandatangan --</option>
                      {signatories.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} — {s.position}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={activeCase.signatoryHeadName}
                    onChange={(e) => patchCase({ signatoryHeadName: e.target.value })}
                    placeholder="Nama Pejabat"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-50"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeCase.signatoryHeadNip}
                      onChange={(e) => patchCase({ signatoryHeadNip: e.target.value })}
                      placeholder="NIP Pejabat"
                      className="rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs disabled:bg-slate-50"
                    />
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeCase.signatoryHeadPosition}
                      onChange={(e) => patchCase({ signatoryHeadPosition: e.target.value })}
                      placeholder="Jabatan Pejabat"
                      className="rounded-lg border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-50"
                    />
                  </div>
                </div>
              </div>

              {/* Dasar Hukum */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <h3 className="text-sm font-bold text-slate-900">5. Dasar Hukum &amp; Penugasan</h3>
                  {canEdit && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => patchCase({ legalBases: [...DEFAULT_LEGAL_BASES] })}
                        className="whitespace-nowrap rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        Reset Default
                      </button>
                      <button
                        type="button"
                        onClick={() => patchCase({ legalBases: [...activeCase.legalBases, ''] })}
                        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Plus className="h-3 w-3" />
                        Butir
                      </button>
                    </div>
                  )}
                </div>
                <div className="mt-3 space-y-2">
                  {activeCase.legalBases.map((basis, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="mt-2 w-5 shrink-0 text-right font-mono text-[11px] text-slate-400 tabular-nums">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={basis}
                        onChange={(e) => {
                          const next = [...activeCase.legalBases];
                          next[idx] = e.target.value;
                          patchCase({ legalBases: next });
                        }}
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 disabled:bg-slate-50"
                      />
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() =>
                            patchCase({ legalBases: activeCase.legalBases.filter((_, i) => i !== idx) })
                          }
                          className="mt-1.5 shrink-0 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {/* Tembusan */}
                <div className="mt-4 border-t border-slate-200 pt-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800">Tembusan Surat Pemanggilan</label>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => patchCase({ ccRecipients: [...(activeCase.ccRecipients || []), ''] })}
                        className="text-xs font-semibold text-slate-700 hover:text-slate-900"
                      >
                        + Tambah Tembusan
                      </button>
                    )}
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {(activeCase.ccRecipients || []).map((cc, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={cc}
                          onChange={(e) => {
                            const next = [...(activeCase.ccRecipients || [])];
                            next[idx] = e.target.value;
                            patchCase({ ccRecipients: next });
                          }}
                          placeholder="Pihak penerima tembusan"
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 disabled:bg-slate-50"
                        />
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              patchCase({
                                ccRecipients: (activeCase.ccRecipients || []).filter((_, i) => i !== idx),
                              })
                            }
                            className="shrink-0 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {canEdit && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await persistCase(activeCase);
                      if (ok) setWorkspaceStep('pemanggilan');
                    }}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Simpan &amp; Lanjut ke Surat Pemanggilan →
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* =============================================================== */}
        {/* STEP 2: SURAT PEMANGGILAN KLARIFIKASI (PANGGILAN I / II / III)  */}
        {/* =============================================================== */}
        {workspaceStep === 'pemanggilan' && activeSummon && (
          <div className="space-y-4">
            {/* Always-Visible 3-Stage Summon Escalation Stepper (Panggilan I -> II -> III Terakhir) */}
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-col gap-3 border-b border-slate-200 pb-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Tahapan Eskalasi Pemanggilan Karyawan (I → II → III Terakhir)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Kelola penerbitan Surat Pemanggilan Pertama, Kedua, hingga Pemanggilan Terakhir secara berjenjang.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowSummonPreview((v) => !v)}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {showSummonPreview ? 'Tutup Pratinjau' : 'Pratinjau Surat'}
                  </button>
                  <button
                    type="button"
                    onClick={() => printSummonLetterPdf(activeCase, activeSummon, branding, headSig)}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5 text-emerald-600" />
                    Cetak PDF + Tanda Terima
                  </button>
                  <button
                    type="button"
                    onClick={() => exportSummonLetterWord(activeCase, activeSummon, branding, headSig)}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5 text-sky-600" />
                    Unduh Word (.doc)
                  </button>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                {([1, 2, 3] as const).map((stageNum) => {
                  const stageRecord = activeCase.summons.find((s) => s.stage === stageNum);
                  const isSelected = activeSummon.stage === stageNum;
                  const stage1Exists = activeCase.summons.some((s) => s.stage === 1);
                  const stage2Exists = activeCase.summons.some((s) => s.stage === 2);
                  const canIssueThisStage =
                    canEdit &&
                    !stageRecord &&
                    ((stageNum === 2 && stage1Exists) || (stageNum === 3 && stage2Exists));

                  const stageTitle =
                    stageNum === 1
                      ? 'Tahap I — Pemanggilan Pertama'
                      : stageNum === 2
                      ? 'Tahap II — Pemanggilan Kedua'
                      : 'Tahap III — Pemanggilan Terakhir (Final)';

                  return (
                    <div
                      key={stageNum}
                      onClick={() => {
                        if (stageRecord) setActiveSummonStage(stageNum);
                      }}
                      className={`rounded-xl border p-3.5 transition-colors ${
                        stageRecord ? 'cursor-pointer' : ''
                      } ${
                        isSelected
                          ? stageNum === 3
                            ? 'border-rose-600 bg-rose-50/70'
                            : stageNum === 2
                            ? 'border-amber-500 bg-amber-50/70'
                            : 'border-slate-900 bg-slate-900 text-white'
                          : stageRecord
                          ? 'border-slate-200 bg-white hover:bg-slate-50'
                          : 'border-dashed border-slate-300 bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div
                            className={`text-xs font-bold ${
                              isSelected && stageNum === 1
                                ? 'text-white'
                                : stageNum === 3
                                ? 'text-rose-800'
                                : stageNum === 2
                                ? 'text-amber-900'
                                : 'text-slate-900'
                            }`}
                          >
                            {stageTitle}
                          </div>
                          {stageRecord ? (
                            <div
                              className={`mt-1 truncate font-mono text-[11px] tabular-nums ${
                                isSelected && stageNum === 1 ? 'text-slate-200' : 'text-slate-600'
                              }`}
                            >
                              {stageRecord.letterNumber}
                            </div>
                          ) : (
                            <div className="mt-1 text-[11px] text-slate-500">Belum diterbitkan</div>
                          )}
                        </div>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            stageRecord
                              ? isSelected && stageNum === 1
                                ? 'bg-white/20 text-white'
                                : stageNum === 3
                                ? 'bg-rose-100 text-rose-800'
                                : stageNum === 2
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                              : 'bg-slate-200/70 text-slate-500'
                          }`}
                        >
                          {stageRecord ? stageRecord.attendanceStatus : 'Belum Aktif'}
                        </span>
                      </div>

                      {stageRecord ? (
                        <div
                          className={`mt-2 text-[11px] tabular-nums ${
                            isSelected && stageNum === 1 ? 'text-slate-200' : 'text-slate-500'
                          }`}
                        >
                          Jadwal: {formatIndonesianDate(stageRecord.scheduledDate)} · {stageRecord.scheduledTime}
                        </div>
                      ) : canIssueThisStage ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEscalateSummon(stageNum as 2 | 3);
                          }}
                          className={`mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                            stageNum === 3
                              ? 'border-rose-300 bg-rose-600 text-white hover:bg-rose-700'
                              : 'border-amber-300 bg-amber-500 text-white hover:bg-amber-600'
                          }`}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {stageNum === 2 ? 'Terbitkan Pemanggilan II' : 'Terbitkan Pemanggilan Terakhir'}
                        </button>
                      ) : (
                        <div className="mt-2.5 text-[11px] italic text-slate-400">
                          {stageNum === 3
                            ? 'Terbitkan Pemanggilan II terlebih dahulu.'
                            : 'Menunggu Pemanggilan I.'}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Summon Letter Fields */}
              <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
                <h3 className="border-b border-slate-200 pb-3 text-sm font-bold text-slate-900">
                  Rincian Surat Pemanggilan {getStageRoman(activeSummon.stage)}
                </h3>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Nomor Surat Pemanggilan</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeSummon.letterNumber}
                      onChange={(e) => patchActiveSummon({ letterNumber: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Tanggal Surat</label>
                    <input
                      type="date"
                      disabled={!canEdit}
                      value={activeSummon.letterDate}
                      onChange={(e) => patchActiveSummon({ letterDate: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 tabular-nums disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Sifat Surat</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeSummon.sifat}
                      onChange={(e) => patchActiveSummon({ sifat: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Lampiran</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeSummon.lampiran}
                      onChange={(e) => patchActiveSummon({ lampiran: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Perihal Surat</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeSummon.perihal}
                      onChange={(e) => patchActiveSummon({ perihal: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                    />
                  </div>

                  {activeCase.assignmentNumber && (
                    <div className="sm:col-span-2 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs text-sky-900">
                      <strong>Dasar Surat Perintah Tugas (SPT):</strong>{' '}
                      <span className="font-mono font-semibold">{activeCase.assignmentNumber}</span>
                      {activeCase.assignmentDate ? ` (${formatIndonesianDate(activeCase.assignmentDate)})` : ''}
                      {activeCase.assignmentTitle ? ` — ${activeCase.assignmentTitle}` : ''}
                    </div>
                  )}

                  {activeSummon.stage > 1 && (
                    <div className="sm:col-span-2 space-y-2 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
                      <label className="block text-xs font-bold text-amber-900">
                        Alasan Eskalasi / Dasar Penerbitan Pemanggilan {activeSummon.stage === 2 ? 'II (Kedua)' : 'III (Terakhir / Final)'}
                      </label>
                      <textarea
                        rows={2}
                        disabled={!canEdit}
                        value={activeSummon.escalationReason || ''}
                        onChange={(e) => patchActiveSummon({ escalationReason: e.target.value })}
                        placeholder="Jelaskan ketidakhadiran / alasan penerbitan pemanggilan lanjutan ini..."
                        className="w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                      />
                      {activeSummon.previousSummonRefs && activeSummon.previousSummonRefs.length > 0 && (
                        <div className="text-[11px] text-amber-900">
                          <span className="font-semibold">Rujukan Pemanggilan Sebelumnya:</span>
                          <ul className="mt-1 list-disc space-y-0.5 pl-4">
                            {activeSummon.previousSummonRefs.map((ref, idx) => (
                              <li key={idx}>{ref}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {activeSummon.stage === 3 && (
                        <div className="flex items-start gap-2 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-800">
                          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>
                            <strong>Pemanggilan Terakhir (Final):</strong> Apabila karyawan tetap tidak hadir tanpa alasan sah, SPI menerbitkan Berita Acara Ketidakhadiran dan melanjutkan pemeriksaan/LHI berdasarkan alat bukti &amp; saksi (Pasal 59 ayat (2) Perdir No. 01/2023).
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Tanggal Jadwal Klarifikasi</label>
                    <input
                      type="date"
                      disabled={!canEdit}
                      value={activeSummon.scheduledDate}
                      onChange={(e) => patchActiveSummon({ scheduledDate: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 tabular-nums disabled:bg-slate-50"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">
                      {formatIndonesianDayName(activeSummon.scheduledDate)}, {formatIndonesianDate(activeSummon.scheduledDate)}
                    </p>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Pukul / Jam</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeSummon.scheduledTime}
                      onChange={(e) => patchActiveSummon({ scheduledTime: e.target.value })}
                      placeholder="09:00 WIB"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 tabular-nums disabled:bg-slate-50"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Tempat / Lokasi Klarifikasi</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeSummon.location}
                      onChange={(e) => patchActiveSummon({ location: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Agenda / Materi yang Akan Diklarifikasi
                    </label>
                    <textarea
                      rows={3}
                      disabled={!canEdit}
                      value={activeSummon.agendaSummary}
                      onChange={(e) => patchActiveSummon({ agendaSummary: e.target.value })}
                      placeholder="Kosongkan untuk otomatis memakai Ringkasan Kronologi Kasus."
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                    />
                  </div>
                </div>

                {/* Required Documents */}
                <div className="mt-4 border-t border-slate-200 pt-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-800">
                      Dokumen / Bukti Pendukung yang Wajib Dibawa Karyawan
                    </label>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() =>
                          patchActiveSummon({
                            requiredDocuments: [...activeSummon.requiredDocuments, ''],
                          })
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-900"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Tambah Dokumen
                      </button>
                    )}
                  </div>
                  <div className="mt-2 space-y-2">
                    {activeSummon.requiredDocuments.map((d, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="w-5 shrink-0 text-right font-mono text-[11px] text-slate-400 tabular-nums">
                          {idx + 1}.
                        </span>
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={d}
                          onChange={(e) => {
                            const next = [...activeSummon.requiredDocuments];
                            next[idx] = e.target.value;
                            patchActiveSummon({ requiredDocuments: next });
                          }}
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 disabled:bg-slate-50"
                        />
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              patchActiveSummon({
                                requiredDocuments: activeSummon.requiredDocuments.filter((_, i) => i !== idx),
                              })
                            }
                            className="shrink-0 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Delivery & Attendance Tracking */}
              <div className="space-y-4 lg:col-span-5">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <h3 className="border-b border-slate-200 pb-3 text-sm font-bold text-slate-900">
                    Penyampaian Surat &amp; Kehadiran Karyawan
                  </h3>
                  <div className="mt-4 space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Metode Penyampaian</label>
                      <select
                        disabled={!canEdit}
                        value={activeSummon.deliveryMethod}
                        onChange={(e) =>
                          patchActiveSummon({ deliveryMethod: e.target.value as SummonDeliveryMethod })
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                      >
                        {DELIVERY_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Tanggal Diterima</label>
                        <input
                          type="date"
                          disabled={!canEdit}
                          value={activeSummon.deliveredDate || ''}
                          onChange={(e) => patchActiveSummon({ deliveredDate: e.target.value })}
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs tabular-nums disabled:bg-slate-50"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Diterima Oleh</label>
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={activeSummon.receivedBy || ''}
                          onChange={(e) => patchActiveSummon({ receivedBy: e.target.value })}
                          placeholder="Nama penerima"
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-50"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Status Kehadiran</label>
                      <select
                        disabled={!canEdit}
                        value={activeSummon.attendanceStatus}
                        onChange={(e) =>
                          patchActiveSummon({ attendanceStatus: e.target.value as SummonAttendanceStatus })
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 disabled:bg-slate-50"
                      >
                        {ATTENDANCE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Catatan Kehadiran / Alasan Izin / Penolakan
                      </label>
                      <textarea
                        rows={3}
                        disabled={!canEdit}
                        value={activeSummon.attendanceNote || ''}
                        onChange={(e) => patchActiveSummon({ attendanceNote: e.target.value })}
                        placeholder="Catat jam kehadiran aktual, surat keterangan sakit/izin, atau berita penolakan..."
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                      />
                    </div>
                  </div>

                  {canEdit && (
                    <div className="mt-4 flex flex-col gap-2 border-t border-slate-200 pt-4">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handleIssueOrUpdateSummon}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Simpan &amp; Terbitkan Status Panggilan
                      </button>

                      {activeSummon.attendanceStatus === 'Hadir' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await handleIssueOrUpdateSummon();
                            setWorkspaceStep('pelaksanaan');
                          }}
                          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          Karyawan Hadir — Lanjut ke Tanya-Jawab &amp; BAK →
                        </button>
                      )}

                      {activeSummon.stage === 1 &&
                        !activeCase.summons.some((s) => s.stage === 2) &&
                        (activeSummon.attendanceStatus === 'Tidak Hadir (Izin/Sakit)' ||
                          activeSummon.attendanceStatus === 'Tidak Hadir (Tanpa Keterangan)' ||
                          activeSummon.attendanceStatus === 'Menolak Hadir') && (
                          <button
                            type="button"
                            onClick={() => handleEscalateSummon(2)}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-300 bg-amber-500 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-amber-600"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Karyawan Tidak Hadir — Terbitkan Pemanggilan II →
                          </button>
                        )}

                      {activeSummon.stage === 2 &&
                        !activeCase.summons.some((s) => s.stage === 3) &&
                        (activeSummon.attendanceStatus === 'Tidak Hadir (Izin/Sakit)' ||
                          activeSummon.attendanceStatus === 'Tidak Hadir (Tanpa Keterangan)' ||
                          activeSummon.attendanceStatus === 'Menolak Hadir') && (
                          <button
                            type="button"
                            onClick={() => handleEscalateSummon(3)}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-rose-600 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-rose-700"
                          >
                            <ShieldAlert className="h-3.5 w-3.5" />
                            Tidak Hadir Panggilan II — Terbitkan Pemanggilan Terakhir (III) →
                          </button>
                        )}

                      {activeSummon.stage === 3 &&
                        (activeSummon.attendanceStatus === 'Tidak Hadir (Tanpa Keterangan)' ||
                          activeSummon.attendanceStatus === 'Menolak Hadir' ||
                          activeSummon.attendanceStatus === 'Tidak Hadir (Izin/Sakit)') && (
                          <button
                            type="button"
                            onClick={async () => {
                              await handleIssueOrUpdateSummon();
                              patchBak({ subjectSignatureStatus: 'Tidak Hadir (Tanpa Keterangan)' });
                              setWorkspaceStep('bak');
                            }}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                          >
                            <AlertTriangle className="h-3.5 w-3.5" />
                            Lanjut Susun Berita Acara Ketidakhadiran (Final) →
                          </button>
                        )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Inline Live Preview of Summon Letter */}
            {showSummonPreview && (
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3">
                  <h4 className="text-sm font-bold text-slate-900">
                    Pratinjau Surat Pemanggilan {getStageRoman(activeSummon.stage)} &amp; Tanda Terima
                  </h4>
                  <button
                    type="button"
                    onClick={() => printSummonLetterPdf(activeCase, activeSummon, branding, headSig)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Cetak PDF Sekarang
                  </button>
                </div>
                <div className="mx-auto max-w-3xl rounded-lg border border-slate-200 bg-white p-8 font-serif text-[13px] leading-relaxed text-slate-900">
                  <div className="border-b-2 border-slate-900 pb-3 text-center">
                    <div className="text-sm font-bold uppercase">{branding.institutionName}</div>
                    <div className="text-xs font-bold uppercase">SATUAN PENGAWASAN INTERN (SPI)</div>
                    <div className="text-[11px] text-slate-600">{branding.address}</div>
                  </div>
                  {activeSummon.stage === 2 && (
                    <div className="mt-3 rounded border border-amber-400 bg-amber-50 px-3 py-1.5 text-center font-sans text-xs font-bold uppercase text-amber-900">
                      PEMANGGILAN KLARIFIKASI II (KEDUA)
                    </div>
                  )}
                  {activeSummon.stage === 3 && (
                    <div className="mt-3 rounded border-2 border-rose-600 bg-rose-50 px-3 py-1.5 text-center font-sans text-xs font-bold uppercase text-rose-800">
                      PEMANGGILAN KLARIFIKASI III (TERAKHIR / FINAL)
                    </div>
                  )}
                  <div className="mt-4 flex justify-between text-xs">
                    <div>
                      <div>Nomor: <strong>{activeSummon.letterNumber}</strong></div>
                      <div>Sifat: <strong>{activeSummon.sifat}</strong></div>
                      <div>Lampiran: {activeSummon.lampiran}</div>
                      <div>Hal: <strong>{activeSummon.perihal}</strong></div>
                      {activeCase.assignmentNumber && (
                        <div>
                          Dasar SPT: <strong>{activeCase.assignmentNumber}</strong>
                          {activeCase.assignmentDate ? ` (${formatIndonesianDate(activeCase.assignmentDate)})` : ''}
                        </div>
                      )}
                    </div>
                    <div className="text-right">Lubuk Sikaping, {formatIndonesianDate(activeSummon.letterDate)}</div>
                  </div>
                  <div className="mt-4 text-xs">
                    Kepada Yth. <strong>Sdr/i. {activeCase.subjectName}</strong><br />
                    NIP: {activeCase.subjectNip || '-'} | {activeCase.subjectPosition || '-'} ({activeCase.subjectUnitName || '-'})
                  </div>
                  <p className="mt-4 text-justify">
                    Sehubungan dengan pelaksanaan tugas pemeriksaan oleh Satuan Pengawasan Intern (SPI)
                    {activeCase.assignmentNumber
                      ? ` berdasarkan Surat Perintah Tugas Nomor ${activeCase.assignmentNumber}`
                      : ''}
                    , dengan ini kami mengharap kehadiran Saudara/i secara pribadi terkait pokok permasalahan{' '}
                    <strong>"{activeCase.topicTitle}"</strong> pada:
                  </p>
                  {activeSummon.stage > 1 && activeSummon.escalationReason && (
                    <div className="mt-2 rounded border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                      <strong>Dasar Pemanggilan Lanjutan:</strong> {activeSummon.escalationReason}
                    </div>
                  )}
                  <div className="mt-3 rounded border border-slate-300 p-3 text-xs">
                    <div><strong>Hari / Tanggal:</strong> {formatIndonesianDayName(activeSummon.scheduledDate)}, {formatIndonesianDate(activeSummon.scheduledDate)}</div>
                    <div><strong>Pukul:</strong> {activeSummon.scheduledTime} s.d. selesai</div>
                    <div><strong>Tempat:</strong> {activeSummon.location}</div>
                    <div><strong>Agenda:</strong> {activeSummon.agendaSummary || activeCase.allegationSummary || activeCase.topicTitle}</div>
                  </div>
                  <div className="mt-6 flex justify-end text-xs">
                    <div className="w-64 text-center">
                      <div>Lubuk Sikaping, {formatIndonesianDate(activeSummon.letterDate)}</div>
                      <div className="mt-0.5 font-bold">
                        {activeCase.signatoryHeadPosition || 'Kepala Satuan Pengawasan Intern'}
                      </div>
                      <div className="h-16" aria-label="Ruang Tanda Tangan Manual" />
                      <div className="font-bold underline">
                        {activeCase.signatoryHeadName || 'Kepala Satuan Pengawasan Intern'}
                      </div>
                      <div>NIP. {activeCase.signatoryHeadNip || '-'}</div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* =============================================================== */}
        {/* STEP 3: PELAKSANAAN KLARIFIKASI, TANYA-JAWAB, BUKTI & SAKSI     */}
        {/* =============================================================== */}
        {workspaceStep === 'pelaksanaan' && (
          <div className="space-y-4">
            {/* Session Info */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h3 className="border-b border-slate-200 pb-3 text-sm font-bold text-slate-900">
                1. Waktu, Tempat &amp; Pernyataan Kesiapan Klarifikasi
              </h3>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Tanggal Pelaksanaan</label>
                  <input
                    type="date"
                    disabled={!canEdit}
                    value={activeCase.bak.bakDate}
                    onChange={(e) => patchBak({ bakDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs tabular-nums disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Waktu Mulai (WIB)</label>
                  <input
                    type="time"
                    disabled={!canEdit}
                    value={activeCase.bak.startTime}
                    onChange={(e) => patchBak({ startTime: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs tabular-nums disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Waktu Selesai (WIB)</label>
                  <input
                    type="time"
                    disabled={!canEdit}
                    value={activeCase.bak.endTime}
                    onChange={(e) => patchBak({ endTime: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs tabular-nums disabled:bg-slate-50"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Lokasi Ruang Klarifikasi</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={activeCase.bak.location}
                    onChange={(e) => patchBak({ location: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-50"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Pernyataan Kesehatan &amp; Bebas Paksaan (Asas Due Process)
                  </label>
                  <textarea
                    rows={2}
                    disabled={!canEdit}
                    value={activeCase.bak.healthAndWillingnessStatement}
                    onChange={(e) => patchBak({ healthAndWillingnessStatement: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs disabled:bg-slate-50"
                  />
                </div>
              </div>
            </div>

            {/* Q&A Section */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-col gap-2 border-b border-slate-200 pb-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    2. Daftar Tanya-Jawab Klarifikasi ({activeCase.bak.qaItems.length} Butir)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Catat setiap pertanyaan Tim Pemeriksa dan jawaban langsung Pihak Terklarifikasi secara rinci dan berurutan.
                  </p>
                </div>
                {canEdit && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleLoadStandardQa}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <BookOpen className="h-3.5 w-3.5 text-sky-600" />
                      Muat 6 Pertanyaan Standar
                    </button>
                    <button
                      type="button"
                      onClick={handleAddQaRow}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tambah Pertanyaan
                    </button>
                  </div>
                )}
              </div>

              {activeCase.bak.qaItems.length === 0 ? (
                <div className="mt-4 rounded-lg border border-dashed border-slate-200 p-6 text-center">
                  <p className="text-xs text-slate-500">
                    Belum ada butir tanya-jawab tercatat. Gunakan tombol <strong>"Muat 6 Pertanyaan Standar"</strong> atau tambah pertanyaan manual.
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {activeCase.bak.qaItems.map((q, idx) => (
                    <div key={q.id} className="rounded-lg border border-slate-200 p-3.5">
                      <div className="flex items-center justify-between gap-2 pb-2">
                        <span className="font-mono text-xs font-bold text-slate-700 tabular-nums">
                          Pertanyaan #{idx + 1}
                        </span>
                        {canEdit && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveQa(idx, -1)}
                              className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                              title="Naikkan urutan"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === activeCase.bak.qaItems.length - 1}
                              onClick={() => handleMoveQa(idx, 1)}
                              className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                              title="Turunkan urutan"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                patchBak({
                                  qaItems: activeCase.bak.qaItems
                                    .filter((x) => x.id !== q.id)
                                    .map((x, i) => ({ ...x, order: i + 1 })),
                                })
                              }
                              className="rounded p-1 text-rose-600 hover:bg-rose-50"
                              title="Hapus pertanyaan"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Pertanyaan Tim Pemeriksa
                          </label>
                          <textarea
                            rows={3}
                            disabled={!canEdit}
                            value={q.question}
                            onChange={(e) =>
                              patchBak({
                                qaItems: activeCase.bak.qaItems.map((x) =>
                                  x.id === q.id ? { ...x, question: e.target.value } : x
                                ),
                              })
                            }
                            placeholder="Tulis pertanyaan pemeriksa..."
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                            Jawaban Pihak Terklarifikasi
                          </label>
                          <textarea
                            rows={3}
                            disabled={!canEdit}
                            value={q.answer}
                            onChange={(e) =>
                              patchBak({
                                qaItems: activeCase.bak.qaItems.map((x) =>
                                  x.id === q.id ? { ...x, answer: e.target.value } : x
                                ),
                              })
                            }
                            placeholder="Tulis jawaban karyawan secara objektif sesuai pernyataan..."
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                          />
                        </div>
                      </div>

                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={q.evidenceRef || ''}
                          onChange={(e) =>
                            patchBak({
                              qaItems: activeCase.bak.qaItems.map((x) =>
                                x.id === q.id ? { ...x, evidenceRef: e.target.value } : x
                              ),
                            })
                          }
                          placeholder="Ref. Kode Bukti (opsional, misal: B-001 s.d. B-013)"
                          className="rounded-md border border-slate-200 px-2.5 py-1.5 text-[11px] disabled:bg-slate-50"
                        />
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={q.ruleRef || ''}
                          onChange={(e) =>
                            patchBak({
                              qaItems: activeCase.bak.qaItems.map((x) =>
                                x.id === q.id ? { ...x, ruleRef: e.target.value } : x
                              ),
                            })
                          }
                          placeholder="Ref. Pasal / SOP (opsional, misal: Pasal 47 Perdir 01/2023)"
                          className="rounded-md border border-slate-200 px-2.5 py-1.5 text-[11px] disabled:bg-slate-50"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Evidence Confirmation Table */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    3. Daftar Konfirmasi Alat Bukti ({activeCase.bak.evidenceItems.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Dokumentasikan setiap bukti yang diperlihatkan kepada karyawan beserta status pengakuannya.
                  </p>
                </div>
                {canEdit && (
                  <button
                    type="button"
                    onClick={handleAddEvidence}
                    className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Bukti
                  </button>
                )}
              </div>

              {activeCase.bak.evidenceItems.length === 0 ? (
                <p className="mt-3 text-xs text-slate-500">Belum ada bukti yang ditambahkan.</p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {activeCase.bak.evidenceItems.map((ev) => (
                    <div key={ev.id} className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-12">
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">Kode</label>
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={ev.code}
                          onChange={(e) =>
                            patchBak({
                              evidenceItems: activeCase.bak.evidenceItems.map((x) =>
                                x.id === ev.id ? { ...x, code: e.target.value } : x
                              ),
                            })
                          }
                          className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 font-mono text-xs font-bold disabled:bg-slate-50"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">Nama / Dokumen Bukti</label>
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={ev.title}
                          onChange={(e) =>
                            patchBak({
                              evidenceItems: activeCase.bak.evidenceItems.map((x) =>
                                x.id === ev.id ? { ...x, title: e.target.value } : x
                              ),
                            })
                          }
                          placeholder="Contoh: Kwitansi Tagihan B-008"
                          className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs disabled:bg-slate-50"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">Uraian Fakta Bukti</label>
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={ev.description}
                          onChange={(e) =>
                            patchBak({
                              evidenceItems: activeCase.bak.evidenceItems.map((x) =>
                                x.id === ev.id ? { ...x, description: e.target.value } : x
                              ),
                            })
                          }
                          placeholder="Nominal, tanggal, selisih..."
                          className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs disabled:bg-slate-50"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-[11px] font-semibold text-slate-600">Tanggapan</label>
                        <select
                          disabled={!canEdit}
                          value={ev.responseStatus}
                          onChange={(e) =>
                            patchBak({
                              evidenceItems: activeCase.bak.evidenceItems.map((x) =>
                                x.id === ev.id
                                  ? { ...x, responseStatus: e.target.value as EvidenceConfirmationStatus }
                                  : x
                              ),
                            })
                          }
                          className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs disabled:bg-slate-50"
                        >
                          {EVIDENCE_RESPONSE_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex items-end gap-1.5 sm:col-span-2">
                        <div className="flex-1">
                          <label className="mb-1 block text-[11px] font-semibold text-slate-600">Catatan</label>
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={ev.notes || ''}
                            onChange={(e) =>
                              patchBak({
                                evidenceItems: activeCase.bak.evidenceItems.map((x) =>
                                  x.id === ev.id ? { ...x, notes: e.target.value } : x
                                ),
                              })
                            }
                            placeholder="Catatan"
                            className="w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs disabled:bg-slate-50"
                          />
                        </div>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              patchBak({
                                evidenceItems: activeCase.bak.evidenceItems.filter((x) => x.id !== ev.id),
                              })
                            }
                            className="mb-1 shrink-0 rounded p-1.5 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Witnesses Section (Pasal 59 ayat 2 Perdir 01/2023 compliance) */}
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-col gap-2 border-b border-slate-200 pb-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    4. Saksi &amp; Pendamping Klarifikasi ({activeCase.bak.witnesses.length})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Untuk sanksi disiplin berat (Pasal 59 ayat (2) Perdir No. 01/2023), disarankan minimal 2 (dua) orang saksi.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold tabular-nums ${
                      formalWitnessCount >= 2
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-amber-200 bg-amber-50 text-amber-700'
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Saksi Formil: {formalWitnessCount} / 2
                  </span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => handleAddWitness()}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tambah Saksi Manual
                    </button>
                  )}
                </div>
              </div>

              {canEdit && employees.length > 0 && (
                <div className="mt-3">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <input
                      type="text"
                      value={witnessSearch}
                      onChange={(e) => setWitnessSearch(e.target.value)}
                      placeholder="Cari pegawai untuk ditambahkan sebagai Saksi 1 / Saksi 2 / Atasan Langsung..."
                      className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
                    />
                  </div>
                  {filteredWitnessSuggestions.length > 0 && (
                    <div className="mt-1 max-h-40 overflow-y-auto rounded-lg border border-slate-200 divide-y divide-slate-100">
                      {filteredWitnessSuggestions.map((emp) => (
                        <button
                          key={emp.id}
                          type="button"
                          onClick={() => handleAddWitness(emp)}
                          className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-slate-50"
                        >
                          <span>
                            <strong>{emp.fullName}</strong> — {emp.position || '-'} ({emp.unitName || '-'})
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">+ Pilih</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="mt-3 space-y-2.5">
                {activeCase.bak.witnesses.map((w) => (
                  <div key={w.id} className="rounded-lg border border-slate-200 p-3">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={w.name}
                        onChange={(e) =>
                          patchBak({
                            witnesses: activeCase.bak.witnesses.map((x) =>
                              x.id === w.id ? { ...x, name: e.target.value } : x
                            ),
                          })
                        }
                        placeholder="Nama Saksi"
                        className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs sm:col-span-3 disabled:bg-slate-50"
                      />
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={w.nip}
                        onChange={(e) =>
                          patchBak({
                            witnesses: activeCase.bak.witnesses.map((x) =>
                              x.id === w.id ? { ...x, nip: e.target.value } : x
                            ),
                          })
                        }
                        placeholder="NIP"
                        className="rounded-md border border-slate-200 px-2.5 py-1.5 font-mono text-xs sm:col-span-2 disabled:bg-slate-50"
                      />
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={w.position}
                        onChange={(e) =>
                          patchBak({
                            witnesses: activeCase.bak.witnesses.map((x) =>
                              x.id === w.id ? { ...x, position: e.target.value } : x
                            ),
                          })
                        }
                        placeholder="Jabatan"
                        className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs sm:col-span-2 disabled:bg-slate-50"
                      />
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={w.unitName}
                        onChange={(e) =>
                          patchBak({
                            witnesses: activeCase.bak.witnesses.map((x) =>
                              x.id === w.id ? { ...x, unitName: e.target.value } : x
                            ),
                          })
                        }
                        placeholder="Unit Kerja"
                        className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs sm:col-span-2 disabled:bg-slate-50"
                      />
                      <select
                        disabled={!canEdit}
                        value={w.roleInSession}
                        onChange={(e) =>
                          patchBak({
                            witnesses: activeCase.bak.witnesses.map((x) =>
                              x.id === w.id
                                ? { ...x, roleInSession: e.target.value as ClarificationWitness['roleInSession'] }
                                : x
                            ),
                          })
                        }
                        className="rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs sm:col-span-2 disabled:bg-slate-50"
                      >
                        {WITNESS_ROLE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center justify-end sm:col-span-1">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              patchBak({
                                witnesses: activeCase.bak.witnesses.filter((x) => x.id !== w.id),
                              })
                            }
                            className="rounded p-1.5 text-rose-600 hover:bg-rose-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={2}
                        disabled={!canEdit}
                        value={w.statementSummary}
                        onChange={(e) =>
                          patchBak({
                            witnesses: activeCase.bak.witnesses.map((x) =>
                              x.id === w.id ? { ...x, statementSummary: e.target.value } : x
                            ),
                          })
                        }
                        placeholder="Ringkasan keterangan saksi terkait kejadian/fakta yang diklarifikasi..."
                        className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs sm:col-span-12 disabled:bg-slate-50"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {canEdit && (
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    const nextStatus: ClarificationStatus =
                      activeCase.status === 'BAK_FINAL' || activeCase.status === 'TIDAK_HADIR_FINAL'
                        ? activeCase.status
                        : 'BAK_DRAFT';
                    const ok = await persistCase({ ...activeCase, status: nextStatus });
                    if (ok) setWorkspaceStep('bak');
                  }}
                  className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  Simpan &amp; Lanjut ke Berita Acara Klarifikasi (BAK) →
                </button>
              </div>
            )}
          </div>
        )}

        {/* =============================================================== */}
        {/* STEP 4: BERITA ACARA KLARIFIKASI (BAK) RESMI                    */}
        {/* =============================================================== */}
        {workspaceStep === 'bak' && (
          <div className="space-y-4">
            {!isEmployeePortal && (
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-col gap-3 border-b border-slate-200 pb-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Penyusunan &amp; Penerbitan Berita Acara Klarifikasi (BAK)
                    </h3>
                    <p className="text-xs text-slate-500">
                      {formatLegalSpelledDate(activeCase.bak.bakDate)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-xs">
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => patchBak({ textAlignment: 'justify' })}
                        className={`rounded-md px-2.5 py-1 font-semibold ${
                          activeCase.bak.textAlignment === 'justify'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        Rata Kiri-Kanan
                      </button>
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => patchBak({ textAlignment: 'left' })}
                        className={`rounded-md px-2.5 py-1 font-semibold ${
                          activeCase.bak.textAlignment === 'left'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        Rata Kiri
                      </button>
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Nomor Resmi BAK</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={activeCase.bak.bakNumber}
                      onChange={(e) => patchBak({ bakNumber: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs font-bold text-slate-900 disabled:bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Tanggal Berita Acara</label>
                    <input
                      type="date"
                      disabled={!canEdit}
                      value={activeCase.bak.bakDate}
                      onChange={(e) => patchBak({ bakDate: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs tabular-nums disabled:bg-slate-50"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Ringkasan Fakta &amp; Pengakuan Hasil Klarifikasi
                    </label>
                    <textarea
                      rows={3}
                      disabled={!canEdit}
                      value={activeCase.bak.summaryFacts}
                      onChange={(e) => patchBak({ summaryFacts: e.target.value })}
                      placeholder="Rangkum fakta utama, pengakuan, atau bantahan dari sesi tanya-jawab dan konfirmasi bukti..."
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Analisis Kesesuaian Peraturan &amp; Ketentuan Perusahaan
                    </label>
                    <textarea
                      rows={3}
                      disabled={!canEdit}
                      value={activeCase.bak.regulationAnalysis}
                      onChange={(e) => patchBak({ regulationAnalysis: e.target.value })}
                      placeholder="Contoh: Berdasarkan fakta klarifikasi dan bukti B-001 s.d. B-013, perbuatan terkait melanggar Pasal 46, Pasal 47 huruf b angka 7, dan Pasal 50 ayat (3) Perdir No. 01 Tahun 2023..."
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Status Simpulan BAK</label>
                    <select
                      disabled={!canEdit}
                      value={activeCase.bak.conclusionStatus}
                      onChange={(e) =>
                        patchBak({ conclusionStatus: e.target.value as BakConclusionStatus })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 disabled:bg-slate-50"
                    >
                      {CONCLUSION_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Status Tanda Tangan Pihak Terklarifikasi
                    </label>
                    <select
                      disabled={!canEdit}
                      value={activeCase.bak.subjectSignatureStatus}
                      onChange={(e) =>
                        patchBak({ subjectSignatureStatus: e.target.value as SubjectSignatureStatus })
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900 disabled:bg-slate-50"
                    >
                      {SUBJECT_SIGNATURE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>

                  {activeCase.bak.subjectSignatureStatus === 'Menolak Menandatangani' && (
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-rose-700">
                        Alasan Penolakan Tanda Tangan (Dicantumkan dalam BAK)
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={activeCase.bak.subjectRefusalReason || ''}
                        onChange={(e) => patchBak({ subjectRefusalReason: e.target.value })}
                        placeholder="Catat alasan penolakan yang disampaikan karyawan..."
                        className="w-full rounded-lg border border-rose-200 bg-rose-50/40 px-3 py-2 text-xs text-slate-900"
                      />
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Narasi Simpulan</label>
                    <textarea
                      rows={2}
                      disabled={!canEdit}
                      value={activeCase.bak.conclusionNarrative}
                      onChange={(e) => patchBak({ conclusionNarrative: e.target.value })}
                      placeholder="Uraikan simpulan objektif hasil klarifikasi..."
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                    />
                  </div>

                  {/* Recommendations */}
                  <div className="sm:col-span-2">
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700">Rekomendasi Tindak Lanjut</label>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() =>
                            patchBak({ recommendations: [...activeCase.bak.recommendations, ''] })
                          }
                          className="text-xs font-semibold text-slate-700 hover:text-slate-900"
                        >
                          + Tambah Rekomendasi
                        </button>
                      )}
                    </div>
                    <div className="space-y-2">
                      {activeCase.bak.recommendations.map((rec, idx) => (
                        <div key={idx} className="flex items-start gap-2">
                          <span className="mt-2 w-5 shrink-0 text-right font-mono text-[11px] text-slate-400 tabular-nums">
                            {idx + 1}.
                          </span>
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={rec}
                            onChange={(e) => {
                              const next = [...activeCase.bak.recommendations];
                              next[idx] = e.target.value;
                              patchBak({ recommendations: next });
                            }}
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800 disabled:bg-slate-50"
                          />
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() =>
                                patchBak({
                                  recommendations: activeCase.bak.recommendations.filter((_, i) => i !== idx),
                                })
                              }
                              className="mt-1.5 shrink-0 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Paragraf Penutup BAK</label>
                    <textarea
                      rows={2}
                      disabled={!canEdit}
                      value={activeCase.bak.closingNarrative}
                      onChange={(e) => patchBak({ closingNarrative: e.target.value })}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 disabled:bg-slate-50"
                    />
                  </div>
                </div>

                {/* Action Bar */}
                {canEdit && (
                  <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() =>
                          persistCase(
                            {
                              ...activeCase,
                              status:
                                activeCase.status === 'BAK_FINAL' || activeCase.status === 'TIDAK_HADIR_FINAL'
                                  ? activeCase.status
                                  : 'BAK_DRAFT',
                            },
                            'Draft Berita Acara Klarifikasi berhasil disimpan.'
                          )
                        }
                        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Simpan Draft BAK
                      </button>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleFinalizeBak('BAK_FINAL')}
                        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Terbitkan &amp; Finalisasi BAK Resmi
                      </button>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleFinalizeBak('TIDAK_HADIR_FINAL')}
                        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100 disabled:opacity-50"
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Terbitkan BA Ketidakhadiran
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowBakPreview((v) => !v)}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {showBakPreview ? 'Sembunyikan Pratinjau' : 'Tampilkan Pratinjau BAK'}
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Konversi Hasil BAK menjadi Laporan Hasil Investigasi (LHI / LHAI) */}
            {!isEmployeePortal && (
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <Scale className="h-4 w-4 text-rose-700" />
                      <h3 className="text-sm font-bold text-slate-900">
                        Laporan Hasil Investigasi (LHI / LHAI) dari Hasil BAK
                      </h3>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      Konversikan hasil Berita Acara Klarifikasi, Surat Perintah Tugas, bukti, dan keterangan saksi menjadi
                      dokumen Laporan Hasil Investigasi (BAB I–V standar LHAI) serta daftarkan ke Modul Audit Investigatif.
                    </p>
                    {activeCase.linkedInvestigationNumber ? (
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Terhubung ke LHI: {activeCase.linkedInvestigationNumber}
                        </span>
                        {activeCase.linkedInvestigationStatus && (
                          <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                            Status: {activeCase.linkedInvestigationStatus}
                          </span>
                        )}
                        {(activeCase.investigationEstimatedLoss || 0) > 0 && (
                          <span className="font-mono text-[11px] font-semibold text-rose-700 tabular-nums">
                            Indikasi Kerugian: Rp {(activeCase.investigationEstimatedLoss || 0).toLocaleString('id-ID')}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="mt-2 text-[11px] text-slate-500">
                        Status: Belum didaftarkan ke Modul Audit Investigatif (LHI tetap dapat langsung dicetak dari data BAK).
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={openPromoteModal}
                        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-rose-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-800"
                      >
                        <Scale className="h-3.5 w-3.5" />
                        {activeCase.linkedInvestigationNumber
                          ? 'Perbarui & Sinkronkan LHI'
                          : 'Jadikan Laporan Hasil Investigasi (LHI)'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => printBakInvestigationReportPdf(activeCase, branding, headSig)}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Printer className="h-3.5 w-3.5 text-rose-600" />
                      Cetak PDF LHI
                    </button>
                    <button
                      type="button"
                      onClick={() => exportBakInvestigationReportWord(activeCase, branding, headSig)}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5 text-sky-600" />
                      Unduh Word LHI (.doc)
                    </button>
                    {activeCase.linkedInvestigationNumber && onNavigateToInvestigations && (
                      <button
                        type="button"
                        onClick={onNavigateToInvestigations}
                        className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Buka Modul Audit Investigatif
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Inline Live Official BAK Preview */}
            {(showBakPreview || isEmployeePortal) && (
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">
                      Pratinjau Dokumen Resmi — {activeCase.bak.bakNumber}
                    </h4>
                    <p className="text-xs text-slate-500">
                      {activeCase.bak.issuedAt
                        ? `Diterbitkan oleh ${activeCase.bak.issuedBy || 'SPI'} pada ${formatIndonesianDate(activeCase.bak.issuedAt)}`
                        : 'Status: Draft — klik "Terbitkan & Finalisasi BAK Resmi" setelah pemeriksaan selesai.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => printBakDocumentPdf(activeCase, branding, headSig)}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Cetak / Simpan PDF BAK
                    </button>
                    <button
                      type="button"
                      onClick={() => exportBakDocumentWord(activeCase, branding, headSig)}
                      className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5 text-sky-600" />
                      Unduh Word (.doc)
                    </button>
                  </div>
                </div>

                {/* Formal Paper Sheet Preview */}
                <div
                  className={`mx-auto max-w-4xl rounded-lg border border-slate-200 bg-white p-8 font-serif text-[13px] leading-relaxed text-slate-900 ${
                    activeCase.bak.textAlignment === 'justify' ? 'text-justify' : 'text-left'
                  }`}
                >
                  <div className="border-b-2 border-slate-900 pb-3 text-center">
                    <div className="text-sm font-bold uppercase">{branding.institutionName}</div>
                    <div className="text-xs font-bold uppercase">SATUAN PENGAWASAN INTERN (SPI)</div>
                    <div className="text-[11px] text-slate-600">{branding.address}</div>
                  </div>

                  <div className="mt-5 text-center">
                    <div className="text-sm font-bold uppercase underline">
                      {activeCase.status === 'TIDAK_HADIR_FINAL' ||
                      activeCase.bak.subjectSignatureStatus === 'Tidak Hadir (Tanpa Keterangan)'
                        ? 'BERITA ACARA KETIDAKHADIRAN KLARIFIKASI'
                        : 'BERITA ACARA KLARIFIKASI (BAK)'}
                    </div>
                    <div className="mt-1 text-xs">
                      Nomor: <strong>{activeCase.bak.bakNumber}</strong>
                    </div>
                  </div>

                  <p className="mt-4">
                    {formatLegalSpelledDate(activeCase.bak.bakDate)}, mulai pukul{' '}
                    <strong>{activeCase.bak.startTime || '09:00'} WIB</strong> sampai dengan pukul{' '}
                    <strong>{activeCase.bak.endTime || '11:00'} WIB</strong>, bertempat di{' '}
                    <strong>{activeCase.bak.location}</strong>,{' '}
                    {activeCase.assignmentNumber ? (
                      <>
                        berdasarkan{' '}
                        <strong>
                          Surat Perintah Tugas (SPT) Nomor {activeCase.assignmentNumber}
                        </strong>
                        {activeCase.assignmentDate
                          ? ` tanggal ${formatIndonesianDate(activeCase.assignmentDate)}`
                          : ''}
                        ,{' '}
                      </>
                    ) : null}
                    telah dilaksanakan klarifikasi resmi oleh Tim Pemeriksa Satuan Pengawasan Intern (SPI) terkait pokok
                    permasalahan <strong>"{activeCase.topicTitle}"</strong> terhadap:
                  </p>

                  <div className="mt-3 rounded border border-slate-300 p-3 text-xs">
                    <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                      <div><strong>Nama:</strong> {activeCase.subjectName}</div>
                      <div><strong>NIP:</strong> {activeCase.subjectNip || '-'}</div>
                      <div><strong>Jabatan:</strong> {activeCase.subjectPosition || '-'}</div>
                      <div><strong>Unit Kerja:</strong> {activeCase.subjectUnitName || '-'}</div>
                      <div>
                        <strong>Dasar SPT:</strong> {activeCase.assignmentNumber || '-'}
                        {activeCase.assignmentDate ? ` (${formatIndonesianDate(activeCase.assignmentDate)})` : ''}
                      </div>
                      <div>
                        <strong>Riwayat Pemanggilan:</strong> {activeCase.summons.length} tahap (
                        {activeCase.summons
                          .map((s) => `${s.stage === 3 ? 'III/Terakhir' : s.stage === 2 ? 'II' : 'I'}: ${s.attendanceStatus}`)
                          .join(', ')}
                        )
                      </div>
                    </div>
                  </div>

                  {activeCase.bak.qaItems.length > 0 && (
                    <div className="mt-4">
                      <div className="mb-2 border-b border-slate-300 pb-1 text-xs font-bold uppercase">
                        Ringkasan Tanya-Jawab Klarifikasi ({activeCase.bak.qaItems.length} Butir)
                      </div>
                      <div className="space-y-2 text-xs">
                        {activeCase.bak.qaItems.map((q, idx) => (
                          <div key={q.id} className="rounded border border-slate-200 p-2.5">
                            <div>
                              <strong>Tanya {idx + 1}:</strong> {q.question}
                            </div>
                            <div className="mt-1 text-slate-700">
                              <strong>Jawab {idx + 1}:</strong> {q.answer || '-'}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeCase.bak.evidenceItems.length > 0 && (
                    <div className="mt-4">
                      <div className="mb-2 border-b border-slate-300 pb-1 text-xs font-bold uppercase">
                        Konfirmasi Alat Bukti ({activeCase.bak.evidenceItems.length})
                      </div>
                      <table className="w-full border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-100">
                            <th className="border border-slate-300 px-2 py-1 text-left">Kode</th>
                            <th className="border border-slate-300 px-2 py-1 text-left">Dokumen / Bukti</th>
                            <th className="border border-slate-300 px-2 py-1 text-left">Tanggapan</th>
                          </tr>
                        </thead>
                        <tbody>
                          {activeCase.bak.evidenceItems.map((ev) => (
                            <tr key={ev.id}>
                              <td className="border border-slate-300 px-2 py-1 font-mono font-bold">{ev.code}</td>
                              <td className="border border-slate-300 px-2 py-1">{ev.title}</td>
                              <td className="border border-slate-300 px-2 py-1 font-semibold">{ev.responseStatus}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="mt-4">
                    <div className="mb-1 border-b border-slate-300 pb-1 text-xs font-bold uppercase">
                      Simpulan &amp; Rekomendasi
                    </div>
                    <p className="text-xs">
                      <strong>Status Simpulan:</strong> {activeCase.bak.conclusionStatus}
                    </p>
                    {activeCase.bak.conclusionNarrative && (
                      <p className="mt-1 text-xs">{activeCase.bak.conclusionNarrative}</p>
                    )}
                    {activeCase.bak.recommendations.filter((r) => r.trim()).length > 0 && (
                      <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs">
                        {activeCase.bak.recommendations
                          .filter((r) => r.trim())
                          .map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                      </ol>
                    )}
                  </div>

                  <p className="mt-4 text-xs">{activeCase.bak.closingNarrative}</p>

                  <div className="mt-8 grid grid-cols-2 gap-6 text-center text-xs">
                    <div>
                      <div className="font-bold">Pihak yang Diklarifikasi,</div>
                      <div className="my-8 text-[11px] italic text-slate-400">
                        {activeCase.bak.subjectSignatureStatus !== 'Bersedia Menandatangani'
                          ? `[ ${activeCase.bak.subjectSignatureStatus} ]`
                          : ''}
                      </div>
                      <div className="font-bold underline">{activeCase.subjectName}</div>
                      <div>NIP. {activeCase.subjectNip || '-'}</div>
                    </div>
                    <div>
                      <div className="font-bold">Ketua Tim Pemeriksa,</div>
                      <div className="my-8" />
                      <div className="font-bold underline">
                        {activeCase.examiners[0]?.name || activeCase.signatoryHeadName}
                      </div>
                      <div>NIP. {activeCase.examiners[0]?.nip || activeCase.signatoryHeadNip}</div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Inline Modal: Convert BAK to Laporan Hasil Investigasi (LHI / LHAI) */}
        {showPromoteModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
            <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                    <Scale className="h-4 w-4 text-rose-700" />
                    Konversi Hasil BAK Menjadi Laporan Hasil Investigasi (LHI)
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Data ini akan disimpan ke Modul Audit Investigatif dan terhubung langsung dengan SPT ({activeCase.assignmentNumber || '-'}) dan BAK ({activeCase.bak.bakNumber}).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPromoteModal(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSaveInvestigationFromBak} className="mt-4 space-y-3">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Nomor Laporan Hasil Investigasi (LHI) *
                    </label>
                    <input
                      type="text"
                      required
                      value={promoteForm.caseNumber}
                      onChange={(e) => setPromoteForm((f) => ({ ...f, caseNumber: e.target.value }))}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Lead Investigator / Ketua Tim
                    </label>
                    <input
                      type="text"
                      value={promoteForm.leadInvestigator}
                      onChange={(e) => setPromoteForm((f) => ({ ...f, leadInvestigator: e.target.value }))}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Judul Kasus / Laporan Hasil Investigasi *
                  </label>
                  <input
                    type="text"
                    required
                    value={promoteForm.title}
                    onChange={(e) => setPromoteForm((f) => ({ ...f, title: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Indikasi Nilai Kerugian (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={promoteForm.estimatedLoss}
                      onChange={(e) =>
                        setPromoteForm((f) => ({ ...f, estimatedLoss: Number(e.target.value) || 0 }))
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Tingkat Risiko</label>
                    <select
                      value={promoteForm.riskLevel}
                      onChange={(e) =>
                        setPromoteForm((f) => ({
                          ...f,
                          riskLevel: e.target.value as Investigation['riskLevel'],
                        }))
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                    >
                      <option value="Sedang">Sedang</option>
                      <option value="Tinggi">Tinggi</option>
                      <option value="Kritis">Kritis</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Status Investigasi</label>
                    <select
                      value={promoteForm.status}
                      onChange={(e) =>
                        setPromoteForm((f) => ({
                          ...f,
                          status: e.target.value as Investigation['status'],
                        }))
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
                    >
                      <option value="Registrasi">Registrasi</option>
                      <option value="Penelaahan">Penelaahan</option>
                      <option value="Audit Investigatif">Audit Investigatif</option>
                      <option value="Laporan Akhir">Laporan Akhir</option>
                      <option value="Selesai">Selesai</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Dugaan Modus Operandi / Pelanggaran
                  </label>
                  <input
                    type="text"
                    value={promoteForm.suspectedModus}
                    onChange={(e) => setPromoteForm((f) => ({ ...f, suspectedModus: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Kronologi &amp; Uraian Fakta Klarifikasi
                  </label>
                  <textarea
                    rows={3}
                    value={promoteForm.chronology}
                    onChange={(e) => setPromoteForm((f) => ({ ...f, chronology: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Analisis Pembuktian (SPT, Riwayat Pemanggilan, BAK &amp; Saksi)
                  </label>
                  <textarea
                    rows={4}
                    value={promoteForm.initialAnalysis}
                    onChange={(e) => setPromoteForm((f) => ({ ...f, initialAnalysis: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Rekomendasi / Keputusan Tindak Lanjut
                  </label>
                  <textarea
                    rows={3}
                    value={promoteForm.decision}
                    onChange={(e) => setPromoteForm((f) => ({ ...f, decision: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowPromoteModal(false)}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={promoting}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                  >
                    <Save className="h-3.5 w-3.5" />
                    {promoting ? 'Menyimpan LHI...' : 'Simpan & Tautkan ke Laporan Investigasi'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // RENDER: REGISTER VIEW (MAIN LANDING SCREEN)
  // =========================================================================
  return (
    <div className="space-y-4">
      {/* Toast Banner */}
      {toast && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
            toast.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : toast.type === 'error'
              ? 'border-rose-200 bg-rose-50 text-rose-800'
              : 'border-sky-200 bg-sky-50 text-sky-800'
          }`}
        >
          <span className="font-medium">{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} className="shrink-0 rounded p-1 hover:bg-black/5">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Header & Controls */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              {isEmployeePortal
                ? 'Daftar Pemanggilan & Berita Acara Klarifikasi Anda'
                : 'Pemanggilan Karyawan & Berita Acara Klarifikasi (BAK)'}
            </h1>
            <p className="mt-0.5 text-xs text-slate-500">
              {isEmployeePortal
                ? 'Menampilkan surat pemanggilan klarifikasi dan Berita Acara Klarifikasi (BAK) resmi yang ditujukan khusus kepada Anda.'
                : `Kelola alur pemanggilan karyawan (Tahap I–III), pencatatan tanya-jawab & saksi (Pasal 59 Perdir 01/2023), hingga penerbitan BAK resmi Tahun ${activeYear}.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isEmployeePortal && (
              <button
                type="button"
                onClick={() => exportClarificationRegisterExcel(filteredCases, activeYear)}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                Ekspor Excel
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                onClick={handleCreateNewCase}
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" />
                Buat Pemanggilan Baru
              </button>
            )}
          </div>
        </div>

        {/* KPI Summary Strip */}
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-200 pt-4 lg:grid-cols-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Total Berkas {!showAllYears && !isEmployeePortal ? activeYear : 'Semua Tahun'}</span>
              <ClipboardList className="h-4 w-4 text-slate-400" />
            </div>
            <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">{metrics.total}</div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Tahap Pemanggilan I–III</span>
              <Mail className="h-4 w-4 text-amber-600" />
            </div>
            <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">{metrics.inSummons}</div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Pelaksanaan / Draft BAK</span>
              <Users className="h-4 w-4 text-sky-600" />
            </div>
            <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">{metrics.inSession}</div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>BAK Resmi Terbit</span>
              <FileCheck2 className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-1 text-xl font-bold text-slate-900 tabular-nums">{metrics.completedBak}</div>
          </div>
        </div>
      </div>

      {/* Filter Bar + Register Table */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-2.5 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama karyawan, NIP, kode berkas, nomor BAK, atau pokok kasus..."
              className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as ClarificationStatus | 'ALL')}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700"
            >
              <option value="ALL">Semua Status</option>
              {(Object.keys(CLARIFICATION_STATUS_META) as ClarificationStatus[]).map((st) => (
                <option key={st} value={st}>
                  {CLARIFICATION_STATUS_META[st].label}
                </option>
              ))}
            </select>

            {!isEmployeePortal && (
              <button
                type="button"
                onClick={() => setShowAllYears((v) => !v)}
                className={`shrink-0 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-semibold ${
                  showAllYears
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {showAllYears ? 'Semua Tahun' : `Tahun ${activeYear}`}
              </button>
            )}
          </div>
        </div>

        {/* Table Content */}
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Memuat register pemanggilan &amp; BAK...</div>
        ) : filteredCases.length === 0 ? (
          <div className="p-10 text-center">
            <FileSignature className="mx-auto h-9 w-9 text-slate-300" />
            <h3 className="mt-3 text-sm font-bold text-slate-800">
              {isEmployeePortal
                ? 'Tidak Ada Surat Pemanggilan atau BAK untuk Anda'
                : 'Belum Ada Register Pemanggilan & BAK Klarifikasi'}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {isEmployeePortal
                ? 'Saat ini tidak terdapat surat pemanggilan klarifikasi yang ditujukan kepada akun Anda.'
                : 'Mulai dengan membuat surat pemanggilan klarifikasi baru untuk karyawan yang akan dimintai keterangan.'}
            </p>
            {canEdit && (
              <button
                type="button"
                onClick={handleCreateNewCase}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Plus className="h-4 w-4" />
                Buat Pemanggilan Pertama
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Kode &amp; No. BAK</th>
                  <th className="px-4 py-3">Karyawan Terklarifikasi</th>
                  <th className="px-4 py-3">Sumber &amp; Pokok Permasalahan</th>
                  <th className="px-4 py-3">Panggilan Terakhir</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCases.map((item) => {
                  const latest = item.summons[item.summons.length - 1];
                  const meta = CLARIFICATION_STATUS_META[item.status];
                  const sig = resolveSignatory(item);
                  const allowBakPrint = canEmployeeViewBak(item);

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 align-top">
                        <div className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                          {item.caseCode}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                          {item.bak?.bakNumber || '-'}
                        </div>
                        {item.assignmentNumber && (
                          <div className="mt-0.5 font-mono text-[10px] text-sky-700 tabular-nums">
                            SPT: {item.assignmentNumber}
                          </div>
                        )}
                        {item.linkedInvestigationNumber && (
                          <div className="mt-0.5 font-mono text-[10px] font-semibold text-rose-700 tabular-nums">
                            LHI: {item.linkedInvestigationNumber}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="font-semibold text-slate-900">{item.subjectName}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.subjectPosition || '-'} · {item.subjectUnitName || '-'}
                        </div>
                        {item.subjectNip && (
                          <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                            NIP: {item.subjectNip}
                          </div>
                        )}
                      </td>
                      <td className="max-w-xs px-4 py-3 align-top">
                        <div className="font-medium text-slate-800">{item.topicTitle}</div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {CLARIFICATION_SOURCE_LABELS[item.sourceType]}
                          {item.sourceRefNumber ? ` · ${item.sourceRefNumber}` : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top">
                        {latest ? (
                          <div>
                            <div
                              className={`font-semibold ${
                                latest.stage === 3
                                  ? 'text-rose-700'
                                  : latest.stage === 2
                                  ? 'text-amber-800'
                                  : 'text-slate-800'
                              }`}
                            >
                              {latest.stage === 1
                                ? 'Panggilan I'
                                : latest.stage === 2
                                ? 'Panggilan II'
                                : 'Panggilan III (Terakhir)'}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              {formatIndonesianDate(latest.scheduledDate)} · {latest.scheduledTime}
                            </div>
                            <div className="text-[11px] text-slate-500">{latest.attendanceStatus}</div>
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <span
                          className={`inline-flex whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(
                            meta.tone
                          )}`}
                        >
                          {meta.shortLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3 align-top">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleOpenCase(item)}
                            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            {isEmployeePortal ? 'Lihat' : 'Buka Berkas'}
                          </button>
                          {canEdit &&
                            item.status !== 'BAK_FINAL' &&
                            item.status !== 'TIDAK_HADIR_FINAL' &&
                            item.summons.length === 1 && (
                              <button
                                type="button"
                                onClick={() => handleEscalateSummon(2, item)}
                                title="Terbitkan Surat Pemanggilan II (Kedua)"
                                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-amber-300 bg-amber-50 px-2 py-1.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                              >
                                <Plus className="h-3 w-3" />
                                Panggilan II
                              </button>
                            )}
                          {canEdit &&
                            item.status !== 'BAK_FINAL' &&
                            item.status !== 'TIDAK_HADIR_FINAL' &&
                            item.summons.length === 2 && (
                              <button
                                type="button"
                                onClick={() => handleEscalateSummon(3, item)}
                                title="Terbitkan Surat Pemanggilan III (Terakhir)"
                                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-rose-300 bg-rose-50 px-2 py-1.5 text-[11px] font-semibold text-rose-800 hover:bg-rose-100"
                              >
                                <Plus className="h-3 w-3" />
                                Panggilan III
                              </button>
                            )}
                          {latest && (
                            <button
                              type="button"
                              onClick={() => printSummonLetterPdf(item, latest, branding, sig)}
                              title="Cetak PDF Surat Pemanggilan Terakhir"
                              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Printer className="h-3.5 w-3.5 text-amber-600" />
                              SP
                            </button>
                          )}
                          {allowBakPrint && (
                            <button
                              type="button"
                              onClick={() => printBakDocumentPdf(item, branding, sig)}
                              title="Cetak PDF Berita Acara Klarifikasi (BAK)"
                              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              <Printer className="h-3.5 w-3.5 text-emerald-600" />
                              BAK
                            </button>
                          )}
                          {!isEmployeePortal && item.linkedInvestigationNumber && (
                            <button
                              type="button"
                              onClick={() => printBakInvestigationReportPdf(item, branding, sig)}
                              title="Cetak PDF Laporan Hasil Investigasi (LHI)"
                              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-rose-200 bg-rose-50 px-2 py-1.5 text-[11px] font-semibold text-rose-800 hover:bg-rose-100"
                            >
                              <Printer className="h-3.5 w-3.5 text-rose-700" />
                              LHI
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              title="Hapus Berkas"
                              className="inline-flex shrink-0 items-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Inline Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-bold text-slate-900">Hapus Berkas Pemanggilan &amp; BAK?</h3>
            <p className="mt-2 text-xs text-slate-600">
              Berkas <strong>{deleteTarget.caseCode}</strong> atas nama{' '}
              <strong>{deleteTarget.subjectName}</strong> beserta seluruh riwayat surat pemanggilan dan Berita Acara
              Klarifikasi akan dihapus permanen.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteCase}
                className="rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Ya, Hapus Permanen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ClarificationModule;
