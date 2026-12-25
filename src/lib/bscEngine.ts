import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { db } from './firebase';
import {
  BSC_PERSPECTIVE_ORDER,
  BscMeasure,
  BscObjective,
  BscPeriodType,
  BscPerspectiveConfig,
  BscPredicate,
  BscScorecard,
  BscTrafficLight,
} from '../types/bsc';
import { EvkinReport } from '../types/evkin';

export const BSC_MONTH_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
] as const;

export function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 100) / 100;
}

export function getBscDocId(
  year: number,
  periodType: BscPeriodType,
  periodValue: number
): string {
  const safeValue = periodType === 'TAHUNAN' ? 0 : Math.max(1, periodValue);
  return `bsc_${year}_${periodType}_${safeValue}`;
}

export function getBscPeriodLabel(
  year: number,
  periodType: BscPeriodType,
  periodValue: number
): string {
  if (periodType === 'TAHUNAN') {
    return `Tahun Buku ${year}`;
  }
  if (periodType === 'TRIWULAN') {
    const roman = ['I', 'II', 'III', 'IV'][Math.min(3, Math.max(0, periodValue - 1))] || 'I';
    return `Triwulan ${roman} Tahun ${year}`;
  }
  const monthName =
    BSC_MONTH_NAMES[Math.min(11, Math.max(0, periodValue - 1))] || 'Januari';
  return `${monthName} ${year}`;
}

export function determineTrafficLight(
  score: number,
  greenThreshold = 90,
  yellowThreshold = 75
): BscTrafficLight {
  if (score >= greenThreshold) return 'HIJAU';
  if (score >= yellowThreshold) return 'KUNING';
  return 'MERAH';
}

export function determinePredicate(
  totalScore: number,
  hasAnyEvaluated: boolean
): BscPredicate {
  if (!hasAnyEvaluated) return 'Belum Dinilai';
  if (totalScore >= 90) return 'Sangat Baik';
  if (totalScore >= 75) return 'Baik';
  if (totalScore >= 60) return 'Cukup';
  return 'Kurang';
}

export function calculateMeasureMetrics(measure: BscMeasure): {
  achievementPct: number;
  score: number;
  status: BscTrafficLight;
} {
  if (
    measure.actual === null ||
    measure.actual === undefined ||
    !Number.isFinite(measure.actual)
  ) {
    return {
      achievementPct: 0,
      score: 0,
      status: 'BELUM_DIISI',
    };
  }

  const actual = Number(measure.actual);
  const target = Number(measure.target);
  let rawAchievement = 0;

  if (measure.polarity === 'MAXIMIZE') {
    if (target > 0) {
      rawAchievement = actual <= 0 ? 0 : (actual / target) * 100;
    } else if (target === 0) {
      rawAchievement = actual >= 0 ? 100 : 0;
    } else {
      // Negative target edge case
      rawAchievement = actual >= target ? 100 : Math.max(0, (target / actual) * 100);
    }
  } else if (measure.polarity === 'MINIMIZE') {
    if (target > 0) {
      if (actual <= 0) {
        rawAchievement = 100;
      } else {
        rawAchievement = (target / actual) * 100;
      }
    } else {
      // Target == 0 (zero-defect / zero-incident)
      rawAchievement = actual <= 0 ? 100 : Math.max(0, 100 - actual * 10);
    }
  } else {
    // STABILIZE
    const deviation = Math.abs(actual - target);
    const denom = Math.max(Math.abs(target), 1);
    rawAchievement = Math.max(0, (1 - deviation / denom) * 100);
  }

  const achievementPct = round2(Math.min(150, Math.max(0, rawAchievement)));
  const score = round2(Math.min(100, Math.max(0, rawAchievement)));
  const greenThreshold = Number(measure.greenThresholdPct) || 90;
  const yellowThreshold = Number(measure.yellowThresholdPct) || 75;
  const status = determineTrafficLight(score, greenThreshold, yellowThreshold);

  return { achievementPct, score, status };
}

export function recalculateBscScorecard(scorecard: BscScorecard): BscScorecard {
  // 1. Recalculate measures
  const recalculatedMeasures: BscMeasure[] = scorecard.measures.map((m) => {
    const metrics = calculateMeasureMetrics(m);
    return {
      ...m,
      achievementPct: metrics.achievementPct,
      score: metrics.score,
      status: metrics.status,
    };
  });

  // 2. Roll up measures -> objectives
  const recalculatedObjectives: BscObjective[] = scorecard.objectives.map((obj) => {
    const objMeasures = recalculatedMeasures.filter((m) => m.objectiveId === obj.id);
    const evaluated = objMeasures.filter((m) => m.status !== 'BELUM_DIISI');
    if (evaluated.length === 0) {
      return {
        ...obj,
        computedScore: 0,
        status: 'BELUM_DIISI',
      };
    }

    const totalWeight = evaluated.reduce((sum, m) => sum + Math.max(0, Number(m.weightPct) || 0), 0);
    let weightedAvg = 0;
    if (totalWeight > 0) {
      weightedAvg = evaluated.reduce(
        (sum, m) => sum + m.score * (Math.max(0, Number(m.weightPct) || 0) / totalWeight),
        0
      );
    } else {
      weightedAvg = evaluated.reduce((sum, m) => sum + m.score, 0) / evaluated.length;
    }

    const computedScore = round2(weightedAvg);
    return {
      ...obj,
      computedScore,
      status: determineTrafficLight(computedScore, 90, 75),
    };
  });

  // 3. Roll up objectives -> perspectives
  const recalculatedPerspectives: BscPerspectiveConfig[] = BSC_PERSPECTIVE_ORDER.map((pid) => {
    const existing = scorecard.perspectives.find((p) => p.id === pid);
    const base: BscPerspectiveConfig = existing || {
      id: pid,
      name: pid,
      shortName: pid,
      weightPct: 25,
      description: '',
      computedScore: 0,
      weightedContribution: 0,
      status: 'BELUM_DIISI',
    };

    const pObjectives = recalculatedObjectives.filter((o) => o.perspectiveId === pid);
    const evaluatedObjs = pObjectives.filter((o) => o.status !== 'BELUM_DIISI');

    if (evaluatedObjs.length === 0) {
      return {
        ...base,
        computedScore: 0,
        weightedContribution: 0,
        status: 'BELUM_DIISI',
      };
    }

    const totalObjWeight = evaluatedObjs.reduce(
      (sum, o) => sum + Math.max(0, Number(o.weightPct) || 0),
      0
    );
    let pScore = 0;
    if (totalObjWeight > 0) {
      pScore = evaluatedObjs.reduce(
        (sum, o) => sum + o.computedScore * (Math.max(0, Number(o.weightPct) || 0) / totalObjWeight),
        0
      );
    } else {
      pScore = evaluatedObjs.reduce((sum, o) => sum + o.computedScore, 0) / evaluatedObjs.length;
    }

    const computedScore = round2(pScore);
    const weightedContribution = round2((computedScore * (Number(base.weightPct) || 0)) / 100);
    return {
      ...base,
      computedScore,
      weightedContribution,
      status: determineTrafficLight(computedScore, 90, 75),
    };
  });

  // 4. Overall BSC Score
  const evaluatedPerspectives = recalculatedPerspectives.filter((p) => p.status !== 'BELUM_DIISI');
  const evaluatedWeightSum = evaluatedPerspectives.reduce(
    (sum, p) => sum + Math.max(0, Number(p.weightPct) || 0),
    0
  );

  let totalScore = 0;
  if (evaluatedPerspectives.length > 0) {
    if (evaluatedWeightSum > 0) {
      // Scale cleanly to 0..100 based on active perspective weights
      const rawContribution = evaluatedPerspectives.reduce(
        (sum, p) => sum + p.computedScore * (Math.max(0, Number(p.weightPct) || 0) / evaluatedWeightSum),
        0
      );
      totalScore = round2(rawContribution);
    } else {
      totalScore = round2(
        evaluatedPerspectives.reduce((sum, p) => sum + p.computedScore, 0) /
          evaluatedPerspectives.length
      );
    }
  }

  const hasAnyEvaluated = recalculatedMeasures.some((m) => m.status !== 'BELUM_DIISI');
  const overallPredicate = determinePredicate(totalScore, hasAnyEvaluated);

  return {
    ...scorecard,
    perspectives: recalculatedPerspectives,
    objectives: recalculatedObjectives,
    measures: recalculatedMeasures,
    totalScore,
    overallPredicate,
  };
}

export function formatBscNumber(val: number | null | undefined, decimals = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

export function formatBscCurrency(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'Rp 0';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(val);
}

function matchEvkinIndicatorValue(evkin: EvkinReport, key: string): number | null {
  const puprList = evkin?.lampiran5?.indicators || [];
  const findByPattern = (pattern: RegExp): number | null => {
    const found = puprList.find(
      (ind) => pattern.test(ind.name || '') || pattern.test(ind.id || '')
    );
    return found && Number.isFinite(found.rawValue) ? round2(found.rawValue) : null;
  };

  switch (key) {
    case 'ROE':
      return findByPattern(/return on equity|roe/i);
    case 'BOPO':
      return findByPattern(/rasio operasi|ratio operasional|bopo/i);
    case 'RASIO_KAS':
      return findByPattern(/rasio kas|ratio kas/i);
    case 'EFEKTIVITAS_PENAGIHAN':
      return findByPattern(/efektivitas penagihan|efektifitas penagihan/i);
    case 'SOLVABILITAS':
      return findByPattern(/solvabilitas/i);
    case 'CAKUPAN_TEKNIS':
      return findByPattern(/cakupan pelayanan teknis/i);
    case 'PERTUMBUHAN_PELANGGAN':
      return findByPattern(/pertumbuhan pelanggan/i);
    case 'PENYELESAIAN_PENGADUAN':
      return findByPattern(/penyelesaian pengaduan/i);
    case 'KUALITAS_AIR':
      return findByPattern(/kualitas air/i);
    case 'KONSUMSI_DOMESTIK':
      return findByPattern(/konsumsi air domestik/i);
    case 'EFISIENSI_PRODUKSI':
      return findByPattern(/rasio produksi|efisiensi produksi/i);
    case 'NRW':
      return findByPattern(/kehilangan air|nrw/i);
    case 'JAM_OPERASI':
      return findByPattern(/jam operasi/i);
    case 'TEKANAN_AIR':
      return findByPattern(/tekanan air/i);
    case 'PENGGANTIAN_METER':
      return findByPattern(/penggantian|kalibrasi meter/i);
    case 'RASIO_PEGAWAI':
      return findByPattern(/rasio pegawai/i);
    case 'RASIO_DIKLAT':
      return findByPattern(/rasio diklat pegawai/i);
    case 'RASIO_BIAYA_DIKLAT':
      return findByPattern(/biaya diklat/i);
    case 'SKOR_PUPR':
      return evkin?.lampiran5?.aspectScores?.total !== undefined
        ? round2(evkin.lampiran5.aspectScores.total)
        : null;
    case 'SKOR_KEPMENDAGRI':
      return evkin?.lampiran6?.totalScoreCurrent !== undefined
        ? round2(evkin.lampiran6.totalScoreCurrent)
        : null;
    default:
      return null;
  }
}

export interface BscCrossModuleSyncResult {
  scorecard: BscScorecard;
  updatedCount: number;
  sourcesSummary: string[];
}

export async function pullCrossModuleDataIntoBsc(
  scorecard: BscScorecard,
  year: number,
  actorName: string
): Promise<BscCrossModuleSyncResult> {
  const sourcesSummary: string[] = [];
  const extractedValues = new Map<string, { value: number; source: string }>();

  const [evkinRes, kpiItemsRes, kpiMeasRes, rkaRes, riskRes, recRes] =
    await Promise.allSettled([
      (async () => {
        const annualRef = doc(db, 'evkin_reports', `evkin_${year}_TAHUNAN_0`);
        const snap = await getDoc(annualRef);
        if (snap.exists()) return snap.data() as EvkinReport;
        const qEvkin = query(collection(db, 'evkin_reports'), where('year', '==', year));
        const listSnap = await getDocs(qEvkin);
        if (!listSnap.empty) return listSnap.docs[0].data() as EvkinReport;
        return null;
      })(),
      getDocs(query(collection(db, 'kpi_items'), where('year', '==', year))),
      getDocs(query(collection(db, 'kpi_measurements'), where('year', '==', year))),
      getDocs(query(collection(db, 'rka_items'), where('year', '==', year))),
      getDocs(query(collection(db, 'risk_registers'), where('year', '==', year))),
      getDocs(collection(db, 'recommendations')),
    ]);

  // 1. EVKIN SPI extraction
  let evkinDoc: EvkinReport | null = null;
  if (evkinRes.status === 'fulfilled' && evkinRes.value) {
    evkinDoc = evkinRes.value;
    sourcesSummary.push(`EVKIN SPI (${evkinDoc.periodLabel || `TA ${year}`})`);
  }

  // 2. KPI Korporat extraction
  const kpiValueByCode = new Map<string, number>();
  if (kpiItemsRes.status === 'fulfilled' && kpiMeasRes.status === 'fulfilled') {
    const kpiCodeById = new Map<string, string>();
    kpiItemsRes.value.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      const code = String(data.code || '').trim().toUpperCase();
      if (code) kpiCodeById.set(d.id, code);
    });

    const latestMonthByCode = new Map<string, { month: number; val: number }>();
    kpiMeasRes.value.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      const kpiId = String(data.kpiId || '');
      const code = kpiCodeById.get(kpiId);
      const val = Number(data.actualValue ?? data.actual);
      const month = Number(data.month || 0);
      if (code && Number.isFinite(val)) {
        const prev = latestMonthByCode.get(code);
        if (!prev || month >= prev.month) {
          latestMonthByCode.set(code, { month, val });
        }
      }
    });

    latestMonthByCode.forEach((entry, code) => {
      kpiValueByCode.set(code, round2(entry.val));
    });
    if (kpiValueByCode.size > 0) {
      sourcesSummary.push(`KPI Korporat (${kpiValueByCode.size} realisasi)`);
    }
  }

  // 3. RKA Realization %
  if (rkaRes.status === 'fulfilled' && !rkaRes.value.empty) {
    let totalBudget = 0;
    let totalRealization = 0;
    rkaRes.value.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      totalBudget += Number(data.budget || 0);
      totalRealization += Number(data.realization || 0);
    });
    if (totalBudget > 0) {
      extractedValues.set('SERAPAN_RKA', {
        value: round2((totalRealization / totalBudget) * 100),
        source: `RKA TA ${year}`,
      });
      sourcesSummary.push(`RKA TA ${year} (${rkaRes.value.size} pos)`);
    }
  }

  // 4. Risk Register mitigation %
  if (riskRes.status === 'fulfilled' && !riskRes.value.empty) {
    const total = riskRes.value.size;
    let mitigated = 0;
    riskRes.value.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      const st = String(data.mitigationStatus || data.status || '').toLowerCase();
      if (st.includes('selesai') || st.includes('terkendali') || st.includes('mitigasi')) {
        mitigated += 1;
      }
    });
    if (total > 0) {
      extractedValues.set('MITIGASI_RISIKO', {
        value: round2((mitigated / total) * 100),
        source: `Register Risiko TA ${year}`,
      });
      sourcesSummary.push(`Register Risiko (${total} risiko)`);
    }
  }

  // 5. Recommendations Follow-Up %
  if (recRes.status === 'fulfilled' && !recRes.value.empty) {
    const total = recRes.value.size;
    let completed = 0;
    recRes.value.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      const st = String(data.status || '').toLowerCase();
      if (st === 'selesai' || st === 'tuntas' || st === 'closed') {
        completed += 1;
      }
    });
    if (total > 0) {
      extractedValues.set('TINDAK_LANJUT_AUDIT', {
        value: round2((completed / total) * 100),
        source: `Tindak Lanjut Audit (${completed}/${total})`,
      });
      sourcesSummary.push(`Tindak Lanjut Audit (${completed}/${total} tuntas)`);
    }
  }

  let updatedCount = 0;
  const updatedMeasures: BscMeasure[] = scorecard.measures.map((m) => {
    let nextVal: number | null = null;
    let syncNote = '';

    // Priority 1: Explicit linkedKpiCode from KPI Korporat
    if (m.linkedKpiCode) {
      const kpiMatch = kpiValueByCode.get(m.linkedKpiCode.trim().toUpperCase());
      if (kpiMatch !== undefined) {
        nextVal = kpiMatch;
        syncNote = `Disinkronkan dari KPI Korporat (${m.linkedKpiCode})`;
      }
    }

    // Priority 2: EVKIN SPI Lampiran 5 / 6
    if (nextVal === null && m.linkedEvkinKey && evkinDoc) {
      const evVal = matchEvkinIndicatorValue(evkinDoc, m.linkedEvkinKey);
      if (evVal !== null) {
        nextVal = evVal;
        syncNote = `Disinkronkan dari EVKIN SPI (${evkinDoc.periodLabel})`;
      }
    }

    // Priority 3: Aggregated module metrics (RKA, Risk, Findings/Recommendations)
    if (nextVal === null && m.linkedEvkinKey) {
      const modMatch = extractedValues.get(m.linkedEvkinKey);
      if (modMatch) {
        nextVal = modMatch.value;
        syncNote = `Disinkronkan dari ${modMatch.source}`;
      }
    }

    if (nextVal !== null) {
      updatedCount += 1;
      return {
        ...m,
        actual: nextVal,
        notes: syncNote || m.notes,
      };
    }

    return m;
  });

  const nowIso = new Date().toISOString();
  const nextScorecard = recalculateBscScorecard({
    ...scorecard,
    measures: updatedMeasures,
    syncMeta: {
      lastSyncedAt: nowIso,
      syncedBy: actorName,
      updatedCount,
      sourcesSummary,
    },
    updatedAt: nowIso,
    updatedBy: actorName,
  });

  return {
    scorecard: nextScorecard,
    updatedCount,
    sourcesSummary,
  };
}
