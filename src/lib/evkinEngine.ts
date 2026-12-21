import {
  EvkinAccountLine,
  EvkinKepmendagriCategory,
  EvkinKepmendagriIndicator,
  EvkinLampiran10Cakupan,
  EvkinLampiran11KualitasAir,
  EvkinLampiran13Fcr,
  EvkinLampiran16Produksi,
  EvkinLampiran19Springate,
  EvkinLampiran5Pupr,
  EvkinLampiran6Kepmendagri,
  EvkinPeriodType,
  EvkinPuprCategory,
  EvkinPuprIndicator,
  EvkinReport,
} from '../types/evkin';

export const EVKIN_MONTH_NAMES = [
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
];

export const EVKIN_QUARTER_LABELS = [
  'Triwulan I (Jan–Mar)',
  'Triwulan II (Apr–Jun)',
  'Triwulan III (Jul–Sep)',
  'Triwulan IV (Okt–Des)',
];

export function buildEvkinPeriodLabel(
  year: number,
  periodType: EvkinPeriodType,
  periodIndex: number
): string {
  if (periodType === 'TAHUNAN') return `Tahun Buku ${year}`;
  if (periodType === 'TRIWULAN') {
    const q = Math.min(4, Math.max(1, periodIndex || 1));
    const romans = ['I', 'II', 'III', 'IV'];
    return `Triwulan ${romans[q - 1]} Tahun ${year}`;
  }
  const m = Math.min(12, Math.max(1, periodIndex || 1));
  return `${EVKIN_MONTH_NAMES[m - 1]} ${year}`;
}

export function buildEvkinDocId(
  year: number,
  periodType: EvkinPeriodType,
  periodIndex: number
): string {
  if (periodType === 'TAHUNAN') return `evkin_${year}_TAHUNAN`;
  if (periodType === 'TRIWULAN') return `evkin_${year}_TW${Math.min(4, Math.max(1, periodIndex || 1))}`;
  return `evkin_${year}_M${String(Math.min(12, Math.max(1, periodIndex || 1))).padStart(2, '0')}`;
}

export function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function round3(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round((n + Number.EPSILON) * 1000) / 1000;
}

export function formatIdNumber(val: number, decimals = 2): string {
  const safe = Number.isFinite(val) ? val : 0;
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

export function formatIdInt(val: number): string {
  const safe = Number.isFinite(val) ? Math.round(val) : 0;
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatIdCurrency(val: number, decimals = 2): string {
  const safe = Number.isFinite(val) ? val : 0;
  const abs = Math.abs(safe);
  const formatted = formatIdNumber(abs, decimals);
  return safe < 0 ? `-Rp${formatted}` : `Rp${formatted}`;
}

export function formatIdAccounting(val: number, decimals = 0): string {
  const safe = Number.isFinite(val) ? val : 0;
  if (Math.abs(safe) < 0.0001) return '-';
  const formatted = formatIdNumber(Math.abs(safe), decimals);
  return safe < 0 ? `(${formatted})` : formatted;
}

export function sanitizeForFirestore<T>(input: T): T {
  if (input === undefined) return null as unknown as T;
  if (input === null || typeof input !== 'object') return input;
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (v !== undefined) {
      out[k] = sanitizeForFirestore(v);
    }
  }
  return out as T;
}

// ==========================================
// 1. KEMENPUPR / BPPSPAM (LAMPIRAN 5) ENGINE
// ==========================================

export function scorePuprIndicator(id: string, raw: number): number {
  switch (id) {
    case 'pupr_roe':
      if (raw >= 10) return 5;
      if (raw >= 7) return 4;
      if (raw >= 3) return 3;
      if (raw >= 0) return 2;
      return 1;
    case 'pupr_bopo':
      if (raw <= 0.5) return 5;
      if (raw <= 0.65) return 4;
      if (raw <= 0.85) return 3;
      if (raw <= 1.0) return 2;
      return 1;
    case 'pupr_cash_ratio':
      if (raw >= 100) return 5;
      if (raw >= 80) return 4;
      if (raw >= 60) return 3;
      if (raw >= 40) return 2;
      return 1;
    case 'pupr_collection':
      if (raw >= 90) return 5;
      if (raw >= 85) return 4;
      if (raw >= 80) return 3;
      if (raw >= 75) return 2;
      return 1;
    case 'pupr_solvency':
      if (raw >= 200) return 5;
      if (raw >= 170) return 4;
      if (raw >= 135) return 3;
      if (raw >= 100) return 2;
      return 1;
    case 'pupr_coverage':
    case 'pupr_complaint':
    case 'pupr_water_quality':
    case 'pupr_pressure':
    case 'pupr_training_ratio':
      if (raw >= 80) return 5;
      if (raw >= 60) return 4;
      if (raw >= 40) return 3;
      if (raw >= 20) return 2;
      return 1;
    case 'pupr_growth':
      if (raw >= 10) return 5;
      if (raw >= 8) return 4;
      if (raw >= 6) return 3;
      if (raw >= 4) return 2;
      return 1;
    case 'pupr_consumption':
      if (raw >= 30) return 5;
      if (raw >= 25) return 4;
      if (raw >= 20) return 3;
      if (raw >= 15) return 2;
      return 1;
    case 'pupr_production_eff':
      if (raw >= 90) return 5;
      if (raw >= 80) return 4;
      if (raw >= 70) return 3;
      if (raw >= 60) return 2;
      return 1;
    case 'pupr_nrw':
      if (raw <= 25) return 5;
      if (raw <= 30) return 4;
      if (raw <= 35) return 3;
      if (raw <= 40) return 2;
      return 1;
    case 'pupr_service_hours':
      if (raw >= 21) return 5;
      if (raw >= 18) return 4;
      if (raw >= 16) return 3;
      if (raw >= 12) return 2;
      return 1;
    case 'pupr_meter_cal':
      if (raw >= 20) return 5;
      if (raw >= 15) return 4;
      if (raw >= 10) return 3;
      if (raw >= 5) return 2;
      return 1;
    case 'pupr_staff_ratio':
      if (raw <= 0) return 1;
      if (raw <= 6) return 5;
      if (raw <= 8) return 4;
      if (raw <= 10) return 3;
      if (raw <= 12) return 2;
      return 1;
    case 'pupr_training_cost':
      if (raw >= 10) return 5;
      if (raw >= 7.5) return 4;
      if (raw >= 5) return 3;
      if (raw >= 2.5) return 2;
      return 1;
    default:
      return 1;
  }
}

export function getPuprCategory(total: number): EvkinPuprCategory {
  if (total > 2.8) return 'SEHAT';
  if (total >= 2.2) return 'KURANG SEHAT';
  return 'SAKIT';
}

export function calculateLampiran5Pupr(l5: EvkinLampiran5Pupr): EvkinLampiran5Pupr {
  const recalculated: EvkinPuprIndicator[] = l5.indicators.map((ind) => {
    let raw = 0;
    if (ind.denominator !== 0) {
      if (ind.formulaSuffix === 'X 100%') {
        raw = (ind.numerator / ind.denominator) * 100;
      } else if (ind.formulaSuffix === '/ 12') {
        raw = ind.numerator / ind.denominator / 12;
      } else {
        raw = ind.numerator / ind.denominator;
      }
    }
    const rawRounded = round2(raw);
    const score = scorePuprIndicator(ind.id, rawRounded);
    const weightedScore = round2(score * ind.weight);
    return {
      ...ind,
      rawValue: rawRounded,
      score,
      weightedScore,
    };
  });

  const sumAspect = (aspect: EvkinPuprIndicator['aspect']) =>
    round2(
      recalculated
        .filter((i) => i.aspect === aspect)
        .reduce((acc, i) => acc + i.score * i.weight, 0)
    );

  const keuangan = sumAspect('KEUANGAN');
  const pelayanan = sumAspect('PELAYANAN');
  const operasional = sumAspect('OPERASIONAL');
  const sdm = sumAspect('SDM');
  const total = round2(keuangan + pelayanan + operasional + sdm);

  return {
    ...l5,
    indicators: recalculated,
    aspectScores: {
      keuangan,
      pelayanan,
      operasional,
      sdm,
      total,
    },
    category: getPuprCategory(total),
  };
}

// ==========================================
// 2. KEPMENDAGRI NO. 47/1999 (LAMPIRAN 6) ENGINE
// ==========================================

export function getKepmendagriCategory(total: number): EvkinKepmendagriCategory {
  if (total > 75) return 'BAIK SEKALI';
  if (total > 60) return 'BAIK';
  if (total > 45) return 'CUKUP';
  if (total > 30) return 'KURANG';
  return 'TIDAK BAIK';
}

function scoreKepmendagriItem(
  ind: EvkinKepmendagriIndicator,
  num: number,
  den: number,
  grade?: string
): { display: string; points: number } {
  const g = (grade || '').trim();

  switch (ind.id) {
    case 'km_keu_1a': {
      const val = den !== 0 ? round2((num / den) * 100) : 0;
      const pts = val > 10 ? 5 : val > 7 ? 4 : val > 3 ? 3 : val > 0 ? 2 : 1;
      return { display: `${formatIdNumber(val, 2)}%`, points: pts };
    }
    case 'km_keu_1b': {
      const val = round2(num - den);
      const pts = val > 12 ? 5 : val > 9 ? 4 : val > 6 ? 3 : val > 3 ? 2 : 1;
      return { display: `${formatIdNumber(val, 2)}%`, points: pts };
    }
    case 'km_keu_2a': {
      const val = den !== 0 ? round2((num / den) * 100) : 0;
      const pts = val > 20 ? 5 : val > 14 ? 4 : val > 6 ? 3 : val > 0 ? 2 : 1;
      return { display: `${formatIdNumber(val, 2)}%`, points: pts };
    }
    case 'km_keu_2b': {
      const val = round2(num - den);
      const pts = val > 12 ? 5 : val > 9 ? 4 : val > 6 ? 3 : val > 3 ? 2 : 1;
      return { display: `${formatIdNumber(val, 2)}%`, points: pts };
    }
    case 'km_keu_3': {
      const val = den !== 0 ? round2(num / den) : 0;
      let pts = 1;
      if (val >= 1.75 && val <= 2.0) pts = 5;
      else if ((val >= 1.5 && val < 1.75) || (val > 2.0 && val <= 2.3)) pts = 4;
      else if ((val >= 1.25 && val < 1.5) || (val > 2.3 && val <= 2.7)) pts = 3;
      else if ((val >= 1.0 && val < 1.25) || (val > 2.7 && val <= 3.0)) pts = 2;
      else pts = 1;
      return { display: formatIdNumber(val, 2), points: pts };
    }
    case 'km_keu_4': {
      const val = den !== 0 ? round2(num / den) : 0;
      const pts = val <= 0.5 ? 5 : val <= 0.7 ? 4 : val <= 0.8 ? 3 : val <= 1.0 ? 2 : 1;
      return { display: formatIdNumber(val, 2), points: pts };
    }
    case 'km_keu_5': {
      const val = den !== 0 ? round2(num / den) : 999;
      const pts = val > 2.0 ? 5 : val > 1.7 ? 4 : val > 1.3 ? 3 : val > 1.0 ? 2 : 1;
      return { display: den === 0 ? '~' : formatIdNumber(val, 2), points: pts };
    }
    case 'km_keu_6': {
      const val = den !== 0 ? round2(num / den) : 0;
      const pts = val <= 0.5 ? 5 : val <= 0.65 ? 4 : val <= 0.85 ? 3 : val <= 1.0 ? 2 : 1;
      return { display: formatIdNumber(val, 2), points: pts };
    }
    case 'km_keu_7': {
      if (den <= 0) return { display: '~', points: 5 };
      const val = round2(num / den);
      const pts = val > 2.0 ? 5 : val > 1.7 ? 4 : val > 1.3 ? 3 : val > 1.0 ? 2 : 1;
      return { display: formatIdNumber(val, 2), points: pts };
    }
    case 'km_keu_8': {
      const val = den !== 0 ? round2(num / den) : 0;
      const pts = val <= 2 ? 5 : val <= 4 ? 4 : val <= 6 ? 3 : val <= 8 ? 2 : 1;
      return { display: formatIdNumber(val, 2), points: pts };
    }
    case 'km_keu_9': {
      const val = den !== 0 ? round2(num / den) : 0;
      const pts = val <= 60 ? 5 : val <= 90 ? 4 : val <= 150 ? 3 : val <= 180 ? 2 : 1;
      return { display: formatIdNumber(val, 2), points: pts };
    }
    case 'km_keu_10': {
      const val = den !== 0 ? round2((num / den) * 100) : 0;
      const pts = val > 90 ? 5 : val > 85 ? 4 : val > 80 ? 3 : val > 75 ? 2 : 1;
      return { display: `${formatIdNumber(val, 2)}%`, points: pts };
    }
    case 'km_ops_1a': {
      const val = den !== 0 ? round2((num / den) * 100) : 0;
      const pts = val > 60 ? 5 : val > 45 ? 4 : val > 30 ? 3 : val > 15 ? 2 : 1;
      return { display: `${formatIdNumber(val, 2)}%`, points: pts };
    }
    case 'km_ops_1b': {
      const val = round2(num - den);
      const pts = val > 6 ? 5 : val > 4 ? 4 : val > 2 ? 3 : val > 0 ? 2 : 1;
      return { display: `${formatIdNumber(val, 2)}%`, points: pts };
    }
    case 'km_ops_2': {
      const upper = g.toUpperCase();
      const pts = upper === 'MSAM' ? 3 : upper === 'MSAB' ? 2 : 1;
      return { display: String(pts), points: pts };
    }
    case 'km_ops_3': {
      const pts = g.toLowerCase().includes('semua') && !g.toLowerCase().includes('tidak') ? 2 : 1;
      return { display: String(pts), points: pts };
    }
    case 'km_ops_4': {
      const val = den !== 0 ? round2((num / den) * 100) : 0;
      const pts = val > 90 ? 4 : val > 80 ? 3 : val > 70 ? 2 : 1;
      return { display: `${formatIdNumber(val, 2)}%`, points: pts };
    }
    case 'km_ops_5a': {
      const val = den !== 0 ? round2((num / den) * 100) : 0;
      const pts = val <= 20 ? 4 : val <= 30 ? 3 : val <= 40 ? 2 : 1;
      return { display: `${formatIdNumber(val, 2)}%`, points: pts };
    }
    case 'km_ops_5b': {
      const val = round2(num - den);
      const drop = -val;
      const pts = drop > 6 ? 4 : drop > 4 ? 3 : drop > 2 ? 2 : 1;
      return { display: `${formatIdNumber(val, 2)}%`, points: pts };
    }
    case 'km_ops_6': {
      const val = den !== 0 ? round2((num / den) * 100) : 0;
      const pts = val > 20 ? 3 : val > 10 ? 2 : 1;
      return { display: `${formatIdNumber(val, 2)}%`, points: pts };
    }
    case 'km_ops_7': {
      const pts = g.includes('<=') ? 2 : 1;
      return { display: String(pts), points: pts };
    }
    case 'km_ops_8': {
      const val = den !== 0 ? round2((num / den) * 100) : 0;
      const pts = val >= 80 ? 2 : 1;
      return { display: `${formatIdNumber(val, 2)}%`, points: pts };
    }
    case 'km_ops_9': {
      const pts = g.toLowerCase() === 'tersedia' ? 2 : 1;
      return { display: String(pts), points: pts };
    }
    case 'km_ops_10': {
      const val = den !== 0 ? round2((num / den) * 1000) : 0;
      const pts = val <= 8 ? 5 : val <= 11 ? 4 : val <= 15 ? 3 : val <= 18 ? 2 : 1;
      return { display: formatIdNumber(val, 2), points: pts };
    }
    case 'km_adm_1':
    case 'km_adm_2':
    case 'km_adm_3':
    case 'km_adm_4':
    case 'km_adm_5':
    case 'km_adm_6':
    case 'km_adm_10': {
      const upper = g.toUpperCase();
      const pts = upper === 'A' ? 4 : upper === 'B' ? 3 : upper === 'C' ? 2 : 1;
      return { display: String(pts), points: pts };
    }
    case 'km_adm_7':
    case 'km_adm_8': {
      const pts = g.toLowerCase().includes('tepat') ? 2 : 1;
      return { display: String(pts), points: pts };
    }
    case 'km_adm_9': {
      const lower = g.toLowerCase();
      let pts = 0;
      if (lower.includes('unqualified') || lower.includes('wtp')) pts = 4;
      else if (lower.includes('qualified') || lower.includes('wdp')) pts = 3;
      else if (lower.includes('disclaimer')) pts = 2;
      else if (lower.includes('adverse')) pts = 1;
      else pts = 0;
      return { display: String(pts), points: pts };
    }
    default:
      return { display: '-', points: 0 };
  }
}

export function calculateLampiran6Kepmendagri(
  l6: EvkinLampiran6Kepmendagri
): EvkinLampiran6Kepmendagri {
  const recalculated = l6.indicators.map((ind) => {
    const cur = scoreKepmendagriItem(ind, ind.numeratorCurrent, ind.denominatorCurrent, ind.gradeCurrent);
    const prev = scoreKepmendagriItem(ind, ind.numeratorPrev, ind.denominatorPrev, ind.gradePrev);
    return {
      ...ind,
      displayValueCurrent: cur.display,
      pointsCurrent: cur.points,
      displayValuePrev: prev.display,
      pointsPrev: prev.points,
    };
  });

  const sumPts = (aspect: EvkinKepmendagriIndicator['aspect'], which: 'cur' | 'prev') =>
    recalculated
      .filter((i) => i.aspect === aspect)
      .reduce((acc, i) => acc + (which === 'cur' ? i.pointsCurrent : i.pointsPrev), 0);

  const keuanganPointsCurrent = sumPts('KEUANGAN', 'cur');
  const operasionalPointsCurrent = sumPts('OPERASIONAL', 'cur');
  const administrasiPointsCurrent = sumPts('ADMINISTRASI', 'cur');

  const keuanganScoreCurrent = round2((keuanganPointsCurrent / 60) * 45);
  const operasionalScoreCurrent = round2((operasionalPointsCurrent / 47) * 40);
  const administrasiScoreCurrent = round2((administrasiPointsCurrent / 36) * 15);
  const totalScoreCurrent = round2(
    keuanganScoreCurrent + operasionalScoreCurrent + administrasiScoreCurrent
  );

  const keuanganPointsPrev = sumPts('KEUANGAN', 'prev');
  const operasionalPointsPrev = sumPts('OPERASIONAL', 'prev');
  const administrasiPointsPrev = sumPts('ADMINISTRASI', 'prev');

  const keuanganScorePrev = round2((keuanganPointsPrev / 60) * 45);
  const operasionalScorePrev = round2((operasionalPointsPrev / 47) * 40);
  const administrasiScorePrev = round2((administrasiPointsPrev / 36) * 15);
  const totalScorePrev = round2(
    keuanganScorePrev + operasionalScorePrev + administrasiScorePrev
  );

  return {
    indicators: recalculated,
    keuanganPointsCurrent,
    keuanganScoreCurrent,
    operasionalPointsCurrent,
    operasionalScoreCurrent,
    administrasiPointsCurrent,
    administrasiScoreCurrent,
    totalScoreCurrent,
    categoryCurrent: getKepmendagriCategory(totalScoreCurrent),
    keuanganPointsPrev,
    keuanganScorePrev,
    operasionalPointsPrev,
    operasionalScorePrev,
    administrasiPointsPrev,
    administrasiScorePrev,
    totalScorePrev,
    categoryPrev: getKepmendagriCategory(totalScorePrev),
  };
}

// ==========================================
// 3. LAMPIRAN 10, 11, 13, 16, 19 CALCULATORS
// ==========================================

export function calculateLampiran10Cakupan(l10: EvkinLampiran10Cakupan): EvkinLampiran10Cakupan {
  const rataJiwaAdmin = l10.kkAdmin > 0 ? l10.pendudukAdmin / l10.kkAdmin : 0;
  const rataJiwaTeknis = l10.kkTeknis > 0 ? l10.pendudukTeknis / l10.kkTeknis : 0;
  const totalDomestik =
    l10.pelangganRumahTangga +
    l10.pelangganNiagaKecilMenengah +
    l10.pelangganHunianVertikal +
    l10.pelangganHidranUmum +
    l10.pelangganTidakAktifDomestik;

  const jiwaTerlayaniAdmin = Math.round(totalDomestik * rataJiwaAdmin);
  const jiwaTerlayaniTeknis = Math.round(totalDomestik * rataJiwaTeknis);
  const cakupanAdminPct =
    l10.pendudukAdmin > 0 ? round2((jiwaTerlayaniAdmin / l10.pendudukAdmin) * 100) : 0;
  const cakupanTeknisPct =
    l10.pendudukTeknis > 0 ? round2((jiwaTerlayaniTeknis / l10.pendudukTeknis) * 100) : 0;

  return {
    ...l10,
    rataJiwaAdmin,
    jiwaTerlayaniAdmin,
    cakupanAdminPct,
    rataJiwaTeknis,
    jiwaTerlayaniTeknis,
    cakupanTeknisPct,
  };
}

export function summarizeLampiran11(l11: EvkinLampiran11KualitasAir) {
  const sum = (fn: (r: EvkinLampiran11KualitasAir['bulanan'][number]) => number) =>
    l11.bulanan.reduce((acc, r) => acc + fn(r), 0);

  const fisikTerambil = sum((r) => r.fisikTerambil);
  const fisikMemenuhi = sum((r) => r.fisikMemenuhi);
  const mikroTerambil = sum((r) => r.mikroTerambil);
  const mikroMemenuhi = sum((r) => r.mikroMemenuhi);
  const kimiaWajibTerambil = sum((r) => r.kimiaWajibTerambil);
  const kimiaWajibMemenuhi = sum((r) => r.kimiaWajibMemenuhi);
  const kimiaKhususTerambil = sum((r) => r.kimiaKhususTerambil);
  const kimiaKhususMemenuhi = sum((r) => r.kimiaKhususMemenuhi);

  const totalParamMinimal =
    l11.minimalFisik + l11.minimalMikro + l11.minimalKimiaWajib + l11.minimalKimiaKhusus;
  const totalParamTerambil =
    fisikTerambil + mikroTerambil + kimiaWajibTerambil + kimiaKhususTerambil;
  const totalParamMemenuhi =
    fisikMemenuhi + mikroMemenuhi + kimiaWajibMemenuhi + kimiaKhususMemenuhi;
  const totalParamTidakMemenuhi = Math.max(0, totalParamTerambil - totalParamMemenuhi);

  const internTerambil = sum((r) => r.internTerambil);
  const externTerambil = sum((r) => r.externTerambil);
  const internMsam = sum((r) => r.internMsam);
  const internMsab = sum((r) => r.internMsab);
  const internTms = sum((r) => r.internTms);
  const externMsam = sum((r) => r.externMsam);
  const externMsab = sum((r) => r.externMsab);
  const externTms = sum((r) => r.externTms);

  const minSampel = l11.titikSampelMinimal || 207;
  const pctInternMsam = minSampel > 0 ? round2((internMsam / minSampel) * 100) : 0;
  const pctInternMsab = minSampel > 0 ? round2((internMsab / minSampel) * 100) : 0;
  const pctInternTms = minSampel > 0 ? round2((internTms / minSampel) * 100) : 0;
  const pctInternTotal = minSampel > 0 ? round2((internTerambil / minSampel) * 100) : 0;

  return {
    fisikTerambil,
    fisikMemenuhi,
    mikroTerambil,
    mikroMemenuhi,
    kimiaWajibTerambil,
    kimiaWajibMemenuhi,
    kimiaKhususTerambil,
    kimiaKhususMemenuhi,
    totalParamMinimal,
    totalParamTerambil,
    totalParamMemenuhi,
    totalParamTidakMemenuhi,
    internTerambil,
    externTerambil,
    internMsam,
    internMsab,
    internTms,
    externMsam,
    externMsab,
    externTms,
    pctInternMsam,
    pctInternMsab,
    pctInternTms,
    pctInternTotal,
  };
}

export function calculateLampiran13Fcr(l13: EvkinLampiran13Fcr): EvkinLampiran13Fcr {
  const totalBebanUsaha = l13.bebanItems.reduce((acc, i) => acc + (Number(i.nilaiRp) || 0), 0);
  const nrwM3 = Math.max(0, l13.volumeDidistribusikan - l13.volumeAirDijual);
  const nrwRiilPct =
    l13.volumeDidistribusikan > 0 ? round2((nrwM3 / l13.volumeDidistribusikan) * 100) : 0;
  const tarifRataRata =
    l13.volumeAirDijual > 0 ? round2(l13.pendapatanAir / l13.volumeAirDijual) : 0;

  const nrwStd = l13.nrwStandarPct || 25;
  const denStandar = l13.volumeProduksiAir * (1 - nrwStd / 100);
  const denRiil = l13.volumeProduksiAir * (1 - nrwRiilPct / 100);

  const hppNrwStandar = denStandar > 0 ? round2(totalBebanUsaha / denStandar) : 0;
  const hppNrwRiil = denRiil > 0 ? round2(totalBebanUsaha / denRiil) : 0;
  const selisihNrwStandar = round2(tarifRataRata - hppNrwStandar);
  const rasioFcrStandarPct = hppNrwStandar > 0 ? round2((tarifRataRata / hppNrwStandar) * 100) : 0;
  const selisihNrwRiil = round2(tarifRataRata - hppNrwRiil);
  const rasioFcrRiilPct = hppNrwRiil > 0 ? round2((tarifRataRata / hppNrwRiil) * 100) : 0;

  return {
    ...l13,
    totalBebanUsaha,
    nrwM3,
    nrwRiilPct,
    tarifRataRata,
    hppNrwStandar,
    hppNrwRiil,
    selisihNrwStandar,
    rasioFcrStandarPct,
    selisihNrwRiil,
    rasioFcrRiilPct,
  };
}

export function calculateLampiran16Produksi(l16: EvkinLampiran16Produksi): EvkinLampiran16Produksi {
  const kapRiilM3 = Math.max(0, l16.kapTerpasangM3 - l16.kapTakDapatDimanfaatkanM3);
  const volProduksiRiilM3 = Math.max(0, kapRiilM3 - l16.kapMenganggurM3);
  const volDidistribusikanM3 = Math.max(0, volProduksiRiilM3 - l16.volKehilanganProduksiM3);
  const volNrwDistribusiM3 = Math.max(0, volDidistribusikanM3 - l16.volAirTerjualM3);
  const persenKebocoranProduksi =
    volProduksiRiilM3 > 0 ? round2((l16.volKehilanganProduksiM3 / volProduksiRiilM3) * 100) : 0;
  const persenKebocoranDistribusi =
    volDidistribusikanM3 > 0 ? round2((volNrwDistribusiM3 / volDidistribusikanM3) * 100) : 0;

  return {
    ...l16,
    kapRiilM3,
    volProduksiRiilM3,
    volDidistribusikanM3,
    volNrwDistribusiM3,
    persenKebocoranProduksi,
    persenKebocoranDistribusi,
  };
}

export function m3YearToLdt(m3: number): number {
  return round2(m3 / 31536);
}

export function calculateLampiran19Springate(
  l19: EvkinLampiran19Springate
): EvkinLampiran19Springate {
  const rows = l19.rows.map((r) => {
    const x1 =
      r.totalAset > 0 ? round3(1.03 * ((r.aktivaLancar - r.hutangLancar) / r.totalAset)) : 0;
    const x2 = r.totalAset > 0 ? round3(3.07 * (r.labaBruto / r.totalAset)) : 0;
    const x3 = r.hutangLancar > 0 ? round3(0.66 * (r.labaBruto / r.hutangLancar)) : 0;
    const x4 = r.totalAset > 0 ? round3(0.4 * (r.pendapatanOperasional / r.totalAset)) : 0;
    const skor = round3(x1 + x2 + x3 + x4);
    const status: 'POSITIF' | 'NEGATIF' = skor > 0.862 ? 'POSITIF' : 'NEGATIF';
    return {
      ...r,
      x1,
      x2,
      x3,
      x4,
      skor,
      status,
    };
  });

  return { rows };
}

export function recalculateEvkinReport(report: EvkinReport): EvkinReport {
  return {
    ...report,
    lampiran5: calculateLampiran5Pupr(report.lampiran5),
    lampiran6: calculateLampiran6Kepmendagri(report.lampiran6),
    lampiran10: calculateLampiran10Cakupan(report.lampiran10),
    lampiran13: calculateLampiran13Fcr(report.lampiran13),
    lampiran16: calculateLampiran16Produksi(report.lampiran16),
    lampiran19: calculateLampiran19Springate(report.lampiran19),
  };
}

// ==========================================
// 4. CROSS-MODULE AUTO-SYNC ENGINE
// ==========================================

export interface EvkinCrossModuleSources {
  year: number;
  periodType: EvkinPeriodType;
  periodIndex: number;
  actorName: string;
  finAccounts?: any[];
  finJournals?: any[];
  finTransactions?: any[];
  finCashBanks?: any[];
  finReceivablesPayables?: any[];
  finAssets?: any[];
  finTaxes?: any[];
  finInventory?: any[];
  finPdamReports?: any[];
  rkaItems?: any[];
  rkaSubItems?: any[];
  hrEmployees?: any[];
  units?: any[];
  riskRegisters?: any[];
  rcsaAssessments?: any[];
  kpiItems?: any[];
  kpiMeasurements?: any[];
  pkpt?: any[];
  auditAssignments?: any[];
  findings?: any[];
  recommendations?: any[];
  followUps?: any[];
  wbsReports?: any[];
  legalProducts?: any[];
  sopDocuments?: any[];
  regulations?: any[];
  signatories?: any[];
  appBranding?: any;
}

function isDateInPeriod(
  dateStr: string | undefined,
  year: number,
  periodType: EvkinPeriodType,
  periodIndex: number
): boolean {
  if (!dateStr) return false;
  const match = String(dateStr).match(/^(\d{4})-(\d{2})/);
  if (!match) return String(dateStr).includes(String(year));
  const y = Number(match[1]);
  const m = Number(match[2]);
  if (y !== year) return false;
  if (periodType === 'TAHUNAN') return true;
  if (periodType === 'TRIWULAN') {
    const endM = Math.min(4, Math.max(1, periodIndex || 1)) * 3;
    return m <= endM;
  }
  const targetM = Math.min(12, Math.max(1, periodIndex || 1));
  return m <= targetM;
}

export function pullCrossModuleDataIntoEvkin(
  baseReport: EvkinReport,
  sources: EvkinCrossModuleSources
): { report: EvkinReport; syncedSummary: string[] } {
  const { year, periodType, periodIndex, actorName } = sources;
  const syncedSummary: string[] = [];
  const next: EvkinReport = JSON.parse(JSON.stringify(baseReport));

  if (sources.appBranding) {
    if (sources.appBranding.institutionName) {
      next.cover.institutionHeader = sources.appBranding.institutionName.toUpperCase();
      next.bab2.infoUmum.namaBumd = sources.appBranding.institutionName;
    }
    if (sources.appBranding.address) {
      next.cover.addressLine = sources.appBranding.address;
      next.bab2.infoUmum.alamat = sources.appBranding.address;
    }
  }
  const kepalaSpi = (sources.signatories || []).find(
    (s: any) =>
      String(s.role || s.position || '')
        .toLowerCase()
        .includes('kepala spi') ||
      String(s.position || '')
        .toLowerCase()
        .includes('satuan pengawas')
  );
  if (kepalaSpi) {
    next.cover.signerName = kepalaSpi.name || next.cover.signerName;
    next.cover.signerNip = kepalaSpi.nip || next.cover.signerNip;
    next.cover.signerTitle = kepalaSpi.position || 'Kepala Satuan Pengawasan Intern (SPI)';
    syncedSummary.push(`Penandatangan SPI (${kepalaSpi.name})`);
  }

  const activeEmployees = (sources.hrEmployees || []).filter(
    (e: any) => e.isActive !== false && String(e.status || '').toLowerCase() !== 'nonaktif'
  );
  if (activeEmployees.length > 0) {
    const totalEmp = activeEmployees.length;
    const puprStaff = next.lampiran5.indicators.find((i) => i.id === 'pupr_staff_ratio');
    const puprDiklat = next.lampiran5.indicators.find((i) => i.id === 'pupr_training_ratio');
    if (puprStaff) {
      puprStaff.numerator = totalEmp;
      puprStaff.sourceModule = 'SDM (hr_employees)';
    }
    if (puprDiklat) {
      puprDiklat.denominator = totalEmp;
      puprDiklat.sourceModule = 'SDM (hr_employees)';
    }
    const kmOps10 = next.lampiran6.indicators.find((i) => i.id === 'km_ops_10');
    if (kmOps10) {
      kmOps10.numeratorCurrent = totalEmp;
    }
    const spiCount = activeEmployees.filter((e: any) =>
      `${e.unitName || ''} ${e.department || ''} ${e.position || ''}`
        .toLowerCase()
        .includes('spi')
    ).length;
    if (spiCount > 0) {
      next.lampiran18.spi.jumlahPersonilSpi = spiCount;
    }
    syncedSummary.push(`Master SDM (${totalEmp} pegawai aktif)`);
  }

  const pdamSnaps = (sources.finPdamReports || []).filter((r: any) => {
    if (Number(r.year) !== year) return false;
    const m = Number(r.month || 12);
    if (periodType === 'TAHUNAN') return true;
    if (periodType === 'TRIWULAN') return m <= periodIndex * 3;
    return m <= periodIndex;
  });
  if (pdamSnaps.length > 0) {
    const latestSnap = [...pdamSnaps].sort((a, b) => Number(b.month || 0) - Number(a.month || 0))[0];
    const sumProduction = pdamSnaps.reduce((s, r) => s + (Number(r.waterProductionM3) || 0), 0);
    const sumDistributed = pdamSnaps.reduce((s, r) => s + (Number(r.waterDistributedM3) || 0), 0);
    const sumSold = pdamSnaps.reduce((s, r) => s + (Number(r.waterSoldM3) || 0), 0);
    const sumBilled = pdamSnaps.reduce((s, r) => s + (Number(r.drdBilledAmount) || 0), 0);
    const sumCollected = pdamSnaps.reduce((s, r) => s + (Number(r.drdCollectedAmount) || 0), 0);

    if (sumBilled > 0 && sumCollected > 0) {
      const puprColl = next.lampiran5.indicators.find((i) => i.id === 'pupr_collection');
      if (puprColl) {
        puprColl.numerator = sumCollected;
        puprColl.denominator = sumBilled;
        puprColl.sourceModule = 'Keuangan PDAM (fin_pdam_reports)';
      }
      const km10 = next.lampiran6.indicators.find((i) => i.id === 'km_keu_10');
      if (km10) {
        km10.numeratorCurrent = sumCollected;
        km10.denominatorCurrent = sumBilled;
      }
    }
    if (sumDistributed > 0 && sumSold > 0) {
      const nrwVol = Math.max(0, sumDistributed - sumSold);
      const puprNrw = next.lampiran5.indicators.find((i) => i.id === 'pupr_nrw');
      if (puprNrw) {
        puprNrw.numerator = nrwVol;
        puprNrw.denominator = sumDistributed;
        puprNrw.sourceModule = 'Keuangan PDAM (fin_pdam_reports)';
      }
      const kmNrw = next.lampiran6.indicators.find((i) => i.id === 'km_ops_5a');
      if (kmNrw) {
        kmNrw.numeratorCurrent = nrwVol;
        kmNrw.denominatorCurrent = sumDistributed;
      }
      next.lampiran13.volumeDidistribusikan = sumDistributed;
      next.lampiran13.volumeAirDijual = sumSold;
      if (sumProduction > 0) {
        next.lampiran13.volumeProduksiAir = sumProduction;
      }
    }
    if (Number(latestSnap?.activeCustomers) > 0) {
      const activeCust = Number(latestSnap.activeCustomers);
      const puprPress = next.lampiran5.indicators.find((i) => i.id === 'pupr_pressure');
      const puprCal = next.lampiran5.indicators.find((i) => i.id === 'pupr_meter_cal');
      if (puprPress) puprPress.denominator = activeCust;
      if (puprCal) puprCal.denominator = activeCust;
      const kmOps10 = next.lampiran6.indicators.find((i) => i.id === 'km_ops_10');
      if (kmOps10) kmOps10.denominatorCurrent = activeCust;
    }
    syncedSummary.push(`Snapshot Operasional PDAM (${pdamSnaps.length} bulan)`);
  }

  const yearJournals = (sources.finJournals || []).filter(
    (j: any) =>
      String(j.status || '').toLowerCase() !== 'draft' &&
      isDateInPeriod(j.date || j.journalDate, year, periodType, periodIndex)
  );
  const yearAccounts = (sources.finAccounts || []).filter(
    (a: any) => !a.year || Number(a.year) === year
  );
  if (yearAccounts.length > 0 && yearJournals.length > 0) {
    const balanceByType = { Aset: 0, Kewajiban: 0, Ekuitas: 0, Pendapatan: 0, Beban: 0 };
    const debitMap = new Map<string, number>();
    const creditMap = new Map<string, number>();
    yearJournals.forEach((j: any) => {
      (j.lines || j.entries || []).forEach((line: any) => {
        const key = String(line.accountId || line.coaCode || line.accountCode || '');
        debitMap.set(key, (debitMap.get(key) || 0) + (Number(line.debit) || 0));
        creditMap.set(key, (creditMap.get(key) || 0) + (Number(line.credit) || 0));
      });
    });
    yearAccounts.forEach((acc: any) => {
      const d = (debitMap.get(acc.id) || 0) + (debitMap.get(acc.code) || 0);
      const c = (creditMap.get(acc.id) || 0) + (creditMap.get(acc.code) || 0);
      const opening = Number(acc.openingBalance) || 0;
      const bal = acc.normalBalance === 'Debit' ? opening + d - c : opening + c - d;
      if (acc.type in balanceByType) {
        balanceByType[acc.type as keyof typeof balanceByType] += bal;
      }
    });
    if (balanceByType.Pendapatan > 0 && balanceByType.Beban > 0) {
      const puprBopo = next.lampiran5.indicators.find((i) => i.id === 'pupr_bopo');
      if (puprBopo) {
        puprBopo.numerator = Math.round(balanceByType.Beban);
        puprBopo.denominator = Math.round(balanceByType.Pendapatan);
        puprBopo.sourceModule = 'Akuntansi (fin_journals)';
      }
      syncedSummary.push(`Jurnal Keuangan (${yearJournals.length} jurnal terposting)`);
    }
  }

  const rkaYearItems = (sources.rkaItems || []).filter((r: any) => Number(r.year) === year);
  if (rkaYearItems.length > 0) {
    const revItems = rkaYearItems.filter((r: any) => r.entryType === 'PENDAPATAN');
    const expItems = rkaYearItems.filter((r: any) => r.entryType !== 'PENDAPATAN');
    const mappedRows: EvkinReport['bab2']['hasilEvaluasi']['sub4RkaCompareRows'] = [];
    revItems.forEach((r: any, idx: number) => {
      const isAir = String(r.category || r.programName || '')
        .toLowerCase()
        .includes('air');
      mappedRows.push({
        id: `rka-sync-rev-${idx}`,
        group: isAir ? 'PENDAPATAN_AIR' : 'PENDAPATAN_NON_AIR',
        uraian: r.programName || r.category || `Pendapatan ${idx + 1}`,
        anggaran: Number(r.budgetAmount) || 0,
        realisasi: Number(r.realizationAmount) || 0,
      });
    });
    expItems.forEach((r: any, idx: number) => {
      mappedRows.push({
        id: `rka-sync-exp-${idx}`,
        group: 'BEBAN_OPERASI',
        uraian: r.programName || r.category || `Beban ${idx + 1}`,
        anggaran: Number(r.budgetAmount) || 0,
        realisasi: Number(r.realizationAmount) || 0,
      });
    });
    if (mappedRows.length >= 2) {
      next.bab2.hasilEvaluasi.sub4RkaCompareRows = mappedRows;
    }
    syncedSummary.push(`RKA Tahun ${year} (${rkaYearItems.length} pos)`);
  }

  const taxesYear = (sources.finTaxes || []).filter((t: any) =>
    isDateInPeriod(t.paymentDate || t.taxDate || t.period, year, periodType, periodIndex)
  );
  if (taxesYear.length > 0) {
    const sumTax = (kw: string) =>
      taxesYear
        .filter((t: any) =>
          String(t.taxType || t.name || '')
            .toLowerCase()
            .includes(kw)
        )
        .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
    const pph = sumTax('pph');
    const ppn = sumTax('ppn');
    const pap = sumTax('air permukaan') || sumTax('pap');
    const pbb = sumTax('pbb') + sumTax('retribusi');
    next.bab2.hasilEvaluasi.sub7FiskalRows.forEach((row) => {
      const u = row.uraian.toLowerCase();
      if (u.includes('pph') && pph > 0) row.tahunIni = pph;
      if (u.includes('ppn') && ppn > 0) row.tahunIni = ppn;
      if (u.includes('air permukaan') && pap > 0) row.tahunIni = pap;
      if (u.includes('pbb') && pbb > 0) row.tahunIni = pbb;
    });
    syncedSummary.push(`Kontribusi Fiskal / Pajak (${taxesYear.length} catatan)`);
  }

  const riskCount = (sources.riskRegisters || []).filter((r: any) => !r.year || Number(r.year) === year).length;
  if (riskCount > 0) {
    next.lampiran18.mr.riskRegister = `Ada (${riskCount} risiko teridentifikasi)`;
    next.lampiran18.mr.komitePengelolaRisiko = 'Ada';
    next.lampiran18.mr.rencanaMitigasi = 'Ada';
    next.lampiran18.mr.pelaksanaanMitigasi = 'Dilakukan';
    syncedSummary.push(`Register Risiko (${riskCount} risiko)`);
  }

  const pkptYear = (sources.pkpt || []).filter((p: any) => Number(p.year) === year);
  if (pkptYear.length > 0) {
    next.lampiran18.spi.perencanaanBerbasisRisiko = `Ada (${pkptYear.length} agenda PKPT ${year})`;
    next.lampiran18.spi.auditUniverse = 'Ada (Terintegrasi SPI SMART)';
  }

  const recs = sources.recommendations || [];
  if (recs.length > 0) {
    const doneRecs = recs.filter((r: any) => r.status === 'Selesai').length;
    const pctTl = round2((doneRecs / recs.length) * 100);
    const kmAdm10 = next.lampiran6.indicators.find((i) => i.id === 'km_adm_10');
    if (kmAdm10) {
      kmAdm10.gradeCurrent = pctTl >= 100 ? 'B' : pctTl > 0 ? 'C' : 'D';
    }
    syncedSummary.push(`Tindak Lanjut Rekomendasi (${doneRecs}/${recs.length} selesai · ${pctTl}%)`);
  }

  const wbsYear = (sources.wbsReports || []).filter((w: any) => Number(w.year) === year);
  if (wbsYear.length > 0) {
    const provenWbs = wbsYear.filter((w: any) => w.status === 'Menjadi Temuan 5C').length;
    next.bab2.hasilEvaluasi.sub10FraudNarasi = `Perumda Air Minum Tirta Saiyo telah mengoperasikan Portal Whistleblowing System (WBS) yang dikelola oleh Satuan Pengawasan Intern (SPI). Pada periode ${next.periodLabel}, tercatat sebanyak ${wbsYear.length} pengaduan WBS (${provenWbs} pengaduan telah ditingkatkan menjadi Temuan 5C/Audit Investigatif), dan seluruh penanganan dilakukan sesuai Pedoman WBS serta ketentuan kepegawaian yang berlaku.`;
    syncedSummary.push(`WBS & Risiko Fraud (${wbsYear.length} laporan)`);
  }

  const activeLegal = (sources.legalProducts || []).filter(
    (d: any) => d.status === 'Berlaku / Disahkan' || d.status === 'Berlaku'
  );
  const activeSops = (sources.sopDocuments || []).filter(
    (s: any) => s.status !== 'Dicabut / Diarsipkan'
  );
  if (activeLegal.length > 0 || activeSops.length > 0) {
    const existingSet = new Set(next.bab2.dasarEvaluasi.map((s) => s.toLowerCase().trim()));
    activeLegal.slice(0, 6).forEach((lp: any) => {
      const line = `${lp.documentHeading || 'Peraturan Direktur'} Nomor ${lp.docNumber || lp.numberLineDisplay || '-'} Tahun ${lp.year || year} tentang ${lp.titleSubject}.`;
      if (!existingSet.has(line.toLowerCase())) {
        next.bab2.dasarEvaluasi.push(line);
        existingSet.add(line.toLowerCase());
      }
    });
    if (activeSops.length > 0) {
      const sopDoc = next.lampiran15.manajerialDocs.find((d) =>
        d.uraian.toLowerCase().includes('sop')
      );
      if (sopDoc) {
        sopDoc.informasi = `Ada (${activeSops.length} SOP)`;
      }
    }
    syncedSummary.push(
      `Produk Hukum & SOP (${activeLegal.length} produk hukum, ${activeSops.length} SOP)`
    );
  }

  next.syncMeta = {
    lastSyncedAt: new Date().toISOString(),
    syncedBy: actorName,
    sourcesSummary: syncedSummary,
  };

  return {
    report: recalculateEvkinReport(next),
    syncedSummary,
  };
}

// ==========================================
// 5. BACKWARD COMPATIBILITY SUMMARY FOR bpkp_assessments
// ==========================================

export function buildBpkpSummaryFromEvkin(report: EvkinReport) {
  const pupr = report.lampiran5;
  const kepm = report.lampiran6;
  const spipElements = report.lampiran18.spipSubElements || [];
  const spipAvg =
    spipElements.length > 0
      ? round2(spipElements.reduce((s, e) => s + (Number(e.level) || 1), 0) / spipElements.length)
      : 2.0;

  const isAnnual = report.periodType === 'TAHUNAN';
  const monthNum =
    report.periodType === 'BULANAN'
      ? report.periodIndex
      : report.periodType === 'TRIWULAN'
      ? report.periodIndex * 3
      : 12;

  const id = isAnnual
    ? `bpkp_${report.year}_TAHUNAN`
    : `bpkp_${report.year}_M${String(monthNum).padStart(2, '0')}`;

  return {
    id,
    year: report.year,
    periodType: isAnnual ? 'TAHUNAN' : 'BULANAN',
    month: isAnnual ? 0 : monthNum,
    periodLabel: report.periodLabel,
    bpkpTotalScore: pupr.aspectScores.total,
    bpkpCategory:
      pupr.category === 'SEHAT'
        ? 'Sehat'
        : pupr.category === 'KURANG SEHAT'
        ? 'Kurang Sehat'
        : 'Sakit',
    kepmendagriScore: kepm.totalScoreCurrent,
    kepmendagriCategory: kepm.categoryCurrent,
    spipMaturityScore: spipAvg,
    spipMaturityLevel:
      spipAvg >= 4.5
        ? 'Level 5 (Optimum)'
        : spipAvg >= 3.5
        ? 'Level 4 (Terkelola & Terukur)'
        : spipAvg >= 2.5
        ? 'Level 3 (Terdefinisi)'
        : spipAvg >= 1.5
        ? 'Level 2 (Berkembang)'
        : 'Level 1 (Rintisan)',
    aspectScores: {
      Keuangan: pupr.aspectScores.keuangan,
      Pelayanan: pupr.aspectScores.pelayanan,
      Operasional: pupr.aspectScores.operasional,
      SDM: pupr.aspectScores.sdm,
    },
    sourceEvkinReportId: report.id,
    status: report.status,
    updatedAt: new Date().toISOString(),
    updatedBy: report.createdBy,
  };
}

export function getLineValue(
  lines: EvkinAccountLine[],
  id: string,
  which: 'currentYear' | 'prevYear' = 'currentYear'
): number {
  const found = lines.find((l) => l.id === id);
  return found ? found[which] : 0;
}
