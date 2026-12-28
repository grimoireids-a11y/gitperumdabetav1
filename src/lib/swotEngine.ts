import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
} from 'firebase/firestore';
import { db } from './firebase';
import {
  AuditAssignment,
  Finding,
  PKPT,
  Recommendation,
  RiskRegister,
  Unit,
} from '../types/audit';
import { BscScorecard } from '../types/bsc';
import { EvkinReport } from '../types/evkin';
import {
  SWOT_ASPECT_META,
  SwotAnalysisResult,
  SwotAspectId,
  SwotAspectSummary,
  SwotCustomOverlayDoc,
  SwotFactor,
  SwotHealthStatus,
  SwotQuadrant,
  SwotStrategicQuadrant,
  TowsStrategyItem,
} from '../types/swot';

export interface SwotDashboardInputs {
  year: number; // 0 means all years
  selectedUnitId: string; // 'ALL' or unitId
  unitsList: Unit[];
  pkptList: PKPT[];
  findingsList: Finding[];
  recommendationsList: Recommendation[];
  risksList: RiskRegister[];
  assignmentsList: AuditAssignment[];
}

interface RawFactorDraft {
  id: string;
  quadrant: SwotQuadrant;
  aspectId: SwotAspectId;
  title: string;
  description: string;
  metricLabel: string;
  metricValue: string;
  sourceCollection: string;
  rawWeight: number;
  rating: number;
  priority: 'Tinggi' | 'Sedang' | 'Rendah';
  isAuto: boolean;
}

const MAX_FETCH_LIMIT = 400;

function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 100) / 100;
}

function round3(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 1000) / 1000;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function fmtPct(val: number): string {
  return `${round2(val).toLocaleString('id-ID', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

function fmtRupiahCompact(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toLocaleString('id-ID', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toLocaleString('id-ID', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    })} Jt`;
  }
  return `${sign}Rp ${Math.round(abs).toLocaleString('id-ID')}`;
}

function determineHealthStatus(score: number, hasData: boolean): SwotHealthStatus {
  if (!hasData) return 'Belum Terisi';
  if (score >= 78) return 'Kuat';
  if (score >= 60) return 'Cukup';
  if (score >= 42) return 'Perlu Perhatian';
  return 'Kritis';
}

function matchesYear(rawYear: unknown, selectedYear: number): boolean {
  if (!selectedYear || selectedYear === 0) return true;
  const num = Number(rawYear);
  if (!Number.isFinite(num) || num === 0) return true;
  return num === selectedYear;
}

function matchesUnit(
  docData: Record<string, unknown>,
  selectedUnitId: string,
  unitNameLower: string
): boolean {
  if (!selectedUnitId || selectedUnitId === 'ALL') return true;
  const uId = String(docData.unitId || docData.reportedUnitId || docData.locationUnitId || '');
  if (uId && uId === selectedUnitId) return true;
  const uName = String(
    docData.unitName || docData.reportedUnitName || docData.warehouseUnitName || ''
  ).toLowerCase();
  if (uName && unitNameLower && uName.includes(unitNameLower)) return true;
  return false;
}

export function getSwotDocId(year: number): string {
  return `swot_${year || 'all'}`;
}

export async function loadSwotCustomOverlay(year: number): Promise<SwotCustomOverlayDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'swot_analyses', getSwotDocId(year)));
    if (!snap.exists()) return null;
    return snap.data() as SwotCustomOverlayDoc;
  } catch {
    return null;
  }
}

export async function saveSwotCustomOverlay(overlay: SwotCustomOverlayDoc): Promise<void> {
  await setDoc(doc(db, 'swot_analyses', getSwotDocId(overlay.year)), overlay, { merge: true });
}

async function safeGetDocs(colName: string): Promise<Record<string, unknown>[]> {
  try {
    const snap = await getDocs(query(collection(db, colName), limit(MAX_FETCH_LIMIT)));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Record<string, unknown>) }));
  } catch {
    return [];
  }
}

function findEvkinInd(evkin: EvkinReport, pattern: RegExp): number | null {
  const list = evkin?.lampiran5?.indicators || [];
  const found = list.find((ind) => pattern.test(ind.name || '') || pattern.test(ind.id || ''));
  return found && Number.isFinite(found.rawValue) ? round2(found.rawValue) : null;
}

function buildDynamicTowsStrategies(
  factors: SwotFactor[],
  aspects: SwotAspectSummary[]
): TowsStrategyItem[] {
  const topS = factors
    .filter((f) => f.quadrant === 'S')
    .sort((a, b) => b.weightedScore - a.weightedScore);
  const topW = factors
    .filter((f) => f.quadrant === 'W')
    .sort((a, b) => b.weightedScore - a.weightedScore);
  const topO = factors
    .filter((f) => f.quadrant === 'O')
    .sort((a, b) => b.weightedScore - a.weightedScore);
  const topT = factors
    .filter((f) => f.quadrant === 'T')
    .sort((a, b) => b.weightedScore - a.weightedScore);

  const weakAspects = aspects
    .filter((a) => a.status === 'Kritis' || a.status === 'Perlu Perhatian')
    .sort((a, b) => a.healthScore - b.healthScore);

  const strategies: TowsStrategyItem[] = [];

  // SO Strategies (Growth / Offensive: leverage Strengths to capture Opportunities)
  const s1 = topS[0];
  const s2 = topS[1];
  const o1 = topO[0];
  const o2 = topO[1];

  strategies.push({
    id: 'tows-so-1',
    type: 'SO',
    code: 'SO-1',
    title: 'Akselerasi Ekspansi Sambungan & Pendapatan Air Berbasis Kinerja Sehat',
    rationale:
      s1 && o1
        ? `Memanfaatkan kekuatan "${s1.title}" (${s1.metricValue}) untuk menangkap peluang "${o1.title}" (${o1.metricValue}).`
        : 'Memanfaatkan fondasi tata kelola dan kinerja operasional yang kuat untuk memperluas cakupan layanan dan pertumbuhan pendapatan air.',
    actionSteps: [
      'Prioritaskan penambahan Sambungan Rumah (SR) pada wilayah teknis berkapasitas produksi tersedia (idle capacity).',
      'Sinkronkan target ekspansi pelanggan pada RKA, KPI Korporat/Individu, dan Balanced Scorecard lintas unit pelayanan.',
      'Optimalkan skema kerja sama KSO/PAMSIMAS dan dukungan penyertaan modal Pemda Kabupaten Pasaman.',
    ],
    priority: 'Prioritas Utama',
    relatedAspects: [s1?.aspectId || 'evkin_spip', o1?.aspectId || 'keuangan_rka'],
    ownerUnit: 'Direksi, Bagian Hubungan Langganan & Bagian Teknik',
  });

  strategies.push({
    id: 'tows-so-2',
    type: 'SO',
    code: 'SO-2',
    title: 'Integrasi Pengawasan Berbasis Risiko & Penyelarasan Kinerja Digital',
    rationale:
      s2 && o2
        ? `Menggabungkan kekuatan "${s2.title}" (${s2.metricValue}) dengan peluang "${o2.title}" (${o2.metricValue}).`
        : 'Memanfaatkan ekosistem digital SPI SMART untuk mengintegrasikan perencanaan RKA, KPI, BSC, dan audit internal secara berkala.',
    actionSteps: [
      'Gunakan hasil evaluasi EVKIN SPI dan Peta Risiko 5x5 sebagai acuan prioritas PKPT dan alokasi anggaran RKA.',
      'Kaitkan capaian KPI individu karyawan dan disiplin absensi GPS dengan skema pembinaan dan penghargaan kinerja.',
      'Perluas standar dokumentasi SOP PermenPAN-RB dan produk hukum internal untuk mendukung maturitas SPIP.',
    ],
    priority: 'Penguatan Berkelanjutan',
    relatedAspects: [s2?.aspectId || 'audit_pkpt', o2?.aspectId || 'bsc_strategi'],
    ownerUnit: 'Satuan Pengawasan Intern (SPI) & Bagian Umum',
  });

  // WO Strategies (Turnaround: fix Weaknesses by capturing Opportunities)
  const w1 = topW[0];
  const w2 = topW[1];

  strategies.push({
    id: 'tows-wo-1',
    type: 'WO',
    code: 'WO-1',
    title: 'Program Pembenahan Profitabilitas, Efisiensi BOPO & Penurunan NRW',
    rationale:
      w1 && o1
        ? `Mengatasi kelemahan "${w1.title}" (${w1.metricValue}) melalui peluang "${o1.title}" (${o1.metricValue}).`
        : 'Menutup kesenjangan kinerja operasional dan keuangan melalui pengendalian kehilangan air (NRW), kalibrasi meter, dan optimalisasi tarif FCR.',
    actionSteps: [
      'Lakukan audit dan penggantian bertahap water meter induk & meter pelanggan tua/rusak pada unit dengan NRW tertinggi.',
      'Terapkan penagihan aktif berbasis aging piutang dan penyetoran kas harian (same-day deposit) di seluruh unit pelayanan.',
      'Kendalikan beban operasional terhadap pendapatan (BOPO) melalui verifikasi ketat realisasi RKA berbasis efisiensi 3E.',
    ],
    priority: 'Prioritas Utama',
    relatedAspects: [w1?.aspectId || 'keuangan_rka', 'evkin_spip'],
    ownerUnit: 'Bagian Keuangan, Bagian Teknik & Kepala Unit Pelayanan',
  });

  strategies.push({
    id: 'tows-wo-2',
    type: 'WO',
    code: 'WO-2',
    title: 'Percepatan Penyelesaian Tindak Lanjut Audit & Kelengkapan Tata Kelola',
    rationale:
      w2
        ? `Menuntaskan kelemahan "${w2.title}" (${w2.metricValue}) serta aspek prioritas (${weakAspects
            .slice(0, 2)
            .map((a) => a.shortLabel)
            .join(', ') || 'Tata Kelola & Operasional'}).`
        : 'Mempercepat penyelesaian rekomendasi audit dan melengkapi dokumen tata kelola (SOP, Produk Hukum, RPAM/SIPA, Stock Opname).',
    actionSteps: [
      'Tetapkan tenggat penyelesaian tindak lanjut rekomendasi audit dengan pemantauan bulanan oleh Kepala SPI dan Direksi.',
      'Tuntaskan pengesahan SOP prioritas, produk hukum internal, serta koordinasi dokumen RISPAM/Jakstra/SIPA bersama Pemda.',
      'Laksanakan Stock Opname berkala berbasis buku gudang untuk memastikan akurasi persediaan bahan kimia dan perpipaan.',
    ],
    priority: 'Prioritas Menengah',
    relatedAspects: [w2?.aspectId || 'temuan_tl', 'regulasi_sop', 'gudang_aset'],
    ownerUnit: 'Direksi, SPI & Seluruh Kepala Bagian/Unit',
  });

  // ST Strategies (Diversification / Shielding: use Strengths to counter Threats)
  const t1 = topT[0];
  const t2 = topT[1];

  strategies.push({
    id: 'tows-st-1',
    type: 'ST',
    code: 'ST-1',
    title: 'Penguatan Benteng Pengendalian Risiko, Kepatuhan & Integritas Layanan',
    rationale:
      s1 && t1
        ? `Menggunakan kekuatan "${s1.title}" (${s1.metricValue}) untuk meredam ancaman "${t1.title}" (${t1.metricValue}).`
        : 'Memanfaatkan ketangguhan pengendalian internal dan perangkat pengawasan untuk memitigasi risiko operasional, kepatuhan, dan kebocoran pendapatan.',
    actionSteps: [
      'Jalankan evaluasi RCSA dan pemantauan mitigasi khusus atas seluruh risiko berperingkat Tinggi dan Ekstrem.',
      'Perkuat deteksi dini fraud melalui kanal Whistleblowing System (WBS), audit investigatif cepat, dan rotasi petugas penagihan.',
      'Pastikan setiap kebijakan dan pelaksanaan operasional selaras dengan regulasi Permendagri, PP 54/2017, dan Permenkes 2/2023.',
    ],
    priority: 'Prioritas Utama',
    relatedAspects: [t1?.aspectId || 'risiko_rcsa', 'wbs_fraud', 'regulasi_sop'],
    ownerUnit: 'SPI, Satgas Manajemen Risiko & Tim WBS',
  });

  strategies.push({
    id: 'tows-st-2',
    type: 'ST',
    code: 'ST-2',
    title: 'Mitigasi Risiko Keberlangsungan Usaha (Going Concern) & Kualitas Air',
    rationale:
      t2
        ? `Mengantisipasi ancaman "${t2.title}" (${t2.metricValue}) dengan mengoptimalkan kapasitas sumber daya dan infrastruktur SPAM.`
        : 'Menjaga keberlangsungan usaha BUMD dan keamanan kualitas air baku dari ancaman musiman, kerusakan intake, dan beban kerugian.',
    actionSteps: [
      'Susun rencana pengamanan air minum (RPAM) dan jadwal pemeliharaan preventif pada intake rawan banjir/kemarau.',
      'Tingkatkan frekuensi uji kualitas air internal dan koordinasi pengujian eksternal bersama Dinas Kesehatan Kab. Pasaman.',
      'Jaga penyangga likuiditas kas dan struktur biaya agar indikator kesehatan keuangan dan Springate bergerak positif.',
    ],
    priority: 'Prioritas Menengah',
    relatedAspects: [t2?.aspectId || 'evkin_spip', 'keuangan_rka'],
    ownerUnit: 'Bagian Teknik, Bagian Keuangan & Direksi',
  });

  // WT Strategies (Defensive: minimize Weaknesses & avoid Threats)
  strategies.push({
    id: 'tows-wt-1',
    type: 'WT',
    code: 'WT-1',
    title: 'Pengendalian Ketat Kebocoran Kas, Piutang Macet & Eksposur Temuan Kritis',
    rationale:
      w1 && t1
        ? `Meminimalkan kombinasi kelemahan "${w1.title}" dan ancaman "${t1.title}" agar tidak memicu kerugian material.`
        : 'Mencegah akumulasi kerugian operasional, tunggakan piutang, dan temuan audit berulang melalui disiplin pengendalian berlapis.',
    actionSteps: [
      'Terapkan pembatasan belanja non-prioritas serta review SPI sebelum realisasi pos anggaran berisiko tinggi.',
      'Lakukan rekonsiliasi harian loket kasir vs tagihan DRD dan evaluasi penindakan tegas atas indikasi penahanan kas.',
      'Audit khusus terhadap unit pelayanan dengan tingkat kehilangan air, tunggakan piutang, atau temuan kritis tertinggi.',
    ],
    priority: 'Prioritas Utama',
    relatedAspects: [w1?.aspectId || 'temuan_tl', t1?.aspectId || 'risiko_rcsa'],
    ownerUnit: 'Direksi, Kepala SPI & Kabag Keuangan',
  });

  strategies.push({
    id: 'tows-wt-2',
    type: 'WT',
    code: 'WT-2',
    title: 'Konsolidasi Data Lintas Modul & Penguatan Kapabilitas SDM Operasional',
    rationale:
      weakAspects.length > 0
        ? `Menutup celah pada aspek ${weakAspects
            .slice(0, 3)
            .map((a) => a.shortLabel)
            .join(', ')} agar keputusan manajemen selalu berbasis data akurat dan mutakhir.`
        : 'Memastikan seluruh modul pengawasan, kinerja, persediaan, dan SDM terisi mutakhir serta bebas kesenjangan kompetensi.',
    actionSteps: [
      'Tetapkan jadwal pemutakhiran data bulanan lintas modul (Keuangan, RKA, KPI, BSC, EVKIN, Stock Opname, dan Absensi).',
      'Alokasikan program diklat teknis terarah (pengelola gudang, operator IPA, penagihan, dan manajemen risiko).',
      'Laksanakan penilaian mandiri kapabilitas SPI dan evaluasi tata kelola GCG secara periodik.',
    ],
    priority: 'Penguatan Berkelanjutan',
    relatedAspects: ['sdm_absensi', 'kpi_kinerja', 'gudang_aset'],
    ownerUnit: 'Bagian Administrasi Umum, SPI & Seluruh Unit Kerja',
  });

  return strategies;
}

export async function fetchAndComputeSwotAnalysis(
  inputs: SwotDashboardInputs
): Promise<SwotAnalysisResult> {
  const {
    year,
    selectedUnitId,
    unitsList,
    pkptList,
    findingsList,
    recommendationsList,
    risksList,
    assignmentsList,
  } = inputs;

  const selectedUnitObj = unitsList.find((u) => u.id === selectedUnitId);
  const unitNameLower = (selectedUnitObj?.name || '').toLowerCase();
  const unitScopeLabel =
    selectedUnitId === 'ALL'
      ? 'Seluruh Unit Kerja & Korporat'
      : selectedUnitObj?.name || 'Unit Terpilih';

  // Fetch all remaining cross-module collections in parallel (bounded one-time reads for quota safety)
  const [
    rkaItems,
    finCashBanks,
    finTransactions,
    finRP,
    finPdamReports,
    evkinReports,
    bpkpAssessments,
    bscScorecards,
    kpiItems,
    kpiMeasurements,
    rcsaAssessments,
    workPapers,
    auditReports,
    auditUniverse,
    wbsReports,
    investigations,
    hrEmployees,
    hrAttendance,
    finInventory,
    finStockOpnames,
    finAssets,
    sopDocuments,
    legalProducts,
    regulations,
    customOverlay,
  ] = await Promise.all([
    safeGetDocs('rka_items'),
    safeGetDocs('fin_cash_banks'),
    safeGetDocs('fin_transactions'),
    safeGetDocs('fin_receivables_payables'),
    safeGetDocs('fin_pdam_reports'),
    safeGetDocs('evkin_reports'),
    safeGetDocs('bpkp_assessments'),
    safeGetDocs('bsc_scorecards'),
    safeGetDocs('kpi_items'),
    safeGetDocs('kpi_measurements'),
    safeGetDocs('rcsa_assessments'),
    safeGetDocs('work_papers'),
    safeGetDocs('audit_reports'),
    safeGetDocs('audit_universe'),
    safeGetDocs('wbs_reports'),
    safeGetDocs('investigations'),
    safeGetDocs('hr_employees'),
    safeGetDocs('hr_attendance_records'),
    safeGetDocs('fin_inventory'),
    safeGetDocs('fin_stock_opnames'),
    safeGetDocs('fin_assets'),
    safeGetDocs('sop_documents'),
    safeGetDocs('legal_products'),
    safeGetDocs('regulations'),
    loadSwotCustomOverlay(year),
  ]);

  const rawFactors: RawFactorDraft[] = [];
  const aspectSummaries: SwotAspectSummary[] = [];

  const addFactor = (draft: Omit<RawFactorDraft, 'isAuto'>) => {
    rawFactors.push({ ...draft, isAuto: true });
  };

  // =========================================================================
  // 1. ASPEK KEUANGAN, KAS, PIUTANG & RKA
  // =========================================================================
  const filteredRka = rkaItems.filter(
    (r) => matchesYear(r.year, year) && matchesUnit(r, selectedUnitId, unitNameLower)
  );
  const filteredTx = finTransactions.filter((t) => matchesYear(t.year, year));
  const filteredRP = finRP.filter((rp) => matchesUnit(rp, selectedUnitId, unitNameLower));
  const filteredPdam = finPdamReports.filter((p) => matchesYear(p.year, year));

  let revBudget = 0;
  let revReal = 0;
  let expBudget = 0;
  let expReal = 0;
  filteredRka.forEach((r) => {
    const budget = Number(r.budgetAmount ?? r.budget ?? 0);
    const real = Number(r.realizationAmount ?? r.realization ?? 0);
    const entryType = String(r.entryType || 'BELANJA').toUpperCase();
    if (entryType === 'PENDAPATAN') {
      revBudget += budget;
      revReal += real;
    } else if (entryType !== 'NON_PENDAPATAN_BELANJA') {
      expBudget += budget;
      expReal += real;
    }
  });

  const revPct = revBudget > 0 ? (revReal / revBudget) * 100 : 0;
  const expPct = expBudget > 0 ? (expReal / expBudget) * 100 : 0;

  const totalCashOpen = finCashBanks.reduce((s, c) => s + Number(c.openingBalance || 0), 0);
  let txNetCash = 0;
  filteredTx.forEach((t) => {
    const st = String(t.status || '');
    if (st === 'Ditolak' || st === 'Dibatalkan') return;
    const amt = Number(t.amount || 0);
    if (t.type === 'PENERIMAAN') txNetCash += amt;
    if (t.type === 'PENGELUARAN') txNetCash -= amt;
  });
  const estCashPosition = totalCashOpen + txNetCash;

  const piutangItems = filteredRP.filter((x) => String(x.kind || '').toUpperCase() === 'PIUTANG');
  const totalPiutangRem = piutangItems.reduce(
    (s, p) => s + Number(p.remainingAmount ?? p.originalAmount ?? 0),
    0
  );
  const unpaidPiutangCount = piutangItems.filter((p) => String(p.status || '') !== 'Lunas').length;

  const finRecordCount =
    filteredRka.length + finCashBanks.length + filteredTx.length + filteredRP.length + filteredPdam.length;
  const hasFinData = finRecordCount > 0;
  let finHealth = 65;

  if (hasFinData) {
    let score = 60;
    if (revBudget > 0) {
      if (revPct >= 90) {
        score += 18;
        addFactor({
          id: 'auto-fin-rev-strong',
          quadrant: 'S',
          aspectId: 'keuangan_rka',
          title: 'Realisasi Pendapatan RKA Mencapai Target Optimal',
          description: `Realisasi pendapatan mencapai ${fmtRupiahCompact(revReal)} dari target ${fmtRupiahCompact(revBudget)} (${fmtPct(revPct)}), mendukung kemandirian operasional BUMD.`,
          metricLabel: 'Realisasi Pendapatan',
          metricValue: fmtPct(revPct),
          sourceCollection: 'rka_items',
          rawWeight: 8,
          rating: revPct >= 100 ? 4 : 3,
          priority: 'Tinggi',
        });
      } else if (revPct < 75) {
        score -= 15;
        addFactor({
          id: 'auto-fin-rev-weak',
          quadrant: 'W',
          aspectId: 'keuangan_rka',
          title: 'Realisasi Pendapatan RKA Masih di Bawah Target',
          description: `Realisasi pendapatan baru mencapai ${fmtRupiahCompact(revReal)} (${fmtPct(revPct)}) dari target ${fmtRupiahCompact(revBudget)}, sehingga menekan ruang laba usaha.`,
          metricLabel: 'Realisasi Pendapatan',
          metricValue: fmtPct(revPct),
          sourceCollection: 'rka_items',
          rawWeight: 8,
          rating: revPct < 50 ? 4 : 3,
          priority: 'Tinggi',
        });
      }
    }

    if (expBudget > 0) {
      if (expPct > 100) {
        score -= 14;
        addFactor({
          id: 'auto-fin-exp-over',
          quadrant: 'T',
          aspectId: 'keuangan_rka',
          title: 'Tekanan Pembengkakan Belanja Melampaui Pagu RKA',
          description: `Realisasi belanja sebesar ${fmtRupiahCompact(expReal)} (${fmtPct(expPct)}) melampaui pagu ${fmtRupiahCompact(expBudget)}, berisiko mengganggu keseimbangan arus kas.`,
          metricLabel: 'Serapan Belanja',
          metricValue: fmtPct(expPct),
          sourceCollection: 'rka_items',
          rawWeight: 7,
          rating: 4,
          priority: 'Tinggi',
        });
      } else if (expPct >= 60 && expPct <= 98) {
        score += 10;
        addFactor({
          id: 'auto-fin-exp-good',
          quadrant: 'S',
          aspectId: 'keuangan_rka',
          title: 'Disiplin Pengendalian Realisasi Belanja RKA Terjaga',
          description: `Penyerapan belanja ${fmtRupiahCompact(expReal)} (${fmtPct(expPct)}) berada dalam batas pagu ${fmtRupiahCompact(expBudget)} secara terkendali.`,
          metricLabel: 'Serapan Belanja',
          metricValue: fmtPct(expPct),
          sourceCollection: 'rka_items',
          rawWeight: 6,
          rating: 3,
          priority: 'Sedang',
        });
      } else if (expPct < 45 && filteredRka.length > 0) {
        score -= 6;
        addFactor({
          id: 'auto-fin-exp-low',
          quadrant: 'O',
          aspectId: 'keuangan_rka',
          title: 'Ruang Optimalisasi Realisasi Program Investasi & Pemeliharaan RKA',
          description: `Serapan anggaran belanja masih ${fmtPct(expPct)}, membuka ruang percepatan belanja produktif untuk penurunan kebocoran pipa dan perluasan SR.`,
          metricLabel: 'Serapan RKA',
          metricValue: fmtPct(expPct),
          sourceCollection: 'rka_items',
          rawWeight: 6,
          rating: 3,
          priority: 'Sedang',
        });
      }
    }

    if (estCashPosition > 0 && finCashBanks.length > 0) {
      score += 10;
      addFactor({
        id: 'auto-fin-cash-strong',
        quadrant: 'S',
        aspectId: 'keuangan_rka',
        title: 'Posisi Likuiditas Kas & Bank Terpantau Positif',
        description: `Saldo kas & bank tercatat ${fmtRupiahCompact(estCashPosition)} lintas ${finCashBanks.length} rekening operasional untuk mendukung kewajiban jangka pendek.`,
        metricLabel: 'Posisi Kas & Bank',
        metricValue: fmtRupiahCompact(estCashPosition),
        sourceCollection: 'fin_cash_banks',
        rawWeight: 7,
        rating: 4,
        priority: 'Tinggi',
      });
    }

    if (unpaidPiutangCount > 0 && totalPiutangRem > 0) {
      score -= 8;
      addFactor({
        id: 'auto-fin-ar-threat',
        quadrant: 'T',
        aspectId: 'keuangan_rka',
        title: 'Risiko Penumpukan Piutang Belum Tertagih',
        description: `Terdapat ${unpaidPiutangCount} catatan piutang belum lunas senilai ${fmtRupiahCompact(totalPiutangRem)} yang berpotensi menghambat likuiditas operasional.`,
        metricLabel: 'Piutang Terbuka',
        metricValue: fmtRupiahCompact(totalPiutangRem),
        sourceCollection: 'fin_receivables_payables',
        rawWeight: 7,
        rating: 3,
        priority: 'Tinggi',
      });
    }

    finHealth = clamp(Math.round(score), 15, 98);
  } else {
    finHealth = 0;
    addFactor({
      id: 'auto-fin-empty',
      quadrant: 'O',
      aspectId: 'keuangan_rka',
      title: 'Peluang Digitalisasi Penuh Pencatatan Keuangan & RKA Terintegrasi',
      description: `Belum ada data RKA/transaksi keuangan tercatat pada periode ${year || 'terpilih'}. Input RKA dan transaksi memungkinkan pemantauan serapan dan kas secara real-time.`,
      metricLabel: 'Data Keuangan',
      metricValue: '0 entri',
      sourceCollection: 'rka_items',
      rawWeight: 5,
      rating: 3,
      priority: 'Sedang',
    });
  }

  aspectSummaries.push({
    aspectId: 'keuangan_rka',
    label: SWOT_ASPECT_META.keuangan_rka.label,
    shortLabel: SWOT_ASPECT_META.keuangan_rka.shortLabel,
    navigateTab: SWOT_ASPECT_META.keuangan_rka.navigateTab,
    healthScore: finHealth,
    status: determineHealthStatus(finHealth, hasFinData),
    hasData: hasFinData,
    recordCount: finRecordCount,
    primaryMetricLabel: revBudget > 0 ? 'Realisasi Pendapatan RKA' : 'Pos RKA & Transaksi',
    primaryMetricValue: revBudget > 0 ? fmtPct(revPct) : `${finRecordCount} data`,
    secondaryMetricText:
      expBudget > 0
        ? `Serapan Belanja ${fmtPct(expPct)} · Kas ${fmtRupiahCompact(estCashPosition)}`
        : `Kas/Bank ${finCashBanks.length} akun · Piutang terbuka ${unpaidPiutangCount}`,
    counts: { S: 0, W: 0, O: 0, T: 0 },
    keySummary: hasFinData
      ? `${filteredRka.length} pos RKA, ${filteredTx.length} transaksi kas/bank, dan ${piutangItems.length} ledger piutang dianalisis.`
      : 'Belum ada entri keuangan/RKA pada periode ini.',
  });

  // =========================================================================
  // 2. ASPEK EVALUASI KINERJA (EVKIN SPI — BPPSPAM, KEPMENDAGRI, FCR, SPRINGATE)
  // =========================================================================
  const filteredEvkin = (evkinReports as unknown as EvkinReport[]).filter((e) =>
    matchesYear(e.year, year)
  );
  const filteredBpkp = bpkpAssessments.filter((b) => matchesYear(b.year, year));
  const latestEvkin =
    filteredEvkin.find((e) => e.periodType === 'TAHUNAN') || filteredEvkin[0] || null;
  const latestBpkp = filteredBpkp[0] || null;

  const hasEvkin = Boolean(latestEvkin || latestBpkp);
  let evkinHealth = 0;
  let evkinPrimaryLabel = 'Skor BPPSPAM PUPR';
  let evkinPrimaryVal = 'Belum ada';
  let evkinSecondary = 'Belum ada dokumen EVKIN SPI pada tahun terpilih';

  if (latestEvkin) {
    const puprScore = round2(Number(latestEvkin.lampiran5?.aspectScores?.total || 0));
    const kepmScore = round2(Number(latestEvkin.lampiran6?.totalScoreCurrent || 0));
    const nrwVal = findEvkinInd(latestEvkin, /kehilangan air|nrw/i);
    const cakupanVal = findEvkinInd(latestEvkin, /cakupan pelayanan teknis/i);
    const kualitasAirVal = findEvkinInd(latestEvkin, /kualitas air/i);
    const bopoVal = findEvkinInd(latestEvkin, /rasio operasi|ratio operasional|bopo/i);
    const roeVal = findEvkinInd(latestEvkin, /return on equity|roe/i);

    const springateRows = latestEvkin.lampiran19?.rows || [];
    const latestSpringate = springateRows.length > 0 ? springateRows[springateRows.length - 1] : null;
    const springateScore = latestSpringate ? Number(latestSpringate.skor) : null;

    const avgTariff = Number(latestEvkin.lampiran13?.tarifRataRata || 0);
    const hppReal = Number(latestEvkin.lampiran13?.hppNrwRiil || 0);
    const fcrPct =
      latestEvkin.lampiran13?.rasioFcrRiilPct !== undefined &&
      Number(latestEvkin.lampiran13.rasioFcrRiilPct) > 0
        ? round2(Number(latestEvkin.lampiran13.rasioFcrRiilPct))
        : hppReal > 0
        ? round2((avgTariff / hppReal) * 100)
        : null;

    evkinPrimaryLabel = 'Skor BPPSPAM PUPR';
    evkinPrimaryVal = `${puprScore.toLocaleString('id-ID', { minimumFractionDigits: 2 })}`;
    evkinSecondary = `Kepmendagri ${kepmScore.toLocaleString('id-ID', { minimumFractionDigits: 2 })}${
      nrwVal !== null ? ` · NRW ${fmtPct(nrwVal)}` : ''
    }${fcrPct !== null ? ` · FCR ${fmtPct(fcrPct)}` : ''}`;

    const normPupr = clamp((puprScore / 4.2) * 100, 10, 100);
    const normKepm = clamp(kepmScore, 10, 100);
    evkinHealth = Math.round(normPupr * 0.6 + normKepm * 0.4);

    if (puprScore >= 2.8) {
      addFactor({
        id: 'auto-evkin-pupr-sehat',
        quadrant: 'S',
        aspectId: 'evkin_spip',
        title: 'Predikat Kesehatan BUMD Air Minum Kategori "SEHAT" (BPPSPAM)',
        description: `Skor kinerja Kementerian PUPR/BPPSPAM mencapai ${puprScore.toFixed(2)} (di atas ambang Sehat 2,80), mencerminkan daya dukung operasional dan solvabilitas yang solid.`,
        metricLabel: 'Skor BPPSPAM',
        metricValue: `${puprScore.toFixed(2)} (Sehat)`,
        sourceCollection: 'evkin_reports',
        rawWeight: 9,
        rating: puprScore >= 3.2 ? 4 : 3,
        priority: 'Tinggi',
      });
    } else if (puprScore > 0) {
      addFactor({
        id: 'auto-evkin-pupr-low',
        quadrant: 'W',
        aspectId: 'evkin_spip',
        title: 'Skor Kesehatan BPPSPAM Belum Mencapai Kategori Sehat',
        description: `Skor evaluasi kinerja PUPR berada pada angka ${puprScore.toFixed(2)} (di bawah standar Sehat > 2,80), memerlukan pembenahan terukur pada aspek keuangan dan pelayanan.`,
        metricLabel: 'Skor BPPSPAM',
        metricValue: puprScore.toFixed(2),
        sourceCollection: 'evkin_reports',
        rawWeight: 9,
        rating: 4,
        priority: 'Tinggi',
      });
    }

    if (fcrPct !== null && fcrPct >= 100) {
      addFactor({
        id: 'auto-evkin-fcr-ok',
        quadrant: 'S',
        aspectId: 'evkin_spip',
        title: 'Struktur Tarif Air Telah Mencapai Full Cost Recovery (FCR)',
        description: `Rasio tarif rata-rata terhadap harga pokok air mencapai ${fmtPct(fcrPct)} (> 100%), memberi landasan kuat untuk memperbaiki margin usaha seiring penurunan kehilangan air.`,
        metricLabel: 'Rasio FCR',
        metricValue: fmtPct(fcrPct),
        sourceCollection: 'evkin_reports',
        rawWeight: 8,
        rating: 4,
        priority: 'Tinggi',
      });
    } else if (fcrPct !== null && fcrPct > 0) {
      addFactor({
        id: 'auto-evkin-fcr-low',
        quadrant: 'W',
        aspectId: 'evkin_spip',
        title: 'Tarif Air Rata-Rata Belum Menutup Harga Pokok (Non-FCR)',
        description: `Rasio FCR sebesar ${fmtPct(fcrPct)} (< 100%) menunjukkan perlunya kajian penyesuaian tarif berkala sesuai Permendagri 21/2020 dan efisiensi biaya pokok.`,
        metricLabel: 'Rasio FCR',
        metricValue: fmtPct(fcrPct),
        sourceCollection: 'evkin_reports',
        rawWeight: 8,
        rating: 4,
        priority: 'Tinggi',
      });
    }

    if (nrwVal !== null && nrwVal > 25) {
      addFactor({
        id: 'auto-evkin-nrw-high',
        quadrant: 'W',
        aspectId: 'evkin_spip',
        title: 'Tingkat Kehilangan Air (NRW) Distribusi Melebihi Ambang 25%',
        description: `NRW distribusi tercatat ${fmtPct(nrwVal)} (di atas standar nasional ≤ 25%), terutama dipicu kebocoran fisik jaringan pipa, luapan reservoir, dan water meter rusak.`,
        metricLabel: 'NRW Distribusi',
        metricValue: fmtPct(nrwVal),
        sourceCollection: 'evkin_reports',
        rawWeight: 9,
        rating: nrwVal >= 30 ? 4 : 3,
        priority: 'Tinggi',
      });
    }

    if (cakupanVal !== null && cakupanVal < 60) {
      addFactor({
        id: 'auto-evkin-coverage-opp',
        quadrant: 'O',
        aspectId: 'evkin_spip',
        title: 'Potensi Pasar Ekspansi Cakupan Pelayanan Air Minum Masih Sangat Luas',
        description: `Cakupan pelayanan teknis saat ini ${fmtPct(cakupanVal)} dari target RPJMN/RISPAM (≥ 80%), membuka potensi besar penambahan Sambungan Rumah (SR) baru dan pertumbuhan pendapatan.`,
        metricLabel: 'Cakupan Teknis',
        metricValue: fmtPct(cakupanVal),
        sourceCollection: 'evkin_reports',
        rawWeight: 8,
        rating: 4,
        priority: 'Tinggi',
      });
    }

    if (kualitasAirVal !== null && kualitasAirVal < 80) {
      addFactor({
        id: 'auto-evkin-water-quality',
        quadrant: 'T',
        aspectId: 'evkin_spip',
        title: 'Tuntutan Kepatuhan Standar Kualitas Air Minum (Permenkes 2/2023)',
        description: `Capaian uji kualitas air memenuhi syarat air minum baru ${fmtPct(kualitasAirVal)} (standar ≥ 80%), berisiko menimbulkan komplain publik dan temuan evaluasi eksternal.`,
        metricLabel: 'Kualitas Air',
        metricValue: fmtPct(kualitasAirVal),
        sourceCollection: 'evkin_reports',
        rawWeight: 8,
        rating: 4,
        priority: 'Tinggi',
      });
    }

    if (springateScore !== null && Number.isFinite(springateScore) && springateScore < 0.862) {
      addFactor({
        id: 'auto-evkin-springate-risk',
        quadrant: 'T',
        aspectId: 'evkin_spip',
        title: 'Tekanan Keberlangsungan Usaha (Going Concern / Model Springate Negatif)',
        description: `Skor Springate tercatat ${springateScore.toFixed(3)} (ambang positif > 0,862)${
          roeVal !== null ? ` dengan ROE ${fmtPct(roeVal)}` : ''
        }${bopoVal !== null ? ` dan BOPO ${bopoVal.toFixed(2)}` : ''}. Memerlukan strategi turnaround profitabilitas segera.`,
        metricLabel: 'Skor Springate',
        metricValue: springateScore.toFixed(3),
        sourceCollection: 'evkin_reports',
        rawWeight: 9,
        rating: 4,
        priority: 'Tinggi',
      });
    }
  } else if (latestBpkp) {
    const kScore = round2(Number(latestBpkp.kinerjaScore || 0));
    const spipScore = round2(Number(latestBpkp.spipMaturityScore || 0));
    evkinPrimaryVal = kScore.toFixed(2);
    evkinSecondary = `Maturitas SPIP ${spipScore.toFixed(2)} · ${String(latestBpkp.kinerjaCategory || '')}`;
    evkinHealth = clamp(Math.round((kScore / 4) * 100), 20, 95);
    if (kScore >= 2.8) {
      addFactor({
        id: 'auto-bpkp-healthy',
        quadrant: 'S',
        aspectId: 'evkin_spip',
        title: 'Capaian Kinerja Penilaian BPKP/EVKIN Berada pada Zona Sehat',
        description: `Skor kinerja mencapai ${kScore.toFixed(2)} dengan maturitas SPIP ${spipScore.toFixed(2)}.`,
        metricLabel: 'Skor Kinerja',
        metricValue: kScore.toFixed(2),
        sourceCollection: 'bpkp_assessments',
        rawWeight: 8,
        rating: 3,
        priority: 'Tinggi',
      });
    }
  } else {
    addFactor({
      id: 'auto-evkin-missing',
      quadrant: 'O',
      aspectId: 'evkin_spip',
      title: 'Peluang Penyusunan LHP EVKIN SPI Mandiri Berbasis Standar BPKP',
      description: `Belum ada dokumen LHP EVKIN SPI untuk TA ${year || 'terpilih'}. Penyusunan mandiri 19 lampiran membantu persiapan evaluasi BPKP dan penetapan target kinerja.`,
      metricLabel: 'Dokumen EVKIN',
      metricValue: '0 laporan',
      sourceCollection: 'evkin_reports',
      rawWeight: 6,
      rating: 3,
      priority: 'Sedang',
    });
  }

  aspectSummaries.push({
    aspectId: 'evkin_spip',
    label: SWOT_ASPECT_META.evkin_spip.label,
    shortLabel: SWOT_ASPECT_META.evkin_spip.shortLabel,
    navigateTab: SWOT_ASPECT_META.evkin_spip.navigateTab,
    healthScore: evkinHealth,
    status: determineHealthStatus(evkinHealth, hasEvkin),
    hasData: hasEvkin,
    recordCount: filteredEvkin.length + filteredBpkp.length,
    primaryMetricLabel: evkinPrimaryLabel,
    primaryMetricValue: evkinPrimaryVal,
    secondaryMetricText: evkinSecondary,
    counts: { S: 0, W: 0, O: 0, T: 0 },
    keySummary: hasEvkin
      ? `Mengacu pada evaluasi kinerja SPAM (PUPR/BPPSPAM, Kepmendagri 47/1999, FCR & Going Concern).`
      : 'Belum ada laporan EVKIN SPI untuk tahun terpilih.',
  });

  // =========================================================================
  // 3. ASPEK BALANCED SCORECARD & PETA STRATEGI
  // =========================================================================
  const filteredBsc = (bscScorecards as unknown as BscScorecard[]).filter((b) =>
    matchesYear(b.year, year)
  );
  const latestBsc =
    filteredBsc.find((b) => b.periodType === 'TAHUNAN') || filteredBsc[0] || null;
  const hasBsc = Boolean(latestBsc);
  let bscHealth = 0;

  if (latestBsc) {
    const bscScore = round2(Number(latestBsc.totalScore || 0));
    const measures = latestBsc.measures || [];
    const greenM = measures.filter((m) => m.status === 'HIJAU').length;
    const redM = measures.filter((m) => m.status === 'MERAH').length;
    const initiatives = latestBsc.initiatives || [];
    const avgInitProg =
      initiatives.length > 0
        ? Math.round(
            initiatives.reduce((s, i) => s + Number(i.progressPct || 0), 0) / initiatives.length
          )
        : 0;

    bscHealth = clamp(Math.round(bscScore > 0 ? bscScore : 50), 10, 100);

    if (bscScore >= 75) {
      addFactor({
        id: 'auto-bsc-strong',
        quadrant: 'S',
        aspectId: 'bsc_strategi',
        title: 'Penyelarasan Strategi 4 Perspektif Balanced Scorecard Berjalan Baik',
        description: `Skor korporat BSC mencapai ${bscScore.toFixed(1)} (${latestBsc.overallPredicate}) dengan ${greenM}/${measures.length} ukuran berstatus Hijau dan progres inisiatif ${avgInitProg}%.`,
        metricLabel: 'Skor BSC',
        metricValue: `${bscScore.toFixed(1)} / 100`,
        sourceCollection: 'bsc_scorecards',
        rawWeight: 7,
        rating: bscScore >= 85 ? 4 : 3,
        priority: 'Tinggi',
      });
    } else if (bscScore > 0) {
      addFactor({
        id: 'auto-bsc-weak',
        quadrant: 'W',
        aspectId: 'bsc_strategi',
        title: 'Capaian Sasaran Strategis Balanced Scorecard Belum Optimal',
        description: `Skor BSC berada di angka ${bscScore.toFixed(1)} (${latestBsc.overallPredicate}) dengan ${redM} ukuran strategis masih berstatus Merah yang perlu akselerasi lintas bidang.`,
        metricLabel: 'Skor BSC',
        metricValue: `${bscScore.toFixed(1)} (${redM} Merah)`,
        sourceCollection: 'bsc_scorecards',
        rawWeight: 7,
        rating: 3,
        priority: 'Tinggi',
      });
    }

    if (initiatives.length > 0 && avgInitProg < 70) {
      addFactor({
        id: 'auto-bsc-init-opp',
        quadrant: 'O',
        aspectId: 'bsc_strategi',
        title: 'Peluang Akselerasi Inisiatif Strategis Lintas 4 Perspektif',
        description: `Terdapat ${initiatives.length} inisiatif strategis terdaftar dengan rata-rata progres ${avgInitProg}% yang dapat didorong untuk mendongkrak capaian kinerja jangka menengah.`,
        metricLabel: 'Progres Inisiatif',
        metricValue: `${avgInitProg}%`,
        sourceCollection: 'bsc_scorecards',
        rawWeight: 6,
        rating: 3,
        priority: 'Sedang',
      });
    }
  } else {
    addFactor({
      id: 'auto-bsc-empty',
      quadrant: 'O',
      aspectId: 'bsc_strategi',
      title: 'Peluang Penerapan Peta Strategi Balanced Scorecard 4 Perspektif',
      description: `Balanced Scorecard untuk TA ${year || 'terpilih'} dapat diaktifkan untuk menghubungkan visi perusahaan dengan target EVKIN, RKA, dan KPI karyawan.`,
      metricLabel: 'Status BSC',
      metricValue: 'Belum dibuat',
      sourceCollection: 'bsc_scorecards',
      rawWeight: 5,
      rating: 3,
      priority: 'Sedang',
    });
  }

  aspectSummaries.push({
    aspectId: 'bsc_strategi',
    label: SWOT_ASPECT_META.bsc_strategi.label,
    shortLabel: SWOT_ASPECT_META.bsc_strategi.shortLabel,
    navigateTab: SWOT_ASPECT_META.bsc_strategi.navigateTab,
    healthScore: bscHealth,
    status: determineHealthStatus(bscHealth, hasBsc),
    hasData: hasBsc,
    recordCount: filteredBsc.length,
    primaryMetricLabel: 'Skor Total BSC',
    primaryMetricValue: latestBsc ? `${round2(latestBsc.totalScore).toFixed(1)}` : 'Belum ada',
    secondaryMetricText: latestBsc
      ? `Predikat ${latestBsc.overallPredicate} · ${(latestBsc.measures || []).length} ukuran · ${(latestBsc.initiatives || []).length} inisiatif`
      : 'Belum ada dokumen Balanced Scorecard tahun ini',
    counts: { S: 0, W: 0, O: 0, T: 0 },
    keySummary: latestBsc
      ? `Mencakup 4 perspektif strategis (${latestBsc.periodLabel}).`
      : 'Belum ada scorecard aktif pada periode terpilih.',
  });

  // =========================================================================
  // 4. ASPEK KPI KORPORAT & KINERJA KARYAWAN
  // =========================================================================
  const filteredKpiItems = kpiItems.filter(
    (k) => matchesYear(k.year, year) && matchesUnit(k, selectedUnitId, unitNameLower)
  );
  const kpiIdSet = new Set(filteredKpiItems.map((k) => String(k.id)));
  const filteredKpiMeas = kpiMeasurements.filter(
    (m) =>
      matchesYear(m.year, year) &&
      (selectedUnitId === 'ALL' || kpiIdSet.has(String(m.kpiId)))
  );

  const hasKpi = filteredKpiItems.length > 0;
  let kpiHealth = 0;
  const employeeKpiCount = filteredKpiItems.filter((k) => Boolean(k.employeeId)).length;
  const avgKpiPct =
    filteredKpiMeas.length > 0
      ? round2(
          filteredKpiMeas.reduce(
            (s, m) => s + Number(m.cappedAchievementPct ?? m.achievementPct ?? 0),
            0
          ) / filteredKpiMeas.length
        )
      : 0;
  const redKpiMeas = filteredKpiMeas.filter(
    (m) => String(m.trafficLight || '').toUpperCase() === 'MERAH'
  ).length;
  const verifiedKpiMeas = filteredKpiMeas.filter(
    (m) => String(m.spiVerificationStatus || '') === 'Terverifikasi SPI'
  ).length;

  if (hasKpi) {
    kpiHealth =
      filteredKpiMeas.length > 0 ? clamp(Math.round(avgKpiPct), 15, 100) : 55;

    if (filteredKpiMeas.length > 0 && avgKpiPct >= 80) {
      addFactor({
        id: 'auto-kpi-strong',
        quadrant: 'S',
        aspectId: 'kpi_kinerja',
        title: 'Capaian KPI Korporat & Individu Karyawan Berada di Atas Target',
        description: `Rata-rata capaian dari ${filteredKpiMeas.length} pengukuran KPI mencapai ${fmtPct(avgKpiPct)} (${verifiedKpiMeas} terverifikasi SPI) dengan ${employeeKpiCount} KPI individu aktif.`,
        metricLabel: 'Rata-rata KPI',
        metricValue: fmtPct(avgKpiPct),
        sourceCollection: 'kpi_measurements',
        rawWeight: 7,
        rating: avgKpiPct >= 90 ? 4 : 3,
        priority: 'Tinggi',
      });
    } else if (filteredKpiMeas.length > 0 && avgKpiPct < 75) {
      addFactor({
        id: 'auto-kpi-weak',
        quadrant: 'W',
        aspectId: 'kpi_kinerja',
        title: 'Kesenjangan Pencapaian Target KPI Korporat & Unit Kerja',
        description: `Rata-rata realisasi KPI baru ${fmtPct(avgKpiPct)} dengan ${redKpiMeas} pengukuran berstatus Merah, menunjukkan perlunya coaching dan intervensi kinerja.`,
        metricLabel: 'Rata-rata KPI',
        metricValue: `${fmtPct(avgKpiPct)} (${redKpiMeas} Merah)`,
        sourceCollection: 'kpi_measurements',
        rawWeight: 7,
        rating: 3,
        priority: 'Tinggi',
      });
    } else {
      addFactor({
        id: 'auto-kpi-cascading-opp',
        quadrant: 'O',
        aspectId: 'kpi_kinerja',
        title: 'Peluang Penguatan Evaluasi Berkala KPI Korporat ke KPI Individu',
        description: `Tersedia ${filteredKpiItems.length} indikator KPI (${employeeKpiCount} KPI individu karyawan) yang siap dioptimalkan dengan pengukuran rutin dan verifikasi SPI.`,
        metricLabel: 'Master KPI',
        metricValue: `${filteredKpiItems.length} KPI`,
        sourceCollection: 'kpi_items',
        rawWeight: 6,
        rating: 3,
        priority: 'Sedang',
      });
    }
  } else {
    addFactor({
      id: 'auto-kpi-empty',
      quadrant: 'O',
      aspectId: 'kpi_kinerja',
      title: 'Peluang Penerapan Kontrak Kinerja & KPI Individu Berjenjang',
      description: `Belum ada indikator KPI tercatat untuk TA ${year || 'terpilih'}. Penurunan KPI hingga tingkat karyawan akan memperkuat akuntabilitas unit kerja.`,
      metricLabel: 'Jumlah KPI',
      metricValue: '0 indikator',
      sourceCollection: 'kpi_items',
      rawWeight: 5,
      rating: 3,
      priority: 'Sedang',
    });
  }

  aspectSummaries.push({
    aspectId: 'kpi_kinerja',
    label: SWOT_ASPECT_META.kpi_kinerja.label,
    shortLabel: SWOT_ASPECT_META.kpi_kinerja.shortLabel,
    navigateTab: SWOT_ASPECT_META.kpi_kinerja.navigateTab,
    healthScore: kpiHealth,
    status: determineHealthStatus(kpiHealth, hasKpi),
    hasData: hasKpi,
    recordCount: filteredKpiItems.length + filteredKpiMeas.length,
    primaryMetricLabel: filteredKpiMeas.length > 0 ? 'Rata-rata Capaian KPI' : 'Master KPI Aktif',
    primaryMetricValue:
      filteredKpiMeas.length > 0 ? fmtPct(avgKpiPct) : `${filteredKpiItems.length} KPI`,
    secondaryMetricText: `${filteredKpiItems.length} indikator (${employeeKpiCount} individu) · ${filteredKpiMeas.length} realisasi`,
    counts: { S: 0, W: 0, O: 0, T: 0 },
    keySummary: hasKpi
      ? `Mencakup KPI korporat, unit, dan individu karyawan dengan status verifikasi SPI.`
      : 'Belum ada master KPI untuk periode ini.',
  });

  // =========================================================================
  // 5. ASPEK MANAJEMEN RISIKO 5x5 & RCSA
  // =========================================================================
  const filteredRisks = risksList.filter(
    (r) =>
      matchesYear(r.year, year) &&
      (selectedUnitId === 'ALL' || r.unitId === selectedUnitId)
  );
  const filteredRcsa = rcsaAssessments.filter(
    (rc) => matchesYear(rc.year, year) && matchesUnit(rc, selectedUnitId, unitNameLower)
  );

  const hasRisk = filteredRisks.length > 0 || filteredRcsa.length > 0;
  const highRisks = filteredRisks.filter((r) => (Number(r.residualScore) || 0) >= 12);
  const extremeRisks = filteredRisks.filter((r) => (Number(r.residualScore) || 0) >= 20);
  const mitigatedRisks = filteredRisks.filter((r) => {
    const st = String(r.status || '').toLowerCase();
    return st === 'selesai' || st === 'mitigasi';
  });
  const effectiveControls = filteredRisks.filter(
    (r) => r.controlEffectiveness === 'Efektif'
  ).length;
  const mitigationPct =
    filteredRisks.length > 0 ? (mitigatedRisks.length / filteredRisks.length) * 100 : 0;
  const highRiskPct =
    filteredRisks.length > 0 ? (highRisks.length / filteredRisks.length) * 100 : 0;

  let riskHealth = 0;
  if (hasRisk) {
    riskHealth = clamp(
      Math.round(78 - highRiskPct * 0.65 - extremeRisks.length * 4 + mitigationPct * 0.2),
      15,
      96
    );

    if (extremeRisks.length > 0 || highRisks.length >= 3) {
      addFactor({
        id: 'auto-risk-high-threat',
        quadrant: 'T',
        aspectId: 'risiko_rcsa',
        title: 'Paparan Risiko Residual Tinggi & Ekstrem pada Peta Risiko 5x5',
        description: `Teridentifikasi ${highRisks.length} risiko kategori Tinggi/Ekstrem (${extremeRisks.length} Ekstrem) dari total ${filteredRisks.length} register risiko yang berpotensi menghambat target perusahaan.`,
        metricLabel: 'Risiko Tinggi/Ekstrem',
        metricValue: `${highRisks.length} risiko`,
        sourceCollection: 'risk_registers',
        rawWeight: 9,
        rating: extremeRisks.length > 0 ? 4 : 3,
        priority: 'Tinggi',
      });
    } else if (filteredRisks.length > 0) {
      addFactor({
        id: 'auto-risk-controlled',
        quadrant: 'S',
        aspectId: 'risiko_rcsa',
        title: 'Profil Risiko Residual Korporat Relatif Terkendali',
        description: `Dari ${filteredRisks.length} risiko terdaftar, eksposur risiko tinggi/ekstrem terkendali (${highRisks.length} risiko) dengan ${effectiveControls} pengendalian dinyatakan Efektif.`,
        metricLabel: 'Risiko Terkendali',
        metricValue: `${filteredRisks.length - highRisks.length}/${filteredRisks.length}`,
        sourceCollection: 'risk_registers',
        rawWeight: 7,
        rating: 3,
        priority: 'Sedang',
      });
    }

    if (filteredRisks.length > 0 && mitigationPct < 60) {
      addFactor({
        id: 'auto-risk-mit-weak',
        quadrant: 'W',
        aspectId: 'risiko_rcsa',
        title: 'Realisasi Pelaksanaan Rencana Mitigasi Risiko Masih Rendah',
        description: `Baru ${fmtPct(mitigationPct)} risiko yang berstatus Mitigasi/Selesai (${mitigatedRisks.length}/${filteredRisks.length}), sehingga efektivitas penurunan skor residual belum maksimal.`,
        metricLabel: 'Progres Mitigasi',
        metricValue: fmtPct(mitigationPct),
        sourceCollection: 'risk_registers',
        rawWeight: 7,
        rating: 3,
        priority: 'Tinggi',
      });
    }

    if (filteredRcsa.length === 0) {
      addFactor({
        id: 'auto-rcsa-opp',
        quadrant: 'O',
        aspectId: 'risiko_rcsa',
        title: 'Peluang Perluasan Penilaian Mandiri Risiko & Kontrol (RCSA) Unit',
        description: `Pelaksanaan RCSA oleh seluruh kepala unit pelayanan akan meningkatkan kesadaran risiko lini pertama (First Line of Defense) dan maturitas MR.`,
        metricLabel: 'Dokumen RCSA',
        metricValue: '0 RCSA',
        sourceCollection: 'rcsa_assessments',
        rawWeight: 5,
        rating: 3,
        priority: 'Sedang',
      });
    }
  } else {
    addFactor({
      id: 'auto-risk-empty',
      quadrant: 'W',
      aspectId: 'risiko_rcsa',
      title: 'Register Risiko 5x5 & RCSA Periode Berjalan Belum Teridentifikasi',
      description: `Belum ada data Register Risiko pada TA ${year || 'terpilih'}, berisiko mengurangi ketajaman perencanaan audit berbasis risiko (PKPT).`,
      metricLabel: 'Register Risiko',
      metricValue: '0 risiko',
      sourceCollection: 'risk_registers',
      rawWeight: 7,
      rating: 3,
      priority: 'Tinggi',
    });
  }

  aspectSummaries.push({
    aspectId: 'risiko_rcsa',
    label: SWOT_ASPECT_META.risiko_rcsa.label,
    shortLabel: SWOT_ASPECT_META.risiko_rcsa.shortLabel,
    navigateTab: SWOT_ASPECT_META.risiko_rcsa.navigateTab,
    healthScore: riskHealth,
    status: determineHealthStatus(riskHealth, hasRisk),
    hasData: hasRisk,
    recordCount: filteredRisks.length + filteredRcsa.length,
    primaryMetricLabel: 'Risiko Tinggi / Ekstrem',
    primaryMetricValue: `${highRisks.length} / ${filteredRisks.length}`,
    secondaryMetricText: `Mitigasi ${fmtPct(mitigationPct)} · RCSA ${filteredRcsa.length} dokumen`,
    counts: { S: 0, W: 0, O: 0, T: 0 },
    keySummary: hasRisk
      ? `${filteredRisks.length} risiko terdaftar (${extremeRisks.length} Ekstrem) dan ${filteredRcsa.length} lembar RCSA.`
      : 'Register risiko belum diinput untuk periode ini.',
  });

  // =========================================================================
  // 6. ASPEK PERENCANAAN PKPT & PELAKSANAAN AUDIT (SPT, KKA, LHA, UNIVERSE)
  // =========================================================================
  const filteredPkpt = pkptList.filter(
    (p) =>
      matchesYear(p.year, year) &&
      (selectedUnitId === 'ALL' || p.unitId === selectedUnitId)
  );
  const filteredAssignments = assignmentsList.filter((a) => {
    const yr = a.letterDate ? new Date(a.letterDate).getFullYear() : 0;
    const yrOk = !year || year === 0 || !yr || yr === year;
    const unitOk = selectedUnitId === 'ALL' || a.unitId === selectedUnitId;
    return yrOk && unitOk;
  });
  const filteredKka = workPapers.filter((w) => {
    if (selectedUnitId === 'ALL') return true;
    const assIds = new Set(filteredAssignments.map((a) => a.id));
    return assIds.has(String(w.assignmentId || ''));
  });
  const filteredLha = auditReports.filter(
    (r) => matchesYear(r.year, year) && matchesUnit(r, selectedUnitId, unitNameLower)
  );
  const filteredUniverse = auditUniverse.filter((u) => matchesYear(u.year, year));

  const pkptDone = filteredPkpt.filter((p) => p.status === 'Selesai').length;
  const pkptPct = filteredPkpt.length > 0 ? (pkptDone / filteredPkpt.length) * 100 : 0;
  const lockedKka = filteredKka.filter((k) => Boolean(k.isLocked) || k.status === 'Approved').length;
  const auditTotalRecords =
    filteredPkpt.length +
    filteredAssignments.length +
    filteredKka.length +
    filteredLha.length +
    filteredUniverse.length;
  const hasAudit = auditTotalRecords > 0;
  let auditHealth = 0;

  if (hasAudit) {
    const baseScore = filteredPkpt.length > 0 ? pkptPct * 0.65 + 25 : 58;
    const bonusLha = filteredLha.length > 0 ? 10 : 0;
    const bonusUniv = filteredUniverse.length > 0 ? 5 : 0;
    auditHealth = clamp(Math.round(baseScore + bonusLha + bonusUniv), 20, 98);

    if (filteredPkpt.length > 0 && pkptPct >= 75) {
      addFactor({
        id: 'auto-audit-pkpt-strong',
        quadrant: 'S',
        aspectId: 'audit_pkpt',
        title: 'Realisasi Program Kerja Pengawasan Tahunan (PKPT) Tinggi',
        description: `Realisasi PKPT mencapai ${fmtPct(pkptPct)} (${pkptDone}/${filteredPkpt.length} objek) didukung ${filteredAssignments.length} SPT, ${lockedKka} KKA disetujui, dan ${filteredLha.length} LHA.`,
        metricLabel: 'Realisasi PKPT',
        metricValue: fmtPct(pkptPct),
        sourceCollection: 'pkpt',
        rawWeight: 7,
        rating: pkptPct >= 90 ? 4 : 3,
        priority: 'Tinggi',
      });
    } else if (filteredPkpt.length > 0 && pkptPct < 55) {
      addFactor({
        id: 'auto-audit-pkpt-weak',
        quadrant: 'W',
        aspectId: 'audit_pkpt',
        title: 'Capaian Realisasi PKPT & Penyelesaian Audit Perlu Dipercepat',
        description: `Realisasi PKPT baru mencapai ${fmtPct(pkptPct)} (${pkptDone}/${filteredPkpt.length} selesai) dari ${filteredAssignments.length} surat tugas aktif.`,
        metricLabel: 'Realisasi PKPT',
        metricValue: fmtPct(pkptPct),
        sourceCollection: 'pkpt',
        rawWeight: 7,
        rating: 3,
        priority: 'Tinggi',
      });
    } else if (filteredUniverse.length > 0 || filteredAssignments.length > 0) {
      addFactor({
        id: 'auto-audit-universe-strong',
        quadrant: 'S',
        aspectId: 'audit_pkpt',
        title: 'Infrastruktur Audit Berbasis Risiko (Audit Universe, SPT & KKA) Aktif',
        description: `SPI mengelola ${filteredUniverse.length} entitas Audit Universe, ${filteredAssignments.length} SPT, dan ${filteredKka.length} KKA untuk menjamin pengawasan objektif.`,
        metricLabel: 'Aktivitas Audit',
        metricValue: `${filteredAssignments.length} SPT / ${filteredLha.length} LHA`,
        sourceCollection: 'audit_assignments',
        rawWeight: 6,
        rating: 3,
        priority: 'Sedang',
      });
    }
  } else {
    addFactor({
      id: 'auto-audit-empty',
      quadrant: 'O',
      aspectId: 'audit_pkpt',
      title: 'Peluang Penyusunan PKPT Berbasis Risiko Terhubung Audit Universe',
      description: `Belum ada rencana PKPT/penugasan audit tercatat untuk TA ${year || 'terpilih'}. Penyusunan PKPT terhubung Peta Risiko memfokuskan sumber daya SPI pada objek kritis.`,
      metricLabel: 'PKPT & SPT',
      metricValue: '0 kegiatan',
      sourceCollection: 'pkpt',
      rawWeight: 6,
      rating: 3,
      priority: 'Sedang',
    });
  }

  aspectSummaries.push({
    aspectId: 'audit_pkpt',
    label: SWOT_ASPECT_META.audit_pkpt.label,
    shortLabel: SWOT_ASPECT_META.audit_pkpt.shortLabel,
    navigateTab: SWOT_ASPECT_META.audit_pkpt.navigateTab,
    healthScore: auditHealth,
    status: determineHealthStatus(auditHealth, hasAudit),
    hasData: hasAudit,
    recordCount: auditTotalRecords,
    primaryMetricLabel: 'Realisasi PKPT',
    primaryMetricValue: filteredPkpt.length > 0 ? fmtPct(pkptPct) : `${filteredAssignments.length} SPT`,
    secondaryMetricText: `${filteredAssignments.length} SPT · ${filteredKka.length} KKA · ${filteredLha.length} LHA`,
    counts: { S: 0, W: 0, O: 0, T: 0 },
    keySummary: hasAudit
      ? `${pkptDone}/${filteredPkpt.length} PKPT selesai, ${filteredLha.length} LHA terbit, ${filteredUniverse.length} entitas Audit Universe.`
      : 'Belum ada perencanaan PKPT atau penugasan audit.',
  });

  // =========================================================================
  // 7. ASPEK TEMUAN AUDIT 5C & TINDAK LANJUT REKOMENDASI
  // =========================================================================
  const filteredFindings = findingsList.filter(
    (f) =>
      matchesYear(f.year, year) &&
      (selectedUnitId === 'ALL' || f.unitId === selectedUnitId)
  );
  const findingIdSet = new Set(filteredFindings.map((f) => f.id));
  const filteredRecs = recommendationsList.filter((r) => {
    if (selectedUnitId !== 'ALL' && r.unitId && r.unitId !== selectedUnitId) return false;
    if (year && year !== 0 && filteredFindings.length > 0) {
      return findingIdSet.has(r.findingId);
    }
    return true;
  });

  const criticalFindings = filteredFindings.filter(
    (f) => f.riskLevel === 'Kritis' || f.riskLevel === 'Tinggi'
  );
  const totalPotentialLoss = filteredFindings.reduce(
    (s, f) => s + (Number(f.potentialLoss) || 0),
    0
  );
  const recDone = filteredRecs.filter((r) => r.status === 'Selesai').length;
  const recOpen = filteredRecs.filter((r) => r.status === 'Belum Ditindaklanjuti').length;
  const tlPct = filteredRecs.length > 0 ? (recDone / filteredRecs.length) * 100 : 0;
  const hasTemuanTl = filteredFindings.length > 0 || filteredRecs.length > 0;
  let tlHealth = 0;

  if (hasTemuanTl) {
    tlHealth = clamp(
      Math.round((filteredRecs.length > 0 ? tlPct : 65) - criticalFindings.length * 3),
      15,
      98
    );

    if (filteredRecs.length > 0 && tlPct >= 80) {
      addFactor({
        id: 'auto-tl-strong',
        quadrant: 'S',
        aspectId: 'temuan_tl',
        title: 'Komitmen Penyelesaian Tindak Lanjut Rekomendasi Audit Sangat Baik',
        description: `Tingkat penyelesaian tindak lanjut mencapai ${fmtPct(tlPct)} (${recDone}/${filteredRecs.length} rekomendasi tuntas), mencerminkan responsivitas auditee terhadap perbaikan pengendalian.`,
        metricLabel: 'Capaian TL',
        metricValue: fmtPct(tlPct),
        sourceCollection: 'recommendations',
        rawWeight: 8,
        rating: tlPct >= 90 ? 4 : 3,
        priority: 'Tinggi',
      });
    } else if (filteredRecs.length > 0 && tlPct < 70) {
      addFactor({
        id: 'auto-tl-weak',
        quadrant: 'W',
        aspectId: 'temuan_tl',
        title: 'Tunggakan Penyelesaian Tindak Lanjut Rekomendasi Audit Masih Tinggi',
        description: `Penyelesaian tindak lanjut baru mencapai ${fmtPct(tlPct)} dengan ${recOpen} rekomendasi berstatus Belum Ditindaklanjuti, berisiko memicu temuan berulang.`,
        metricLabel: 'Capaian TL',
        metricValue: `${fmtPct(tlPct)} (${recOpen} belum)`,
        sourceCollection: 'recommendations',
        rawWeight: 8,
        rating: tlPct < 50 ? 4 : 3,
        priority: 'Tinggi',
      });
    }

    if (criticalFindings.length > 0 || totalPotentialLoss > 0) {
      addFactor({
        id: 'auto-findings-loss-threat',
        quadrant: 'T',
        aspectId: 'temuan_tl',
        title: 'Eksposur Temuan Kritis & Potensi Kerugian Finansial Hasil Audit',
        description: `Tercatat ${criticalFindings.length} temuan kategori Tinggi/Kritis dengan akumulasi potensi kerugian sebesar ${fmtRupiahCompact(totalPotentialLoss)} yang wajib dipulihkan dan dicegah keberulangannya.`,
        metricLabel: 'Potensi Kerugian',
        metricValue:
          totalPotentialLoss > 0
            ? fmtRupiahCompact(totalPotentialLoss)
            : `${criticalFindings.length} temuan kritis`,
        sourceCollection: 'findings',
        rawWeight: 8,
        rating: totalPotentialLoss >= 10_000_000 || criticalFindings.length >= 3 ? 4 : 3,
        priority: 'Tinggi',
      });
    }
  } else {
    tlHealth = 0;
  }

  aspectSummaries.push({
    aspectId: 'temuan_tl',
    label: SWOT_ASPECT_META.temuan_tl.label,
    shortLabel: SWOT_ASPECT_META.temuan_tl.shortLabel,
    navigateTab: SWOT_ASPECT_META.temuan_tl.navigateTab,
    healthScore: tlHealth,
    status: determineHealthStatus(tlHealth, hasTemuanTl),
    hasData: hasTemuanTl,
    recordCount: filteredFindings.length + filteredRecs.length,
    primaryMetricLabel: 'Capaian Tindak Lanjut',
    primaryMetricValue: filteredRecs.length > 0 ? fmtPct(tlPct) : `${filteredFindings.length} temuan`,
    secondaryMetricText: `${criticalFindings.length} temuan kritis · Potensi kerugian ${fmtRupiahCompact(totalPotentialLoss)}`,
    counts: { S: 0, W: 0, O: 0, T: 0 },
    keySummary: hasTemuanTl
      ? `${filteredFindings.length} temuan 5C dan ${recDone}/${filteredRecs.length} rekomendasi selesai diverifikasi SPI.`
      : 'Belum ada catatan temuan audit maupun rekomendasi pada periode ini.',
  });

  // =========================================================================
  // 8. ASPEK INTEGRITAS, WBS & ANTI-FRAUD
  // =========================================================================
  const filteredWbs = wbsReports.filter(
    (w) => matchesYear(w.year, year) && matchesUnit(w, selectedUnitId, unitNameLower)
  );
  const filteredInvest = investigations.filter((inv) =>
    matchesUnit(inv, selectedUnitId, unitNameLower)
  );
  const wbsOpen = filteredWbs.filter((w) => {
    const st = String(w.status || '');
    return (
      st !== 'Laporan Hasil Selesai' &&
      st !== 'Menjadi Temuan 5C' &&
      st !== 'Tidak Terbukti / Diarsipkan'
    );
  });
  const wbsProven = filteredWbs.filter((w) => String(w.status || '') === 'Menjadi Temuan 5C');
  const wbsLoss = filteredWbs.reduce((s, w) => s + Number(w.estimatedLoss || 0), 0);
  const hasWbs = filteredWbs.length > 0 || filteredInvest.length > 0;
  let wbsHealth = hasWbs ? 76 : 80;

  if (hasWbs) {
    wbsHealth = clamp(88 - wbsOpen.length * 8 - wbsProven.length * 10, 25, 95);
    if (wbsProven.length > 0 || filteredInvest.length > 0) {
      addFactor({
        id: 'auto-wbs-fraud-threat',
        quadrant: 'T',
        aspectId: 'wbs_fraud',
        title: 'Indikasi Penyimpangan Integritas & Fraud pada Penagihan/Operasional',
        description: `Terdeteksi ${wbsProven.length} laporan WBS terbukti menjadi Temuan 5C dan ${filteredInvest.length} kasus investigasi (estimasi dampak ${fmtRupiahCompact(wbsLoss)}), menuntut pengawasan kas dan sanksi disiplin tegas.`,
        metricLabel: 'Kasus WBS/Fraud',
        metricValue: `${wbsProven.length} terbukti / ${filteredWbs.length} tiket`,
        sourceCollection: 'wbs_reports',
        rawWeight: 8,
        rating: wbsProven.length >= 2 || wbsLoss > 5_000_000 ? 4 : 3,
        priority: 'Tinggi',
      });
    }
    if (wbsOpen.length === 0 && filteredWbs.length > 0) {
      addFactor({
        id: 'auto-wbs-responsive',
        quadrant: 'S',
        aspectId: 'wbs_fraud',
        title: 'Responsivitas Penanganan Pengaduan Whistleblowing System (WBS) Tuntas',
        description: `Seluruh ${filteredWbs.length} pengaduan WBS telah ditelaah dan diselesaikan sesuai mekanisme perlindungan pelapor serta standar LHAI SPI.`,
        metricLabel: 'Penyelesaian WBS',
        metricValue: '100% ditangani',
        sourceCollection: 'wbs_reports',
        rawWeight: 6,
        rating: 3,
        priority: 'Sedang',
      });
    } else if (wbsOpen.length > 0) {
      addFactor({
        id: 'auto-wbs-open-weak',
        quadrant: 'W',
        aspectId: 'wbs_fraud',
        title: 'Pengaduan WBS Masih Dalam Antrean Pemeriksaan (SLA)',
        description: `Masih terdapat ${wbsOpen.length} laporan WBS aktif yang menunggu penuntasan pemeriksaan dan penerbitan Laporan Hasil Audit Investigatif.`,
        metricLabel: 'WBS Aktif',
        metricValue: `${wbsOpen.length} tiket terbuka`,
        sourceCollection: 'wbs_reports',
        rawWeight: 6,
        rating: 3,
        priority: 'Tinggi',
      });
    }
  } else {
    addFactor({
      id: 'auto-wbs-canal-strength',
      quadrant: 'S',
      aspectId: 'wbs_fraud',
      title: 'Ketersediaan Portal WBS Anonim & Sistem Pelaporan Anti-Fraud',
      description: `Kanal Whistleblowing System (WBS) terintegrasi telah beroperasi dengan nol kasus terbuka pada periode terpilih, memperkuat budaya integritas GCG.`,
      metricLabel: 'Status WBS',
      metricValue: '0 kasus aktif',
      sourceCollection: 'wbs_reports',
      rawWeight: 5,
      rating: 3,
      priority: 'Rendah',
    });
  }

  aspectSummaries.push({
    aspectId: 'wbs_fraud',
    label: SWOT_ASPECT_META.wbs_fraud.label,
    shortLabel: SWOT_ASPECT_META.wbs_fraud.shortLabel,
    navigateTab: SWOT_ASPECT_META.wbs_fraud.navigateTab,
    healthScore: wbsHealth,
    status: determineHealthStatus(wbsHealth, true),
    hasData: hasWbs,
    recordCount: filteredWbs.length + filteredInvest.length,
    primaryMetricLabel: 'Tiket WBS & Investigasi',
    primaryMetricValue: `${filteredWbs.length} WBS · ${filteredInvest.length} Inv.`,
    secondaryMetricText: `${wbsOpen.length} aktif · ${wbsProven.length} terbukti Temuan 5C`,
    counts: { S: 0, W: 0, O: 0, T: 0 },
    keySummary: hasWbs
      ? `${filteredWbs.length} tiket WBS (${wbsProven.length} terbukti) dan ${filteredInvest.length} berkas investigasi.`
      : 'Portal WBS aktif tanpa kasus terbuka pada periode ini.',
  });

  // =========================================================================
  // 9. ASPEK SDM, KOMPETENSI & DISIPLIN ABSENSI GPS
  // =========================================================================
  const activeEmployees = hrEmployees.filter(
    (e) => e.isActive !== false && matchesUnit(e, selectedUnitId, unitNameLower)
  );
  const filteredAttendance = hrAttendance.filter((a) => matchesYear(a.year, year));
  const onTimeAtt = filteredAttendance.filter(
    (a) => a.status === 'HADIR' || a.status === 'DINAS_LUAR'
  ).length;
  const lateOrAlfa = filteredAttendance.filter(
    (a) =>
      a.status === 'TERLAMBAT' ||
      a.status === 'TERLAMBAT_PULANG_CEPAT' ||
      a.status === 'ALFA'
  ).length;
  const disciplinePct =
    filteredAttendance.length > 0 ? (onTimeAtt / filteredAttendance.length) * 100 : 0;

  const hasHr = activeEmployees.length > 0 || filteredAttendance.length > 0;
  let hrHealth = 0;

  if (hasHr) {
    hrHealth =
      filteredAttendance.length > 0
        ? clamp(Math.round(disciplinePct), 25, 98)
        : 72;

    if (filteredAttendance.length > 0 && disciplinePct >= 85) {
      addFactor({
        id: 'auto-hr-discipline-strong',
        quadrant: 'S',
        aspectId: 'sdm_absensi',
        title: 'Kedisiplinan Kehadiran Pegawai Berbasis GPS Sangat Baik',
        description: `Tingkat ketepatan kehadiran tercatat ${fmtPct(disciplinePct)} dari ${filteredAttendance.length} log absensi dengan ${activeEmployees.length} pegawai aktif terdata.`,
        metricLabel: 'Disiplin Absensi',
        metricValue: fmtPct(disciplinePct),
        sourceCollection: 'hr_attendance_records',
        rawWeight: 6,
        rating: disciplinePct >= 92 ? 4 : 3,
        priority: 'Sedang',
      });
    } else if (filteredAttendance.length > 0 && disciplinePct < 80) {
      addFactor({
        id: 'auto-hr-discipline-weak',
        quadrant: 'W',
        aspectId: 'sdm_absensi',
        title: 'Tingkat Keterlambatan & Ketidakhadiran Pegawai Perlu Pembinaan',
        description: `Kedisiplinan kehadiran tepat waktu tercatat ${fmtPct(disciplinePct)} dengan ${lateOrAlfa} catatan terlambat/alfa dari ${filteredAttendance.length} absensi.`,
        metricLabel: 'Disiplin Absensi',
        metricValue: fmtPct(disciplinePct),
        sourceCollection: 'hr_attendance_records',
        rawWeight: 6,
        rating: 3,
        priority: 'Sedang',
      });
    } else if (activeEmployees.length > 0) {
      addFactor({
        id: 'auto-hr-base-strong',
        quadrant: 'S',
        aspectId: 'sdm_absensi',
        title: 'Database SDM Lintas Unit Kerja Terpetakan dengan Jelas',
        description: `Sebanyak ${activeEmployees.length} pegawai aktif telah terdaftar lintas unit pelayanan dan kantor pusat sebagai basis pengelolaan KPI individu & absensi GPS.`,
        metricLabel: 'Pegawai Aktif',
        metricValue: `${activeEmployees.length} orang`,
        sourceCollection: 'hr_employees',
        rawWeight: 5,
        rating: 3,
        priority: 'Sedang',
      });
    }
  } else {
    addFactor({
      id: 'auto-hr-empty',
      quadrant: 'O',
      aspectId: 'sdm_absensi',
      title: 'Peluang Integrasi Data Pegawai & Absensi Geofence GPS',
      description: `Aktivasi master pegawai dan absensi GPS di seluruh unit pelayanan mendukung objektivitas penilaian disiplin KPI karyawan.`,
      metricLabel: 'Data SDM',
      metricValue: '0 pegawai',
      sourceCollection: 'hr_employees',
      rawWeight: 5,
      rating: 2,
      priority: 'Rendah',
    });
  }

  aspectSummaries.push({
    aspectId: 'sdm_absensi',
    label: SWOT_ASPECT_META.sdm_absensi.label,
    shortLabel: SWOT_ASPECT_META.sdm_absensi.shortLabel,
    navigateTab: SWOT_ASPECT_META.sdm_absensi.navigateTab,
    healthScore: hrHealth,
    status: determineHealthStatus(hrHealth, hasHr),
    hasData: hasHr,
    recordCount: activeEmployees.length + filteredAttendance.length,
    primaryMetricLabel: filteredAttendance.length > 0 ? 'Disiplin Absensi GPS' : 'Pegawai Aktif',
    primaryMetricValue:
      filteredAttendance.length > 0 ? fmtPct(disciplinePct) : `${activeEmployees.length} org`,
    secondaryMetricText: `${activeEmployees.length} pegawai · ${filteredAttendance.length} log kehadiran`,
    counts: { S: 0, W: 0, O: 0, T: 0 },
    keySummary: hasHr
      ? `${activeEmployees.length} pegawai aktif dan ${filteredAttendance.length} rekaman absensi geofence.`
      : 'Data master pegawai & absensi GPS belum diisi.',
  });

  // =========================================================================
  // 10. ASPEK PERSEDIAAN, ASET & STOCK OPNAME GUDANG
  // =========================================================================
  const filteredInv = finInventory.filter((i) => matchesYear(i.year, year));
  const filteredOpnames = finStockOpnames.filter(
    (o) => matchesYear(o.year, year) && matchesUnit(o, selectedUnitId, unitNameLower)
  );
  const filteredAssets = finAssets.filter((a) => matchesUnit(a, selectedUnitId, unitNameLower));

  const totalInvValue = filteredInv.reduce((s, i) => s + Number(i.endingValue || 0), 0);
  const latestOpname = filteredOpnames[0] || null;
  const opnameAccuracy = latestOpname ? Number(latestOpname.accuracyPct || 0) : null;
  const opnameVarianceVal = latestOpname ? Math.abs(Number(latestOpname.totalVarianceValue || 0)) : 0;

  const invRecords = filteredInv.length + filteredOpnames.length + filteredAssets.length;
  const hasInv = invRecords > 0;
  let invHealth = 0;

  if (hasInv) {
    invHealth =
      opnameAccuracy !== null
        ? clamp(Math.round(opnameAccuracy), 20, 99)
        : filteredInv.length > 0 || filteredAssets.length > 0
        ? 68
        : 0;

    if (opnameAccuracy !== null && opnameAccuracy >= 95) {
      addFactor({
        id: 'auto-inv-accurate',
        quadrant: 'S',
        aspectId: 'gudang_aset',
        title: 'Akurasi Stock Opname Persediaan Gudang Sangat Tinggi',
        description: `Hasil pemeriksaan fisik gudang mencapai akurasi ${fmtPct(opnameAccuracy)} dari ${filteredOpnames.length} sesi opname, menjaga keandalan stok kimia dan perpipaan.`,
        metricLabel: 'Akurasi Opname',
        metricValue: fmtPct(opnameAccuracy),
        sourceCollection: 'fin_stock_opnames',
        rawWeight: 6,
        rating: opnameAccuracy >= 98 ? 4 : 3,
        priority: 'Sedang',
      });
    } else if (opnameAccuracy !== null && opnameAccuracy < 95) {
      addFactor({
        id: 'auto-inv-variance-weak',
        quadrant: 'W',
        aspectId: 'gudang_aset',
        title: 'Ditemukan Selisih Fisik vs Buku pada Stock Opname Gudang',
        description: `Akurasi stock opname berada di angka ${fmtPct(opnameAccuracy)} dengan nilai selisih ${fmtRupiahCompact(opnameVarianceVal)}, memerlukan penertiban administrasi mutasi barang.`,
        metricLabel: 'Selisih Opname',
        metricValue: `${fmtPct(opnameAccuracy)} (${fmtRupiahCompact(opnameVarianceVal)})`,
        sourceCollection: 'fin_stock_opnames',
        rawWeight: 7,
        rating: 3,
        priority: 'Tinggi',
      });
    } else {
      addFactor({
        id: 'auto-inv-opname-opp',
        quadrant: 'O',
        aspectId: 'gudang_aset',
        title: 'Peluang Pelaksanaan Stock Opname Terjadwal atas Persediaan & Aset',
        description: `Tercatat ${filteredInv.length} item persediaan (${fmtRupiahCompact(totalInvValue)}) dan ${filteredAssets.length} aset tetap yang dapat diuji rutin lewat modul Stock Opname.`,
        metricLabel: 'Persediaan/Aset',
        metricValue: `${filteredInv.length} SKU / ${filteredAssets.length} aset`,
        sourceCollection: 'fin_inventory',
        rawWeight: 5,
        rating: 3,
        priority: 'Sedang',
      });
    }
  } else {
    addFactor({
      id: 'auto-inv-empty',
      quadrant: 'O',
      aspectId: 'gudang_aset',
      title: 'Peluang Digitalisasi Inventarisasi Persediaan Gudang & Aset Tetap',
      description: `Pencatatan persediaan bahan kimia, aksesoris pipa, dan stock opname fisik menutup celah kelemahan tata kelola gudang.`,
      metricLabel: 'Data Gudang',
      metricValue: '0 item',
      sourceCollection: 'fin_stock_opnames',
      rawWeight: 5,
      rating: 2,
      priority: 'Rendah',
    });
  }

  aspectSummaries.push({
    aspectId: 'gudang_aset',
    label: SWOT_ASPECT_META.gudang_aset.label,
    shortLabel: SWOT_ASPECT_META.gudang_aset.shortLabel,
    navigateTab: SWOT_ASPECT_META.gudang_aset.navigateTab,
    healthScore: invHealth,
    status: determineHealthStatus(invHealth, hasInv),
    hasData: hasInv,
    recordCount: invRecords,
    primaryMetricLabel: opnameAccuracy !== null ? 'Akurasi Stock Opname' : 'Persediaan & Aset',
    primaryMetricValue:
      opnameAccuracy !== null
        ? fmtPct(opnameAccuracy)
        : `${filteredInv.length} SKU · ${filteredAssets.length} aset`,
    secondaryMetricText: `Nilai persediaan ${fmtRupiahCompact(totalInvValue)} · ${filteredOpnames.length} sesi opname`,
    counts: { S: 0, W: 0, O: 0, T: 0 },
    keySummary: hasInv
      ? `${filteredInv.length} item persediaan, ${filteredAssets.length} aset tetap, dan ${filteredOpnames.length} sesi stock opname.`
      : 'Belum ada data persediaan atau sesi stock opname pada tahun ini.',
  });

  // =========================================================================
  // 11. ASPEK TATA KELOLA, SOP & PRODUK HUKUM
  // =========================================================================
  const activeSops = sopDocuments.filter(
    (s) => String(s.status || '') === 'Berlaku / Disahkan'
  ).length;
  const draftSops = sopDocuments.filter((s) => String(s.status || '') === 'Draft').length;
  const activeLegal = legalProducts.filter(
    (l) => String(l.status || '') === 'Berlaku / Disahkan'
  ).length;
  const reviewLegal = legalProducts.filter(
    (l) => String(l.status || '') === 'Draft' || String(l.status || '') === 'Review'
  ).length;
  const activeRegs = regulations.filter((r) => String(r.status || '') === 'Berlaku').length;
  const regTotal = sopDocuments.length + legalProducts.length + regulations.length;
  const hasReg = regTotal > 0;
  let regHealth = 0;

  if (hasReg) {
    const activeRatio = (activeSops + activeLegal + activeRegs) / Math.max(1, regTotal);
    regHealth = clamp(Math.round(45 + activeRatio * 45 + Math.min(10, regTotal)), 25, 98);

    if (activeSops + activeLegal + activeRegs >= 5) {
      addFactor({
        id: 'auto-reg-strong',
        quadrant: 'S',
        aspectId: 'regulasi_sop',
        title: 'Katalog Produk Hukum, Regulasi & SOP Internal Terdokumentasi',
        description: `Tersedia ${activeLegal} Produk Hukum berlaku, ${activeSops} SOP disahkan, dan ${activeRegs} referensi regulasi yang menjadi dasar kriteria audit 5C dan GCG.`,
        metricLabel: 'Dokumen Berlaku',
        metricValue: `${activeLegal + activeSops + activeRegs} dokumen`,
        sourceCollection: 'legal_products',
        rawWeight: 7,
        rating: activeLegal + activeSops >= 10 ? 4 : 3,
        priority: 'Sedang',
      });
    }

    if (draftSops + reviewLegal > 0) {
      addFactor({
        id: 'auto-reg-draft-weak',
        quadrant: 'W',
        aspectId: 'regulasi_sop',
        title: 'Masih Terdapat Draft SOP & Produk Hukum Menunggu Pengesahan',
        description: `Sebanyak ${draftSops} SOP dan ${reviewLegal} Produk Hukum masih berstatus Draft/Review sehingga belum dapat dijadikan pedoman operasional mengikat.`,
        metricLabel: 'Draft/Review',
        metricValue: `${draftSops + reviewLegal} dokumen`,
        sourceCollection: 'sop_documents',
        rawWeight: 6,
        rating: 3,
        priority: 'Sedang',
      });
    }

    addFactor({
      id: 'auto-reg-external-threat',
      quadrant: 'T',
      aspectId: 'regulasi_sop',
      title: 'Dinamika Regulasi BUMD Air Minum & Tuntutan Kepatuhan Perizinan SDA',
      description: `Perubahan ketentuan Permendagri 23/2024, PP 54/2017, Permenkes 2/2023, serta kewajiban perizinan SIPA/SIPSDA sumber air baku menuntut pemutakhiran kebijakan internal berkelanjutan.`,
      metricLabel: 'Basis Regulasi',
      metricValue: `${regTotal} referensi`,
      sourceCollection: 'regulations',
      rawWeight: 6,
      rating: 3,
      priority: 'Sedang',
    });
  } else {
    addFactor({
      id: 'auto-reg-empty',
      quadrant: 'W',
      aspectId: 'regulasi_sop',
      title: 'Belum Lengkapnya Dokumentasi SOP & Produk Hukum pada Repositori',
      description: `Belum ada dokumen SOP atau Produk Hukum yang tersimpan. Digitalisasi pedoman GCG, SOP, dan Perdir krusial sebagai kriteria kepatuhan perusahaan.`,
      metricLabel: 'SOP & Hukum',
      metricValue: '0 dokumen',
      sourceCollection: 'legal_products',
      rawWeight: 6,
      rating: 3,
      priority: 'Tinggi',
    });
  }

  aspectSummaries.push({
    aspectId: 'regulasi_sop',
    label: SWOT_ASPECT_META.regulasi_sop.label,
    shortLabel: SWOT_ASPECT_META.regulasi_sop.shortLabel,
    navigateTab: SWOT_ASPECT_META.regulasi_sop.navigateTab,
    healthScore: regHealth,
    status: determineHealthStatus(regHealth, hasReg),
    hasData: hasReg,
    recordCount: regTotal,
    primaryMetricLabel: 'Dokumen Berlaku',
    primaryMetricValue: `${activeLegal + activeSops + activeRegs} / ${regTotal}`,
    secondaryMetricText: `${sopDocuments.length} SOP · ${legalProducts.length} Produk Hukum · ${regulations.length} Regulasi`,
    counts: { S: 0, W: 0, O: 0, T: 0 },
    keySummary: hasReg
      ? `${activeSops} SOP berlaku, ${activeLegal} Produk Hukum disahkan, ${draftSops + reviewLegal} masih draft/review.`
      : 'Belum ada SOP maupun Produk Hukum yang diinput.',
  });

  // =========================================================================
  // GUARANTEE BALANCED 4-QUADRANT COVERAGE (External Opportunities & Threats)
  // =========================================================================
  if (!rawFactors.some((f) => f.quadrant === 'O')) {
    addFactor({
      id: 'auto-opp-pemda-support',
      quadrant: 'O',
      aspectId: 'evkin_spip',
      title: 'Dukungan Program Prioritas Nasional Air Minum & Sinergi Pemda',
      description:
        'Program RPJMN penyediaan akses air minum perpipaan, skema penyertaan modal Pemda Kab. Pasaman, serta kerja sama PAMSIMAS/BUMNAG membuka peluang pendanaan pengembangan SPAM.',
      metricLabel: 'Peluang Strategis',
      metricValue: 'RPJMN & Pemda',
      sourceCollection: 'evkin_reports',
      rawWeight: 7,
      rating: 3,
      priority: 'Tinggi',
    });
  }

  if (!rawFactors.some((f) => f.quadrant === 'T')) {
    addFactor({
      id: 'auto-threat-climate-infra',
      quadrant: 'T',
      aspectId: 'evkin_spip',
      title: 'Risiko Perubahan Iklim, Penurunan Debit Kemarau & Bencana pada Intake',
      description:
        'Ketergantungan pada sumber air permukaan dan kondisi infrastruktur pipa lama rentan terdampak banjir dan musim kemarau yang memengaruhi kontinuitas serta biaya pemeliharaan.',
      metricLabel: 'Risiko Eksternal',
      metricValue: 'Alam & Infrastruktur',
      sourceCollection: 'evkin_reports',
      rawWeight: 6,
      rating: 3,
      priority: 'Sedang',
    });
  }

  // =========================================================================
  // MERGE CUSTOM MANUAL FACTORS & OVERRIDES FROM FIRESTORE
  // =========================================================================
  const overrides = customOverlay?.overrides || {};
  const customManualList = customOverlay?.customFactors || [];

  const mergedDrafts: RawFactorDraft[] = [];

  rawFactors.forEach((rf) => {
    const ov = overrides[rf.id];
    if (ov?.hidden) return;
    mergedDrafts.push({
      ...rf,
      rawWeight: ov?.rawWeight !== undefined ? clamp(Number(ov.rawWeight), 1, 10) : rf.rawWeight,
      rating: ov?.rating !== undefined ? clamp(Number(ov.rating), 1, 4) : rf.rating,
    });
  });

  customManualList.forEach((cm) => {
    const ov = overrides[cm.id];
    if (ov?.hidden) return;
    mergedDrafts.push({
      id: cm.id,
      quadrant: cm.quadrant,
      aspectId: cm.aspectId,
      title: cm.title,
      description: cm.description,
      metricLabel: cm.metricLabel || 'Faktor Manual',
      metricValue: cm.metricValue || 'Input Manajemen',
      sourceCollection: 'swot_analyses',
      rawWeight: clamp(Number(ov?.rawWeight ?? cm.rawWeight ?? 6), 1, 10),
      rating: clamp(Number(ov?.rating ?? cm.rating ?? 3), 1, 4),
      priority: cm.priority || 'Sedang',
      isAuto: false,
    });
  });

  // =========================================================================
  // NORMALIZE IFAS (S + W = 1.00) & EFAS (O + T = 1.00) WEIGHTS
  // =========================================================================
  const internalDrafts = mergedDrafts.filter((f) => f.quadrant === 'S' || f.quadrant === 'W');
  const externalDrafts = mergedDrafts.filter((f) => f.quadrant === 'O' || f.quadrant === 'T');

  const internalRawSum = internalDrafts.reduce((s, f) => s + Math.max(0.5, f.rawWeight), 0) || 1;
  const externalRawSum = externalDrafts.reduce((s, f) => s + Math.max(0.5, f.rawWeight), 0) || 1;

  const finalFactors: SwotFactor[] = mergedDrafts.map((f) => {
    const isInternal = f.quadrant === 'S' || f.quadrant === 'W';
    const denom = isInternal ? internalRawSum : externalRawSum;
    const weight = round3(Math.max(0.5, f.rawWeight) / denom);
    const weightedScore = round3(weight * f.rating);
    const meta = SWOT_ASPECT_META[f.aspectId];
    return {
      id: f.id,
      quadrant: f.quadrant,
      aspectId: f.aspectId,
      aspectLabel: meta.shortLabel,
      title: f.title,
      description: f.description,
      metricLabel: f.metricLabel,
      metricValue: f.metricValue,
      sourceCollection: f.sourceCollection,
      navigateTab: meta.navigateTab,
      rawWeight: f.rawWeight,
      weight,
      rating: f.rating,
      weightedScore,
      isAuto: f.isAuto,
      priority: f.priority,
    };
  });

  // Update per-aspect S/W/O/T factor counts
  aspectSummaries.forEach((as) => {
    const aspectFactors = finalFactors.filter((f) => f.aspectId === as.aspectId);
    as.counts = {
      S: aspectFactors.filter((f) => f.quadrant === 'S').length,
      W: aspectFactors.filter((f) => f.quadrant === 'W').length,
      O: aspectFactors.filter((f) => f.quadrant === 'O').length,
      T: aspectFactors.filter((f) => f.quadrant === 'T').length,
    };
  });

  const strengthScore = round2(
    finalFactors.filter((f) => f.quadrant === 'S').reduce((s, f) => s + f.weightedScore, 0)
  );
  const weaknessScore = round2(
    finalFactors.filter((f) => f.quadrant === 'W').reduce((s, f) => s + f.weightedScore, 0)
  );
  const opportunityScore = round2(
    finalFactors.filter((f) => f.quadrant === 'O').reduce((s, f) => s + f.weightedScore, 0)
  );
  const threatScore = round2(
    finalFactors.filter((f) => f.quadrant === 'T').reduce((s, f) => s + f.weightedScore, 0)
  );

  const ifasTotalScore = round2(strengthScore + weaknessScore);
  const efasTotalScore = round2(opportunityScore + threatScore);
  const axisX = round2(strengthScore - weaknessScore);
  const axisY = round2(opportunityScore - threatScore);

  let quadrantPosition: SwotStrategicQuadrant = 'I';
  let quadrantCode = 'SO';
  let quadrantTitle = 'Kuadran I · Strategi Agresif (Growth Oriented)';
  let quadrantStrategyMode = 'Ekspansi & Pertumbuhan Terukur';
  let quadrantRecommendation =
    'Perusahaan memiliki kekuatan internal dominan sekaligus peluang eksternal yang besar. Fokuskan kebijakan pada perluasan cakupan pelayanan (SR), optimalisasi kapasitas produksi, dan akselerasi inovasi layanan.';

  if (axisX >= 0 && axisY < 0) {
    quadrantPosition = 'II';
    quadrantCode = 'ST';
    quadrantTitle = 'Kuadran II · Strategi Diversifikasi & Penguatan Risiko';
    quadrantStrategyMode = 'Optimalkan Kekuatan untuk Meredam Ancaman';
    quadrantRecommendation =
      'Fondasi internal perusahaan relatif kuat namun menghadapi tekanan eksternal (risiko kepatuhan, kualitas air, atau tekanan going concern). Kerahkan kekuatan tata kelola, likuiditas, dan pengawasan SPI untuk memitigasi ancaman strategis.';
  } else if (axisX < 0 && axisY >= 0) {
    quadrantPosition = 'III';
    quadrantCode = 'WO';
    quadrantTitle = 'Kuadran III · Strategi Pembenahan Internal (Turnaround)';
    quadrantStrategyMode = 'Benahi Kelemahan untuk Menangkap Peluang';
    quadrantRecommendation =
      'Peluang pengembangan layanan dan dukungan regulasi cukup besar, namun masih terhambat kelemahan internal (NRW, realisasi pendapatan, tindak lanjut audit, atau kelengkapan SOP). Prioritaskan pembenahan proses bisnis dan efisiensi biaya.';
  } else if (axisX < 0 && axisY < 0) {
    quadrantPosition = 'IV';
    quadrantCode = 'WT';
    quadrantTitle = 'Kuadran IV · Strategi Defensif & Konsolidasi Ketat';
    quadrantStrategyMode = 'Minimalkan Kelemahan & Kendalikan Ancaman';
    quadrantRecommendation =
      'Perusahaan menghadapi tekanan kelemahan internal sekaligus ancaman eksternal secara bersamaan. Fokuskan langkah penyelamatan pada pengendalian kas ketat, penurunan kebocoran air prioritas, penuntasan temuan kritis, dan mitigasi risiko ekstrem.';
  }

  const activeAspects = aspectSummaries.filter((a) => a.hasData);
  const overallReadinessScore =
    activeAspects.length > 0
      ? Math.round(
          activeAspects.reduce((s, a) => s + a.healthScore, 0) / activeAspects.length
        )
      : 0;
  const totalRecordsAnalyzed = aspectSummaries.reduce((s, a) => s + a.recordCount, 0);

  const towsStrategies = buildDynamicTowsStrategies(finalFactors, aspectSummaries);

  return {
    year,
    unitScopeLabel,
    analyzedAt: new Date().toISOString(),
    totalRecordsAnalyzed,
    activeAspectsCount: activeAspects.length,
    totalAspectsCount: aspectSummaries.length,
    strengthScore,
    weaknessScore,
    opportunityScore,
    threatScore,
    ifasTotalScore,
    efasTotalScore,
    axisX,
    axisY,
    quadrantPosition,
    quadrantCode,
    quadrantTitle,
    quadrantStrategyMode,
    quadrantRecommendation,
    overallReadinessScore,
    aspects: aspectSummaries,
    factors: finalFactors,
    towsStrategies,
    executiveNotes: customOverlay?.executiveNotes || '',
  };
}
