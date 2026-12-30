export type WitnessRequestClassification = 'Biasa' | 'Penting' | 'Rahasia' | 'Sangat Rahasia';

export type WitnessRequestSourceType =
  | 'audit_assignment'
  | 'wbs_assignment'
  | 'clarification'
  | 'manual';

export type WitnessRequestStatus =
  | 'Draft'
  | 'Diajukan ke Direktur'
  | 'Disetujui Direktur'
  | 'Selesai'
  | 'Dibatalkan';

export type WitnessRoleCategory =
  | 'Saksi Fakta'
  | 'Saksi Administrasi / Keuangan'
  | 'Saksi Teknis / Lapangan'
  | 'Atasan Langsung / Kepala Unit'
  | 'Saksi Pelapor / Informasi Awal'
  | 'Saksi Pembanding / Ahli Internal';

export interface WitnessRequestItem {
  id: string;
  employeeId?: string;
  name: string;
  nip: string;
  position: string;
  unitName: string;
  witnessRole: WitnessRoleCategory;
  testimonyFocus: string;
}

export interface WitnessRequestLetter {
  id: string;
  year: number;
  letterNumber: string;
  letterDate: string;
  location: string;
  classification: WitnessRequestClassification;
  attachmentText: string;
  subject: string;
  recipientTitle: string;
  recipientName: string;
  recipientPlace: string;
  sourceType: WitnessRequestSourceType;
  linkedAssignmentId?: string;
  linkedAssignmentNumber?: string;
  linkedClarificationId?: string;
  linkedCaseCode?: string;
  linkedCaseTitle?: string;
  legalBasis: string[];
  backgroundNarrative: string;
  examinationTopic: string;
  scheduleDate: string;
  scheduleTime: string;
  schedulePlace: string;
  requiredDocuments: string;
  witnesses: WitnessRequestItem[];
  closingNarrative: string;
  copiesTo: string[];
  signatoryPosition: string;
  signatoryName: string;
  signatoryNip: string;
  includeDirectorDispositionBox: boolean;
  directorDispositionNote?: string;
  directorApprovedDate?: string;
  status: WitnessRequestStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type IntegrityDeclarationScope =
  | 'Tim Pemeriksa SPI'
  | 'Saksi Pemeriksaan'
  | 'Pihak Terkait / Pendamping';

export type IntegrityDeclarationSourceType =
  | 'audit_assignment'
  | 'wbs_assignment'
  | 'clarification'
  | 'witness_request'
  | 'manual';

export type IntegrityDeclarationStatus = 'Draft' | 'Menunggu TTD' | 'Ditandatangani';

export interface IntegrityConfidentialityDeclaration {
  id: string;
  year: number;
  documentNumber: string;
  declarationDate: string;
  location: string;
  declarationScope: IntegrityDeclarationScope;
  sourceType: IntegrityDeclarationSourceType;
  linkedAssignmentId?: string;
  linkedAssignmentNumber?: string;
  linkedAssignmentDate?: string;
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
  conflictStatements: string[];
  confidentialityStatements: string[];
  closingStatement: string;
  showStampDutyBox: boolean;
  showSupervisorWitness: boolean;
  supervisorPosition?: string;
  supervisorName?: string;
  supervisorNip?: string;
  status: IntegrityDeclarationStatus;
  signedAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface LetterKopOptions {
  mode: 'manual' | 'digital' | 'none';
  manualTopSpaceCm: number;
}

export const DEFAULT_WITNESS_LEGAL_BASIS: string[] = [
  'Peraturan Pemerintah Nomor 54 Tahun 2017 tentang Badan Usaha Milik Daerah (BUMD).',
  'Piagam Pengawasan Intern (Internal Audit Charter) dan Standar Pelaksanaan Tugas Satuan Pengawasan Intern (SPI).',
  'Peraturan Direktur tentang Kepegawaian, Disiplin Pegawai, dan Tata Cara Pemeriksaan / Klarifikasi Internal Perusahaan.',
];

export const DEFAULT_WITNESS_COPIES_TO: string[] = [
  'Dewan Pengawas Perumda Air Minum Tirta Saiyo (sebagai laporan)',
  'Kepala Bagian / Kepala Unit Kerja terkait',
  'Arsip Satuan Pengawasan Intern (SPI)',
];

export const WITNESS_ROLE_OPTIONS: WitnessRoleCategory[] = [
  'Saksi Fakta',
  'Saksi Administrasi / Keuangan',
  'Saksi Teknis / Lapangan',
  'Atasan Langsung / Kepala Unit',
  'Saksi Pelapor / Informasi Awal',
  'Saksi Pembanding / Ahli Internal',
];

export const WITNESS_STATUS_META: Record<
  WitnessRequestStatus,
  { label: string; tone: 'slate' | 'amber' | 'sky' | 'emerald' | 'rose' }
> = {
  Draft: { label: 'Draft', tone: 'slate' },
  'Diajukan ke Direktur': { label: 'Diajukan ke Direktur', tone: 'amber' },
  'Disetujui Direktur': { label: 'Disetujui Direktur', tone: 'sky' },
  Selesai: { label: 'Saksi Hadir / Selesai', tone: 'emerald' },
  Dibatalkan: { label: 'Dibatalkan', tone: 'rose' },
};

export const DECLARATION_STATUS_META: Record<
  IntegrityDeclarationStatus,
  { label: string; tone: 'slate' | 'amber' | 'emerald' }
> = {
  Draft: { label: 'Draft', tone: 'slate' },
  'Menunggu TTD': { label: 'Menunggu TTD Manual', tone: 'amber' },
  Ditandatangani: { label: 'Ditandatangani / Arsip', tone: 'emerald' },
};

export const DEFAULT_CONFLICT_STATEMENTS_AUDITOR: string[] = [
  'Tidak memiliki hubungan keluarga sedarah maupun semenda, hubungan kekerabatan, hubungan keuangan, atau afiliasi pribadi dengan pejabat, pegawai, rekanan, maupun pihak yang sedang diperiksa/diaudit yang dapat memengaruhi independensi dan objektivitas pemeriksaan.',
  'Tidak memiliki kepentingan pribadi, bisnis, finansial, maupun keuntungan langsung maupun tidak langsung atas hasil pemeriksaan, objek pemeriksaan, atau keputusan yang diambil pada unit kerja terkait.',
  'Tidak pernah terlibat secara langsung dalam operasional, pengambilan keputusan, penyusunan transaksi, atau pengelolaan kegiatan yang menjadi objek pemeriksaan dalam kurun waktu paling sedikit 1 (satu) tahun terakhir.',
  'Tidak akan meminta, menerima, atau menjanjikan pemberian uang, barang, fasilitas, potongan harga, hiburan, maupun gratifikasi dalam bentuk apa pun dari pihak yang diperiksa atau pihak lain yang berkepentingan.',
  'Apabila di kemudian hari selama pelaksanaan penugasan timbul atau diketahui adanya potensi benturan kepentingan, saya bersedia segera melaporkan secara tertulis kepada Kepala Satuan Pengawasan Intern (SPI) / Pimpinan Perusahaan dan mengundurkan diri dari penugasan dimaksud.',
];

export const DEFAULT_CONFLICT_STATEMENTS_WITNESS: string[] = [
  'Tidak memiliki benturan kepentingan pribadi, finansial, maupun tekanan dari pihak mana pun dalam memberikan keterangan, data, dan dokumen yang diminta oleh Tim Pemeriksa Satuan Pengawasan Intern (SPI).',
  'Akan memberikan keterangan yang sebenar-benarnya, jujur, objektif, dan sesuai dengan fakta yang saya lihat, dengar, alami, atau ketahui secara langsung tanpa menambah, mengurangi, atau merekayasa informasi.',
  'Tidak menerima imbalan, janji, gratifikasi, atau intervensi dalam bentuk apa pun dari pihak yang diperiksa maupun pihak lain untuk menyembunyikan atau mengubah fakta pemeriksaan.',
  'Apabila terdapat hubungan kekerabatan atau potensi benturan kepentingan dengan pihak terkait dalam pemeriksaan ini, saya bersedia mengungkapkannya secara terbuka kepada Tim Pemeriksa SPI.',
];

export const DEFAULT_CONFIDENTIALITY_STATEMENTS_AUDITOR: string[] = [
  'Menjaga kerahasiaan mutlak seluruh informasi, data keuangan, dokumen, bukti elektronik/fisik, kertas kerja pemeriksaan (KKA), identitas pelapor (Whistleblowing System), keterangan saksi, berita acara klarifikasi (BAK), serta rancangan maupun hasil pemeriksaan.',
  'Tidak menggandakan, menyalin, memfoto, menyimpan di perangkat pribadi tanpa otorisasi, membocorkan, mendiskusikan, atau menyebarluaskan materi pemeriksaan kepada pihak mana pun yang tidak berwenang, baik di dalam maupun di luar lingkungan perusahaan.',
  'Hanya menggunakan seluruh data, informasi, dan dokumen yang diperoleh semata-mata untuk kepentingan pelaksanaan tugas pemeriksaan/audit sesuai Surat Perintah Tugas yang berlaku.',
  'Kewajiban menjaga kerahasiaan sebagaimana dimaksud tetap mengikat secara penuh baik selama pelaksanaan penugasan berlangsung maupun setelah penugasan pemeriksaan selesai dan/atau setelah saya tidak lagi menjabat pada penugasan dimaksud.',
  'Bersedia menerima sanksi disiplin kepegawaian, sanksi kode etik auditor intern, maupun konsekuensi hukum sesuai peraturan perundang-undangan yang berlaku apabila terbukti melanggar pernyataan ini.',
];

export const DEFAULT_CONFIDENTIALITY_STATEMENTS_WITNESS: string[] = [
  'Menjaga kerahasiaan seluruh materi pertanyaan, keterangan yang disampaikan, dokumen/bukti yang ditunjukkan, identitas pihak lain yang terlibat, serta substansi proses pemeriksaan atau klarifikasi yang sedang dilaksanakan oleh Satuan Pengawasan Intern (SPI).',
  'Tidak membocorkan, menceritakan, menggandakan, merekam tanpa izin, atau menyebarluaskan informasi terkait jalannya pemeriksaan/klarifikasi kepada rekan kerja, pihak terperiksa, media, maupun pihak luar mana pun yang tidak berwenang.',
  'Kewajiban menjaga kerahasiaan ini tetap berlaku selama proses pemeriksaan berjalan maupun setelah pemeriksaan dinyatakan selesai.',
  'Bersedia dikenakan sanksi disiplin kepegawaian maupun sanksi hukum sesuai ketentuan perusahaan dan peraturan perundang-undangan apabila terbukti melanggar pernyataan kerahasiaan ini.',
];

export function getDefaultStatementsByScope(scope: IntegrityDeclarationScope): {
  conflictStatements: string[];
  confidentialityStatements: string[];
  closingStatement: string;
} {
  if (scope === 'Tim Pemeriksa SPI') {
    return {
      conflictStatements: [...DEFAULT_CONFLICT_STATEMENTS_AUDITOR],
      confidentialityStatements: [...DEFAULT_CONFIDENTIALITY_STATEMENTS_AUDITOR],
      closingStatement:
        'Demikian Surat Pernyataan Tidak Ada Benturan Kepentingan dan Menjaga Kerahasiaan Pemeriksaan ini saya buat dengan sebenarnya, dalam keadaan sadar, tanpa paksaan dari pihak mana pun, untuk dipergunakan sebagaimana mestinya dalam pelaksanaan tugas pengawasan intern.',
    };
  }
  return {
    conflictStatements: [...DEFAULT_CONFLICT_STATEMENTS_WITNESS],
    confidentialityStatements: [...DEFAULT_CONFIDENTIALITY_STATEMENTS_WITNESS],
    closingStatement:
      'Demikian Surat Pernyataan Tidak Ada Benturan Kepentingan dan Menjaga Kerahasiaan Pemeriksaan ini saya buat dengan penuh kesadaran dan tanggung jawab, tanpa tekanan atau paksaan dari pihak mana pun, untuk dipergunakan sebagaimana mestinya.',
  };
}
