import { SOPDocument } from './sop';

export type LegalProductCategory =
  | 'UNDANG_UNDANG'
  | 'PERATURAN_PEMERINTAH'
  | 'PERATURAN_PRESIDEN'
  | 'PERATURAN_MENTERI'
  | 'PERATURAN_DAERAH'
  | 'PERATURAN_KEPALA_DAERAH'
  | 'PERDIR'
  | 'SK_DIREKTUR'
  | 'EDARAN_INSTRUKSI'
  | 'LAINNYA';

export type LegalProductStatus =
  | 'Draft'
  | 'Review'
  | 'Berlaku / Disahkan'
  | 'Dicabut / Diarsipkan';

export type LegalStructureMode = 'BAB_PASAL' | 'DIKTUM' | 'TEKS_ASLI';

export interface LegalPageMargins {
  topMm?: number;
  rightMm?: number;
  bottomMm?: number;
  leftMm?: number;
}

export interface LegalTableRow {
  cells: string[];
}

export interface LegalContentTable {
  id: string;
  caption?: string;
  placement?: 'after_text' | 'before_text';
  headers: string[];
  rows: LegalTableRow[];
}

export interface LegalPasalItem {
  id: string;
  pasalNumber: string; // e.g., "1", "2", "3"
  pasalTitle?: string;
  bodyText: string; // Supports ayat "(1) ...", huruf "a. ...", angka "1. ...", pipe table, or [[TABEL_1]]
  tables?: LegalContentTable[];
}

export interface LegalChapterBlock {
  id: string;
  babNumber: string; // e.g., "I", "II"
  babTitle: string;  // e.g., "KETENTUAN UMUM"
  bagianLabel?: string; // e.g., "Bagian Kesatu - Pengangkatan Pegawai"
  pasals: LegalPasalItem[];
}

export interface LegalDictumItem {
  id: string;
  label: string; // e.g., "KESATU", "KEDUA", "KETIGA"
  title?: string;
  bodyText: string;
  tables?: LegalContentTable[];
}

export interface LegalAttachmentRow {
  label: string;
  value: string;
}

export interface LegalAttachment {
  id: string;
  headingTitle: string; // e.g., "PANGKAT DAN GOLONGAN PEGAWAI"
  introNote?: string;
  rows: LegalAttachmentRow[];
  freeBodyText?: string;
  tables?: LegalContentTable[];
}

export interface LegalProductDocument {
  id: string;
  category: LegalProductCategory;
  status: LegalProductStatus;
  structureMode: LegalStructureMode;

  // Kop Surat & Identitas Instansi
  kopLine1: string; // e.g., "PEMERINTAH KABUPATEN PASAMAN"
  kopLine2: string; // e.g., "PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO"
  kopAddress: string;
  kopCity: string; // e.g., "LUBUK SIKAPING"
  leftLogoUrl?: string;
  rightLogoUrl?: string;

  // Judul Naskah Resmi
  documentHeading: string; // e.g., "PERATURAN DIREKTUR" or "KEPUTUSAN DIREKTUR"
  institutionTitleLine: string; // e.g., "PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO"
  docNumber: string; // e.g., "01" or "012/KPTS-DIR/PERUMDA-TS/2026"
  year: number;
  numberLineDisplay: string; // e.g., "NOMOR  01  TAHUN  2023"
  titleSubject: string; // e.g., "KEPEGAWAIAN"
  summaryNote: string;
  enactingOfficerHeading: string; // e.g., "DIREKTUR PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO,"

  // Konsiderans
  menimbang: string[]; // a., b., c. ...
  menimbangTables?: LegalContentTable[];
  mengingat: string[]; // 1., 2., 3. ...
  mengingatTables?: LegalContentTable[];
  memperhatikan?: string[];
  memperhatikanTables?: LegalContentTable[];
  menetapkanText: string; // e.g., "PERATURAN DIREKTUR ... TENTANG KEPEGAWAIAN."
  menetapkanTables?: LegalContentTable[];

  // Batang Tubuh
  chapters: LegalChapterBlock[];
  dictums: LegalDictumItem[];

  // Penetapan & Penandatangan
  closingLocation: string; // e.g., "Lubuk Sikaping"
  closingDateText: string; // e.g., "April 2023" or "12 Januari 2026"
  signerPositionLabel: string; // e.g., "DIREKTUR,"
  signerName: string; // e.g., "AHMAD SUBUR, ST"
  signerNip?: string;

  // Lampiran
  attachments: LegalAttachment[];

  // Metadata & Sumber Konversi Dokumen
  convertedPlainText?: string;
  plainTextTables?: LegalContentTable[];
  pageMargins?: LegalPageMargins;
  sourceFileName?: string;
  sourceMimeType?: string;
  importedAt?: string;
  effectiveDate?: string;
  createdBy: string;
  createdByRole: string;
  createdAt: string;
  updatedBy: string;
  updatedAt: string;
  approvedAt?: string;

  // Sinkronisasi otomatis dari fitur SOP PermenPAN-RB (koleksi sop_documents)
  sourceSopId?: string;
  linkedSop?: SOPDocument;
}
