export type ClarificationStatus =
  | 'DRAFT'
  | 'PEMANGGILAN_1'
  | 'PEMANGGILAN_2'
  | 'PEMANGGILAN_3'
  | 'PROSES_KLARIFIKASI'
  | 'BAK_DRAFT'
  | 'BAK_FINAL'
  | 'TIDAK_HADIR_FINAL';

export type ClarificationSourceType =
  | 'WBS'
  | 'AUDIT_REGULER'
  | 'AUDIT_INVESTIGATIF'
  | 'TEMUAN_5C'
  | 'DISIPLIN_SDM'
  | 'LAINNYA';

export type SummonAttendanceStatus =
  | 'Menunggu Jadwal'
  | 'Diterima Karyawan'
  | 'Hadir'
  | 'Tidak Hadir (Izin/Sakit)'
  | 'Tidak Hadir (Tanpa Keterangan)'
  | 'Menolak Hadir';

export type SummonDeliveryMethod =
  | 'Diserahkan Langsung'
  | 'Melalui Atasan Unit'
  | 'Surat Resmi Tertutup'
  | 'Pesan / Email Dinas';

export type EvidenceConfirmationStatus =
  | 'Diakui'
  | 'Diakui Sebagian'
  | 'Dibantah'
  | 'Tidak Mengetahui';

export type BakConclusionStatus =
  | 'Terbukti / Diakui'
  | 'Terbukti Sebagian'
  | 'Tidak Terbukti'
  | 'Perlu Audit / Pendalaman Lanjutan';

export type SubjectSignatureStatus =
  | 'Bersedia Menandatangani'
  | 'Menolak Menandatangani'
  | 'Tidak Hadir (Tanpa Keterangan)';

export interface ClarificationSummonRecord {
  id: string;
  stage: 1 | 2 | 3;
  letterNumber: string;
  letterDate: string; // YYYY-MM-DD
  sifat: string; // e.g. "RAHASIA — PRIBADI"
  lampiran: string;
  perihal: string;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime: string; // e.g. "09:00 WIB"
  location: string; // e.g. "Ruang Rapat SPI Kantor Pusat"
  agendaSummary: string;
  requiredDocuments: string[];
  deliveryMethod: SummonDeliveryMethod;
  deliveredDate?: string;
  receivedBy?: string;
  attendanceStatus: SummonAttendanceStatus;
  attendanceNote?: string;
  previousSummonRefs?: string[];
  escalationReason?: string;
  isFinalSummon?: boolean;
  createdAt: string;
}

export interface ClarificationQaItem {
  id: string;
  order: number;
  question: string;
  answer: string;
  evidenceRef?: string;
  ruleRef?: string;
}

export interface ClarificationEvidenceItem {
  id: string;
  code: string;
  title: string;
  description: string;
  responseStatus: EvidenceConfirmationStatus;
  notes?: string;
}

export interface ClarificationWitness {
  id: string;
  employeeId?: string;
  name: string;
  nip: string;
  position: string;
  unitName: string;
  roleInSession: 'Saksi 1' | 'Saksi 2' | 'Saksi Tambahan' | 'Pendamping' | 'Atasan Langsung';
  statementSummary: string;
  signed: boolean;
}

export interface ClarificationExaminer {
  id: string;
  name: string;
  nip: string;
  position: string;
  roleInTeam: 'Pengendali Mutu' | 'Ketua Tim Pemeriksa' | 'Anggota Pemeriksa' | 'Notulis / Sekretaris';
}

export interface ClarificationBakData {
  bakNumber: string;
  bakDate: string; // YYYY-MM-DD
  startTime: string; // e.g. "09:15"
  endTime: string; // e.g. "11:30"
  location: string;
  healthAndWillingnessStatement: string;
  openingNarrative: string;
  qaItems: ClarificationQaItem[];
  evidenceItems: ClarificationEvidenceItem[];
  witnesses: ClarificationWitness[];
  summaryFacts: string;
  regulationAnalysis: string;
  conclusionStatus: BakConclusionStatus;
  conclusionNarrative: string;
  recommendations: string[];
  closingNarrative: string;
  subjectSignatureStatus: SubjectSignatureStatus;
  subjectRefusalReason?: string;
  textAlignment: 'left' | 'justify';
  issuedAt?: string;
  issuedBy?: string;
}

export interface ClarificationCase {
  id: string;
  year: number;
  caseCode: string; // e.g. KLAR-2026-001
  sourceType: ClarificationSourceType;
  sourceRefId?: string;
  sourceRefNumber?: string; // e.g. WBS-2026-165638 / ST-WBS/001/SPI/2026
  sourceRefTitle?: string;
  // Keterkaitan langsung dengan Surat Perintah Tugas (SPT)
  assignmentId?: string;
  assignmentSource?: 'AUDIT_ASSIGNMENT' | 'WBS_ASSIGNMENT' | 'MANUAL';
  assignmentNumber?: string;
  assignmentDate?: string;
  assignmentTitle?: string;
  assignmentSupervisor?: string;
  assignmentTeamLeader?: string;
  assignmentTeamMembers?: string;
  // Identitas Karyawan yang Dipanggil / Diklarifikasi
  subjectEmployeeId?: string;
  subjectUserUid?: string;
  subjectName: string;
  subjectNip: string;
  subjectPosition: string;
  subjectUnitId?: string;
  subjectUnitName: string;
  subjectEmploymentStatus?: string;
  subjectPhone?: string;
  subjectAddress?: string;
  topicTitle: string; // Pokok permasalahan / dugaan yang diklarifikasi
  allegationSummary: string; // Ringkasan kronologi / pokok materi klarifikasi
  legalBases: string[]; // Dasar hukum & surat perintah tugas
  examiners: ClarificationExaminer[];
  signatoryHeadId?: string;
  signatoryHeadName: string;
  signatoryHeadNip: string;
  signatoryHeadPosition: string;
  summons: ClarificationSummonRecord[];
  bak: ClarificationBakData;
  // Tautan Konversi Hasil BAK menjadi Laporan Hasil Investigasi (LHI)
  linkedInvestigationId?: string;
  linkedInvestigationNumber?: string;
  linkedInvestigationStatus?: string;
  promotedToInvestigationAt?: string;
  promotedToInvestigationBy?: string;
  investigationEstimatedLoss?: number;
  investigationRiskLevel?: 'Sedang' | 'Tinggi' | 'Kritis';
  status: ClarificationStatus;
  ccRecipients: string[]; // Tembusan surat pemanggilan
  createdBy: string;
  createdByUid?: string;
  createdAt: string;
  updatedAt: string;
  updatedBy?: string;
}

export const CLARIFICATION_STATUS_META: Record<
  ClarificationStatus,
  { label: string; shortLabel: string; tone: 'slate' | 'amber' | 'sky' | 'emerald' | 'rose' }
> = {
  DRAFT: { label: 'Draft Registrasi', shortLabel: 'Draft', tone: 'slate' },
  PEMANGGILAN_1: { label: 'Pemanggilan I', shortLabel: 'Panggilan I', tone: 'amber' },
  PEMANGGILAN_2: { label: 'Pemanggilan II', shortLabel: 'Panggilan II', tone: 'amber' },
  PEMANGGILAN_3: { label: 'Pemanggilan III (Final)', shortLabel: 'Panggilan III', tone: 'rose' },
  PROSES_KLARIFIKASI: { label: 'Pelaksanaan Klarifikasi', shortLabel: 'Klarifikasi', tone: 'sky' },
  BAK_DRAFT: { label: 'Penyusunan Draft BAK', shortLabel: 'Draft BAK', tone: 'sky' },
  BAK_FINAL: { label: 'BAK Resmi Terbit', shortLabel: 'BAK Final', tone: 'emerald' },
  TIDAK_HADIR_FINAL: { label: 'Tidak Hadir (BA Ketidakhadiran)', shortLabel: 'Tidak Hadir', tone: 'rose' },
};

export const CLARIFICATION_SOURCE_LABELS: Record<ClarificationSourceType, string> = {
  WBS: 'Pengaduan WBS',
  AUDIT_REGULER: 'Audit Reguler / Surat Tugas',
  AUDIT_INVESTIGATIF: 'Audit Investigatif / Fraud',
  TEMUAN_5C: 'Temuan Audit 5C',
  DISIPLIN_SDM: 'Pelanggaran Disiplin / SDM',
  LAINNYA: 'Sumber Lainnya',
};

export const DEFAULT_LEGAL_BASES: string[] = [
  'Peraturan Pemerintah Nomor 54 Tahun 2017 tentang Badan Usaha Milik Daerah;',
  'Peraturan Menteri Dalam Negeri Nomor 23 Tahun 2024 tentang Organ dan Kepegawaian Perusahaan Daerah Air Minum;',
  'Peraturan Daerah Kabupaten Pasaman Nomor 2 Tahun 2021 tentang Perusahaan Umum Daerah Air Minum Tirta Saiyo;',
  'Peraturan Direktur Perumda Air Minum Tirta Saiyo Nomor 01 Tahun 2023 tentang Kepegawaian (khususnya ketentuan kewajiban, larangan, disiplin pegawai, dan tata cara klarifikasi/BAK Pasal 46–60);',
  'Piagam Pengawasan Intern (Internal Audit Charter) Satuan Pengawasan Intern Perumda Air Minum Tirta Saiyo Kabupaten Pasaman.',
];

export const STANDARD_CLARIFICATION_QA_TEMPLATES: Array<{
  question: string;
  answerPlaceholder: string;
  ruleRef?: string;
}> = [
  {
    question:
      'Apakah Saudara/i pada hari ini berada dalam keadaan sehat jasmani dan rohani, serta bersedia memberikan keterangan dengan sebenar-benarnya tanpa adanya tekanan atau paksaan dari pihak mana pun?',
    answerPlaceholder:
      'Ya, saya dalam keadaan sehat jasmani dan rohani serta bersedia memberikan keterangan secara jujur dan sadar tanpa ada paksaan dari pihak mana pun.',
    ruleRef: 'Asas Due Process & Pemeriksaan Objektif',
  },
  {
    question:
      'Mohon Saudara/i menjelaskan secara ringkas jabatan, masa kerja, serta tugas pokok dan tanggung jawab Saudara/i pada unit kerja saat peristiwa yang sedang diklarifikasi terjadi.',
    answerPlaceholder: '',
    ruleRef: 'Uraian Tugas & Pasal 46 Perdir No. 01/2023',
  },
  {
    question:
      'Apakah Saudara/i mengetahui dan memahami pokok permasalahan/dugaan penyimpangan yang menjadi dasar pemanggilan klarifikasi pada hari ini? Mohon jelaskan kronologi kejadiannya menurut sepengetahuan Saudara/i (apa, kapan, di mana, siapa saja yang terlibat, dan bagaimana kejadiannya).',
    answerPlaceholder: '',
    ruleRef: 'Klarifikasi Kronologi 5W1H',
  },
  {
    question:
      'Tim Pemeriksa memperlihatkan dokumen/bukti terkait sebagaimana tercantum dalam Daftar Konfirmasi Bukti. Apakah Saudara/i mengakui kebenaran dokumen/fakta tersebut, atau terdapat tanggapan/sanggahan beserta bukti pendukung dari Saudara/i?',
    answerPlaceholder: '',
    ruleRef: 'Konfirmasi Alat Bukti & Pasal 59 ayat (2) Perdir No. 01/2023',
  },
  {
    question:
      'Apa faktor penyebab atau latar belakang terjadinya kondisi/tindakan tersebut, dan apakah Saudara/i telah melaporkan atau berkoordinasi dengan atasan langsung sebelumnya?',
    answerPlaceholder: '',
    ruleRef: 'Analisis Penyebab & Tanggung Jawab Atasan',
  },
  {
    question:
      'Apakah masih ada keterangan tambahan, bukti pendukung lain, atau hal yang ingin Saudara/i sampaikan maupun ralat sebelum Berita Acara Klarifikasi ini ditutup dan ditandatangani?',
    answerPlaceholder:
      'Tidak ada keterangan tambahan. Seluruh keterangan yang saya sampaikan telah dibacakan kembali dan sesuai dengan pernyataan saya yang sebenarnya.',
    ruleRef: 'Pernyataan Penutup Terklarifikasi',
  },
];
