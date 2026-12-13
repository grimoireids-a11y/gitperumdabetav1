import {
  KPIItem,
  KPIMeasurement,
  KPIPerspective,
  KPIPolarity,
  KPISettings,
  KPILevel,
  KPIEmployeeReview,
  KPIEmployeeBehavioralScores,
} from '../types/audit';
import { Employee } from '../types/hr';

export interface KPICalculationResult {
  rawAchievementPct: number;
  cappedAchievementPct: number;
  weightedScore: number;
  trafficLight: 'HIJAU' | 'KUNING' | 'MERAH';
  formulaNote: string;
  effectiveTarget: number;
}

export interface KPIPredicateInfo {
  code: 'A+' | 'A' | 'B' | 'C' | 'D';
  label: string;
  description: string;
  hrRecommendation: string;
  performanceIndex: number; // Skala konversi 0.60 - 1.20 untuk acuan tunjangan kinerja / pembinaan
  wasCappedByGating: boolean;
  failedGatingKpis: string[];
}

export interface PerspectiveScoreSummary {
  perspective: KPIPerspective;
  targetWeight: number;
  configuredWeight: number;
  kpiCount: number;
  measuredCount: number;
  avgAchievementPct: number;
  weightedScore: number;
}

export interface ResolvedKPIPeriodResult {
  exactMeasurement?: KPIMeasurement;
  periodTargetValue: number;
  periodCalc?: KPICalculationResult;
  ytdTargetValue: number;
  ytdRealizationValue?: number;
  ytdCalc?: KPICalculationResult;
  fyProgressPct?: number;
  periodsReported: number;
  targetBasisLabel: string;
}

export interface EmployeeScorecardDetailItem {
  kpi: KPIItem;
  resolved: ResolvedKPIPeriodResult;
}

export interface EmployeeScorecardSummary {
  employee: Employee;
  kpis: EmployeeScorecardDetailItem[];
  kpiCount: number;
  measuredCount: number;
  verifiedCount: number;
  totalConfiguredWeight: number;
  weightStatus: 'VALID' | 'KURANG' | 'LEBIH' | 'KOSONG';
  // Komponen 1: KPI Individu (Hasil Kerja)
  rawIndividualWeightedScore: number;
  normalizedIndividualScore: number; // Skor proporsional terhadap bobot terukur
  individualEffectiveScore: number; // Skor basis untuk komposit
  // Komponen 2: Alignment Korporat / Unit Kerja
  alignmentSourceLabel: string;
  alignmentScore: number;
  // Komponen 3: Perilaku Kerja & Kedisiplinan
  behaviorScore: number;
  attendanceDisciplinePct?: number;
  review?: KPIEmployeeReview;
  // Komposisi & Skor Akhir
  scoringMode: 'COMPOSITE_STANDARD' | 'PURE_INDIVIDUAL_KPI';
  weightsUsed: {
    individualPct: number;
    alignmentPct: number;
    behaviorPct: number;
  };
  compositeRawScore: number;
  finalScore: number;
  predicate: KPIPredicateInfo;
  greenCount: number;
  yellowCount: number;
  redCount: number;
  unmeasuredCount: number;
}

export const MONTH_SHORT_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
] as const;

export const DEFAULT_BEHAVIORAL_SCORES: KPIEmployeeBehavioralScores = {
  integritas: 85,
  pelayanan: 85,
  akuntabilitas: 85,
  kolaborasi: 85,
  inovasi: 82,
  disiplinKehadiran: 88,
};

export function roundNumber(val: number, decimals = 2): number {
  if (!Number.isFinite(val)) return 0;
  const factor = Math.pow(10, decimals);
  return Math.round((val + Number.EPSILON) * factor) / factor;
}

export function getPolarityLabel(polarity: KPIPolarity): string {
  switch (polarity) {
    case 'MAXIMIZE':
      return 'Semakin Tinggi Semakin Baik';
    case 'MINIMIZE':
      return 'Semakin Rendah Semakin Baik';
    case 'STABILIZE':
      return 'Rentang Optimal (Band)';
    case 'ZERO_TARGET':
      return 'Target Nol (Zero Defect)';
    case 'MILESTONE':
      return 'Kualitatif / Milestone';
    default:
      return polarity;
  }
}

export function getLevelLabel(level: KPILevel): string {
  switch (level) {
    case 1:
      return 'Tingkat 1 : KPI Perusahaan';
    case 2:
      return 'Tingkat 2 : KPI Direktur';
    case 3:
      return 'Tingkat 3 : KPI Bidang';
    case 4:
      return 'Tingkat 4 : KPI SubBidang/Unit';
    case 5:
      return 'Tingkat 5 : KPI Individu Pegawai';
    default:
      return `Tingkat ${level}`;
  }
}

export function getFrequencyLabel(frequency?: string): string {
  if (frequency === 'Triwulanan') return 'Triwulanan (3 Bln)';
  return frequency || 'Bulanan';
}

export function getPeriodLabel(
  periodType: 'Bulanan' | 'Triwulanan' | 'Tahunan',
  periodIndex: number,
  year: number
): string {
  if (periodType === 'Tahunan') return `Tahunan ${year}`;
  if (periodType === 'Triwulanan') {
    const spans = ['Jan–Mar', 'Apr–Jun', 'Jul–Sep', 'Okt–Des'];
    const q = Math.max(1, Math.min(4, periodIndex));
    return `TW ${q} (${spans[q - 1]} ${year})`;
  }
  const m = Math.max(1, Math.min(12, periodIndex));
  return `${MONTH_SHORT_LABELS[m - 1]} ${year}`;
}

/**
 * Menentukan target periodik dan target kumulatif YTD secara akurat
 * sesuai standar pelacakan berkala:
 * - Jika `monthlyTargets` diisi (Jan..Des), dipakai langsung (dijumlahkan untuk CUMULATIVE, dirata-rata untuk AVERAGE, nilai bulan tsb untuk LAST_VALUE).
 * - Jika tidak diisi dan KPI bertipe CUMULATIVE + `useProRataCumulativeTarget !== false`, target dihitung pro-rata (Target Tahunan × bulan/12 atau triwulan/4).
 */
export function resolveKpiPeriodTargets(
  kpi: Pick<KPIItem, 'targetValue' | 'accumulationType' | 'monthlyTargets'>,
  periodType: 'Bulanan' | 'Triwulanan' | 'Tahunan',
  periodIndex: number,
  settings?: Partial<KPISettings>
): { periodTarget: number; ytdTarget: number; basisLabel: string } {
  const decimals = settings?.roundingDecimals ?? 2;
  const useProRata = settings?.useProRataCumulativeTarget ?? true;
  const mt = kpi.monthlyTargets;
  const hasCustomMonthly =
    mt && Object.keys(mt).some((k) => Number(k) >= 1 && Number(k) <= 12 && Number.isFinite(mt[Number(k)]));

  if (periodType === 'Tahunan') {
    return {
      periodTarget: roundNumber(kpi.targetValue, decimals),
      ytdTarget: roundNumber(kpi.targetValue, decimals),
      basisLabel: 'Target Tahunan Penuh',
    };
  }

  if (periodType === 'Bulanan') {
    const m = Math.max(1, Math.min(12, periodIndex));
    if (hasCustomMonthly && mt) {
      const mVal = Number.isFinite(mt[m]) ? mt[m] : kpi.targetValue;
      const slice: number[] = [];
      for (let i = 1; i <= m; i++) {
        slice.push(Number.isFinite(mt[i]) ? mt[i] : kpi.accumulationType === 'CUMULATIVE' ? kpi.targetValue / 12 : kpi.targetValue);
      }
      if (kpi.accumulationType === 'CUMULATIVE') {
        const ytdSum = slice.reduce((s, v) => s + v, 0);
        return {
          periodTarget: roundNumber(mVal, decimals),
          ytdTarget: roundNumber(ytdSum, decimals),
          basisLabel: `Jadwal Target Bulanan (Akumulasi Jan–${MONTH_SHORT_LABELS[m - 1]})`,
        };
      }
      if (kpi.accumulationType === 'AVERAGE') {
        const avg = slice.reduce((s, v) => s + v, 0) / slice.length;
        return {
          periodTarget: roundNumber(mVal, decimals),
          ytdTarget: roundNumber(avg, decimals),
          basisLabel: `Jadwal Target Bulanan (Rata-rata s.d. ${MONTH_SHORT_LABELS[m - 1]})`,
        };
      }
      return {
        periodTarget: roundNumber(mVal, decimals),
        ytdTarget: roundNumber(mVal, decimals),
        basisLabel: `Target Bulan ${MONTH_SHORT_LABELS[m - 1]}`,
      };
    }

    if (kpi.accumulationType === 'CUMULATIVE' && useProRata) {
      return {
        periodTarget: roundNumber(kpi.targetValue / 12, decimals),
        ytdTarget: roundNumber((kpi.targetValue * m) / 12, decimals),
        basisLabel: `Pro-Rata YTD (${m}/12 Target Tahunan)`,
      };
    }

    return {
      periodTarget: roundNumber(kpi.targetValue, decimals),
      ytdTarget: roundNumber(kpi.targetValue, decimals),
      basisLabel: 'Standar Target Tetap Periode',
    };
  }

  // Triwulanan
  const q = Math.max(1, Math.min(4, periodIndex));
  if (hasCustomMonthly && mt) {
    const startM = (q - 1) * 3 + 1;
    const endM = q * 3;
    const qSlice: number[] = [];
    const ytdSlice: number[] = [];
    for (let i = 1; i <= endM; i++) {
      const v = Number.isFinite(mt[i]) ? mt[i] : kpi.accumulationType === 'CUMULATIVE' ? kpi.targetValue / 12 : kpi.targetValue;
      ytdSlice.push(v);
      if (i >= startM) qSlice.push(v);
    }
    if (kpi.accumulationType === 'CUMULATIVE') {
      return {
        periodTarget: roundNumber(qSlice.reduce((s, v) => s + v, 0), decimals),
        ytdTarget: roundNumber(ytdSlice.reduce((s, v) => s + v, 0), decimals),
        basisLabel: `Jadwal Target Triwulanan (Akumulasi TW1–TW${q})`,
      };
    }
    if (kpi.accumulationType === 'AVERAGE') {
      return {
        periodTarget: roundNumber(qSlice.reduce((s, v) => s + v, 0) / qSlice.length, decimals),
        ytdTarget: roundNumber(ytdSlice.reduce((s, v) => s + v, 0) / ytdSlice.length, decimals),
        basisLabel: `Jadwal Target Triwulanan (Rata-rata TW1–TW${q})`,
      };
    }
    const lastVal = qSlice[qSlice.length - 1] ?? kpi.targetValue;
    return {
      periodTarget: roundNumber(lastVal, decimals),
      ytdTarget: roundNumber(lastVal, decimals),
      basisLabel: `Target Posisi Akhir TW ${q}`,
    };
  }

  if (kpi.accumulationType === 'CUMULATIVE' && useProRata) {
    return {
      periodTarget: roundNumber(kpi.targetValue / 4, decimals),
      ytdTarget: roundNumber((kpi.targetValue * q) / 4, decimals),
      basisLabel: `Pro-Rata YTD (TW ${q} = ${q}/4 Target Tahunan)`,
    };
  }

  return {
    periodTarget: roundNumber(kpi.targetValue, decimals),
    ytdTarget: roundNumber(kpi.targetValue, decimals),
    basisLabel: 'Standar Target Tetap Periode',
  };
}

/**
 * Mesin kalkulasi capaian KPI sesuai Standar Baku BUMN / BUMD Air Minum / BSC / SKP:
 * - MAXIMIZE: (Realisasi / Target) × 100%
 * - MINIMIZE:
 *     - LINEAR_2_MINUS_RATIO (Standar BUMN/BUMD): (2 - Realisasi / Target) × 100%
 *     - INVERSE_RATIO (Rasio Terbalik): (Target / Realisasi) × 100%
 * - ZERO_TARGET: 100% jika 0, penalti terukur per kejadian
 * - STABILIZE: 100% dalam [rangeMin, rangeMax], penalti proporsional di luar rentang
 * - MILESTONE: (Realisasi / Target) × 100%
 */
export function calculateKPIAchievement(
  kpi: Pick<
    KPIItem,
    | 'polarity'
    | 'targetValue'
    | 'rangeMin'
    | 'rangeMax'
    | 'zeroPenaltyStep'
    | 'weight'
    | 'capMaxPct'
    | 'floorMinPct'
  >,
  realizationValue: number,
  settings?: Partial<KPISettings>,
  targetOverride?: number
): KPICalculationResult {
  const capMax = kpi.capMaxPct > 0 ? kpi.capMaxPct : settings?.defaultCapMaxPct ?? 120;
  const floorMin = kpi.floorMinPct >= 0 ? kpi.floorMinPct : settings?.defaultFloorMinPct ?? 0;
  const decimals = settings?.roundingDecimals ?? 2;
  const greenMin = settings?.greenThresholdPct ?? 95;
  const yellowMin = settings?.yellowThresholdPct ?? 80;
  const minimizeMode = settings?.minimizeFormulaMode ?? 'LINEAR_2_MINUS_RATIO';

  const effectiveTarget =
    targetOverride !== undefined && Number.isFinite(targetOverride)
      ? targetOverride
      : kpi.targetValue;

  let raw = 0;
  let formulaNote = '';

  switch (kpi.polarity) {
    case 'MAXIMIZE': {
      if (effectiveTarget > 0) {
        raw = (realizationValue / effectiveTarget) * 100;
        formulaNote = `Realisasi (${realizationValue}) / Target (${effectiveTarget}) × 100%`;
      } else if (effectiveTarget === 0) {
        raw = realizationValue >= 0 ? 100 : 0;
        formulaNote = 'Target 0 terpenuhi';
      } else {
        raw = 0;
        formulaNote = 'Target tidak valid';
      }
      break;
    }

    case 'MINIMIZE': {
      if (effectiveTarget <= 0) {
        raw = realizationValue <= 0 ? 100 : Math.max(floorMin, 100 - realizationValue * 20);
        formulaNote =
          realizationValue <= 0
            ? 'Target ≤ 0 tercapai sempurna (100%)'
            : `Target ≤ 0 penalti deviasi: 100% - (${realizationValue} × 20%)`;
      } else if (minimizeMode === 'LINEAR_2_MINUS_RATIO') {
        // Standar BUMN/BUMD/SKP: (2 - Realisasi / Target) × 100%
        raw = (2 - realizationValue / effectiveTarget) * 100;
        formulaNote = `(2 - Realisasi (${realizationValue}) / Target (${effectiveTarget})) × 100% [Standar Linear BUMN/BUMD]`;
      } else {
        if (realizationValue <= 0) {
          raw = capMax;
          formulaNote = `Realisasi ≤ 0 (optimal maksimal, dibatasi ${capMax}%)`;
        } else {
          raw = (effectiveTarget / realizationValue) * 100;
          formulaNote = `Target (${effectiveTarget}) / Realisasi (${realizationValue}) × 100% [Rasio Terbalik]`;
        }
      }
      break;
    }

    case 'ZERO_TARGET': {
      const step = kpi.zeroPenaltyStep && kpi.zeroPenaltyStep > 0 ? kpi.zeroPenaltyStep : 20;
      if (realizationValue <= 0) {
        raw = 100;
        formulaNote = 'Zero-Defect tercapai (0 kejadian = 100%)';
      } else {
        raw = Math.max(floorMin, 100 - realizationValue * step);
        formulaNote = `100% - (${realizationValue} kejadian × penalti ${step}%)`;
      }
      break;
    }

    case 'STABILIZE': {
      const minBand = kpi.rangeMin ?? effectiveTarget * 0.9;
      const maxBand = kpi.rangeMax ?? effectiveTarget * 1.1;
      if (realizationValue >= minBand && realizationValue <= maxBand) {
        raw = 100;
        formulaNote = `Berada dalam rentang optimal [${minBand} – ${maxBand}] = 100%`;
      } else if (realizationValue < minBand) {
        raw = minBand > 0 ? Math.max(floorMin, (realizationValue / minBand) * 100) : floorMin;
        formulaNote = `Di bawah batas bawah: (${realizationValue} / ${minBand}) × 100%`;
      } else if (minimizeMode === 'LINEAR_2_MINUS_RATIO' && maxBand > 0) {
        raw = Math.max(floorMin, (2 - realizationValue / maxBand) * 100);
        formulaNote = `Melampaui batas atas: (2 - ${realizationValue} / ${maxBand}) × 100%`;
      } else {
        raw = realizationValue > 0 ? Math.max(floorMin, (maxBand / realizationValue) * 100) : floorMin;
        formulaNote = `Melampaui batas atas: (${maxBand} / ${realizationValue}) × 100%`;
      }
      break;
    }

    case 'MILESTONE': {
      if (effectiveTarget > 0) {
        raw = (realizationValue / effectiveTarget) * 100;
        formulaNote = `Skor/Progres (${realizationValue}) / Target (${effectiveTarget}) × 100%`;
      } else {
        raw = 0;
        formulaNote = 'Target milestone belum ditetapkan';
      }
      break;
    }
  }

  const rawRounded = roundNumber(Math.max(0, raw), decimals);
  const capped = roundNumber(Math.min(capMax, Math.max(floorMin, raw)), decimals);
  const weightedScore = roundNumber((capped * (kpi.weight || 0)) / 100, decimals);

  const trafficLight: 'HIJAU' | 'KUNING' | 'MERAH' =
    capped >= greenMin ? 'HIJAU' : capped >= yellowMin ? 'KUNING' : 'MERAH';

  return {
    rawAchievementPct: rawRounded,
    cappedAchievementPct: capped,
    weightedScore,
    trafficLight,
    formulaNote,
    effectiveTarget,
  };
}

/**
 * Menghitung realisasi Periode Berjalan dan Year-to-Date (YTD)
 * sesuai tipe akumulasi masing-masing KPI (CUMULATIVE, AVERAGE, LAST_VALUE)
 * dan membandingkannya terhadap Target Periode / Target YTD pro-rata atau jadwal bulanan.
 */
export function resolveKpiPeriodMeasurement(
  kpi: KPIItem,
  measurements: KPIMeasurement[],
  periodType: 'Bulanan' | 'Triwulanan' | 'Tahunan',
  periodIndex: number,
  settings?: Partial<KPISettings>
): ResolvedKPIPeriodResult {
  const { periodTarget, ytdTarget, basisLabel } = resolveKpiPeriodTargets(
    kpi,
    periodType,
    periodIndex,
    settings
  );

  const matching = measurements
    .filter((m) => m.kpiId === kpi.id && m.year === kpi.year && m.periodType === periodType)
    .sort((a, b) => a.periodIndex - b.periodIndex);

  const exact = matching.find((m) => m.periodIndex === periodIndex);
  const upToPeriod = matching.filter((m) => m.periodIndex <= periodIndex);

  // Jika memilih Tahunan dan belum ada entri Tahunan eksplisit, fallback dari pengukuran Bulanan (1..12) atau Triwulanan (1..4)
  let sourceList = upToPeriod;
  if (periodType === 'Tahunan' && sourceList.length === 0) {
    const monthlyAll = measurements
      .filter((m) => m.kpiId === kpi.id && m.year === kpi.year && m.periodType === 'Bulanan')
      .sort((a, b) => a.periodIndex - b.periodIndex);
    if (monthlyAll.length > 0) {
      sourceList = monthlyAll;
    } else {
      const quarterlyAll = measurements
        .filter((m) => m.kpiId === kpi.id && m.year === kpi.year && m.periodType === 'Triwulanan')
        .sort((a, b) => a.periodIndex - b.periodIndex);
      sourceList = quarterlyAll;
    }
  }

  const periodCalc = exact
    ? calculateKPIAchievement(kpi, exact.realizationValue, settings, periodTarget)
    : undefined;

  if (sourceList.length === 0) {
    return {
      exactMeasurement: exact,
      periodTargetValue: periodTarget,
      periodCalc,
      ytdTargetValue: ytdTarget,
      periodsReported: 0,
      targetBasisLabel: basisLabel,
    };
  }

  let ytdVal = sourceList[sourceList.length - 1].realizationValue;
  if (kpi.accumulationType === 'CUMULATIVE') {
    ytdVal = sourceList.reduce((sum, item) => sum + (item.realizationValue || 0), 0);
  } else if (kpi.accumulationType === 'AVERAGE') {
    ytdVal =
      sourceList.reduce((sum, item) => sum + (item.realizationValue || 0), 0) /
      sourceList.length;
  }

  const decimals = settings?.roundingDecimals ?? 2;
  const roundedYtdVal = roundNumber(ytdVal, decimals);
  const ytdCalc = calculateKPIAchievement(kpi, roundedYtdVal, settings, ytdTarget);

  // Hitung progres terhadap Target Tahunan (Full Year)
  const fyCalc = calculateKPIAchievement(kpi, roundedYtdVal, settings, kpi.targetValue);

  return {
    exactMeasurement: exact,
    periodTargetValue: periodTarget,
    periodCalc,
    ytdTargetValue: ytdTarget,
    ytdRealizationValue: roundedYtdVal,
    ytdCalc,
    fyProgressPct: fyCalc.cappedAchievementPct,
    periodsReported: sourceList.length,
    targetBasisLabel: basisLabel,
  };
}

export function getPredicateFromScore(
  effectiveScore: number,
  wasCappedByGating = false,
  failedGatingKpis: string[] = []
): KPIPredicateInfo {
  if (effectiveScore >= 105) {
    return {
      code: 'A+',
      label: 'Istimewa',
      description:
        'Melampaui target strategis secara merata dengan kepatuhan mutu dan tata kelola terjaga.',
      hrRecommendation:
        'Sangat Direkomendasikan untuk Apresiasi / Bonus Kinerja Maksimal & Pengembangan Karir (Talent Pool).',
      performanceIndex: 1.15,
      wasCappedByGating,
      failedGatingKpis,
    };
  }
  if (effectiveScore >= 95) {
    return {
      code: 'A',
      label: 'Sangat Baik',
      description:
        'Sasaran kinerja tercapai optimal sesuai target Kontrak Kinerja, Rencana Bisnis, dan RKA.',
      hrRecommendation:
        'Kinerja Memenuhi Standar Unggul · Pertahankan ritme dan dorong peran mentoring unit.',
      performanceIndex: 1.05,
      wasCappedByGating,
      failedGatingKpis,
    };
  }
  if (effectiveScore >= 85) {
    return {
      code: 'B',
      label: 'Baik',
      description:
        'Kinerja berjalan baik sesuai ekspektasi, namun terdapat beberapa indikator yang memerlukan akselerasi.',
      hrRecommendation:
        'Sesuai Ekspektasi · Lakukan coaching periodik pada indikator berstatus Kuning untuk mencapai zona Hijau.',
      performanceIndex: 1.0,
      wasCappedByGating,
      failedGatingKpis,
    };
  }
  if (effectiveScore >= 75) {
    return {
      code: 'C',
      label: 'Cukup',
      description:
        'Pencapaian masih di bawah target optimal dan memerlukan tindakan korektif terstruktur.',
      hrRecommendation:
        'Perlu Perbaikan Terarah · Wajib menyusun Rencana Aksi Perbaikan & evaluasi bulanan bersama atasan.',
      performanceIndex: 0.85,
      wasCappedByGating,
      failedGatingKpis,
    };
  }
  return {
    code: 'D',
    label: 'Kurang',
    description:
      'Capaian kinerja belum memenuhi standar minimal. Wajib evaluasi & rencana aksi menyeluruh.',
    hrRecommendation:
      'Masuk Program Pembinaan Khusus (PIP / Performance Improvement Plan) & supervisi ketat atasan langsung.',
    performanceIndex: 0.7,
    wasCappedByGating,
    failedGatingKpis,
  };
}

export function evaluateOverallPredicate(
  totalWeightedScore: number,
  kpis: KPIItem[],
  resolvedAchievements: Map<string, KPICalculationResult>,
  settings?: Partial<KPISettings>
): { effectiveScore: number; predicate: KPIPredicateInfo } {
  const enforceGating = settings?.enforceGatingCap ?? true;
  const gatingCapScore = settings?.gatingMaxTotalScore ?? 84.99;

  const failedGatingKpis: string[] = [];
  if (enforceGating) {
    kpis.forEach((k) => {
      if (!k.isGating) return;
      const calc = resolvedAchievements.get(k.id);
      if (!calc) return;
      const minThreshold = k.gatingThresholdPct ?? 95;
      if (calc.cappedAchievementPct < minThreshold) {
        failedGatingKpis.push(`${k.code} ${k.name} (${calc.cappedAchievementPct}% < ${minThreshold}%)`);
      }
    });
  }

  const wasCappedByGating = failedGatingKpis.length > 0 && totalWeightedScore > gatingCapScore;
  const effectiveScore = wasCappedByGating
    ? roundNumber(gatingCapScore, settings?.roundingDecimals ?? 2)
    : roundNumber(totalWeightedScore, settings?.roundingDecimals ?? 2);

  return {
    effectiveScore,
    predicate: getPredicateFromScore(effectiveScore, wasCappedByGating, failedGatingKpis),
  };
}

export function computeBehavioralAverage(scores: KPIEmployeeBehavioralScores): number {
  const vals = [
    scores.integritas,
    scores.pelayanan,
    scores.akuntabilitas,
    scores.kolaborasi,
    scores.inovasi,
    scores.disiplinKehadiran,
  ].map((v) => Math.max(0, Math.min(100, Number(v) || 0)));
  return roundNumber(vals.reduce((s, v) => s + v, 0) / vals.length, 2);
}

/**
 * Menghitung Scorecard Kinerja Individu Karyawan secara menyeluruh:
 * - Menggabungkan seluruh KPI milik karyawan (`employeeId === employee.id`)
 * - Validasi total bobot 100%
 * - Skor Komposit Baku BUMD/BUMN:
 *   (KPI Individu × 70%) + (Alignment KPI Korporat/Unit × 15%) + (Perilaku Kerja & Disiplin × 15%)
 *   atau Mode Murni 100% KPI Individu sesuai `settings.employeeScoringMode`.
 */
export function calculateEmployeeScorecard(params: {
  employee: Employee;
  employeeKpis: KPIItem[];
  measurements: KPIMeasurement[];
  periodType: 'Bulanan' | 'Triwulanan' | 'Tahunan';
  periodIndex: number;
  corporateScore: number;
  unitScoreMap: Map<string, number>;
  review?: KPIEmployeeReview;
  attendanceDisciplinePct?: number;
  settings?: Partial<KPISettings>;
}): EmployeeScorecardSummary {
  const {
    employee,
    employeeKpis,
    measurements,
    periodType,
    periodIndex,
    corporateScore,
    unitScoreMap,
    review,
    attendanceDisciplinePct,
    settings,
  } = params;

  const decimals = settings?.roundingDecimals ?? 2;
  const scoringMode = settings?.employeeScoringMode ?? 'COMPOSITE_STANDARD';
  const compWeights = settings?.employeeCompositeWeights ?? {
    individualKpiPct: 70,
    corporateUnitAlignmentPct: 15,
    behaviorDisciplinePct: 15,
  };

  const totalConfiguredWeight = roundNumber(
    employeeKpis.reduce((sum, k) => sum + (k.weight || 0), 0),
    2
  );

  const weightStatus: EmployeeScorecardSummary['weightStatus'] =
    employeeKpis.length === 0
      ? 'KOSONG'
      : Math.abs(totalConfiguredWeight - 100) < 0.01
      ? 'VALID'
      : totalConfiguredWeight < 100
      ? 'KURANG'
      : 'LEBIH';

  const achMap = new Map<string, KPICalculationResult>();
  let rawIndividualWeightedScore = 0;
  let measuredWeightSum = 0;
  let measuredCount = 0;
  let verifiedCount = 0;
  let greenCount = 0;
  let yellowCount = 0;
  let redCount = 0;

  const detailItems: EmployeeScorecardDetailItem[] = employeeKpis.map((kpi) => {
    const resolved = resolveKpiPeriodMeasurement(
      kpi,
      measurements,
      periodType,
      periodIndex,
      settings
    );
    if (resolved.ytdCalc) {
      measuredCount += 1;
      achMap.set(kpi.id, resolved.ytdCalc);
      rawIndividualWeightedScore += resolved.ytdCalc.weightedScore;
      measuredWeightSum += kpi.weight || 0;
      if (resolved.ytdCalc.trafficLight === 'HIJAU') greenCount += 1;
      else if (resolved.ytdCalc.trafficLight === 'KUNING') yellowCount += 1;
      else redCount += 1;
    }
    if (resolved.exactMeasurement?.spiVerificationStatus === 'Terverifikasi SPI') {
      verifiedCount += 1;
    }
    return { kpi, resolved };
  });

  rawIndividualWeightedScore = roundNumber(rawIndividualWeightedScore, decimals);
  const normalizedIndividualScore =
    measuredWeightSum > 0
      ? roundNumber((rawIndividualWeightedScore / measuredWeightSum) * 100, decimals)
      : 0;

  // Gunakan raw weighted score jika bobot terukur = 100% (atau penuh); gunakan raw jika ada bobot belum diukur agar ketat terhadap target yang belum dipenuhi
  const individualEffectiveScore =
    totalConfiguredWeight > 0 && Math.abs(totalConfiguredWeight - 100) < 0.01
      ? rawIndividualWeightedScore
      : totalConfiguredWeight > 0
      ? roundNumber((rawIndividualWeightedScore / totalConfiguredWeight) * 100, decimals)
      : 0;

  // Alignment Unit / Korporat
  const unitKey = (employee.unitName || '').trim().toLowerCase();
  const matchedUnitScore = unitKey ? unitScoreMap.get(unitKey) : undefined;
  const alignmentScore =
    matchedUnitScore !== undefined && matchedUnitScore > 0
      ? roundNumber(matchedUnitScore, decimals)
      : roundNumber(corporateScore, decimals);
  const alignmentSourceLabel =
    matchedUnitScore !== undefined && matchedUnitScore > 0
      ? `KPI Unit (${employee.unitName})`
      : 'KPI Korporat (Perusahaan)';

  // Perilaku & Disiplin Absensi
  let behaviorScore = 0;
  if (review) {
    behaviorScore = roundNumber(review.behavioralAvgScore, decimals);
  } else if (attendanceDisciplinePct !== undefined) {
    behaviorScore = roundNumber(
      computeBehavioralAverage({
        ...DEFAULT_BEHAVIORAL_SCORES,
        disiplinKehadiran: attendanceDisciplinePct,
      }),
      decimals
    );
  }

  const weightsUsed =
    scoringMode === 'PURE_INDIVIDUAL_KPI'
      ? { individualPct: 100, alignmentPct: 0, behaviorPct: 0 }
      : {
          individualPct: compWeights.individualKpiPct,
          alignmentPct: compWeights.corporateUnitAlignmentPct,
          behaviorPct: compWeights.behaviorDisciplinePct,
        };

  let compositeRawScore = 0;
  if (measuredCount > 0 || review || (scoringMode === 'COMPOSITE_STANDARD' && alignmentScore > 0 && employeeKpis.length > 0)) {
    if (scoringMode === 'PURE_INDIVIDUAL_KPI') {
      compositeRawScore = individualEffectiveScore;
    } else {
      const effectiveBehavior = behaviorScore > 0 ? behaviorScore : 0;
      const effectiveAlignment = alignmentScore > 0 ? alignmentScore : 0;
      compositeRawScore = roundNumber(
        (individualEffectiveScore * weightsUsed.individualPct) / 100 +
          (effectiveAlignment * weightsUsed.alignmentPct) / 100 +
          (effectiveBehavior * weightsUsed.behaviorPct) / 100,
        decimals
      );
    }
  }

  const { effectiveScore: finalScore, predicate } = evaluateOverallPredicate(
    compositeRawScore,
    employeeKpis,
    achMap,
    settings
  );

  return {
    employee,
    kpis: detailItems,
    kpiCount: employeeKpis.length,
    measuredCount,
    verifiedCount,
    totalConfiguredWeight,
    weightStatus,
    rawIndividualWeightedScore,
    normalizedIndividualScore,
    individualEffectiveScore,
    alignmentSourceLabel,
    alignmentScore,
    behaviorScore,
    attendanceDisciplinePct,
    review,
    scoringMode,
    weightsUsed,
    compositeRawScore,
    finalScore,
    predicate,
    greenCount,
    yellowCount,
    redCount,
    unmeasuredCount: Math.max(0, employeeKpis.length - measuredCount),
  };
}
