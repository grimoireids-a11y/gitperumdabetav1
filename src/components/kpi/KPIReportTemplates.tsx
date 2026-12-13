import React from 'react';
import {
  KPIItem,
  KPIMeasurement,
  KPISettings,
} from '../../types/audit';
import {
  calculateKPIAchievement,
  EmployeeScorecardSummary,
  getPeriodLabel,
  getPolarityLabel,
  KPIPredicateInfo,
  MONTH_SHORT_LABELS,
  ResolvedKPIPeriodResult,
  resolveKpiPeriodTargets,
  roundNumber,
} from '../../lib/kpiAnalytics';
import { KPIPerspectiveMeta } from '../../data/kpiStandards';

interface CorporateScoreSummaryData {
  totalConfiguredWeight: number;
  rawTotalWeightedScore: number;
  effectiveScore: number;
  predicate: KPIPredicateInfo;
  measuredCount: number;
  verifiedCount: number;
  greenCount: number;
  yellowCount: number;
  redCount: number;
  perspectiveSummaries: Array<{
    perspective: string;
    targetWeight: number;
    configuredWeight: number;
    kpiCount: number;
    measuredCount: number;
    avgAchievementPct: number;
    weightedScore: number;
    meta: KPIPerspectiveMeta;
  }>;
}

interface CorporateKPIReportProps {
  selectedYear: number;
  periodType: 'Bulanan' | 'Triwulanan' | 'Tahunan';
  periodIndex: number;
  currentSettings: KPISettings;
  corporateScoreSummary: CorporateScoreSummaryData;
  level1Kpis: KPIItem[];
  unitCascadeKpis: KPIItem[];
  resolvedPeriodMap: Map<string, ResolvedKPIPeriodResult>;
  employeeScorecards: EmployeeScorecardSummary[];
  gapEvaluationRows: Array<{
    kpi: KPIItem;
    measurement?: KPIMeasurement;
    ytdValue?: number;
    calc?: { cappedAchievementPct: number; trafficLight: string };
  }>;
}

export const CorporateKPIReportDocument: React.FC<CorporateKPIReportProps> = ({
  selectedYear,
  periodType,
  periodIndex,
  currentSettings,
  corporateScoreSummary,
  level1Kpis,
  unitCascadeKpis,
  resolvedPeriodMap,
  employeeScorecards,
  gapEvaluationRows,
}) => {
  const minimizeLabel =
    currentSettings.minimizeFormulaMode === 'INVERSE_RATIO'
      ? 'Rasio Terbalik (Target / Realisasi × 100%)'
      : 'Standar Linear BUMN/BUMD ((2 - Realisasi / Target) × 100%)';

  const activeEmployeeCards = employeeScorecards.filter((e) => e.kpiCount > 0);
  const measuredEmpCards = activeEmployeeCards.filter((e) => e.measuredCount > 0 || e.review);
  const avgEmpScore =
    measuredEmpCards.length > 0
      ? roundNumber(
          measuredEmpCards.reduce((s, e) => s + e.finalScore, 0) / measuredEmpCards.length,
          2
        )
      : 0;

  return (
    <div className="space-y-6 text-xs font-sans text-slate-900 leading-relaxed">
      {/* 1. Ringkasan Eksekutif & Standar Pola Hitung */}
      <div className="bg-slate-50 p-4 rounded-lg border border-slate-300 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
              Skor Akhir Korporat
            </p>
            <p className="text-lg font-extrabold font-mono tabular-nums text-slate-900">
              {corporateScoreSummary.effectiveScore.toFixed(2)}
            </p>
            <p className="text-[11px] font-bold text-emerald-800">
              Predikat {corporateScoreSummary.predicate.code} ({corporateScoreSummary.predicate.label})
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
              Validasi Bobot & Indikator
            </p>
            <p className="text-lg font-extrabold font-mono tabular-nums text-emerald-800">
              {corporateScoreSummary.totalConfiguredWeight}%
            </p>
            <p className="text-[11px] text-slate-600">
              {corporateScoreSummary.measuredCount}/{level1Kpis.length} KPI L1 Terukur
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
              Traffic Light & Verifikasi SPI
            </p>
            <p className="text-sm font-bold font-mono tabular-nums mt-0.5">
              {corporateScoreSummary.greenCount}H / {corporateScoreSummary.yellowCount}K /{' '}
              {corporateScoreSummary.redCount}M
            </p>
            <p className="text-[11px] text-slate-600">
              {corporateScoreSummary.verifiedCount}/{corporateScoreSummary.measuredCount} Terverifikasi SPI
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
              Kinerja Individu Karyawan
            </p>
            <p className="text-lg font-extrabold font-mono tabular-nums text-slate-900">
              {avgEmpScore.toFixed(2)}
            </p>
            <p className="text-[11px] text-slate-600">
              {activeEmployeeCards.length}/{employeeScorecards.length} Karyawan Berkontrak KPI
            </p>
          </div>
        </div>

        <div className="pt-2.5 border-t border-slate-200 text-[10px] text-slate-600 space-y-0.5">
          <p>
            <strong>Standar Pola Hitung Aktif:</strong> Polaritas Minimize menggunakan{' '}
            <em>{minimizeLabel}</em> · Batas Capaian (Floor–Ceiling):{' '}
            <strong className="font-mono">
              {currentSettings.defaultFloorMinPct}% – {currentSettings.defaultCapMaxPct}%
            </strong>{' '}
            · Pro-Rata Target YTD Kumulatif:{' '}
            <strong>{currentSettings.useProRataCumulativeTarget !== false ? 'Aktif' : 'Nonaktif'}</strong> ·
            Gating Baku Mutu:{' '}
            <strong>
              {currentSettings.enforceGatingCap
                ? `Aktif (Maks. ${currentSettings.gatingMaxTotalScore})`
                : 'Nonaktif'}
            </strong>
          </p>
          <p>
            <strong>Skala Predikat Baku:</strong> A+ Istimewa (≥105) · A Sangat Baik (95–104,99) · B Baik
            (85–94,99) · C Cukup (75–84,99) · D Kurang (&lt;75)
          </p>
        </div>

        {corporateScoreSummary.predicate.wasCappedByGating && (
          <div className="p-2.5 bg-rose-50 border border-rose-300 rounded text-[11px] text-rose-900">
            <strong>Catatan Gating:</strong> Skor mentah{' '}
            {corporateScoreSummary.rawTotalWeightedScore.toFixed(2)} ditahan menjadi{' '}
            {corporateScoreSummary.effectiveScore.toFixed(2)} karena indikator mandatori belum mencapai ambang:{' '}
            {corporateScoreSummary.predicate.failedGatingKpis.join('; ')}.
          </div>
        )}
      </div>

      {/* 2. Ringkasan 5 Perspektif Balanced Scorecard */}
      <div className="space-y-2">
        <h4 className="font-bold text-xs uppercase tracking-wide text-slate-900 border-b border-slate-300 pb-1">
          A. Rekapitulasi Capaian 5 Perspektif Balanced Scorecard (Tingkat 1 Perusahaan)
        </h4>
        <table className="w-full text-left text-[10.5px] border-collapse border border-slate-300">
          <thead>
            <tr className="bg-slate-100 font-bold text-slate-800">
              <th className="p-1.5 border border-slate-300">Perspektif KPI</th>
              <th className="p-1.5 border border-slate-300 text-right">Target Bobot</th>
              <th className="p-1.5 border border-slate-300 text-right">Bobot Aktual</th>
              <th className="p-1.5 border border-slate-300 text-right">KPI Terukur</th>
              <th className="p-1.5 border border-slate-300 text-right">Rata-Rata Capaian</th>
              <th className="p-1.5 border border-slate-300 text-right">Kontribusi Skor</th>
            </tr>
          </thead>
          <tbody>
            {corporateScoreSummary.perspectiveSummaries.map((p) => (
              <tr key={p.perspective}>
                <td className="p-1.5 border border-slate-300 font-semibold">{p.perspective}</td>
                <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums">
                  {p.targetWeight}%
                </td>
                <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums font-bold">
                  {p.configuredWeight}%
                </td>
                <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums">
                  {p.measuredCount}/{p.kpiCount}
                </td>
                <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums">
                  {p.measuredCount > 0 ? `${p.avgAchievementPct}%` : '-'}
                </td>
                <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums font-bold">
                  {p.measuredCount > 0 ? p.weightedScore.toFixed(2) : '-'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* 3. Rincian KPI Perusahaan Tingkat 1 */}
      <div className="space-y-2">
        <h4 className="font-bold text-xs uppercase tracking-wide text-slate-900 border-b border-slate-300 pb-1">
          B. Rincian Pencapaian KPI Perusahaan (Tingkat 1) — {getPeriodLabel(periodType, periodIndex, selectedYear)}
        </h4>
        <table className="w-full text-left text-[10px] border-collapse border border-slate-300">
          <thead>
            <tr className="bg-slate-100 font-bold text-slate-800">
              <th className="p-1.5 border border-slate-300">Kode & Indikator KPI</th>
              <th className="p-1.5 border border-slate-300">Polaritas / Akum.</th>
              <th className="p-1.5 border border-slate-300 text-right">Target Thn / YTD</th>
              <th className="p-1.5 border border-slate-300 text-right">Realisasi YTD</th>
              <th className="p-1.5 border border-slate-300 text-right">Capaian Cap</th>
              <th className="p-1.5 border border-slate-300 text-right">Bobot</th>
              <th className="p-1.5 border border-slate-300 text-right">Skor</th>
              <th className="p-1.5 border border-slate-300 text-center">Status / SPI</th>
            </tr>
          </thead>
          <tbody>
            {level1Kpis.map((k) => {
              const res = resolvedPeriodMap.get(k.id);
              const calc = res?.ytdCalc;
              return (
                <tr key={k.id} className="align-top">
                  <td className="p-1.5 border border-slate-300">
                    <div className="font-mono font-bold text-[9.5px]">
                      {k.code} · {k.perspective}
                      {k.isGating ? ' [GATING]' : ''}
                    </div>
                    <div className="font-semibold">{k.name}</div>
                  </td>
                  <td className="p-1.5 border border-slate-300">
                    <div>{k.polarity}</div>
                    <div className="text-[9px] text-slate-600">{k.accumulationType}</div>
                  </td>
                  <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums">
                    <div>
                      {k.targetValue} {k.unitMeasurement}
                    </div>
                    <div className="text-[9px] text-slate-500">YTD: {res?.ytdTargetValue ?? k.targetValue}</div>
                  </td>
                  <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums font-semibold">
                    {res?.ytdRealizationValue !== undefined
                      ? `${res.ytdRealizationValue} ${k.unitMeasurement}`
                      : '-'}
                  </td>
                  <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums font-bold">
                    {calc ? `${calc.cappedAchievementPct}%` : '-'}
                  </td>
                  <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums">
                    {k.weight}%
                  </td>
                  <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums font-bold">
                    {calc ? calc.weightedScore.toFixed(2) : '-'}
                  </td>
                  <td className="p-1.5 border border-slate-300 text-center">
                    <div className="font-bold">{calc ? calc.trafficLight : '-'}</div>
                    <div className="text-[9px] text-slate-600">
                      {res?.exactMeasurement?.spiVerificationStatus || 'Belum Verif.'}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 4. Rekapitulasi Cascading Direksi, Bidang & Unit Kerja (L2 - L4) */}
      {unitCascadeKpis.length > 0 && (
        <div className="space-y-2">
          <h4 className="font-bold text-xs uppercase tracking-wide text-slate-900 border-b border-slate-300 pb-1">
            C. Ringkasan Cascading KPI Direksi, Bidang & SubBidang/Unit (Tingkat 2–4)
          </h4>
          <table className="w-full text-left text-[10px] border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100 font-bold text-slate-800">
                <th className="p-1.5 border border-slate-300">Tingkat & Unit</th>
                <th className="p-1.5 border border-slate-300">Kode & Indikator</th>
                <th className="p-1.5 border border-slate-300 text-right">Target YTD</th>
                <th className="p-1.5 border border-slate-300 text-right">Realisasi YTD</th>
                <th className="p-1.5 border border-slate-300 text-right">Capaian</th>
                <th className="p-1.5 border border-slate-300 text-right">Bobot / Skor</th>
              </tr>
            </thead>
            <tbody>
              {unitCascadeKpis.map((k) => {
                const res = resolvedPeriodMap.get(k.id);
                const calc = res?.ytdCalc;
                return (
                  <tr key={k.id} className="align-top">
                    <td className="p-1.5 border border-slate-300">
                      <div className="font-bold">L{k.level} · {k.unitName}</div>
                      <div className="text-[9px] text-slate-600">{k.ownerRole}</div>
                    </td>
                    <td className="p-1.5 border border-slate-300">
                      <span className="font-mono font-bold">{k.code}</span> · {k.name}
                    </td>
                    <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums">
                      {res?.ytdTargetValue ?? k.targetValue} {k.unitMeasurement}
                    </td>
                    <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums">
                      {res?.ytdRealizationValue !== undefined
                        ? `${res.ytdRealizationValue} ${k.unitMeasurement}`
                        : '-'}
                    </td>
                    <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums font-bold">
                      {calc ? `${calc.cappedAchievementPct}%` : '-'}
                    </td>
                    <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums">
                      {k.weight}% / <strong>{calc ? calc.weightedScore.toFixed(2) : '-'}</strong>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* 5. Rekapitulasi Kinerja Individu Karyawan (Tingkat 5) */}
      {employeeScorecards.length > 0 && (
        <div className="space-y-2">
          <h4 className="font-bold text-xs uppercase tracking-wide text-slate-900 border-b border-slate-300 pb-1">
            D. Rekapitulasi Capaian KPI Individu Karyawan (Tingkat 5)
          </h4>
          <table className="w-full text-left text-[10px] border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100 font-bold text-slate-800">
                <th className="p-1.5 border border-slate-300 w-7 text-center">No</th>
                <th className="p-1.5 border border-slate-300">Nama Pegawai / NIP / Jabatan</th>
                <th className="p-1.5 border border-slate-300">Unit Kerja</th>
                <th className="p-1.5 border border-slate-300 text-right">KPI / Bobot</th>
                <th className="p-1.5 border border-slate-300 text-right">IKU</th>
                <th className="p-1.5 border border-slate-300 text-right">Align.</th>
                <th className="p-1.5 border border-slate-300 text-right">Perilaku</th>
                <th className="p-1.5 border border-slate-300 text-right">Skor Akhir</th>
                <th className="p-1.5 border border-slate-300 text-center">Predikat</th>
              </tr>
            </thead>
            <tbody>
              {employeeScorecards.map((sc, idx) => (
                <tr key={sc.employee.id}>
                  <td className="p-1.5 border border-slate-300 text-center font-mono">{idx + 1}</td>
                  <td className="p-1.5 border border-slate-300">
                    <div className="font-bold">{sc.employee.fullName}</div>
                    <div className="text-[9px] text-slate-600">
                      {sc.employee.nip || '-'} · {sc.employee.position}
                    </div>
                  </td>
                  <td className="p-1.5 border border-slate-300">{sc.employee.unitName}</td>
                  <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums">
                    {sc.kpiCount} ({sc.totalConfiguredWeight}%)
                  </td>
                  <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums">
                    {sc.measuredCount > 0 ? sc.individualEffectiveScore.toFixed(2) : '-'}
                  </td>
                  <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums">
                    {sc.alignmentScore.toFixed(2)}
                  </td>
                  <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums">
                    {sc.behaviorScore > 0 ? sc.behaviorScore.toFixed(2) : '-'}
                  </td>
                  <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums font-bold">
                    {sc.measuredCount > 0 || sc.review ? sc.finalScore.toFixed(2) : '-'}
                  </td>
                  <td className="p-1.5 border border-slate-300 text-center font-bold">
                    {sc.measuredCount > 0 || sc.review
                      ? `${sc.predicate.code} (${sc.predicate.label})`
                      : 'Belum Dinilai'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* 6. Evaluasi Kesenjangan & Rencana Aksi Perbaikan */}
      {gapEvaluationRows.length > 0 && (
        <div className="space-y-2">
          <h4 className="font-bold text-xs uppercase tracking-wide text-slate-900 border-b border-slate-300 pb-1">
            E. Evaluasi Kesenjangan (Gap Analysis) & Rencana Aksi Perbaikan
          </h4>
          <table className="w-full text-left text-[10px] border-collapse border border-slate-300">
            <thead>
              <tr className="bg-slate-100 font-bold text-slate-800">
                <th className="p-1.5 border border-slate-300">KPI & Pemilik</th>
                <th className="p-1.5 border border-slate-300 text-right">Capaian</th>
                <th className="p-1.5 border border-slate-300">Akar Masalah</th>
                <th className="p-1.5 border border-slate-300">Rencana Aksi & Tenggat</th>
              </tr>
            </thead>
            <tbody>
              {gapEvaluationRows.map(({ kpi, measurement, calc }) => (
                <tr key={kpi.id} className="align-top">
                  <td className="p-1.5 border border-slate-300">
                    <div className="font-mono font-bold">{kpi.code}</div>
                    <div className="font-semibold">{kpi.name}</div>
                    <div className="text-[9px] text-slate-600">{kpi.picName} ({kpi.unitName})</div>
                  </td>
                  <td className="p-1.5 border border-slate-300 text-right font-mono font-bold text-rose-800">
                    {calc ? `${calc.cappedAchievementPct}%` : '-'}
                  </td>
                  <td className="p-1.5 border border-slate-300">
                    {measurement?.rootCauseAnalysis || 'Belum diisi'}
                  </td>
                  <td className="p-1.5 border border-slate-300">
                    <div>{measurement?.actionPlan || 'Wajib menyusun rencana aksi'}</div>
                    {measurement?.actionDeadline && (
                      <div className="text-[9px] text-slate-600 mt-0.5">
                        PIC: {measurement.actionPic} · Tenggat: {measurement.actionDeadline} · Status:{' '}
                        {measurement.actionStatus}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

interface EmployeeKPIReportProps {
  scorecard: EmployeeScorecardSummary;
  selectedYear: number;
  periodType: 'Bulanan' | 'Triwulanan' | 'Tahunan';
  periodIndex: number;
  measurements: KPIMeasurement[];
  currentSettings: KPISettings;
}

export const EmployeeKPIReportDocument: React.FC<EmployeeKPIReportProps> = ({
  scorecard,
  selectedYear,
  periodType,
  periodIndex,
  measurements,
  currentSettings,
}) => {
  const emp = scorecard.employee;
  const rev = scorecard.review;
  const monthlyMap = new Map<string, KPIMeasurement>();
  measurements
    .filter((m) => m.year === selectedYear && m.periodType === 'Bulanan')
    .forEach((m) => monthlyMap.set(`${m.kpiId}_${m.periodIndex}`, m));

  return (
    <div className="space-y-5 text-xs font-sans text-slate-900 leading-relaxed">
      {/* Identitas Pegawai */}
      <div className="grid grid-cols-2 gap-4 bg-slate-50 border border-slate-300 rounded-lg p-3.5 text-[11px]">
        <div className="space-y-1">
          <div className="flex gap-2">
            <span className="w-28 text-slate-500">Nama Pegawai</span>
            <span className="font-bold text-slate-900">: {emp.fullName}</span>
          </div>
          <div className="flex gap-2">
            <span className="w-28 text-slate-500">NIP / ID Pegawai</span>
            <span className="font-mono font-semibold">: {emp.nip || '-'}</span>
          </div>
          <div className="flex gap-2">
            <span className="w-28 text-slate-500">Jabatan</span>
            <span>: {emp.position}</span>
          </div>
        </div>
        <div className="space-y-1">
          <div className="flex gap-2">
            <span className="w-28 text-slate-500">Unit Kerja</span>
            <span className="font-semibold">: {emp.unitName}</span>
          </div>
          <div className="flex gap-2">
            <span className="w-28 text-slate-500">Status Pegawai</span>
            <span>: {emp.employmentStatus}</span>
          </div>
          <div className="flex gap-2">
            <span className="w-28 text-slate-500">Pejabat Penilai</span>
            <span>: {rev?.evaluatorName || scorecard.kpis[0]?.kpi.evaluatorName || 'Atasan Langsung'}</span>
          </div>
        </div>
      </div>

      {/* Ringkasan Skor Komposit */}
      <div className="border border-slate-300 rounded-lg p-3.5 space-y-2.5">
        <div className="grid grid-cols-4 gap-3 text-center">
          <div className="p-2 bg-slate-50 border border-slate-200 rounded">
            <div className="text-[10px] text-slate-500">
              IKU Individu ({scorecard.weightsUsed.individualPct}%)
            </div>
            <div className="text-base font-extrabold font-mono tabular-nums">
              {scorecard.individualEffectiveScore.toFixed(2)}
            </div>
          </div>
          <div className="p-2 bg-slate-50 border border-slate-200 rounded">
            <div className="text-[10px] text-slate-500">
              Alignment Unit ({scorecard.weightsUsed.alignmentPct}%)
            </div>
            <div className="text-base font-extrabold font-mono tabular-nums">
              {scorecard.alignmentScore.toFixed(2)}
            </div>
          </div>
          <div className="p-2 bg-slate-50 border border-slate-200 rounded">
            <div className="text-[10px] text-slate-500">
              Perilaku & Disiplin ({scorecard.weightsUsed.behaviorPct}%)
            </div>
            <div className="text-base font-extrabold font-mono tabular-nums">
              {scorecard.behaviorScore.toFixed(2)}
            </div>
          </div>
          <div className="p-2 bg-emerald-50 border border-emerald-300 rounded">
            <div className="text-[10px] font-bold text-emerald-900">SKOR AKHIR & PREDIKAT</div>
            <div className="text-base font-extrabold font-mono tabular-nums text-emerald-900">
              {scorecard.finalScore.toFixed(2)} ({scorecard.predicate.code})
            </div>
            <div className="text-[10px] font-semibold text-emerald-800">
              {scorecard.predicate.label} · IK {scorecard.predicate.performanceIndex.toFixed(2)}
            </div>
          </div>
        </div>

        <p className="text-[10.5px] text-slate-700">
          <strong>Rekomendasi Tindak Lanjut SDM:</strong> {scorecard.predicate.hrRecommendation}
        </p>

        {scorecard.predicate.wasCappedByGating && (
          <p className="text-[10.5px] text-rose-800 bg-rose-50 border border-rose-200 p-2 rounded">
            <strong>Penalti Gating Aktif:</strong> Skor awal {scorecard.compositeRawScore.toFixed(2)} ditahan menjadi{' '}
            {scorecard.finalScore.toFixed(2)} akibat indikator wajib tidak tercapai:{' '}
            {scorecard.predicate.failedGatingKpis.join('; ')}.
          </p>
        )}
      </div>

      {/* Rincian Indikator KPI Individu */}
      <div className="space-y-1.5">
        <h4 className="font-bold text-xs uppercase tracking-wide border-b border-slate-300 pb-1">
          A. Rincian Pencapaian Indikator KPI Individu — {getPeriodLabel(periodType, periodIndex, selectedYear)}
        </h4>
        <table className="w-full text-left text-[10px] border-collapse border border-slate-300">
          <thead>
            <tr className="bg-slate-100 font-bold text-slate-800">
              <th className="p-1.5 border border-slate-300 w-7 text-center">No</th>
              <th className="p-1.5 border border-slate-300">Kode, Indikator & Rumus</th>
              <th className="p-1.5 border border-slate-300 text-right">Target Thn / YTD</th>
              <th className="p-1.5 border border-slate-300 text-right">Realisasi YTD</th>
              <th className="p-1.5 border border-slate-300 text-right">Capaian Cap</th>
              <th className="p-1.5 border border-slate-300 text-right">Bobot</th>
              <th className="p-1.5 border border-slate-300 text-right">Skor</th>
              <th className="p-1.5 border border-slate-300 text-center">Status</th>
            </tr>
          </thead>
          <tbody>
            {scorecard.kpis.map(({ kpi, resolved }, idx) => (
              <tr key={kpi.id} className="align-top">
                <td className="p-1.5 border border-slate-300 text-center font-mono">{idx + 1}</td>
                <td className="p-1.5 border border-slate-300">
                  <div className="font-mono font-bold text-[9.5px]">
                    {kpi.code} · {kpi.perspective}
                    {kpi.parentKpiCode ? ` · Induk: ${kpi.parentKpiCode}` : ''}
                    {kpi.isGating ? ' [GATING]' : ''}
                  </div>
                  <div className="font-semibold">{kpi.name}</div>
                  <div className="text-[9px] text-slate-600 mt-0.5">
                    {getPolarityLabel(kpi.polarity)} ({kpi.accumulationType}) ·{' '}
                    {resolved.ytdCalc?.formulaNote || kpi.formula}
                  </div>
                </td>
                <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums">
                  <div>
                    {kpi.polarity === 'STABILIZE' ? `${kpi.rangeMin}–${kpi.rangeMax}` : kpi.targetValue}{' '}
                    {kpi.unitMeasurement}
                  </div>
                  <div className="text-[9px] text-slate-500">YTD: {resolved.ytdTargetValue}</div>
                </td>
                <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums font-semibold">
                  {resolved.ytdRealizationValue !== undefined
                    ? `${resolved.ytdRealizationValue} ${kpi.unitMeasurement}`
                    : '-'}
                </td>
                <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums font-bold">
                  {resolved.ytdCalc ? `${resolved.ytdCalc.cappedAchievementPct}%` : '-'}
                </td>
                <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums">
                  {kpi.weight}%
                </td>
                <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums font-bold">
                  {resolved.ytdCalc ? resolved.ytdCalc.weightedScore.toFixed(2) : '-'}
                </td>
                <td className="p-1.5 border border-slate-300 text-center font-bold">
                  {resolved.ytdCalc ? resolved.ytdCalc.trafficLight : '-'}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-50 font-bold">
              <td colSpan={5} className="p-1.5 border border-slate-300 text-right">
                TOTAL SKOR TERTIMBANG KPI INDIVIDU
              </td>
              <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums">
                {scorecard.totalConfiguredWeight}%
              </td>
              <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums">
                {scorecard.rawIndividualWeightedScore.toFixed(2)}
              </td>
              <td className="p-1.5 border border-slate-300 text-center font-mono">
                {scorecard.measuredCount}/{scorecard.kpiCount}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Matriks Realisasi Bulanan Jan - Des */}
      {scorecard.kpis.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="font-bold text-xs uppercase tracking-wide border-b border-slate-300 pb-1">
            B. Matriks Tren Realisasi Bulanan Tahun {selectedYear} (Jan – Des)
          </h4>
          <table className="w-full text-left text-[9px] border-collapse border border-slate-300 font-mono tabular-nums">
            <thead>
              <tr className="bg-slate-100 font-bold text-slate-800">
                <th className="p-1 border border-slate-300 font-sans">Kode KPI</th>
                {MONTH_SHORT_LABELS.map((m) => (
                  <th key={m} className="p-1 border border-slate-300 text-center">
                    {m}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {scorecard.kpis.map(({ kpi }) => (
                <tr key={kpi.id}>
                  <td className="p-1 border border-slate-300 font-bold">{kpi.code}</td>
                  {Array.from({ length: 12 }, (_, idx) => {
                    const mNum = idx + 1;
                    const mm = monthlyMap.get(`${kpi.id}_${mNum}`);
                    if (!mm) {
                      return (
                        <td key={mNum} className="p-1 border border-slate-300 text-center text-slate-400">
                          -
                        </td>
                      );
                    }
                    const { periodTarget } = resolveKpiPeriodTargets(kpi, 'Bulanan', mNum, currentSettings);
                    const c = calculateKPIAchievement(kpi, mm.realizationValue, currentSettings, periodTarget);
                    return (
                      <td key={mNum} className="p-1 border border-slate-300 text-center">
                        <div className="font-bold">{mm.realizationValue}</div>
                        <div className="text-[8px] text-slate-600">{c.cappedAchievementPct}%</div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Perilaku Kerja & Catatan Coaching */}
      <div className="space-y-1.5">
        <h4 className="font-bold text-xs uppercase tracking-wide border-b border-slate-300 pb-1">
          C. Evaluasi Perilaku Kerja (BerAKHLAK), Disiplin & Catatan Coaching Atasan
        </h4>
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center font-mono tabular-nums text-[10px]">
          {[
            ['Integritas', rev?.behavioralScores.integritas ?? '-'],
            ['Pelayanan', rev?.behavioralScores.pelayanan ?? '-'],
            ['Akuntabilitas', rev?.behavioralScores.akuntabilitas ?? '-'],
            ['Kolaborasi', rev?.behavioralScores.kolaborasi ?? '-'],
            ['Inovasi', rev?.behavioralScores.inovasi ?? '-'],
            ['Disiplin', rev?.behavioralScores.disiplinKehadiran ?? scorecard.attendanceDisciplinePct ?? '-'],
          ].map(([label, val]) => (
            <div key={String(label)} className="p-1.5 border border-slate-300 rounded bg-slate-50">
              <div className="font-sans text-[9px] text-slate-500">{label}</div>
              <div className="font-bold text-slate-900">{val}</div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-[10.5px]">
          <div className="p-2.5 border border-slate-300 rounded">
            <div className="font-bold text-slate-700 mb-0.5">Catatan Coaching & Evaluasi Atasan:</div>
            <p className="text-slate-800">{rev?.supervisorCoachingNote || 'Belum ada catatan evaluasi.'}</p>
          </div>
          <div className="p-2.5 border border-slate-300 rounded">
            <div className="font-bold text-slate-700 mb-0.5">Rencana Pengembangan Individu (IDP):</div>
            <p className="text-slate-800">{rev?.employeeDevelopmentPlan || 'Belum ada rencana pengembangan.'}</p>
          </div>
        </div>
      </div>
    </div>
  );
};

interface EmployeeKPIContractProps {
  scorecard: EmployeeScorecardSummary;
  selectedYear: number;
  currentSettings: KPISettings;
}

export const EmployeeKPIContractDocument: React.FC<EmployeeKPIContractProps> = ({
  scorecard,
  selectedYear,
  currentSettings,
}) => {
  const emp = scorecard.employee;
  return (
    <div className="space-y-5 text-xs font-sans text-slate-900 leading-relaxed">
      <p className="text-[11px] text-slate-700">
        Pada tahun anggaran <strong>{selectedYear}</strong>, pegawai di bawah ini menyepakati dan berkomitmen penuh untuk melaksanakan serta mencapai seluruh target Indikator Kinerja Individu (KPI) yang diturunkan dari sasaran strategis Perusahaan dan Unit Kerja sebagai berikut:
      </p>

      <div className="grid grid-cols-2 gap-4 bg-slate-50 border border-slate-300 rounded-lg p-3.5 text-[11px]">
        <div className="space-y-1">
          <div className="flex gap-2">
            <span className="w-28 text-slate-500">Nama Pegawai</span>
            <span className="font-bold">: {emp.fullName}</span>
          </div>
          <div className="flex gap-2">
            <span className="w-28 text-slate-500">NIP</span>
            <span className="font-mono">: {emp.nip || '-'}</span>
          </div>
          <div className="flex gap-2">
            <span className="w-28 text-slate-500">Jabatan</span>
            <span>: {emp.position}</span>
          </div>
        </div>
        <div className="space-y-1">
          <div className="flex gap-2">
            <span className="w-28 text-slate-500">Unit Kerja</span>
            <span className="font-semibold">: {emp.unitName}</span>
          </div>
          <div className="flex gap-2">
            <span className="w-28 text-slate-500">Total Bobot KPI</span>
            <span className="font-mono font-bold">: {scorecard.totalConfiguredWeight}%</span>
          </div>
          <div className="flex gap-2">
            <span className="w-28 text-slate-500">Komposisi Nilai</span>
            <span>
              :{' '}
              {scorecard.scoringMode === 'PURE_INDIVIDUAL_KPI'
                ? '100% KPI Individu'
                : `${scorecard.weightsUsed.individualPct}% IKU · ${scorecard.weightsUsed.alignmentPct}% Alignment · ${scorecard.weightsUsed.behaviorPct}% Perilaku`}
            </span>
          </div>
        </div>
      </div>

      {/* Matriks Target Kontrak */}
      <div className="space-y-1.5">
        <h4 className="font-bold text-xs uppercase tracking-wide border-b border-slate-300 pb-1">
          I. Matriks Sasaran & Indikator Kinerja Individu Wajib Dipenuhi
        </h4>
        <table className="w-full text-left text-[10px] border-collapse border border-slate-300">
          <thead>
            <tr className="bg-slate-100 font-bold text-slate-800">
              <th className="p-1.5 border border-slate-300 w-7 text-center">No</th>
              <th className="p-1.5 border border-slate-300">Kode, Indikator & Definisi</th>
              <th className="p-1.5 border border-slate-300">Polaritas & Rumus</th>
              <th className="p-1.5 border border-slate-300 text-right">Baseline</th>
              <th className="p-1.5 border border-slate-300 text-right">Target {selectedYear}</th>
              <th className="p-1.5 border border-slate-300 text-right">Bobot</th>
              <th className="p-1.5 border border-slate-300">Bukti Wajib</th>
            </tr>
          </thead>
          <tbody>
            {scorecard.kpis.map(({ kpi }, idx) => (
              <tr key={kpi.id} className="align-top">
                <td className="p-1.5 border border-slate-300 text-center font-mono">{idx + 1}</td>
                <td className="p-1.5 border border-slate-300">
                  <div className="font-mono font-bold text-[9.5px]">
                    {kpi.code} · {kpi.employeeCategory || 'Tugas Pokok'}
                    {kpi.isGating ? ' [WAJIB GATING]' : ''}
                  </div>
                  <div className="font-semibold">{kpi.name}</div>
                  <div className="text-[9px] text-slate-600 mt-0.5">{kpi.operationalDefinition}</div>
                </td>
                <td className="p-1.5 border border-slate-300">
                  <div className="font-semibold">{getPolarityLabel(kpi.polarity)}</div>
                  <div className="text-[9px] font-mono text-slate-600 mt-0.5">{kpi.formula}</div>
                </td>
                <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums">
                  {kpi.baselineValue} {kpi.unitMeasurement}
                </td>
                <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums font-bold">
                  {kpi.polarity === 'STABILIZE' ? `${kpi.rangeMin}–${kpi.rangeMax}` : kpi.targetValue}{' '}
                  {kpi.unitMeasurement}
                </td>
                <td className="p-1.5 border border-slate-300 text-right font-mono tabular-nums font-bold">
                  {kpi.weight}%
                </td>
                <td className="p-1.5 border border-slate-300 text-[9.5px]">
                  <div>{kpi.evidenceRequired}</div>
                  <div className="text-slate-500">Evaluasi: {kpi.frequency}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Lampiran Jadwal Target Bulanan */}
      <div className="space-y-1.5">
        <h4 className="font-bold text-xs uppercase tracking-wide border-b border-slate-300 pb-1">
          II. Rincian Jadwal Target Bulanan (Januari – Desember {selectedYear})
        </h4>
        <table className="w-full text-left text-[9px] border-collapse border border-slate-300 font-mono tabular-nums">
          <thead>
            <tr className="bg-slate-100 font-bold text-slate-800">
              <th className="p-1 border border-slate-300 font-sans">Kode KPI (Satuan)</th>
              {MONTH_SHORT_LABELS.map((m) => (
                <th key={m} className="p-1 border border-slate-300 text-center">
                  {m}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {scorecard.kpis.map(({ kpi }) => (
              <tr key={kpi.id}>
                <td className="p-1 border border-slate-300 font-bold">
                  {kpi.code} ({kpi.unitMeasurement})
                </td>
                {Array.from({ length: 12 }, (_, idx) => {
                  const mNum = idx + 1;
                  const { periodTarget } = resolveKpiPeriodTargets(kpi, 'Bulanan', mNum, currentSettings);
                  return (
                    <td key={mNum} className="p-1 border border-slate-300 text-center">
                      {periodTarget}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
