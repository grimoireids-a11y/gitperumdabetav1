export type SwotQuadrant = 'S' | 'W' | 'O' | 'T';

export type SwotAspectId =
  | 'keuangan_rka'
  | 'evkin_spip'
  | 'bsc_strategi'
  | 'kpi_kinerja'
  | 'risiko_rcsa'
  | 'audit_pkpt'
  | 'temuan_tl'
  | 'wbs_fraud'
  | 'sdm_absensi'
  | 'gudang_aset'
  | 'regulasi_sop';

export type SwotHealthStatus = 'Kuat' | 'Cukup' | 'Perlu Perhatian' | 'Kritis' | 'Belum Terisi';

export type SwotStrategicQuadrant = 'I' | 'II' | 'III' | 'IV';

export type TowsStrategyType = 'SO' | 'WO' | 'ST' | 'WT';

export interface SwotFactor {
  id: string;
  quadrant: SwotQuadrant;
  aspectId: SwotAspectId;
  aspectLabel: string;
  title: string;
  description: string;
  metricValue: string;
  metricLabel: string;
  sourceCollection: string;
  navigateTab: string;
  /** Raw relative importance weight before normalization (1..10) */
  rawWeight: number;
  /** Normalized weight within IFAS (S+W = 1.00) or EFAS (O+T = 1.00) */
  weight: number;
  /** Rating scale 1..4 (Strength/Opportunity: 3-4 strong, 1-2 moderate; Weakness/Threat: 1-4 severity/urgency) */
  rating: number;
  /** weight * rating */
  weightedScore: number;
  isAuto: boolean;
  priority: 'Tinggi' | 'Sedang' | 'Rendah';
}

export interface SwotAspectSummary {
  aspectId: SwotAspectId;
  label: string;
  shortLabel: string;
  navigateTab: string;
  healthScore: number; // 0..100
  status: SwotHealthStatus;
  hasData: boolean;
  recordCount: number;
  primaryMetricLabel: string;
  primaryMetricValue: string;
  secondaryMetricText: string;
  counts: {
    S: number;
    W: number;
    O: number;
    T: number;
  };
  keySummary: string;
}

export interface TowsStrategyItem {
  id: string;
  type: TowsStrategyType;
  code: string;
  title: string;
  rationale: string;
  actionSteps: string[];
  priority: 'Prioritas Utama' | 'Prioritas Menengah' | 'Penguatan Berkelanjutan';
  relatedAspects: SwotAspectId[];
  ownerUnit: string;
}

export interface SwotManualFactorInput {
  id: string;
  quadrant: SwotQuadrant;
  aspectId: SwotAspectId;
  title: string;
  description: string;
  metricLabel?: string;
  metricValue?: string;
  rawWeight: number;
  rating: number;
  priority: 'Tinggi' | 'Sedang' | 'Rendah';
  createdBy?: string;
  updatedAt?: string;
}

export interface SwotFactorOverride {
  rawWeight?: number;
  rating?: number;
  hidden?: boolean;
}

export interface SwotCustomOverlayDoc {
  id: string;
  year: number;
  customFactors: SwotManualFactorInput[];
  overrides: Record<string, SwotFactorOverride>;
  executiveNotes?: string;
  updatedAt: string;
  updatedBy: string;
}

export interface SwotAnalysisResult {
  year: number;
  unitScopeLabel: string;
  analyzedAt: string;
  totalRecordsAnalyzed: number;
  activeAspectsCount: number;
  totalAspectsCount: number;
  /** Weighted IFAS & EFAS scores */
  strengthScore: number;
  weaknessScore: number;
  opportunityScore: number;
  threatScore: number;
  ifasTotalScore: number;
  efasTotalScore: number;
  /** Cartesius coordinates: X = S - W, Y = O - T */
  axisX: number;
  axisY: number;
  quadrantPosition: SwotStrategicQuadrant;
  quadrantCode: string;
  quadrantTitle: string;
  quadrantStrategyMode: string;
  quadrantRecommendation: string;
  overallReadinessScore: number;
  aspects: SwotAspectSummary[];
  factors: SwotFactor[];
  towsStrategies: TowsStrategyItem[];
  executiveNotes: string;
}

export const SWOT_ASPECT_META: Record<
  SwotAspectId,
  { label: string; shortLabel: string; navigateTab: string; ownerUnit: string }
> = {
  keuangan_rka: {
    label: 'Keuangan, Kas, Piutang & RKA',
    shortLabel: 'Keuangan & RKA',
    navigateTab: 'finance',
    ownerUnit: 'Bagian Administrasi Umum & Keuangan',
  },
  evkin_spip: {
    label: 'Evaluasi Kinerja SPAM (EVKIN SPI)',
    shortLabel: 'EVKIN SPI',
    navigateTab: 'bpkp_assessment',
    ownerUnit: 'Direksi, Bagian Teknik & SPI',
  },
  bsc_strategi: {
    label: 'Balanced Scorecard & Peta Strategi',
    shortLabel: 'Balanced Scorecard',
    navigateTab: 'balanced_scorecard',
    ownerUnit: 'Direksi & Seluruh Kepala Bagian',
  },
  kpi_kinerja: {
    label: 'KPI Korporat & Kinerja Karyawan',
    shortLabel: 'KPI & Kinerja',
    navigateTab: 'kpi_management',
    ownerUnit: 'Bagian Umum & Seluruh Unit Kerja',
  },
  risiko_rcsa: {
    label: 'Manajemen Risiko 5x5 & RCSA',
    shortLabel: 'Risiko & RCSA',
    navigateTab: 'risk_register',
    ownerUnit: 'Satgas Manajemen Risiko & Pemilik Risiko',
  },
  audit_pkpt: {
    label: 'Perencanaan PKPT & Pelaksanaan Audit',
    shortLabel: 'PKPT & Audit',
    navigateTab: 'pkpt',
    ownerUnit: 'Satuan Pengawasan Intern (SPI)',
  },
  temuan_tl: {
    label: 'Temuan 5C & Tindak Lanjut Rekomendasi',
    shortLabel: 'Temuan & TL',
    navigateTab: 'follow_ups',
    ownerUnit: 'Seluruh Auditee & SPI',
  },
  wbs_fraud: {
    label: 'Integritas, WBS & Anti-Fraud',
    shortLabel: 'WBS & Fraud',
    navigateTab: 'wbs_management',
    ownerUnit: 'Tim Penanganan WBS & SPI',
  },
  sdm_absensi: {
    label: 'SDM, Kompetensi & Disiplin Absensi',
    shortLabel: 'SDM & Absensi',
    navigateTab: 'employee_attendance',
    ownerUnit: 'Subbag Kepegawaian & Umum',
  },
  gudang_aset: {
    label: 'Persediaan, Aset & Stock Opname',
    shortLabel: 'Gudang & Opname',
    navigateTab: 'stock_opname',
    ownerUnit: 'Pengurus Gudang & Keuangan',
  },
  regulasi_sop: {
    label: 'Tata Kelola, SOP & Produk Hukum',
    shortLabel: 'SOP & Hukum',
    navigateTab: 'legal_products',
    ownerUnit: 'Sekretariat, Hukum & SPI',
  },
};
