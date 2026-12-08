export type SOPGroup =
  | 'SOP SATUAN PENGAWAS INTERN'
  | 'SOP BIDANG TEKNIK'
  | 'SOP BIDANG UMUM dan KEUANGAN'
  | 'SOP BIDANG HUBUNGAN LANGGANAN'
  | 'SOP SEKRETARIS BUMDAM'
  | 'SOP LAINNYA';

export type SOPSymbolType = 'START_END' | 'PROCESS' | 'DECISION' | 'OFF_PAGE';

export type SOPStatus =
  | 'Draft'
  | 'Review Kepala SPI'
  | 'Berlaku / Disahkan'
  | 'Diarsipkan';

export interface SOPActor {
  id: string;
  name: string;
  shortLabel?: string;
  unitOrPosition?: string;
  order: number;
}

export interface SOPMutuBaku {
  kelengkapan: string;
  waktu: string;
  output: string;
}

export interface SOPStep {
  id: string;
  stepNumber: number;
  activity: string;
  symbolType: SOPSymbolType;
  actorId: string;
  secondaryActorIds?: string[];
  mutuBaku: SOPMutuBaku;
  /** Target stepNumber when DECISION evaluates to Ya / Lanjut (defaults to next step) */
  branchYesTarget?: number;
  branchYesLabel?: string;
  /** Target stepNumber when DECISION evaluates to Tidak / Revisi (can loop back or jump) */
  branchNoTarget?: number;
  branchNoLabel?: string;
  notes?: string;
}

export interface SOPRevisionEntry {
  id: string;
  revisionNumber: string;
  date: string;
  summary: string;
  updatedBy: string;
}

export interface SOPDocument {
  id: string;
  sopNumber: string;
  title: string;
  group: SOPGroup;
  ownerUnit: string;
  institutionName: string;
  createdDate: string;
  revisionDate: string;
  effectiveDate: string;
  revisionNumber: string;
  approvedByPosition: string;
  approvedByName: string;
  approvedByNip: string;
  preparedByName: string;
  preparedByPosition: string;
  status: SOPStatus;
  summaryObjective: string;

  // 6 Komponen Identitas & Kualifikasi Wajib PermenPAN-RB Nomor 35 Tahun 2012
  legalBasis: string[];
  executorQualifications: string[];
  relatedSops: string[];
  equipmentAndTools: string[];
  warnings: string;
  recordingAndFiling: string;

  // Pelaksana (Kolom Swimlane) & Prosedur (Baris + Flowchart + Mutu Baku)
  actors: SOPActor[];
  steps: SOPStep[];

  // Metadata tambahan untuk kelengkapan tata naskah & distribusi
  distributionUnits: string[];
  relatedFormCodes: string[];
  estimatedTotalDurationLabel?: string;
  revisions: SOPRevisionEntry[];

  createdBy: string;
  createdByRole: string;
  createdAt: string;
  updatedBy: string;
  updatedAt: string;
  approvedAt?: string;
}
