import React, { useState } from 'react';
import { Plus, Trash2, Table, FileText, Building2, ClipboardList, BarChart3 } from 'lucide-react';
import {
  EvkinBab2Data,
  EvkinTextAlignment,
  EvkinSotkRow,
  EvkinRpjmnRow,
  EvkinNrwCategoryRow,
  EvkinPembiayaanSpamRow,
  EvkinBakuMutuRow,
  EvkinUnitIntakeRow,
  EvkinUnitProduksiRow,
  EvkinPengembanganSpamRow,
  EvkinUnitDistribusiRow,
  EvkinReservoirRow,
  EvkinNrwProduksiRow,
  EvkinSebaranDistribusiRow,
  EvkinRkaCompareRow,
  EvkinDukunganPemdaRow,
  EvkinKontribusiFiskalRow,
  EvkinTren5TahunRow,
  EvkinTlrPrevYearRow,
  EvkinCustomTable,
} from '../../types/evkin';
import { formatIdNumber, formatIdInt } from '../../lib/evkinEngine';

interface EvkinBab2EditorProps {
  bab2: EvkinBab2Data;
  textAlignment: EvkinTextAlignment;
  canEdit: boolean;
  onChange: (bab2: EvkinBab2Data) => void;
}

type Bab2SubTab = 'dasar' | 'info' | 'hasil_1_3' | 'hasil_4_10' | 'custom_tables';

const ALIGN_CLASS: Record<EvkinTextAlignment, string> = {
  justify: 'text-justify',
  left: 'text-left',
  center: 'text-center',
  right: 'text-right',
};

export const EvkinBab2Editor: React.FC<EvkinBab2EditorProps> = ({
  bab2,
  textAlignment,
  canEdit,
  onChange,
}) => {
  const [subTab, setSubTab] = useState<Bab2SubTab>('dasar');
  const alignCls = ALIGN_CLASS[textAlignment] || 'text-justify';

  const updateInfo = (patch: Partial<EvkinBab2Data['infoUmum']>) => {
    onChange({ ...bab2, infoUmum: { ...bab2.infoUmum, ...patch } });
  };

  const updateHasil = (patch: Partial<EvkinBab2Data['hasilEvaluasi']>) => {
    onChange({ ...bab2, hasilEvaluasi: { ...bab2.hasilEvaluasi, ...patch } });
  };

  const num = (v: string) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };

  // String list editor helper
  const renderStringList = (
    title: string,
    items: string[],
    onUpdate: (next: string[]) => void,
    placeholder: string
  ) => (
    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-bold text-slate-800">{title} ({items.length})</h4>
        {canEdit && (
          <button
            type="button"
            onClick={() => onUpdate([...items, ''])}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200"
          >
            <Plus className="w-3.5 h-3.5" /> Tambah Butir
          </button>
        )}
      </div>
      <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
        {items.map((item, idx) => (
          <div key={idx} className="flex items-start gap-2">
            <span className="text-xs font-semibold text-slate-500 w-6 pt-2 text-right shrink-0">
              {idx + 1}.
            </span>
            <textarea
              value={item}
              disabled={!canEdit}
              rows={2}
              placeholder={placeholder}
              onChange={(e) => {
                const next = [...items];
                next[idx] = e.target.value;
                onUpdate(next);
              }}
              className={`flex-1 text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-50 ${alignCls}`}
            />
            {canEdit && (
              <button
                type="button"
                onClick={() => onUpdate(items.filter((_, i) => i !== idx))}
                className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg shrink-0"
                title="Hapus"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );

  // SOTK Totals
  const sotkTotals = bab2.infoUmum.sotkRows.reduce(
    (acc, r) => ({
      tetap: acc.tetap + (Number(r.tetap) || 0),
      tidakTetap: acc.tidakTetap + (Number(r.tidakTetap) || 0),
      teknis: acc.teknis + (Number(r.teknis) || 0),
      nonTeknis: acc.nonTeknis + (Number(r.nonTeknis) || 0),
    }),
    { tetap: 0, tidakTetap: 0, teknis: 0, nonTeknis: 0 }
  );

  const he = bab2.hasilEvaluasi;

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
        {[
          { id: 'dasar', label: 'A–B. Dasar, Tujuan & Metodologi', icon: FileText },
          { id: 'info', label: 'C. Informasi Umum & SOTK', icon: Building2 },
          { id: 'hasil_1_3', label: 'D.1–D.3 Prioritas, NRW & SPAM', icon: BarChart3 },
          { id: 'hasil_4_10', label: 'D.4–D.10 RKA, Pemda, Fiskal & TLR', icon: ClipboardList },
          { id: 'custom_tables', label: `Tabel Tambahan (${bab2.customTables.length})`, icon: Table },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as Bab2SubTab)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                active
                  ? 'bg-emerald-700 text-white shadow-sm'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: DASAR, TUJUAN, RUANG LINGKUP, SASARAN, METODOLOGI */}
      {subTab === 'dasar' && (
        <div className="space-y-4">
          {renderStringList(
            'A. Dasar Evaluasi (Peraturan, Pedoman & Surat Tugas SPI)',
            bab2.dasarEvaluasi,
            (dasarEvaluasi) => onChange({ ...bab2, dasarEvaluasi }),
            'Masukkan dasar hukum atau surat tugas SPI...'
          )}
          {renderStringList(
            'B.1 Tujuan Evaluasi Kinerja SPI',
            bab2.tujuanEvaluasi,
            (tujuanEvaluasi) => onChange({ ...bab2, tujuanEvaluasi }),
            'Masukkan butir tujuan evaluasi...'
          )}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
            <label className="text-sm font-bold text-slate-800 block">
              B.2 Ruang Lingkup Evaluasi
            </label>
            <textarea
              value={bab2.ruangLingkupIntro}
              disabled={!canEdit}
              rows={3}
              onChange={(e) => onChange({ ...bab2, ruangLingkupIntro: e.target.value })}
              className={`w-full text-xs rounded-lg border border-slate-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-50 ${alignCls}`}
            />
          </div>
          {renderStringList(
            'B.3 Sasaran Evaluasi (19 Sasaran Kerja Pengawasan)',
            bab2.sasaranEvaluasi,
            (sasaranEvaluasi) => onChange({ ...bab2, sasaranEvaluasi }),
            'Masukkan sasaran evaluasi...'
          )}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
            <label className="text-sm font-bold text-slate-800 block">
              B.4 Metodologi & Standar Pengawasan SPI
            </label>
            <textarea
              value={bab2.metodologiEvaluasi}
              disabled={!canEdit}
              rows={3}
              onChange={(e) => onChange({ ...bab2, metodologiEvaluasi: e.target.value })}
              className={`w-full text-xs rounded-lg border border-slate-200 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-50 ${alignCls}`}
            />
          </div>
        </div>
      )}

      {/* TAB 2: INFORMASI UMUM & SOTK */}
      {subTab === 'info' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h4 className="text-sm font-bold text-slate-800">C.1–C.2 Data Umum BUMD Air Minum</h4>
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 block">
                1. Uraian Ringkas Penyelenggaraan SPAM Kabupaten
              </label>
              <textarea
                value={bab2.infoUmum.ringkasSpamKabupaten}
                disabled={!canEdit}
                rows={4}
                onChange={(e) => updateInfo({ ringkasSpamKabupaten: e.target.value })}
                className={`w-full text-xs rounded-lg border border-slate-200 px-3 py-2 disabled:bg-slate-50 ${alignCls}`}
              />
            </div>
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700 block">
                2.a Pendirian & Dasar Hukum BUMD
              </label>
              <textarea
                value={bab2.infoUmum.pendirian}
                disabled={!canEdit}
                rows={4}
                onChange={(e) => updateInfo({ pendirian: e.target.value })}
                className={`w-full text-xs rounded-lg border border-slate-200 px-3 py-2 disabled:bg-slate-50 ${alignCls}`}
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {[
                { key: 'namaBumd', label: 'Nama BUMD Air Minum' },
                { key: 'alamat', label: 'Alamat Kantor' },
                { key: 'telepon', label: 'Telepon / Faksimile' },
                { key: 'email', label: 'Email' },
                { key: 'website', label: 'Website' },
                { key: 'opiniAuditor', label: 'Opini Auditor Independen' },
              ].map((f) => (
                <div key={f.key}>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">{f.label}</label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={(bab2.infoUmum as Record<string, unknown>)[f.key] as string}
                    onChange={(e) => updateInfo({ [f.key]: e.target.value } as Partial<EvkinBab2Data['infoUmum']>)}
                    className="w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50"
                  />
                </div>
              ))}
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Visi BUMD Air Minum</label>
              <textarea
                value={bab2.infoUmum.visi}
                disabled={!canEdit}
                rows={2}
                onChange={(e) => updateInfo({ visi: e.target.value })}
                className={`w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50 ${alignCls}`}
              />
            </div>
          </div>

          {renderStringList(
            'Misi BUMD Air Minum',
            bab2.infoUmum.misi,
            (misi) => updateInfo({ misi }),
            'Masukkan misi perusahaan...'
          )}

          {renderStringList(
            'C.3 Tujuan Pendirian Perusahaan',
            bab2.infoUmum.tujuanPerusahaan,
            (tujuanPerusahaan) => updateInfo({ tujuanPerusahaan }),
            'Masukkan tujuan perusahaan...'
          )}

          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h4 className="text-sm font-bold text-slate-800">C.4 Organ Perusahaan, SPI & Laporan Keuangan</h4>
            {[
              { key: 'fungsiPerusahaan', label: 'Fungsi Perusahaan' },
              { key: 'susunanOrganisasi', label: 'a. Susunan Organisasi' },
              { key: 'dewanPengawas', label: 'b. Dewan Pengawas' },
              { key: 'direksi', label: 'c. Direksi' },
              { key: 'keberadaanSpi', label: 'e. Keberadaan & Kedudukan SPI' },
              { key: 'laporanKeuanganNarasi', label: '5. Uraian Laporan Keuangan Audited' },
            ].map((f) => (
              <div key={f.key}>
                <label className="text-xs font-semibold text-slate-700 block mb-1">{f.label}</label>
                <textarea
                  value={(bab2.infoUmum as Record<string, unknown>)[f.key] as string}
                  disabled={!canEdit}
                  rows={2}
                  onChange={(e) => updateInfo({ [f.key]: e.target.value } as Partial<EvkinBab2Data['infoUmum']>)}
                  className={`w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50 ${alignCls}`}
                />
              </div>
            ))}
          </div>

          {/* SOTK TABLE */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-800">
                C.4.d Tabel Jumlah dan Komposisi Pegawai (SOTK)
              </h4>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    const next: EvkinSotkRow = {
                      id: `sotk_${Date.now()}`,
                      sotk: 'Unit Baru',
                      tetap: 0,
                      tidakTetap: 0,
                      teknis: 0,
                      nonTeknis: 0,
                    };
                    updateInfo({ sotkRows: [...bab2.infoUmum.sotkRows, next] });
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Baris SOTK
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200 text-slate-700">
                    <th className="p-2 text-center w-10">No</th>
                    <th className="p-2 text-left">SOTK / Bagian</th>
                    <th className="p-2 text-right w-24">Tetap</th>
                    <th className="p-2 text-right w-24">Tidak Tetap</th>
                    <th className="p-2 text-right w-24">Teknis</th>
                    <th className="p-2 text-right w-24">Non Teknis</th>
                    <th className="p-2 text-right w-24">Jumlah</th>
                    {canEdit && <th className="p-2 w-10"></th>}
                  </tr>
                </thead>
                <tbody>
                  {bab2.infoUmum.sotkRows.map((row, idx) => {
                    const rowTotal = (Number(row.tetap) || 0) + (Number(row.tidakTetap) || 0);
                    return (
                      <tr key={row.id} className="border-b border-slate-100">
                        <td className="p-1.5 text-center text-slate-500">{idx + 1}</td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={row.sotk}
                            onChange={(e) => {
                              const next = [...bab2.infoUmum.sotkRows];
                              next[idx] = { ...row, sotk: e.target.value };
                              updateInfo({ sotkRows: next });
                            }}
                            className="w-full border border-slate-200 rounded px-2 py-1 disabled:bg-slate-50"
                          />
                        </td>
                        {(['tetap', 'tidakTetap', 'teknis', 'nonTeknis'] as const).map((field) => (
                          <td key={field} className="p-1.5">
                            <input
                              type="number"
                              disabled={!canEdit}
                              value={row[field]}
                              onChange={(e) => {
                                const next = [...bab2.infoUmum.sotkRows];
                                next[idx] = { ...row, [field]: num(e.target.value) };
                                updateInfo({ sotkRows: next });
                              }}
                              className="w-full text-right border border-slate-200 rounded px-2 py-1 disabled:bg-slate-50"
                            />
                          </td>
                        ))}
                        <td className="p-1.5 text-right font-bold text-slate-800">{rowTotal}</td>
                        {canEdit && (
                          <td className="p-1.5 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                updateInfo({
                                  sotkRows: bab2.infoUmum.sotkRows.filter((r) => r.id !== row.id),
                                })
                              }
                              className="text-rose-500 hover:bg-rose-50 p-1 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  <tr className="bg-emerald-50/70 font-bold text-slate-900 border-t-2 border-emerald-200">
                    <td colSpan={2} className="p-2 text-right">Jumlah Pegawai</td>
                    <td className="p-2 text-right">{sotkTotals.tetap}</td>
                    <td className="p-2 text-right">{sotkTotals.tidakTetap}</td>
                    <td className="p-2 text-right">{sotkTotals.teknis}</td>
                    <td className="p-2 text-right">{sotkTotals.nonTeknis}</td>
                    <td className="p-2 text-right">{sotkTotals.tetap + sotkTotals.tidakTetap}</td>
                    {canEdit && <td />}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: HASIL EVALUASI D.1 - D.3 */}
      {subTab === 'hasil_1_3' && (
        <div className="space-y-4">
          {/* D.1 */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h4 className="text-sm font-bold text-slate-800">
              D.1 Capaian Target Kegiatan Prioritas Nasional Penyediaan Akses Air Minum
            </h4>
            {[
              { key: 'sub1Intro', label: 'Pengantar D.1' },
              { key: 'sub1RtPerpipaan', label: 'a. Jumlah Rumah Tangga dengan Akses Air Minum Jaringan Perpipaan' },
              { key: 'sub1RtAman', label: 'b. Jumlah Rumah Tangga dengan Akses Air Minum Aman' },
              { key: 'sub1PuprNarasi', label: 'c.1) Uraian Penilaian Kinerja Indikator KemenPUPR / BPPSPAM' },
              { key: 'sub1KepmendagriNarasi', label: 'c.2) Uraian Penilaian Kinerja Indikator Kepmendagri 47/1999' },
            ].map((f) => (
              <div key={f.key}>
                <label className="text-xs font-semibold text-slate-700 block mb-1">{f.label}</label>
                <textarea
                  value={(he as Record<string, unknown>)[f.key] as string}
                  disabled={!canEdit}
                  rows={3}
                  onChange={(e) => updateHasil({ [f.key]: e.target.value } as Partial<EvkinBab2Data['hasilEvaluasi']>)}
                  className={`w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50 ${alignCls}`}
                />
              </div>
            ))}
          </div>

          {/* D.2 RPJMN Table */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-800">
                D.2 Capaian Target Proyek Prioritas Nasional (RPJMN) — {he.sub2RpjmnRows.length} Indikator
              </h4>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    const row: EvkinRpjmnRow = {
                      id: `rpjmn_${Date.now()}`,
                      noGroup: '',
                      proyekPrioritas: '',
                      indikator: '',
                      targetNasional: '-',
                      targetKabupaten: '-',
                      realisasiKabupaten: '-',
                      persenCapaian: '-',
                    };
                    updateHasil({ sub2RpjmnRows: [...he.sub2RpjmnRows, row] });
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Indikator
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200">
                    <th className="p-2 w-10">No</th>
                    <th className="p-2 text-left w-44">Proyek Prioritas</th>
                    <th className="p-2 text-left">Indikator</th>
                    <th className="p-2 text-center w-24">Target Nas</th>
                    <th className="p-2 text-center w-24">Target Kab</th>
                    <th className="p-2 text-center w-28">Realisasi Kab</th>
                    <th className="p-2 text-center w-20">% Capai</th>
                    {canEdit && <th className="p-2 w-8" />}
                  </tr>
                </thead>
                <tbody>
                  {he.sub2RpjmnRows.map((row, idx) => (
                    <tr key={row.id} className="border-b border-slate-100">
                      <td className="p-1">
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={row.noGroup}
                          onChange={(e) => {
                            const next = [...he.sub2RpjmnRows];
                            next[idx] = { ...row, noGroup: e.target.value };
                            updateHasil({ sub2RpjmnRows: next });
                          }}
                          className="w-full text-center border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                        />
                      </td>
                      <td className="p-1">
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={row.proyekPrioritas}
                          onChange={(e) => {
                            const next = [...he.sub2RpjmnRows];
                            next[idx] = { ...row, proyekPrioritas: e.target.value };
                            updateHasil({ sub2RpjmnRows: next });
                          }}
                          className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                        />
                      </td>
                      <td className="p-1">
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={row.indikator}
                          onChange={(e) => {
                            const next = [...he.sub2RpjmnRows];
                            next[idx] = { ...row, indikator: e.target.value };
                            updateHasil({ sub2RpjmnRows: next });
                          }}
                          className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                        />
                      </td>
                      {(['targetNasional', 'targetKabupaten', 'realisasiKabupaten', 'persenCapaian'] as const).map(
                        (f) => (
                          <td key={f} className="p-1">
                            <input
                              type="text"
                              disabled={!canEdit}
                              value={row[f]}
                              onChange={(e) => {
                                const next = [...he.sub2RpjmnRows];
                                next[idx] = { ...row, [f]: e.target.value };
                                updateHasil({ sub2RpjmnRows: next });
                              }}
                              className="w-full text-center border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                            />
                          </td>
                        )
                      )}
                      {canEdit && (
                        <td className="p-1 text-center">
                          <button
                            type="button"
                            onClick={() =>
                              updateHasil({
                                sub2RpjmnRows: he.sub2RpjmnRows.filter((r) => r.id !== row.id),
                              })
                            }
                            className="text-rose-500 p-1 hover:bg-rose-50 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Narasi Analisis RPJMN</label>
              <textarea
                value={he.sub2RpjmnNarasi}
                disabled={!canEdit}
                rows={4}
                onChange={(e) => updateHasil({ sub2RpjmnNarasi: e.target.value })}
                className={`w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50 ${alignCls}`}
              />
            </div>

            {/* NRW Distribusi breakdown */}
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <h5 className="text-xs font-bold text-slate-800">Rincian Kategori NRW Distribusi (m³)</h5>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      const row: EvkinNrwCategoryRow = {
                        id: `nrw_${Date.now()}`,
                        kelompok: 'Kehilangan Air Fisik',
                        subKelompok: '',
                        volumeM3: 0,
                        persenNrw: 0,
                      };
                      updateHasil({ sub2NrwCategories: [...he.sub2NrwCategories, row] });
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded bg-emerald-50 text-emerald-700 border border-emerald-200"
                  >
                    <Plus className="w-3 h-3" /> Tambah
                  </button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-y border-slate-200">
                      <th className="p-1.5 text-left w-48">Kelompok</th>
                      <th className="p-1.5 text-left">Sub Kelompok</th>
                      <th className="p-1.5 text-right w-32">Volume (m³)</th>
                      <th className="p-1.5 text-right w-24">% NRW</th>
                      {canEdit && <th className="p-1.5 w-8" />}
                    </tr>
                  </thead>
                  <tbody>
                    {he.sub2NrwCategories.map((row, idx) => (
                      <tr key={row.id} className="border-b border-slate-100">
                        <td className="p-1">
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={row.kelompok}
                            onChange={(e) => {
                              const next = [...he.sub2NrwCategories];
                              next[idx] = { ...row, kelompok: e.target.value };
                              updateHasil({ sub2NrwCategories: next });
                            }}
                            className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                          />
                        </td>
                        <td className="p-1">
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={row.subKelompok}
                            onChange={(e) => {
                              const next = [...he.sub2NrwCategories];
                              next[idx] = { ...row, subKelompok: e.target.value };
                              updateHasil({ sub2NrwCategories: next });
                            }}
                            className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                          />
                        </td>
                        <td className="p-1">
                          <input
                            type="number"
                            step="0.01"
                            disabled={!canEdit}
                            value={row.volumeM3}
                            onChange={(e) => {
                              const next = [...he.sub2NrwCategories];
                              next[idx] = { ...row, volumeM3: num(e.target.value) };
                              const total = next.reduce((s, r) => s + r.volumeM3, 0);
                              const recalculated = next.map((r) => ({
                                ...r,
                                persenNrw: total > 0 ? Number(((r.volumeM3 / total) * 100).toFixed(2)) : 0,
                              }));
                              updateHasil({ sub2NrwCategories: recalculated });
                            }}
                            className="w-full text-right border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                          />
                        </td>
                        <td className="p-1 text-right font-semibold text-slate-700">
                          {formatIdNumber(row.persenNrw, 2)}%
                        </td>
                        {canEdit && (
                          <td className="p-1 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                updateHasil({
                                  sub2NrwCategories: he.sub2NrwCategories.filter((r) => r.id !== row.id),
                                })
                              }
                              className="text-rose-500 p-1 hover:bg-rose-50 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                    <tr className="bg-slate-50 font-bold">
                      <td colSpan={2} className="p-1.5 text-right">Total NRW Distribusi</td>
                      <td className="p-1.5 text-right">
                        {formatIdNumber(he.sub2NrwCategories.reduce((s, r) => s + r.volumeM3, 0), 2)}
                      </td>
                      <td className="p-1.5 text-right">100,00%</td>
                      {canEdit && <td />}
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Narasi Full Cost Recovery (FCR)</label>
              <textarea
                value={he.sub2FcrNarasi}
                disabled={!canEdit}
                rows={3}
                onChange={(e) => updateHasil({ sub2FcrNarasi: e.target.value })}
                className={`w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50 ${alignCls}`}
              />
            </div>
          </div>

          {/* D.3 SPAM HULU KE HILIR */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
            <h4 className="text-sm font-bold text-slate-800">
              D.3 Penyelenggaraan SPAM Jaringan Perpipaan Perkotaan (Hulu ke Hilir)
            </h4>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">Pengantar Penyelenggaraan SPAM</label>
              <textarea
                value={he.sub3SpamIntro}
                disabled={!canEdit}
                rows={3}
                onChange={(e) => updateHasil({ sub3SpamIntro: e.target.value })}
                className={`w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50 ${alignCls}`}
              />
            </div>

            {/* Pembiayaan SPAM */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h5 className="text-xs font-bold text-slate-800">Tabel Realisasi Pembiayaan Pengembangan SPAM (Rp)</h5>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      const row: EvkinPembiayaanSpamRow = {
                        id: `biaya_${Date.now()}`,
                        sumberPembiayaan: '',
                        unitAirBaku: 0,
                        unitProduksi: 0,
                        unitDistribusi: 0,
                        unitPelayanan: 0,
                      };
                      updateHasil({ sub3PembiayaanRows: [...he.sub3PembiayaanRows, row] });
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded bg-emerald-50 text-emerald-700 border border-emerald-200"
                  >
                    <Plus className="w-3 h-3" /> Tambah
                  </button>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-y border-slate-200">
                      <th className="p-1.5 text-left">Sumber Pembiayaan</th>
                      <th className="p-1.5 text-right w-28">Air Baku</th>
                      <th className="p-1.5 text-right w-28">Produksi</th>
                      <th className="p-1.5 text-right w-28">Distribusi</th>
                      <th className="p-1.5 text-right w-28">Pelayanan</th>
                      <th className="p-1.5 text-right w-32">Jumlah</th>
                      {canEdit && <th className="p-1.5 w-8" />}
                    </tr>
                  </thead>
                  <tbody>
                    {he.sub3PembiayaanRows.map((row, idx) => {
                      const total = row.unitAirBaku + row.unitProduksi + row.unitDistribusi + row.unitPelayanan;
                      return (
                        <tr key={row.id} className="border-b border-slate-100">
                          <td className="p-1">
                            <input
                              type="text"
                              disabled={!canEdit}
                              value={row.sumberPembiayaan}
                              onChange={(e) => {
                                const next = [...he.sub3PembiayaanRows];
                                next[idx] = { ...row, sumberPembiayaan: e.target.value };
                                updateHasil({ sub3PembiayaanRows: next });
                              }}
                              className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                            />
                          </td>
                          {(['unitAirBaku', 'unitProduksi', 'unitDistribusi', 'unitPelayanan'] as const).map((f) => (
                            <td key={f} className="p-1">
                              <input
                                type="number"
                                disabled={!canEdit}
                                value={row[f]}
                                onChange={(e) => {
                                  const next = [...he.sub3PembiayaanRows];
                                  next[idx] = { ...row, [f]: num(e.target.value) };
                                  updateHasil({ sub3PembiayaanRows: next });
                                }}
                                className="w-full text-right border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                              />
                            </td>
                          ))}
                          <td className="p-1 text-right font-semibold">{formatIdNumber(total, 2)}</td>
                          {canEdit && (
                            <td className="p-1 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  updateHasil({
                                    sub3PembiayaanRows: he.sub3PembiayaanRows.filter((r) => r.id !== row.id),
                                  })
                                }
                                className="text-rose-500 p-1 hover:bg-rose-50 rounded"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <textarea
                value={he.sub3PembiayaanNarasi}
                disabled={!canEdit}
                rows={2}
                onChange={(e) => updateHasil({ sub3PembiayaanNarasi: e.target.value })}
                className={`w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50 ${alignCls}`}
              />
            </div>

            {/* Unit Air Baku, Baku Mutu & Intake */}
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <h5 className="text-xs font-bold text-slate-800">a. Unit Air Baku (Izin, Baku Mutu & Kapasitas Intake)</h5>
              <textarea
                value={he.sub3UnitAirBakuIzinNarasi}
                disabled={!canEdit}
                rows={3}
                onChange={(e) => updateHasil({ sub3UnitAirBakuIzinNarasi: e.target.value })}
                className={`w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50 ${alignCls}`}
              />

              {/* Baku Mutu 21 rows collapsible details */}
              <details className="rounded-lg border border-slate-200 bg-slate-50/50">
                <summary className="cursor-pointer px-3 py-2 text-xs font-bold text-slate-800 flex items-center justify-between">
                  <span>Tabel Pemenuhan Baku Mutu Air Baku ({he.sub3BakuMutuRows.length} Sumber)</span>
                </summary>
                <div className="p-3 bg-white border-t border-slate-200 space-y-2">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        const row: EvkinBakuMutuRow = {
                          id: `bm_${Date.now()}`,
                          kategori: 'A. Air Permukaan',
                          sumberAirBaku: '',
                          jenisSumber: 'Sungai',
                          lokasiIntake: '',
                          bakuMutuStatus: 'Tidak dapat dilakukan pengujian',
                          realisasiLd: 0,
                        };
                        updateHasil({ sub3BakuMutuRows: [...he.sub3BakuMutuRows, row] });
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded bg-emerald-50 text-emerald-700 border border-emerald-200"
                    >
                      <Plus className="w-3 h-3" /> Tambah Sumber
                    </button>
                  )}
                  <div className="overflow-x-auto max-h-72 overflow-y-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-y border-slate-200">
                          <th className="p-1.5 text-left w-36">Kategori</th>
                          <th className="p-1.5 text-left">Sumber Air Baku</th>
                          <th className="p-1.5 text-left w-24">Jenis</th>
                          <th className="p-1.5 text-left">Lokasi Intake</th>
                          <th className="p-1.5 text-left w-36">Baku Mutu</th>
                          <th className="p-1.5 text-right w-20">Real (L/d)</th>
                          {canEdit && <th className="p-1.5 w-8" />}
                        </tr>
                      </thead>
                      <tbody>
                        {he.sub3BakuMutuRows.map((row, idx) => (
                          <tr key={row.id} className="border-b border-slate-100">
                            <td className="p-1">
                              <select
                                disabled={!canEdit}
                                value={row.kategori}
                                onChange={(e) => {
                                  const next = [...he.sub3BakuMutuRows];
                                  next[idx] = {
                                    ...row,
                                    kategori: e.target.value as EvkinBakuMutuRow['kategori'],
                                  };
                                  updateHasil({ sub3BakuMutuRows: next });
                                }}
                                className="w-full border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                              >
                                <option value="A. Air Permukaan">A. Air Permukaan</option>
                                <option value="B. Air Tanah">B. Air Tanah</option>
                              </select>
                            </td>
                            {(['sumberAirBaku', 'jenisSumber', 'lokasiIntake', 'bakuMutuStatus'] as const).map((f) => (
                              <td key={f} className="p-1">
                                <input
                                  type="text"
                                  disabled={!canEdit}
                                  value={row[f]}
                                  onChange={(e) => {
                                    const next = [...he.sub3BakuMutuRows];
                                    next[idx] = { ...row, [f]: e.target.value };
                                    updateHasil({ sub3BakuMutuRows: next });
                                  }}
                                  className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                                />
                              </td>
                            ))}
                            <td className="p-1">
                              <input
                                type="number"
                                step="0.01"
                                disabled={!canEdit}
                                value={row.realisasiLd}
                                onChange={(e) => {
                                  const next = [...he.sub3BakuMutuRows];
                                  next[idx] = { ...row, realisasiLd: num(e.target.value) };
                                  updateHasil({ sub3BakuMutuRows: next });
                                }}
                                className="w-full text-right border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            {canEdit && (
                              <td className="p-1 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateHasil({
                                      sub3BakuMutuRows: he.sub3BakuMutuRows.filter((r) => r.id !== row.id),
                                    })
                                  }
                                  className="text-rose-500 p-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </details>

              {/* Unit Intake 21 rows */}
              <details className="rounded-lg border border-slate-200 bg-slate-50/50">
                <summary className="cursor-pointer px-3 py-2 text-xs font-bold text-slate-800">
                  Tabel Kapasitas Unit Intake & Realisasi Pengambilan ({he.sub3UnitIntakeRows.length} Intake)
                </summary>
                <div className="p-3 bg-white border-t border-slate-200 space-y-2">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        const row: EvkinUnitIntakeRow = {
                          id: `intake_${Date.now()}`,
                          namaIntake: '',
                          kapTerpasangLd: 0,
                          sumberAirBaku: 'Sungai',
                          izinLd: '-',
                          realLd: 0,
                          persenIzin: '-',
                          ipaTujuan: '',
                          ipaKapTerpasangLd: 0,
                          ipaKapRiilLd: 0,
                        };
                        updateHasil({ sub3UnitIntakeRows: [...he.sub3UnitIntakeRows, row] });
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded bg-emerald-50 text-emerald-700 border border-emerald-200"
                    >
                      <Plus className="w-3 h-3" /> Tambah Intake
                    </button>
                  )}
                  <div className="overflow-x-auto max-h-72 overflow-y-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-y border-slate-200">
                          <th className="p-1.5 text-left">Nama Intake</th>
                          <th className="p-1.5 text-right w-20">Kap (L/d)</th>
                          <th className="p-1.5 text-left w-24">Sumber</th>
                          <th className="p-1.5 text-right w-20">Real (L/d)</th>
                          <th className="p-1.5 text-left">IPA Tujuan</th>
                          <th className="p-1.5 text-right w-20">IPA Terp</th>
                          <th className="p-1.5 text-right w-20">IPA Riil</th>
                          {canEdit && <th className="p-1.5 w-8" />}
                        </tr>
                      </thead>
                      <tbody>
                        {he.sub3UnitIntakeRows.map((row, idx) => (
                          <tr key={row.id} className="border-b border-slate-100">
                            <td className="p-1">
                              <input
                                type="text"
                                disabled={!canEdit}
                                value={row.namaIntake}
                                onChange={(e) => {
                                  const next = [...he.sub3UnitIntakeRows];
                                  next[idx] = { ...row, namaIntake: e.target.value };
                                  updateHasil({ sub3UnitIntakeRows: next });
                                }}
                                className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="number"
                                step="0.01"
                                disabled={!canEdit}
                                value={row.kapTerpasangLd}
                                onChange={(e) => {
                                  const next = [...he.sub3UnitIntakeRows];
                                  next[idx] = { ...row, kapTerpasangLd: num(e.target.value) };
                                  updateHasil({ sub3UnitIntakeRows: next });
                                }}
                                className="w-full text-right border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="text"
                                disabled={!canEdit}
                                value={row.sumberAirBaku}
                                onChange={(e) => {
                                  const next = [...he.sub3UnitIntakeRows];
                                  next[idx] = { ...row, sumberAirBaku: e.target.value };
                                  updateHasil({ sub3UnitIntakeRows: next });
                                }}
                                className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="number"
                                step="0.01"
                                disabled={!canEdit}
                                value={row.realLd}
                                onChange={(e) => {
                                  const next = [...he.sub3UnitIntakeRows];
                                  next[idx] = { ...row, realLd: num(e.target.value) };
                                  updateHasil({ sub3UnitIntakeRows: next });
                                }}
                                className="w-full text-right border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="text"
                                disabled={!canEdit}
                                value={row.ipaTujuan}
                                onChange={(e) => {
                                  const next = [...he.sub3UnitIntakeRows];
                                  next[idx] = { ...row, ipaTujuan: e.target.value };
                                  updateHasil({ sub3UnitIntakeRows: next });
                                }}
                                className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="number"
                                step="0.01"
                                disabled={!canEdit}
                                value={row.ipaKapTerpasangLd}
                                onChange={(e) => {
                                  const next = [...he.sub3UnitIntakeRows];
                                  next[idx] = { ...row, ipaKapTerpasangLd: num(e.target.value) };
                                  updateHasil({ sub3UnitIntakeRows: next });
                                }}
                                className="w-full text-right border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="number"
                                step="0.01"
                                disabled={!canEdit}
                                value={row.ipaKapRiilLd}
                                onChange={(e) => {
                                  const next = [...he.sub3UnitIntakeRows];
                                  next[idx] = { ...row, ipaKapRiilLd: num(e.target.value) };
                                  updateHasil({ sub3UnitIntakeRows: next });
                                }}
                                className="w-full text-right border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            {canEdit && (
                              <td className="p-1 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateHasil({
                                      sub3UnitIntakeRows: he.sub3UnitIntakeRows.filter((r) => r.id !== row.id),
                                    })
                                  }
                                  className="text-rose-500 p-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </details>

              <textarea
                value={he.sub3PotensiAirBakuNarasi}
                disabled={!canEdit}
                rows={2}
                onChange={(e) => updateHasil({ sub3PotensiAirBakuNarasi: e.target.value })}
                className={`w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50 ${alignCls}`}
              />
            </div>

            {/* Unit Produksi */}
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <h5 className="text-xs font-bold text-slate-800">b. Unit Produksi & Pengembangan SPAM</h5>
              <details className="rounded-lg border border-slate-200 bg-slate-50/50" open>
                <summary className="cursor-pointer px-3 py-2 text-xs font-bold text-slate-800">
                  Tabel Kapasitas Produksi SPAM ({he.sub3UnitProduksiRows.length} Unit)
                </summary>
                <div className="p-3 bg-white border-t border-slate-200 space-y-2">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        const row: EvkinUnitProduksiRow = {
                          id: `prod_${Date.now()}`,
                          namaUnit: 'Unit Baru',
                          tahun: '2025',
                          terpasangLd: 0,
                          terpasangM3: 0,
                          idleSumberM3: 0,
                          riilM3: 0,
                          produksiM3: 0,
                          idleProduksiM3: 0,
                          hilangProduksiM3: 0,
                          distribusiM3: 0,
                        };
                        updateHasil({ sub3UnitProduksiRows: [...he.sub3UnitProduksiRows, row] });
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded bg-emerald-50 text-emerald-700 border border-emerald-200"
                    >
                      <Plus className="w-3 h-3" /> Tambah Unit
                    </button>
                  )}
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-y border-slate-200">
                          <th className="p-1.5 text-left">Unit SPAM</th>
                          <th className="p-1.5 w-16">Thn</th>
                          <th className="p-1.5 text-right w-20">Terp L/d</th>
                          <th className="p-1.5 text-right w-24">Terp m³</th>
                          <th className="p-1.5 text-right w-24">Riil m³</th>
                          <th className="p-1.5 text-right w-24">Produksi m³</th>
                          <th className="p-1.5 text-right w-24">Hilang m³</th>
                          <th className="p-1.5 text-right w-24">Distribusi m³</th>
                          {canEdit && <th className="p-1.5 w-8" />}
                        </tr>
                      </thead>
                      <tbody>
                        {he.sub3UnitProduksiRows.map((row, idx) => (
                          <tr key={row.id} className="border-b border-slate-100">
                            <td className="p-1">
                              <input
                                type="text"
                                disabled={!canEdit}
                                value={row.namaUnit}
                                onChange={(e) => {
                                  const next = [...he.sub3UnitProduksiRows];
                                  next[idx] = { ...row, namaUnit: e.target.value };
                                  updateHasil({ sub3UnitProduksiRows: next });
                                }}
                                className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="text"
                                disabled={!canEdit}
                                value={row.tahun}
                                onChange={(e) => {
                                  const next = [...he.sub3UnitProduksiRows];
                                  next[idx] = { ...row, tahun: e.target.value };
                                  updateHasil({ sub3UnitProduksiRows: next });
                                }}
                                className="w-full text-center border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            {(
                              [
                                'terpasangLd',
                                'terpasangM3',
                                'riilM3',
                                'produksiM3',
                                'hilangProduksiM3',
                                'distribusiM3',
                              ] as const
                            ).map((f) => (
                              <td key={f} className="p-1">
                                <input
                                  type="number"
                                  disabled={!canEdit}
                                  value={row[f]}
                                  onChange={(e) => {
                                    const next = [...he.sub3UnitProduksiRows];
                                    next[idx] = { ...row, [f]: num(e.target.value) };
                                    updateHasil({ sub3UnitProduksiRows: next });
                                  }}
                                  className="w-full text-right border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                                />
                              </td>
                            ))}
                            {canEdit && (
                              <td className="p-1 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateHasil({
                                      sub3UnitProduksiRows: he.sub3UnitProduksiRows.filter((r) => r.id !== row.id),
                                    })
                                  }
                                  className="text-rose-500 p-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </details>

              <textarea
                value={he.sub3UnitProduksiNarasi}
                disabled={!canEdit}
                rows={3}
                onChange={(e) => updateHasil({ sub3UnitProduksiNarasi: e.target.value })}
                className={`w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50 ${alignCls}`}
              />

              {/* Pengembangan SPAM */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">Realisasi Pengembangan SPAM</span>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => {
                        const row: EvkinPengembanganSpamRow = {
                          id: `dev_${Date.now()}`,
                          uraian: '',
                          nilaiRp: 0,
                        };
                        updateHasil({ sub3PengembanganRows: [...he.sub3PengembanganRows, row] });
                      }}
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded bg-emerald-50 text-emerald-700 border border-emerald-200"
                    >
                      <Plus className="w-3 h-3" /> Tambah
                    </button>
                  )}
                </div>
                {he.sub3PengembanganRows.map((row, idx) => (
                  <div key={row.id} className="flex gap-2 items-center">
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={row.uraian}
                      onChange={(e) => {
                        const next = [...he.sub3PengembanganRows];
                        next[idx] = { ...row, uraian: e.target.value };
                        updateHasil({ sub3PengembanganRows: next });
                      }}
                      className="flex-1 text-xs border border-slate-200 rounded px-2 py-1 disabled:bg-slate-50"
                    />
                    <input
                      type="number"
                      disabled={!canEdit}
                      value={row.nilaiRp}
                      onChange={(e) => {
                        const next = [...he.sub3PengembanganRows];
                        next[idx] = { ...row, nilaiRp: num(e.target.value) };
                        updateHasil({ sub3PengembanganRows: next });
                      }}
                      className="w-40 text-right text-xs border border-slate-200 rounded px-2 py-1 disabled:bg-slate-50"
                    />
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() =>
                          updateHasil({
                            sub3PengembanganRows: he.sub3PengembanganRows.filter((r) => r.id !== row.id),
                          })
                        }
                        className="text-rose-500 p-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Unit Distribusi, Reservoir, NRW Produksi, Sebaran Distribusi, Unit Pelayanan */}
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <h5 className="text-xs font-bold text-slate-800">c–d. Unit Distribusi, Reservoir, NRW Produksi & Unit Pelayanan</h5>

              <details className="rounded-lg border border-slate-200 bg-slate-50/50">
                <summary className="cursor-pointer px-3 py-2 text-xs font-bold text-slate-800">
                  Tabel Unit Distribusi ({he.sub3UnitDistribusiRows.length} Baris) & Daftar Reservoir ({he.sub3ReservoirRows.length} Baris)
                </summary>
                <div className="p-3 bg-white border-t border-slate-200 space-y-4">
                  {/* Unit Distribusi */}
                  <div className="overflow-x-auto max-h-64 overflow-y-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-y border-slate-200">
                          <th className="p-1.5 text-left">Unit Distribusi</th>
                          <th className="p-1.5 text-left">Reservoir</th>
                          <th className="p-1.5 text-right w-16">Unit</th>
                          <th className="p-1.5 text-right w-20">Kap m³</th>
                          <th className="p-1.5 text-left">Area Lokasi</th>
                          <th className="p-1.5 text-right w-20">SR</th>
                          <th className="p-1.5 text-right w-24">NRW m³</th>
                          {canEdit && <th className="p-1.5 w-8" />}
                        </tr>
                      </thead>
                      <tbody>
                        {he.sub3UnitDistribusiRows.map((row: EvkinUnitDistribusiRow, idx) => (
                          <tr key={row.id} className="border-b border-slate-100">
                            <td className="p-1">
                              <input
                                type="text"
                                disabled={!canEdit}
                                value={row.unitDistribusi}
                                onChange={(e) => {
                                  const next = [...he.sub3UnitDistribusiRows];
                                  next[idx] = { ...row, unitDistribusi: e.target.value };
                                  updateHasil({ sub3UnitDistribusiRows: next });
                                }}
                                className="w-full border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="text"
                                disabled={!canEdit}
                                value={row.reservoirNama}
                                onChange={(e) => {
                                  const next = [...he.sub3UnitDistribusiRows];
                                  next[idx] = { ...row, reservoirNama: e.target.value };
                                  updateHasil({ sub3UnitDistribusiRows: next });
                                }}
                                className="w-full border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="number"
                                disabled={!canEdit}
                                value={row.reservoirUnit}
                                onChange={(e) => {
                                  const next = [...he.sub3UnitDistribusiRows];
                                  next[idx] = { ...row, reservoirUnit: num(e.target.value) };
                                  updateHasil({ sub3UnitDistribusiRows: next });
                                }}
                                className="w-full text-right border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="number"
                                disabled={!canEdit}
                                value={row.reservoirM3}
                                onChange={(e) => {
                                  const next = [...he.sub3UnitDistribusiRows];
                                  next[idx] = { ...row, reservoirM3: num(e.target.value) };
                                  updateHasil({ sub3UnitDistribusiRows: next });
                                }}
                                className="w-full text-right border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="text"
                                disabled={!canEdit}
                                value={row.areaLokasi}
                                onChange={(e) => {
                                  const next = [...he.sub3UnitDistribusiRows];
                                  next[idx] = { ...row, areaLokasi: e.target.value };
                                  updateHasil({ sub3UnitDistribusiRows: next });
                                }}
                                className="w-full border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="number"
                                disabled={!canEdit}
                                value={row.areaSr}
                                onChange={(e) => {
                                  const next = [...he.sub3UnitDistribusiRows];
                                  next[idx] = { ...row, areaSr: num(e.target.value) };
                                  updateHasil({ sub3UnitDistribusiRows: next });
                                }}
                                className="w-full text-right border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="number"
                                disabled={!canEdit}
                                value={row.nrwM3}
                                onChange={(e) => {
                                  const next = [...he.sub3UnitDistribusiRows];
                                  next[idx] = { ...row, nrwM3: num(e.target.value) };
                                  updateHasil({ sub3UnitDistribusiRows: next });
                                }}
                                className="w-full text-right border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            {canEdit && (
                              <td className="p-1 text-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateHasil({
                                      sub3UnitDistribusiRows: he.sub3UnitDistribusiRows.filter((r) => r.id !== row.id),
                                    })
                                  }
                                  className="text-rose-500 p-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Reservoir table */}
                  <div className="overflow-x-auto max-h-64 overflow-y-auto border-t pt-3">
                    <h6 className="text-xs font-bold text-slate-700 mb-2">Daftar Reservoir & Water Meter Induk</h6>
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-y border-slate-200">
                          <th className="p-1.5 text-left">Unit</th>
                          <th className="p-1.5 text-left">Nama Reservoir</th>
                          <th className="p-1.5 text-right w-14">Unit</th>
                          <th className="p-1.5 text-right w-20">Kap m³</th>
                          <th className="p-1.5 w-16">Thn</th>
                          <th className="p-1.5 text-left w-24">Kondisi</th>
                          <th className="p-1.5 text-right w-16">WM Unit</th>
                          <th className="p-1.5 text-left w-28">WM Kondisi</th>
                        </tr>
                      </thead>
                      <tbody>
                        {he.sub3ReservoirRows.map((row: EvkinReservoirRow, idx) => (
                          <tr key={row.id} className="border-b border-slate-100">
                            <td className="p-1 text-slate-600">{row.unitGroup}</td>
                            <td className="p-1">
                              <input
                                type="text"
                                disabled={!canEdit}
                                value={row.namaReservoir}
                                onChange={(e) => {
                                  const next = [...he.sub3ReservoirRows];
                                  next[idx] = { ...row, namaReservoir: e.target.value };
                                  updateHasil({ sub3ReservoirRows: next });
                                }}
                                className="w-full border border-slate-200 rounded px-1 py-0.5 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="number"
                                disabled={!canEdit}
                                value={row.jumlahUnit}
                                onChange={(e) => {
                                  const next = [...he.sub3ReservoirRows];
                                  next[idx] = { ...row, jumlahUnit: num(e.target.value) };
                                  updateHasil({ sub3ReservoirRows: next });
                                }}
                                className="w-full text-right border border-slate-200 rounded px-1 py-0.5 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="number"
                                disabled={!canEdit}
                                value={row.kapRiilM3}
                                onChange={(e) => {
                                  const next = [...he.sub3ReservoirRows];
                                  next[idx] = { ...row, kapRiilM3: num(e.target.value), kapTerpasangM3: num(e.target.value) };
                                  updateHasil({ sub3ReservoirRows: next });
                                }}
                                className="w-full text-right border border-slate-200 rounded px-1 py-0.5 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="text"
                                disabled={!canEdit}
                                value={row.tahun}
                                onChange={(e) => {
                                  const next = [...he.sub3ReservoirRows];
                                  next[idx] = { ...row, tahun: e.target.value };
                                  updateHasil({ sub3ReservoirRows: next });
                                }}
                                className="w-full text-center border border-slate-200 rounded px-1 py-0.5 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="text"
                                disabled={!canEdit}
                                value={row.kondisi}
                                onChange={(e) => {
                                  const next = [...he.sub3ReservoirRows];
                                  next[idx] = { ...row, kondisi: e.target.value };
                                  updateHasil({ sub3ReservoirRows: next });
                                }}
                                className="w-full border border-slate-200 rounded px-1 py-0.5 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="number"
                                disabled={!canEdit}
                                value={row.wmUnit}
                                onChange={(e) => {
                                  const next = [...he.sub3ReservoirRows];
                                  next[idx] = { ...row, wmUnit: num(e.target.value) };
                                  updateHasil({ sub3ReservoirRows: next });
                                }}
                                className="w-full text-right border border-slate-200 rounded px-1 py-0.5 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="text"
                                disabled={!canEdit}
                                value={row.wmKondisi}
                                onChange={(e) => {
                                  const next = [...he.sub3ReservoirRows];
                                  next[idx] = { ...row, wmKondisi: e.target.value };
                                  updateHasil({ sub3ReservoirRows: next });
                                }}
                                className="w-full border border-slate-200 rounded px-1 py-0.5 disabled:bg-slate-50"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </details>

              {/* NRW Produksi & Sebaran Distribusi */}
              <details className="rounded-lg border border-slate-200 bg-slate-50/50">
                <summary className="cursor-pointer px-3 py-2 text-xs font-bold text-slate-800">
                  Tabel NRW Produksi ({he.sub3NrwProduksiRows.length}) & Sebaran Distribusi ({he.sub3SebaranDistribusiRows.length} Area)
                </summary>
                <div className="p-3 bg-white border-t border-slate-200 space-y-4">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-y border-slate-200">
                          <th className="p-1.5 text-left">Kelompok NRW Produksi</th>
                          <th className="p-1.5 text-right w-36">Volume (m³)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {he.sub3NrwProduksiRows.map((row: EvkinNrwProduksiRow, idx) => (
                          <tr key={row.id} className="border-b border-slate-100">
                            <td className="p-1">
                              <input
                                type="text"
                                disabled={!canEdit}
                                value={row.kelompok}
                                onChange={(e) => {
                                  const next = [...he.sub3NrwProduksiRows];
                                  next[idx] = { ...row, kelompok: e.target.value };
                                  updateHasil({ sub3NrwProduksiRows: next });
                                }}
                                className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="number"
                                disabled={!canEdit}
                                value={row.volumeM3}
                                onChange={(e) => {
                                  const next = [...he.sub3NrwProduksiRows];
                                  next[idx] = { ...row, volumeM3: num(e.target.value) };
                                  updateHasil({ sub3NrwProduksiRows: next });
                                }}
                                className="w-full text-right border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="overflow-x-auto border-t pt-3">
                    <h6 className="text-xs font-bold text-slate-700 mb-2">Sebaran Distribusi & Cakupan Administratif</h6>
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-y border-slate-200">
                          <th className="p-1.5 text-left">Unit / Area</th>
                          <th className="p-1.5 text-right w-24">Prod m³</th>
                          <th className="p-1.5 text-right w-24">Dist m³</th>
                          <th className="p-1.5 text-right w-24">Terjual m³</th>
                          <th className="p-1.5 text-right w-24">Penduduk</th>
                          <th className="p-1.5 text-right w-24">Terlayani</th>
                        </tr>
                      </thead>
                      <tbody>
                        {he.sub3SebaranDistribusiRows.map((row: EvkinSebaranDistribusiRow, idx) => (
                          <tr key={row.id} className="border-b border-slate-100">
                            <td className="p-1 font-medium text-slate-700">{row.unitArea}</td>
                            {(
                              [
                                'volumeProduksiM3',
                                'volumeDistribusiM3',
                                'terjualM3',
                                'jiwaPenduduk',
                                'jiwaTerlayani',
                              ] as const
                            ).map((f) => (
                              <td key={f} className="p-1">
                                <input
                                  type="number"
                                  disabled={!canEdit}
                                  value={row[f]}
                                  onChange={(e) => {
                                    const next = [...he.sub3SebaranDistribusiRows];
                                    next[idx] = { ...row, [f]: num(e.target.value) };
                                    updateHasil({ sub3SebaranDistribusiRows: next });
                                  }}
                                  className="w-full text-right border border-slate-200 rounded px-1 py-0.5 disabled:bg-slate-50"
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </details>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">Narasi Unit Distribusi & NRW</label>
                <textarea
                  value={he.sub3DistribusiNarasi}
                  disabled={!canEdit}
                  rows={3}
                  onChange={(e) => updateHasil({ sub3DistribusiNarasi: e.target.value })}
                  className={`w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50 ${alignCls}`}
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">d. Narasi Unit Pelayanan (4K & Tekanan Air)</label>
                <textarea
                  value={he.sub3UnitPelayananNarasi}
                  disabled={!canEdit}
                  rows={4}
                  onChange={(e) => updateHasil({ sub3UnitPelayananNarasi: e.target.value })}
                  className={`w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50 ${alignCls}`}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: HASIL EVALUASI D.4 - D.10 */}
      {subTab === 'hasil_4_10' && (
        <div className="space-y-4">
          {/* D.4 RKA */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h4 className="text-sm font-bold text-slate-800">D.4 Penyusunan dan Pelaksanaan RKA BUMD Air Minum</h4>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">a. Penyusunan RKA</label>
              <textarea
                value={he.sub4RkaPenyusunanNarasi}
                disabled={!canEdit}
                rows={3}
                onChange={(e) => updateHasil({ sub4RkaPenyusunanNarasi: e.target.value })}
                className={`w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50 ${alignCls}`}
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200">
                    <th className="p-1.5 text-left w-36">Kelompok</th>
                    <th className="p-1.5 text-left">Uraian Pos RKA</th>
                    <th className="p-1.5 text-right w-36">Anggaran (Rp)</th>
                    <th className="p-1.5 text-right w-36">Realisasi (Rp)</th>
                    <th className="p-1.5 text-right w-32">Selisih (Rp)</th>
                    <th className="p-1.5 text-right w-20">%</th>
                  </tr>
                </thead>
                <tbody>
                  {he.sub4RkaCompareRows.map((row: EvkinRkaCompareRow, idx) => {
                    const diff = row.realisasi - row.anggaran;
                    const pct = row.anggaran !== 0 ? (diff / row.anggaran) * 100 : 0;
                    return (
                      <tr key={row.id} className="border-b border-slate-100">
                        <td className="p-1 text-slate-500 font-medium">{row.group.replace(/_/g, ' ')}</td>
                        <td className="p-1">
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={row.uraian}
                            onChange={(e) => {
                              const next = [...he.sub4RkaCompareRows];
                              next[idx] = { ...row, uraian: e.target.value };
                              updateHasil({ sub4RkaCompareRows: next });
                            }}
                            className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                          />
                        </td>
                        <td className="p-1">
                          <input
                            type="number"
                            disabled={!canEdit}
                            value={row.anggaran}
                            onChange={(e) => {
                              const next = [...he.sub4RkaCompareRows];
                              next[idx] = { ...row, anggaran: num(e.target.value) };
                              updateHasil({ sub4RkaCompareRows: next });
                            }}
                            className="w-full text-right border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                          />
                        </td>
                        <td className="p-1">
                          <input
                            type="number"
                            disabled={!canEdit}
                            value={row.realisasi}
                            onChange={(e) => {
                              const next = [...he.sub4RkaCompareRows];
                              next[idx] = { ...row, realisasi: num(e.target.value) };
                              updateHasil({ sub4RkaCompareRows: next });
                            }}
                            className="w-full text-right border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                          />
                        </td>
                        <td className={`p-1 text-right font-semibold ${diff < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                          {formatIdNumber(diff, 0)}
                        </td>
                        <td className="p-1 text-right text-slate-600">{formatIdNumber(pct, 2)}%</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">b. Narasi Pelaksanaan RKA</label>
              <textarea
                value={he.sub4RkaPelaksanaanNarasi}
                disabled={!canEdit}
                rows={3}
                onChange={(e) => updateHasil({ sub4RkaPelaksanaanNarasi: e.target.value })}
                className={`w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50 ${alignCls}`}
              />
            </div>
          </div>

          {/* D.5 Dukungan Pemda & D.6 BPYBDS */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h4 className="text-sm font-bold text-slate-800">
              D.5 Penyertaan Modal, Subsidi & Hibah Pemda | D.6 BPYBDS
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200">
                    <th className="p-1.5 text-left">Kategori</th>
                    <th className="p-1.5 text-left">Uraian & Nomor</th>
                    <th className="p-1.5 text-right w-32">Target (Rp)</th>
                    <th className="p-1.5 text-right w-32">Realisasi (Rp)</th>
                    <th className="p-1.5 text-right w-32">Sisa (Rp)</th>
                  </tr>
                </thead>
                <tbody>
                  {he.sub5DukunganPemdaRows.map((row: EvkinDukunganPemdaRow, idx) => (
                    <tr key={row.id} className="border-b border-slate-100">
                      <td className="p-1 font-medium text-slate-600">{row.kategori}</td>
                      <td className="p-1">
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={`${row.uraian}${row.nomor ? ` (${row.nomor})` : ''}`}
                          onChange={(e) => {
                            const next = [...he.sub5DukunganPemdaRows];
                            next[idx] = { ...row, uraian: e.target.value, nomor: '' };
                            updateHasil({ sub5DukunganPemdaRows: next });
                          }}
                          className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                        />
                      </td>
                      {(['target', 'realisasi', 'sisa'] as const).map((f) => (
                        <td key={f} className="p-1">
                          <input
                            type="number"
                            disabled={!canEdit}
                            value={row[f]}
                            onChange={(e) => {
                              const next = [...he.sub5DukunganPemdaRows];
                              next[idx] = { ...row, [f]: num(e.target.value) };
                              updateHasil({ sub5DukunganPemdaRows: next });
                            }}
                            className="w-full text-right border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <textarea
              value={he.sub5DukunganNarasi}
              disabled={!canEdit}
              rows={2}
              onChange={(e) => updateHasil({ sub5DukunganNarasi: e.target.value })}
              className={`w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50 ${alignCls}`}
            />
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">D.6 Narasi BPYBDS</label>
              <textarea
                value={he.sub6BpybdsNarasi}
                disabled={!canEdit}
                rows={2}
                onChange={(e) => updateHasil({ sub6BpybdsNarasi: e.target.value })}
                className={`w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50 ${alignCls}`}
              />
            </div>
          </div>

          {/* D.7 Kontribusi Fiskal, D.8 Kerja Sama, D.9 Aset & Utang */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h4 className="text-sm font-bold text-slate-800">
              D.7 Kontribusi Fiskal | D.8 Kerja Sama | D.9 Aset & Utang Pusat
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200">
                    <th className="p-1.5 text-left">Uraian Kontribusi Fiskal</th>
                    {he.sub7FiskalYears.map((yr, i) => (
                      <th key={i} className="p-1.5 text-right w-32">{yr} (Rp)</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {he.sub7FiskalRows.map((row: EvkinKontribusiFiskalRow, idx) => (
                    <tr key={row.id} className="border-b border-slate-100">
                      <td className="p-1 font-medium text-slate-700">{row.uraian}</td>
                      {(['tahunMinus3', 'tahunMinus2', 'tahunMinus1', 'tahunIni'] as const).map((f) => (
                        <td key={f} className="p-1">
                          <input
                            type="number"
                            disabled={!canEdit}
                            value={row[f]}
                            onChange={(e) => {
                              const next = [...he.sub7FiskalRows];
                              next[idx] = { ...row, [f]: num(e.target.value) };
                              updateHasil({ sub7FiskalRows: next });
                            }}
                            className="w-full text-right border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                  <tr className="bg-emerald-50/70 font-bold">
                    <td className="p-1.5 text-right">Jumlah Kontribusi Fiskal</td>
                    {(['tahunMinus3', 'tahunMinus2', 'tahunMinus1', 'tahunIni'] as const).map((f) => (
                      <td key={f} className="p-1.5 text-right">
                        {formatIdInt(he.sub7FiskalRows.reduce((s, r) => s + r[f], 0))}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
            {[
              { key: 'sub7FiskalNarasi', label: 'Narasi D.7 Kontribusi Fiskal' },
              { key: 'sub8KerjasamaNarasi', label: 'Narasi D.8 Kerja Sama Penyelenggaraan SPAM' },
              { key: 'sub9AsetUtangNarasi', label: 'Narasi D.9 Pengelolaan Aset & Penyelesaian Utang Pusat' },
            ].map((f) => (
              <div key={f.key}>
                <label className="text-xs font-semibold text-slate-700 block mb-1">{f.label}</label>
                <textarea
                  value={(he as Record<string, unknown>)[f.key] as string}
                  disabled={!canEdit}
                  rows={2}
                  onChange={(e) => updateHasil({ [f.key]: e.target.value } as Partial<EvkinBab2Data['hasilEvaluasi']>)}
                  className={`w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50 ${alignCls}`}
                />
              </div>
            ))}
          </div>

          {/* D.10 Hal-Hal Lainnya & TLR */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h4 className="text-sm font-bold text-slate-800">
              D.10 Hal-Hal Lainnya (GCG/MR/SPI, Fraud, Going Concern 5-Tahun & TLR Tahun Lalu)
            </h4>
            {[
              { key: 'sub10GcgMrSpiNarasi', label: 'a. Kualitas Penerapan GCG, Manajemen Risiko, Kepatuhan & SPI' },
              { key: 'sub10FraudNarasi', label: 'b. Identifikasi Risiko Fraud' },
            ].map((f) => (
              <div key={f.key}>
                <label className="text-xs font-semibold text-slate-700 block mb-1">{f.label}</label>
                <textarea
                  value={(he as Record<string, unknown>)[f.key] as string}
                  disabled={!canEdit}
                  rows={2}
                  onChange={(e) => updateHasil({ [f.key]: e.target.value } as Partial<EvkinBab2Data['hasilEvaluasi']>)}
                  className={`w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50 ${alignCls}`}
                />
              </div>
            ))}

            {/* Tren 5 Tahun */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-y border-slate-200">
                    <th className="p-1.5 text-left">Uraian Tren 5 Tahun</th>
                    {he.sub10GoingConcernYears.map((yr, i) => (
                      <th key={i} className="p-1.5 text-center w-24">{yr}</th>
                    ))}
                    <th className="p-1.5 text-center w-24">Simpulan</th>
                  </tr>
                </thead>
                <tbody>
                  {he.sub10Tren5TahunRows.map((row: EvkinTren5TahunRow, idx) => (
                    <tr key={row.id} className="border-b border-slate-100">
                      <td className="p-1 font-medium">{row.uraian}</td>
                      {row.values.map((val, vi) => (
                        <td key={vi} className="p-1">
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={val}
                            onChange={(e) => {
                              const next = [...he.sub10Tren5TahunRows];
                              const nextVals = [...row.values] as [string, string, string, string, string];
                              nextVals[vi] = e.target.value;
                              next[idx] = { ...row, values: nextVals };
                              updateHasil({ sub10Tren5TahunRows: next });
                            }}
                            className="w-full text-center border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                          />
                        </td>
                      ))}
                      <td className="p-1">
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={row.simpulan}
                          onChange={(e) => {
                            const next = [...he.sub10Tren5TahunRows];
                            next[idx] = { ...row, simpulan: e.target.value };
                            updateHasil({ sub10Tren5TahunRows: next });
                          }}
                          className="w-full text-center border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {[
              { key: 'sub10GoingConcernNarasi', label: 'c. Narasi Going Concern & Springate' },
              { key: 'sub10PeristiwaPentingNarasi', label: 'd. Peristiwa Penting Sampai Saat Evaluasi' },
              { key: 'sub10TlrIntro', label: 'e. Pengantar Tindak Lanjut Rekomendasi Tahun Sebelumnya' },
            ].map((f) => (
              <div key={f.key}>
                <label className="text-xs font-semibold text-slate-700 block mb-1">{f.label}</label>
                <textarea
                  value={(he as Record<string, unknown>)[f.key] as string}
                  disabled={!canEdit}
                  rows={2}
                  onChange={(e) => updateHasil({ [f.key]: e.target.value } as Partial<EvkinBab2Data['hasilEvaluasi']>)}
                  className={`w-full text-xs rounded-lg border border-slate-200 px-2.5 py-1.5 disabled:bg-slate-50 ${alignCls}`}
                />
              </div>
            ))}

            {/* TLR 15 rows */}
            <div className="space-y-2 pt-2 border-t border-slate-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">
                  Tabel Tindak Lanjut Rekomendasi Tahun Sebelumnya ({he.sub10TlrPrevRows.length} Butir)
                </span>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      const row: EvkinTlrPrevYearRow = {
                        id: `tlr_${Date.now()}`,
                        no: he.sub10TlrPrevRows.length + 1,
                        rekomendasi: '',
                        statusTl: 'Tidak',
                        uraianTl: '',
                        penyebabBelum: '',
                      };
                      updateHasil({ sub10TlrPrevRows: [...he.sub10TlrPrevRows, row] });
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold rounded bg-emerald-50 text-emerald-700 border border-emerald-200"
                  >
                    <Plus className="w-3 h-3" /> Tambah TLR
                  </button>
                )}
              </div>
              <div className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-y border-slate-200">
                      <th className="p-1.5 w-10 text-center">No</th>
                      <th className="p-1.5 text-left">Rekomendasi Tahun Lalu</th>
                      <th className="p-1.5 w-24 text-center">Status</th>
                      <th className="p-1.5 text-left">Uraian Tindak Lanjut</th>
                      <th className="p-1.5 text-left">Penyebab Belum TL</th>
                      {canEdit && <th className="p-1.5 w-8" />}
                    </tr>
                  </thead>
                  <tbody>
                    {he.sub10TlrPrevRows.map((row, idx) => (
                      <tr key={row.id} className="border-b border-slate-100">
                        <td className="p-1 text-center font-semibold text-slate-500">{idx + 1}</td>
                        <td className="p-1">
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={row.rekomendasi}
                            onChange={(e) => {
                              const next = [...he.sub10TlrPrevRows];
                              next[idx] = { ...row, rekomendasi: e.target.value };
                              updateHasil({ sub10TlrPrevRows: next });
                            }}
                            className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                          />
                        </td>
                        <td className="p-1">
                          <select
                            disabled={!canEdit}
                            value={row.statusTl}
                            onChange={(e) => {
                              const next = [...he.sub10TlrPrevRows];
                              next[idx] = { ...row, statusTl: e.target.value as EvkinTlrPrevYearRow['statusTl'] };
                              updateHasil({ sub10TlrPrevRows: next });
                            }}
                            className="w-full border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                          >
                            <option value="Ya">Ya</option>
                            <option value="Sebagian">Sebagian</option>
                            <option value="Tidak">Tidak</option>
                          </select>
                        </td>
                        <td className="p-1">
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={row.uraianTl}
                            onChange={(e) => {
                              const next = [...he.sub10TlrPrevRows];
                              next[idx] = { ...row, uraianTl: e.target.value };
                              updateHasil({ sub10TlrPrevRows: next });
                            }}
                            className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                          />
                        </td>
                        <td className="p-1">
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={row.penyebabBelum}
                            onChange={(e) => {
                              const next = [...he.sub10TlrPrevRows];
                              next[idx] = { ...row, penyebabBelum: e.target.value };
                              updateHasil({ sub10TlrPrevRows: next });
                            }}
                            className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                          />
                        </td>
                        {canEdit && (
                          <td className="p-1 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                updateHasil({
                                  sub10TlrPrevRows: he.sub10TlrPrevRows.filter((r) => r.id !== row.id),
                                })
                              }
                              className="text-rose-500 p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: CUSTOM TABLES */}
      {subTab === 'custom_tables' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-slate-800">Tabel Tambahan Kustom pada BAB II</h4>
              <p className="text-xs text-slate-500">
                Tambahkan tabel analisis pendukung khusus SPI yang akan ikut tercetak di PDF, Word, dan Excel.
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  const tbl: EvkinCustomTable = {
                    id: `ct_${Date.now()}`,
                    title: `Tabel Tambahan ${bab2.customTables.length + 1}`,
                    headers: ['No', 'Uraian', 'Keterangan'],
                    rows: [['1', '', '']],
                  };
                  onChange({ ...bab2, customTables: [...bab2.customTables, tbl] });
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800"
              >
                <Plus className="w-3.5 h-3.5" /> Buat Tabel Baru
              </button>
            )}
          </div>

          {bab2.customTables.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
              Belum ada tabel tambahan kustom. Klik &ldquo;Buat Tabel Baru&rdquo; untuk menambahkan.
            </div>
          ) : (
            bab2.customTables.map((tbl, tIdx) => (
              <div key={tbl.id} className="border border-slate-200 rounded-xl p-3 space-y-3 bg-slate-50/40">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={tbl.title}
                    onChange={(e) => {
                      const next = [...bab2.customTables];
                      next[tIdx] = { ...tbl, title: e.target.value };
                      onChange({ ...bab2, customTables: next });
                    }}
                    className="flex-1 text-xs font-bold border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
                  />
                  {canEdit && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...bab2.customTables];
                          next[tIdx] = {
                            ...tbl,
                            headers: [...tbl.headers, `Kolom ${tbl.headers.length + 1}`],
                            rows: tbl.rows.map((r) => [...r, '']),
                          };
                          onChange({ ...bab2, customTables: next });
                        }}
                        className="px-2 py-1 text-xs font-semibold rounded bg-blue-50 text-blue-700 border border-blue-200"
                      >
                        + Kolom
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...bab2.customTables];
                          next[tIdx] = {
                            ...tbl,
                            rows: [...tbl.rows, tbl.headers.map((_, ci) => (ci === 0 ? String(tbl.rows.length + 1) : ''))],
                          };
                          onChange({ ...bab2, customTables: next });
                        }}
                        className="px-2 py-1 text-xs font-semibold rounded bg-emerald-50 text-emerald-700 border border-emerald-200"
                      >
                        + Baris
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChange({ ...bab2, customTables: bab2.customTables.filter((c) => c.id !== tbl.id) })
                        }
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse bg-white">
                    <thead>
                      <tr className="bg-slate-100">
                        {tbl.headers.map((h, hIdx) => (
                          <th key={hIdx} className="p-1 border border-slate-200">
                            <input
                              type="text"
                              disabled={!canEdit}
                              value={h}
                              onChange={(e) => {
                                const next = [...bab2.customTables];
                                const headers = [...tbl.headers];
                                headers[hIdx] = e.target.value;
                                next[tIdx] = { ...tbl, headers };
                                onChange({ ...bab2, customTables: next });
                              }}
                              className="w-full font-bold bg-transparent px-1 py-0.5 focus:outline-none"
                            />
                          </th>
                        ))}
                        {canEdit && <th className="w-8 border border-slate-200" />}
                      </tr>
                    </thead>
                    <tbody>
                      {tbl.rows.map((r, rIdx) => (
                        <tr key={rIdx}>
                          {r.map((cell, cIdx) => (
                            <td key={cIdx} className="p-1 border border-slate-200">
                              <input
                                type="text"
                                disabled={!canEdit}
                                value={cell}
                                onChange={(e) => {
                                  const next = [...bab2.customTables];
                                  const rows = tbl.rows.map((rr, ri) =>
                                    ri === rIdx ? rr.map((cc, ci) => (ci === cIdx ? e.target.value : cc)) : rr
                                  );
                                  next[tIdx] = { ...tbl, rows };
                                  onChange({ ...bab2, customTables: next });
                                }}
                                className="w-full px-1 py-0.5 focus:outline-none"
                              />
                            </td>
                          ))}
                          {canEdit && (
                            <td className="p-1 border border-slate-200 text-center">
                              <button
                                type="button"
                                onClick={() => {
                                  const next = [...bab2.customTables];
                                  next[tIdx] = { ...tbl, rows: tbl.rows.filter((_, ri) => ri !== rIdx) };
                                  onChange({ ...bab2, customTables: next });
                                }}
                                className="text-rose-500"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
