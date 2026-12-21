import React, { useState } from 'react';
import { Award, CheckCircle2, Calculator } from 'lucide-react';
import {
  EvkinLampiran5Pupr,
  EvkinLampiran6Kepmendagri,
  EvkinKepmendagriIndicator,
} from '../../types/evkin';
import {
  calculateLampiran5Pupr,
  calculateLampiran6Kepmendagri,
  formatIdNumber,
} from '../../lib/evkinEngine';

interface EvkinLampiranPenilaianEditorProps {
  year: number;
  lampiran5: EvkinLampiran5Pupr;
  lampiran6: EvkinLampiran6Kepmendagri;
  canEdit: boolean;
  onChangeLampiran5: (l5: EvkinLampiran5Pupr) => void;
  onChangeLampiran6: (l6: EvkinLampiran6Kepmendagri) => void;
}

const PUPR_ASPECTS: { key: 'KEUANGAN' | 'PELAYANAN' | 'OPERASIONAL' | 'SDM'; roman: string; title: string; scoreKey: 'keuangan' | 'pelayanan' | 'operasional' | 'sdm' }[] = [
  { key: 'KEUANGAN', roman: 'I', title: 'ASPEK KEUANGAN', scoreKey: 'keuangan' },
  { key: 'PELAYANAN', roman: 'II', title: 'ASPEK PELAYANAN', scoreKey: 'pelayanan' },
  { key: 'OPERASIONAL', roman: 'III', title: 'ASPEK OPERASIONAL', scoreKey: 'operasional' },
  { key: 'SDM', roman: 'IV', title: 'ASPEK SUMBER DAYA MANUSIA', scoreKey: 'sdm' },
];

const KEP_ASPECTS: { key: 'KEUANGAN' | 'OPERASIONAL' | 'ADMINISTRASI'; roman: string; title: string; maxPoints: number; weight: number }[] = [
  { key: 'KEUANGAN', roman: 'I', title: 'ASPEK KEUANGAN', maxPoints: 60, weight: 45 },
  { key: 'OPERASIONAL', roman: 'II', title: 'ASPEK OPERASIONAL', maxPoints: 47, weight: 40 },
  { key: 'ADMINISTRASI', roman: 'III', title: 'ASPEK ADMINISTRASI', maxPoints: 36, weight: 15 },
];

export const EvkinLampiranPenilaianEditor: React.FC<EvkinLampiranPenilaianEditorProps> = ({
  year,
  lampiran5,
  lampiran6,
  canEdit,
  onChangeLampiran5,
  onChangeLampiran6,
}) => {
  const [activeTab, setActiveTab] = useState<'pupr' | 'kepmendagri'>('pupr');

  const num = (v: string) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };

  const handlePuprChange = (id: string, field: 'numerator' | 'denominator', value: number) => {
    const updatedIndicators = lampiran5.indicators.map((ind) =>
      ind.id === id ? { ...ind, [field]: value } : ind
    );
    onChangeLampiran5(
      calculateLampiran5Pupr({
        ...lampiran5,
        indicators: updatedIndicators,
      })
    );
  };

  const handleKepChange = (
    id: string,
    patch: Partial<EvkinKepmendagriIndicator>
  ) => {
    const updatedIndicators = lampiran6.indicators.map((ind) =>
      ind.id === id ? { ...ind, ...patch } : ind
    );
    onChangeLampiran6(
      calculateLampiran6Kepmendagri({
        ...lampiran6,
        indicators: updatedIndicators,
      })
    );
  };

  const puprBadge =
    lampiran5.category === 'SEHAT'
      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
      : lampiran5.category === 'KURANG SEHAT'
      ? 'bg-amber-100 text-amber-800 border-amber-300'
      : 'bg-rose-100 text-rose-800 border-rose-300';

  const kepBadge =
    lampiran6.categoryCurrent === 'BAIK SEKALI' || lampiran6.categoryCurrent === 'BAIK'
      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
      : lampiran6.categoryCurrent === 'CUKUP'
      ? 'bg-amber-100 text-amber-800 border-amber-300'
      : 'bg-rose-100 text-rose-800 border-rose-300';

  const renderGradeSelect = (
    ind: EvkinKepmendagriIndicator,
    value: string,
    onSelect: (val: string) => void
  ) => {
    let options: string[] = [];
    if (ind.inputType === 'GRADE_ABCD') options = ['A', 'B', 'C', 'D'];
    else if (ind.inputType === 'KUALITAS') options = ['MSAM', 'MSAB', 'TMS'];
    else if (ind.inputType === 'KONTINUITAS')
      options = ['Semua Pelanggan', 'Tidak Semua Pelanggan'];
    else if (ind.inputType === 'SAMB_BARU') options = ['<= 6 hari', '> 6 hari'];
    else if (ind.inputType === 'YES_NO') {
      options =
        ind.id === 'km_ops_9'
          ? ['Tersedia', 'Tidak Tersedia']
          : ['Tepat Waktu', 'Tidak Tepat Waktu'];
    } else if (ind.inputType === 'OPINI')
      options = ['Unqualified', 'Qualified', 'Disclaimer', 'Adverse', 'Not Audit'];
    else if (ind.inputType === 'TLR') options = ['A', 'B', 'C', 'D'];

    return (
      <select
        disabled={!canEdit}
        value={value}
        onChange={(e) => onSelect(e.target.value)}
        className="w-full text-xs border border-slate-200 rounded px-1.5 py-1 bg-white disabled:bg-slate-50"
      >
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    );
  };

  const isGradeType = (t: EvkinKepmendagriIndicator['inputType']) =>
    ['GRADE_ABCD', 'YES_NO', 'KUALITAS', 'KONTINUITAS', 'SAMB_BARU', 'OPINI', 'TLR'].includes(t);

  return (
    <div className="space-y-4">
      {/* Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-100 p-2 rounded-xl border border-slate-200">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('pupr')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'pupr'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <Award className="w-4 h-4" />
            Lampiran 5: Indikator KemenPUPR / BPPSPAM (18 Indikator)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('kepmendagri')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'kepmendagri'
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            <Calculator className="w-4 h-4" />
            Lampiran 6: Indikator Kepmendagri 47/1999 (30 Indikator)
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className={`px-2.5 py-1 rounded-lg border font-bold ${puprBadge}`}>
            PUPR: {formatIdNumber(lampiran5.aspectScores.total, 2)} ({lampiran5.category})
          </span>
          <span className={`px-2.5 py-1 rounded-lg border font-bold ${kepBadge}`}>
            Kepmendagri: {formatIdNumber(lampiran6.totalScoreCurrent, 2)} ({lampiran6.categoryCurrent})
          </span>
        </div>
      </div>

      {/* LAMPIRAN 5: KEMENPUPR / BPPSPAM */}
      {activeTab === 'pupr' && (
        <div className="space-y-4">
          {/* Summary 4 aspects comparison */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {PUPR_ASPECTS.map((asp) => {
              const curr = lampiran5.aspectScores[asp.scoreKey];
              const prev = lampiran5.prevAspectScores[asp.scoreKey];
              const delta = curr - prev;
              return (
                <div
                  key={asp.key}
                  className="bg-white rounded-xl border border-slate-200 p-3 space-y-1"
                >
                  <div className="text-[11px] font-bold text-slate-500 uppercase">
                    {asp.roman}. {asp.title.replace('ASPEK ', '')}
                  </div>
                  <div className="text-xl font-extrabold text-slate-900">
                    {formatIdNumber(curr, 2)}
                  </div>
                  <div className="text-[11px] text-slate-500 flex items-center justify-between">
                    <span>{year - 1}: {formatIdNumber(prev, 2)}</span>
                    <span
                      className={`font-bold ${
                        delta > 0 ? 'text-emerald-600' : delta < 0 ? 'text-rose-600' : 'text-slate-400'
                      }`}
                    >
                      {delta >= 0 ? '+' : ''}{formatIdNumber(delta, 2)}
                    </span>
                  </div>
                </div>
              );
            })}
            <div className="bg-emerald-900 text-white rounded-xl p-3 space-y-1">
              <div className="text-[11px] font-semibold text-emerald-200 uppercase">
                Total Skor PUPR {year}
              </div>
              <div className="text-2xl font-extrabold">
                {formatIdNumber(lampiran5.aspectScores.total, 2)}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-emerald-300">{lampiran5.category}</span>
                <span className="text-emerald-200 text-[11px]">
                  {year - 1}: {formatIdNumber(lampiran5.prevAspectScores.total, 2)}
                </span>
              </div>
            </div>
          </div>

          {/* 18 Indicators table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-800">
                Kertas Kerja Penilaian Tingkat Kesehatan menurut Indikator KemenPUPR / BPPSPAM
              </h4>
              <span className="text-[11px] text-slate-500">
                Ubah pembilang/penyebut untuk hitung skor otomatis (Sehat &gt; 2,8 | Kurang Sehat 2,2–2,8 | Sakit &lt; 2,2)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                    <th className="p-2 w-10 text-center">No</th>
                    <th className="p-2 text-left min-w-[180px]">Indikator & Rumus</th>
                    <th className="p-2 text-right w-36">Pembilang</th>
                    <th className="p-2 text-right w-36">Penyebut</th>
                    <th className="p-2 text-right w-24">Capaian</th>
                    <th className="p-2 text-center w-16">Bobot</th>
                    <th className="p-2 text-center w-14">Nilai</th>
                    <th className="p-2 text-right w-16">Hasil</th>
                  </tr>
                </thead>
                <tbody>
                  {PUPR_ASPECTS.map((asp) => {
                    const rows = lampiran5.indicators.filter((i) => i.aspect === asp.key);
                    return (
                      <React.Fragment key={asp.key}>
                        <tr className="bg-emerald-50/70 border-y border-emerald-200 font-bold text-emerald-900">
                          <td className="p-2 text-center">{asp.roman}.</td>
                          <td colSpan={6} className="p-2">{asp.title}</td>
                          <td className="p-2 text-right">
                            {formatIdNumber(lampiran5.aspectScores[asp.scoreKey], 2)}
                          </td>
                        </tr>
                        {rows.map((ind) => {
                          const displayCap =
                            ind.unit === '%'
                              ? `${formatIdNumber(ind.rawValue, 2)}%`
                              : ind.unit === 'm3'
                              ? `${formatIdNumber(ind.rawValue, 2)} m³`
                              : ind.unit === 'jam'
                              ? `${formatIdNumber(ind.rawValue, 2)} jam`
                              : formatIdNumber(ind.rawValue, 2);
                          return (
                            <tr key={ind.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                              <td className="p-2 text-center font-semibold text-slate-500">{ind.code}</td>
                              <td className="p-2">
                                <div className="font-semibold text-slate-800">{ind.name}</div>
                                <div className="text-[10px] text-slate-500">
                                  ({ind.formulaTop}) / ({ind.formulaBottom}) {ind.formulaSuffix}
                                </div>
                              </td>
                              <td className="p-1.5">
                                <input
                                  type="number"
                                  step="any"
                                  disabled={!canEdit}
                                  value={ind.numerator}
                                  onChange={(e) => handlePuprChange(ind.id, 'numerator', num(e.target.value))}
                                  className="w-full text-right border border-slate-200 rounded px-2 py-1 disabled:bg-slate-50"
                                />
                              </td>
                              <td className="p-1.5">
                                <input
                                  type="number"
                                  step="any"
                                  disabled={!canEdit}
                                  value={ind.denominator}
                                  onChange={(e) => handlePuprChange(ind.id, 'denominator', num(e.target.value))}
                                  className="w-full text-right border border-slate-200 rounded px-2 py-1 disabled:bg-slate-50"
                                />
                              </td>
                              <td className="p-2 text-right font-semibold text-slate-800">{displayCap}</td>
                              <td className="p-2 text-center text-slate-600">{formatIdNumber(ind.weight, 3)}</td>
                              <td className="p-2 text-center">
                                <span
                                  className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ${
                                    ind.score >= 4
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : ind.score === 3
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-rose-100 text-rose-800'
                                  }`}
                                >
                                  {ind.score}
                                </span>
                              </td>
                              <td className="p-2 text-right font-bold text-slate-900">
                                {formatIdNumber(ind.weightedScore, 2)}
                              </td>
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}
                  <tr className="bg-slate-900 text-white font-bold">
                    <td colSpan={7} className="p-2.5 text-right uppercase">
                      Jumlah Nilai Tingkat Kesehatan KemenPUPR — Kategori: {lampiran5.category}
                    </td>
                    <td className="p-2.5 text-right text-sm">
                      {formatIdNumber(lampiran5.aspectScores.total, 2)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* LAMPIRAN 6: KEPMENDAGRI 47/1999 */}
      {activeTab === 'kepmendagri' && (
        <div className="space-y-4">
          {/* Lampiran 6.1 Summary Card */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-3">
              <div className="text-[11px] font-bold text-slate-500">ASPEK KEUANGAN (Bobot 45)</div>
              <div className="text-xl font-extrabold text-slate-900 mt-1">
                {formatIdNumber(lampiran6.keuanganScoreCurrent, 2)}
              </div>
              <div className="text-[11px] text-slate-500">
                Poin: {lampiran6.keuanganPointsCurrent} / 60 × 45 ({year - 1}: {formatIdNumber(lampiran6.keuanganScorePrev, 2)})
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-3">
              <div className="text-[11px] font-bold text-slate-500">ASPEK OPERASIONAL (Bobot 40)</div>
              <div className="text-xl font-extrabold text-slate-900 mt-1">
                {formatIdNumber(lampiran6.operasionalScoreCurrent, 2)}
              </div>
              <div className="text-[11px] text-slate-500">
                Poin: {lampiran6.operasionalPointsCurrent} / 47 × 40 ({year - 1}: {formatIdNumber(lampiran6.operasionalScorePrev, 2)})
              </div>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-3">
              <div className="text-[11px] font-bold text-slate-500">ASPEK ADMINISTRASI (Bobot 15)</div>
              <div className="text-xl font-extrabold text-slate-900 mt-1">
                {formatIdNumber(lampiran6.administrasiScoreCurrent, 2)}
              </div>
              <div className="text-[11px] text-slate-500">
                Poin: {lampiran6.administrasiPointsCurrent} / 36 × 15 ({year - 1}: {formatIdNumber(lampiran6.administrasiScorePrev, 2)})
              </div>
            </div>
            <div className="bg-slate-900 text-white rounded-xl p-3">
              <div className="text-[11px] font-semibold text-slate-300">NILAI KINERJA KEPMENDAGRI {year}</div>
              <div className="text-2xl font-extrabold mt-1">
                {formatIdNumber(lampiran6.totalScoreCurrent, 2)}
              </div>
              <div className="flex items-center justify-between text-xs mt-0.5">
                <span className="font-bold text-amber-300 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" /> {lampiran6.categoryCurrent}
                </span>
                <span className="text-slate-300 text-[11px]">
                  {year - 1}: {formatIdNumber(lampiran6.totalScorePrev, 2)}
                </span>
              </div>
            </div>
          </div>

          {/* 30 Indicators Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-800">
                Lampiran 6.2 — Perhitungan & Penilaian 30 Indikator Kepmendagri No. 47 Tahun 1999 ({year} vs {year - 1})
              </h4>
              <span className="text-[11px] text-slate-500">
                &gt;75 Baik Sekali | &gt;60–75 Baik | &gt;45–60 Cukup | &gt;30–45 Kurang | ≤30 Tidak Baik
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                    <th className="p-2 w-10 text-center">No</th>
                    <th className="p-2 text-left min-w-[200px]">Indikator & Rumus</th>
                    <th className="p-2 text-center w-52">Input {year} (Pembilang / Penyebut / Grade)</th>
                    <th className="p-2 text-right w-20">Capaian {year}</th>
                    <th className="p-2 text-center w-14">Nilai {year}</th>
                    <th className="p-2 text-center w-44">Input {year - 1}</th>
                    <th className="p-2 text-right w-20">Capaian {year - 1}</th>
                    <th className="p-2 text-center w-14">Nilai {year - 1}</th>
                  </tr>
                </thead>
                <tbody>
                  {KEP_ASPECTS.map((asp) => {
                    const rows = lampiran6.indicators.filter((i) => i.aspect === asp.key);
                    const ptsCurr =
                      asp.key === 'KEUANGAN'
                        ? lampiran6.keuanganPointsCurrent
                        : asp.key === 'OPERASIONAL'
                        ? lampiran6.operasionalPointsCurrent
                        : lampiran6.administrasiPointsCurrent;
                    const scoreCurr =
                      asp.key === 'KEUANGAN'
                        ? lampiran6.keuanganScoreCurrent
                        : asp.key === 'OPERASIONAL'
                        ? lampiran6.operasionalScoreCurrent
                        : lampiran6.administrasiScoreCurrent;
                    const ptsPrev =
                      asp.key === 'KEUANGAN'
                        ? lampiran6.keuanganPointsPrev
                        : asp.key === 'OPERASIONAL'
                        ? lampiran6.operasionalPointsPrev
                        : lampiran6.administrasiPointsPrev;
                    const scorePrev =
                      asp.key === 'KEUANGAN'
                        ? lampiran6.keuanganScorePrev
                        : asp.key === 'OPERASIONAL'
                        ? lampiran6.operasionalScorePrev
                        : lampiran6.administrasiScorePrev;
                    return (
                      <React.Fragment key={asp.key}>
                        <tr className="bg-emerald-50/70 border-y border-emerald-200 font-bold text-emerald-900">
                          <td className="p-2 text-center">{asp.roman}.</td>
                          <td colSpan={3} className="p-2">{asp.title}</td>
                          <td className="p-2 text-center">
                            {ptsCurr}/{asp.maxPoints} ({formatIdNumber(scoreCurr, 2)})
                          </td>
                          <td colSpan={2} />
                          <td className="p-2 text-center">
                            {ptsPrev}/{asp.maxPoints} ({formatIdNumber(scorePrev, 2)})
                          </td>
                        </tr>
                        {rows.map((ind) => {
                          const gradeMode = isGradeType(ind.inputType);
                          return (
                            <tr key={ind.id} className="border-b border-slate-100 hover:bg-slate-50/40">
                              <td className="p-1.5 text-center font-semibold text-slate-500">{ind.code}</td>
                              <td className="p-1.5">
                                <div className="font-semibold text-slate-800">{ind.name}</div>
                                <div className="text-[10px] text-slate-500">{ind.formulaDesc}</div>
                              </td>
                              <td className="p-1.5">
                                {gradeMode ? (
                                  renderGradeSelect(ind, ind.gradeCurrent || '', (val) =>
                                    handleKepChange(ind.id, { gradeCurrent: val })
                                  )
                                ) : (
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="number"
                                      step="any"
                                      disabled={!canEdit}
                                      value={ind.numeratorCurrent}
                                      onChange={(e) =>
                                        handleKepChange(ind.id, { numeratorCurrent: num(e.target.value) })
                                      }
                                      className="w-1/2 text-right border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                                      title={ind.inputType === 'DELTA_PCT' ? 'Rasio Tahun Ini' : 'Pembilang'}
                                    />
                                    <span className="text-slate-400">
                                      {ind.inputType === 'DELTA_PCT' ? '−' : '/'}
                                    </span>
                                    <input
                                      type="number"
                                      step="any"
                                      disabled={!canEdit}
                                      value={ind.denominatorCurrent}
                                      onChange={(e) =>
                                        handleKepChange(ind.id, { denominatorCurrent: num(e.target.value) })
                                      }
                                      className="w-1/2 text-right border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                                      title={ind.inputType === 'DELTA_PCT' ? 'Rasio Tahun Lalu' : 'Penyebut'}
                                    />
                                  </div>
                                )}
                              </td>
                              <td className="p-1.5 text-right font-semibold text-slate-800">
                                {ind.displayValueCurrent}
                              </td>
                              <td className="p-1.5 text-center font-bold text-emerald-700">
                                {ind.pointsCurrent}
                              </td>
                              <td className="p-1.5">
                                {gradeMode ? (
                                  renderGradeSelect(ind, ind.gradePrev || '', (val) =>
                                    handleKepChange(ind.id, { gradePrev: val })
                                  )
                                ) : (
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="number"
                                      step="any"
                                      disabled={!canEdit}
                                      value={ind.numeratorPrev}
                                      onChange={(e) =>
                                        handleKepChange(ind.id, { numeratorPrev: num(e.target.value) })
                                      }
                                      className="w-1/2 text-right border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                                    />
                                    <span className="text-slate-400">
                                      {ind.inputType === 'DELTA_PCT' ? '−' : '/'}
                                    </span>
                                    <input
                                      type="number"
                                      step="any"
                                      disabled={!canEdit}
                                      value={ind.denominatorPrev}
                                      onChange={(e) =>
                                        handleKepChange(ind.id, { denominatorPrev: num(e.target.value) })
                                      }
                                      className="w-1/2 text-right border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                                    />
                                  </div>
                                )}
                              </td>
                              <td className="p-1.5 text-right text-slate-600">{ind.displayValuePrev}</td>
                              <td className="p-1.5 text-center font-semibold text-slate-700">
                                {ind.pointsPrev}
                              </td>
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}
                  <tr className="bg-slate-900 text-white font-bold">
                    <td colSpan={4} className="p-2.5 text-right">
                      TOTAL NILAI KINERJA KEPMENDAGRI {year}: {lampiran6.categoryCurrent}
                    </td>
                    <td className="p-2.5 text-center text-sm">
                      {formatIdNumber(lampiran6.totalScoreCurrent, 2)}
                    </td>
                    <td colSpan={2} className="p-2.5 text-right text-slate-300">
                      TOTAL {year - 1} ({lampiran6.categoryPrev})
                    </td>
                    <td className="p-2.5 text-center text-sm">
                      {formatIdNumber(lampiran6.totalScorePrev, 2)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
