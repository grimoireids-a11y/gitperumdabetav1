export type BscPerspectiveId =
  | 'KEUANGAN'
  | 'PELANGGAN'
  | 'PROSES_INTERNAL'
  | 'PEMBELAJARAN_PERTUMBUHAN';

export type BscPeriodType = 'TAHUNAN' | 'TRIWULAN' | 'BULANAN';

export type BscPolarity = 'MAXIMIZE' | 'MINIMIZE' | 'STABILIZE';

export type BscTrafficLight = 'HIJAU' | 'KUNING' | 'MERAH' | 'BELUM_DIISI';

export type BscApprovalStatus = 'Draft' | 'Review Direksi / SPI' | 'Disahkan';

export type BscInitiativeStatus = 'Direncanakan' | 'Berjalan' | 'Selesai' | 'Tertunda';

export type BscPredicate = 'Sangat Baik' | 'Baik' | 'Cukup' | 'Kurang' | 'Belum Dinilai';

export type BscLinkedModuleKey =
  | 'EVKIN'
  | 'KPI'
  | 'RKA'
  | 'RISK'
  | 'FINDINGS'
  | 'HR'
  | 'MANUAL';

export interface BscPerspectiveConfig {
  id: BscPerspectiveId;
  name: string;
  shortName: string;
  weightPct: number; // Sum across 4 perspectives = 100
  description: string;
  computedScore: number; // 0..100
  weightedContribution: number; // computedScore * weightPct / 100
  status: BscTrafficLight;
}

export interface BscObjective {
  id: string;
  code: string; // e.g., SS-K1, SS-P1, SS-I1, SS-L1
  perspectiveId: BscPerspectiveId;
  title: string;
  description: string;
  strategicTheme: string;
  ownerUnitName: string;
  /** IDs of lower-tier / driver objectives that causally drive this objective */
  causalParentIds: string[];
  weightPct: number;
  computedScore: number; // 0..100
  status: BscTrafficLight;
}

export interface BscMeasure {
  id: string;
  code: string; // e.g., IK-K1
  objectiveId: string;
  perspectiveId: BscPerspectiveId;
  name: string;
  formula: string;
  unit: string;
  polarity: BscPolarity;
  weightPct: number;
  baseline: number;
  target: number;
  actual: number | null;
  greenThresholdPct: number; // default 90
  yellowThresholdPct: number; // default 75
  frequency: 'Bulanan' | 'Triwulanan' | 'Tahunan';
  dataSource: string;
  linkedModuleKey?: BscLinkedModuleKey;
  linkedEvkinKey?: string;
  linkedKpiCode?: string;
  ownerUnitName: string;
  /** Raw achievement percentage (can exceed 100%) */
  achievementPct: number;
  /** Normalized BSC score (0..100) used for objective & perspective roll-up */
  score: number;
  status: BscTrafficLight;
  notes: string;
}

export interface BscInitiative {
  id: string;
  code: string; // e.g., IN-01
  objectiveId: string;
  perspectiveId: BscPerspectiveId;
  title: string;
  description: string;
  picUnit: string;
  budgetEstimate: number;
  rkaLinkCode: string;
  startDate: string;
  endDate: string;
  progressPct: number; // 0..100
  status: BscInitiativeStatus;
  deliverable: string;
}

export interface BscSyncMeta {
  lastSyncedAt?: string;
  syncedBy?: string;
  updatedCount?: number;
  sourcesSummary?: string[];
}

export interface BscScorecard {
  id: string;
  year: number;
  periodType: BscPeriodType;
  periodValue: number; // 0 for TAHUNAN, 1..4 for TRIWULAN, 1..12 for BULANAN
  periodLabel: string;
  title: string;
  strategicHorizon: string;
  vision: string;
  mission: string[];
  strategicThemes: string[];
  perspectives: BscPerspectiveConfig[];
  objectives: BscObjective[];
  measures: BscMeasure[];
  initiatives: BscInitiative[];
  totalScore: number; // 0..100
  overallPredicate: BscPredicate;
  approvalStatus: BscApprovalStatus;
  preparedBy: string;
  preparedTitle: string;
  approvedBy: string;
  approvedTitle: string;
  syncMeta?: BscSyncMeta;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export const BSC_PERSPECTIVE_ORDER: BscPerspectiveId[] = [
  'KEUANGAN',
  'PELANGGAN',
  'PROSES_INTERNAL',
  'PEMBELAJARAN_PERTUMBUHAN',
];

export const BSC_PERSPECTIVE_LABELS: Record<BscPerspectiveId, string> = {
  KEUANGAN: 'Perspektif Keuangan',
  PELANGGAN: 'Perspektif Pelanggan & Pelayanan',
  PROSES_INTERNAL: 'Perspektif Proses Bisnis Internal',
  PEMBELAJARAN_PERTUMBUHAN: 'Perspektif Pembelajaran & Pertumbuhan',
};

export const BSC_PERSPECTIVE_SHORT_LABELS: Record<BscPerspectiveId, string> = {
  KEUANGAN: 'Keuangan',
  PELANGGAN: 'Pelanggan & Pelayanan',
  PROSES_INTERNAL: 'Proses Internal',
  PEMBELAJARAN_PERTUMBUHAN: 'Pembelajaran & Pertumbuhan',
};
