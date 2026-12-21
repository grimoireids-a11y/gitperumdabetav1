import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  EvkinAccountLine,
  EvkinBebanSektorItem,
  EvkinEkuitasRow,
  EvkinLampiran1Neraca,
  EvkinLampiran2LabaRugi,
  EvkinLampiran3Ekuitas,
  EvkinLampiran4ArusKas,
  EvkinLampiran7UtangPusat,
  EvkinLampiran8PenyertaanHibah,
  EvkinLampiran8Row,
  EvkinLampiran9Bpybds,
  EvkinLampiran9Row,
  EvkinLampiran12PendapatanTarif,
  EvkinLampiran13Fcr,
  EvkinLampiran14BebanUsaha,
  EvkinTarifGolonganRow,
} from '../../types/evkin';
import {
  calculateLampiran13Fcr,
  formatIdNumber,
  formatIdCurrency,
} from '../../lib/evkinEngine';

interface EvkinLampiranKeuanganEditorProps {
  year: number;
  lampiran1: EvkinLampiran1Neraca;
  lampiran2: EvkinLampiran2LabaRugi;
  lampiran3: EvkinLampiran3Ekuitas;
  lampiran4: EvkinLampiran4ArusKas;
  lampiran7: EvkinLampiran7UtangPusat;
  lampiran8: EvkinLampiran8PenyertaanHibah;
  lampiran9: EvkinLampiran9Bpybds;
  lampiran12: EvkinLampiran12PendapatanTarif;
  lampiran13: EvkinLampiran13Fcr;
  lampiran14: EvkinLampiran14BebanUsaha;
  canEdit: boolean;
  onChange: (patch: {
    lampiran1?: EvkinLampiran1Neraca;
    lampiran2?: EvkinLampiran2LabaRugi;
    lampiran3?: EvkinLampiran3Ekuitas;
    lampiran4?: EvkinLampiran4ArusKas;
    lampiran7?: EvkinLampiran7UtangPusat;
    lampiran8?: EvkinLampiran8PenyertaanHibah;
    lampiran9?: EvkinLampiran9Bpybds;
    lampiran12?: EvkinLampiran12PendapatanTarif;
    lampiran13?: EvkinLampiran13Fcr;
    lampiran14?: EvkinLampiran14BebanUsaha;
  }) => void;
}

type FinTab = 'l1' | 'l2' | 'l3' | 'l4' | 'l7' | 'l8' | 'l9' | 'l12' | 'l13' | 'l14';

const FIN_TABS: { id: FinTab; label: string }[] = [
  { id: 'l1', label: 'Lamp. 1 Neraca' },
  { id: 'l2', label: 'Lamp. 2 Laba Rugi' },
  { id: 'l3', label: 'Lamp. 3 Ekuitas' },
  { id: 'l4', label: 'Lamp. 4 Arus Kas' },
  { id: 'l7', label: 'Lamp. 7 Utang Pusat' },
  { id: 'l8', label: 'Lamp. 8 Penyertaan & Hibah' },
  { id: 'l9', label: 'Lamp. 9 BPYBDS' },
  { id: 'l12', label: 'Lamp. 12 Pendapatan & Tarif' },
  { id: 'l13', label: 'Lamp. 13 Harga Pokok (FCR)' },
  { id: 'l14', label: 'Lamp. 14 Rincian Beban' },
];

export const EvkinLampiranKeuanganEditor: React.FC<EvkinLampiranKeuanganEditorProps> = ({
  year,
  lampiran1,
  lampiran2,
  lampiran3,
  lampiran4,
  lampiran7,
  lampiran8,
  lampiran9,
  lampiran12,
  lampiran13,
  lampiran14,
  canEdit,
  onChange,
}) => {
  const [tab, setTab] = useState<FinTab>('l1');
  const num = (v: string) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };

  // Reusable account-line table for Lampiran 1, 2, 4
  const renderAccountLinesTable = (
    title: string,
    colCurr: string,
    colPrev: string,
    lines: EvkinAccountLine[],
    onUpdateLines: (next: EvkinAccountLine[]) => void
  ) => (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
        <h4 className="text-sm font-bold text-slate-800">{title}</h4>
      </div>
      <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
        <table className="w-full text-xs border-collapse">
          <thead className="sticky top-0 bg-slate-100 z-10">
            <tr className="border-b border-slate-200 text-slate-700">
              <th className="p-2 text-left">Uraian Pos Akun</th>
              <th className="p-2 text-right w-44">{colCurr} (Rp)</th>
              <th className="p-2 text-right w-44">{colPrev} (Rp)</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, idx) => {
              const isBold = line.level <= 1 || line.isSubtotal;
              const pad =
                line.level === 0
                  ? 'pl-2'
                  : line.level === 1
                  ? 'pl-4'
                  : line.level === 2
                  ? 'pl-7'
                  : 'pl-10';
              return (
                <tr
                  key={line.id}
                  className={`border-b border-slate-100 ${
                    line.level === 0
                      ? 'bg-emerald-50/70 text-emerald-950 font-bold'
                      : line.isSubtotal
                      ? 'bg-slate-50 font-bold text-slate-900'
                      : 'hover:bg-slate-50/40'
                  }`}
                >
                  <td className={`p-1.5 ${pad} ${isBold ? 'font-bold' : 'text-slate-700'}`}>
                    {line.label}
                  </td>
                  <td className="p-1">
                    <input
                      type="number"
                      step="any"
                      disabled={!canEdit}
                      value={line.currentYear}
                      onChange={(e) => {
                        const next = [...lines];
                        next[idx] = { ...line, currentYear: num(e.target.value) };
                        onUpdateLines(next);
                      }}
                      className={`w-full text-right border border-slate-200 rounded px-2 py-1 disabled:bg-transparent ${
                        isBold ? 'font-bold' : ''
                      }`}
                    />
                  </td>
                  <td className="p-1">
                    <input
                      type="number"
                      step="any"
                      disabled={!canEdit}
                      value={line.prevYear}
                      onChange={(e) => {
                        const next = [...lines];
                        next[idx] = { ...line, prevYear: num(e.target.value) };
                        onUpdateLines(next);
                      }}
                      className={`w-full text-right border border-slate-200 rounded px-2 py-1 disabled:bg-transparent ${
                        isBold ? 'font-bold' : ''
                      }`}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  // Totals for Lampiran 8, 9, 12, 14
  const totalL8 = lampiran8.rows.reduce((s, r) => s + r.nilaiRp, 0);
  const totalL9 = lampiran9.rows.reduce((s, r) => s + r.nilaiRp, 0);
  const domRows12 = lampiran12.rows.filter((r) => r.kelompok === 'DOMESTIK');
  const nonDomRows12 = lampiran12.rows.filter((r) => r.kelompok === 'NON_DOMESTIK');
  const sumM3 = (rows: EvkinTarifGolonganRow[]) => rows.reduce((s, r) => s + r.pemakaianAirM3, 0);
  const sumRev = (rows: EvkinTarifGolonganRow[]) => rows.reduce((s, r) => s + r.pendapatanAirRp, 0);
  const sumSl = (rows: EvkinTarifGolonganRow[]) => rows.reduce((s, r) => s + r.jumlahPelanggan, 0);

  const l14Sectors: { key: EvkinBebanSektorItem['sektor']; title: string }[] = [
    { key: 'SUMBER_POMPA', title: 'Beban Instalasi Sumber / Pompa' },
    { key: 'PENGOLAHAN', title: 'Beban Instalasi Pengolahan' },
    { key: 'TRANSMISI_DISTRIBUSI', title: 'Beban Instalasi Transmisi dan Distribusi' },
    { key: 'ADM_UMUM', title: 'Beban Administrasi dan Umum' },
  ];

  return (
    <div className="space-y-4">
      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
        {FIN_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              tab === t.id
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'text-slate-700 hover:bg-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* LAMPIRAN 1: NERACA */}
      {tab === 'l1' &&
        renderAccountLinesTable(
          `Lampiran 1 — Neraca Per ${lampiran1.asOfDateCurrent} dan ${lampiran1.asOfDatePrev}`,
          lampiran1.asOfDateCurrent,
          lampiran1.asOfDatePrev,
          lampiran1.lines,
          (lines) => onChange({ lampiran1: { ...lampiran1, lines } })
        )}

      {/* LAMPIRAN 2: LABA RUGI */}
      {tab === 'l2' &&
        renderAccountLinesTable(
          `Lampiran 2 — Laporan Laba Rugi (${lampiran2.periodLabelCurrent} dan ${lampiran2.periodLabelPrev})`,
          lampiran2.periodLabelCurrent,
          lampiran2.periodLabelPrev,
          lampiran2.lines,
          (lines) => onChange({ lampiran2: { ...lampiran2, lines } })
        )}

      {/* LAMPIRAN 3: PERUBAHAN EKUITAS */}
      {tab === 'l3' && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200">
            <h4 className="text-sm font-bold text-slate-800">
              Lampiran 3 — Laporan Perubahan Ekuitas ({year - 1} dan {year})
            </h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-200">
                  <th className="p-2 text-left">Uraian</th>
                  <th className="p-2 text-right">Kekayaan Pemda</th>
                  <th className="p-2 text-right">BPYBDS</th>
                  <th className="p-2 text-right">Modal Lainnya</th>
                  <th className="p-2 text-right">Cad. Tujuan</th>
                  <th className="p-2 text-right">Cad. Umum</th>
                  <th className="p-2 text-right">Laba Ditahan</th>
                  <th className="p-2 text-right">Jumlah</th>
                </tr>
              </thead>
              <tbody>
                {lampiran3.rows.map((row: EvkinEkuitasRow, idx) => {
                  const total =
                    row.kekayaanPemda +
                    row.bpybds +
                    row.modalLainnya +
                    row.cadanganTujuan +
                    row.cadanganUmum +
                    row.saldoLabaDitahan;
                  return (
                    <tr
                      key={row.id}
                      className={`border-b border-slate-100 ${
                        row.isEnding ? 'bg-emerald-50/70 font-bold' : ''
                      }`}
                    >
                      <td className="p-1.5 font-medium">
                        <span className="text-[10px] text-slate-400 mr-1">
                          [{row.yearGroup === 'PREV' ? year - 1 : year}]
                        </span>
                        {row.uraian}
                      </td>
                      {(
                        [
                          'kekayaanPemda',
                          'bpybds',
                          'modalLainnya',
                          'cadanganTujuan',
                          'cadanganUmum',
                          'saldoLabaDitahan',
                        ] as const
                      ).map((f) => (
                        <td key={f} className="p-1">
                          <input
                            type="number"
                            disabled={!canEdit}
                            value={row[f]}
                            onChange={(e) => {
                              const next = [...lampiran3.rows];
                              next[idx] = { ...row, [f]: num(e.target.value) };
                              onChange({ lampiran3: { rows: next } });
                            }}
                            className="w-28 text-right border border-slate-200 rounded px-1.5 py-1 disabled:bg-transparent"
                          />
                        </td>
                      ))}
                      <td className="p-1.5 text-right font-bold text-slate-900">
                        {formatIdNumber(total, 2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LAMPIRAN 4: ARUS KAS */}
      {tab === 'l4' &&
        renderAccountLinesTable(
          `Lampiran 4 — Laporan Arus Kas Tahun ${year} dan ${year - 1}`,
          String(year),
          String(year - 1),
          lampiran4.lines,
          (lines) => onChange({ lampiran4: { lines } })
        )}

      {/* LAMPIRAN 7: UTANG PUSAT */}
      {tab === 'l7' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <h4 className="text-sm font-bold text-slate-800">
            Lampiran 7 — Ringkasan Penyelesaian Hutang kepada Pemerintah Pusat
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Posisi Sampai Tanggal</label>
              <input
                type="text"
                disabled={!canEdit}
                value={lampiran7.posisiTanggal}
                onChange={(e) => onChange({ lampiran7: { ...lampiran7, posisiTanggal: e.target.value } })}
                className="w-full text-xs border border-slate-200 rounded-lg px-3 py-1.5 disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Pokok Hutang (Rp)</label>
              <input
                type="number"
                disabled={!canEdit}
                value={lampiran7.pokokHutang}
                onChange={(e) => onChange({ lampiran7: { ...lampiran7, pokokHutang: num(e.target.value) } })}
                className="w-full text-xs text-right border border-slate-200 rounded-lg px-3 py-1.5 disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Bunga (Rp)</label>
              <input
                type="number"
                disabled={!canEdit}
                value={lampiran7.bunga}
                onChange={(e) => onChange({ lampiran7: { ...lampiran7, bunga: num(e.target.value) } })}
                className="w-full text-xs text-right border border-slate-200 rounded-lg px-3 py-1.5 disabled:bg-slate-50"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Tunggakan Pokok (Rp)</label>
              <input
                type="number"
                disabled={!canEdit}
                value={lampiran7.tunggakanPokok}
                onChange={(e) => onChange({ lampiran7: { ...lampiran7, tunggakanPokok: num(e.target.value) } })}
                className="w-full text-xs text-right border border-slate-200 rounded-lg px-3 py-1.5 disabled:bg-slate-50"
              />
            </div>
          </div>
          <div className="p-3 bg-emerald-50 rounded-lg border border-emerald-200 flex items-center justify-between">
            <span className="text-xs font-bold text-emerald-900">Jumlah Hutang kepada Pemerintah Pusat</span>
            <span className="text-sm font-extrabold text-emerald-900">
              {formatIdCurrency(lampiran7.pokokHutang + lampiran7.bunga + lampiran7.tunggakanPokok, 2)}
            </span>
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-1">Catatan</label>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={lampiran7.catatan}
              onChange={(e) => onChange({ lampiran7: { ...lampiran7, catatan: e.target.value } })}
              className="w-full text-xs border border-slate-200 rounded-lg px-3 py-1.5 disabled:bg-slate-50"
            />
          </div>
        </div>
      )}

      {/* LAMPIRAN 8: PENYERTAAN MODAL & HIBAH */}
      {tab === 'l8' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-slate-800">
                Lampiran 8 — Penyertaan Modal, Subsidi & Hibah Pemerintah ({lampiran8.rows.length} Item)
              </h4>
              <p className="text-xs text-slate-500">Total Kumulatif: {formatIdCurrency(totalL8, 2)}</p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  const row: EvkinLampiran8Row = {
                    id: `l8_${Date.now()}`,
                    jenisPemberian: 'Penyertaan Modal',
                    namaPemberi: 'Pemerintah Kabupaten',
                    uraianAset: '',
                    lokasi: 'Kabupaten Pasaman',
                    tahunPerolehan: year,
                    nilaiRp: 0,
                    sumberDana: 'APBD Kab',
                    unitPemberi: 'Pemerintah Kabupaten Pasaman',
                    keterangan: 'Dimanfaatkan',
                  };
                  onChange({ lampiran8: { rows: [...lampiran8.rows, row] } });
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Item
              </button>
            )}
          </div>
          <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 bg-slate-100">
                <tr className="border-b border-slate-200">
                  <th className="p-1.5 w-8">No</th>
                  <th className="p-1.5 w-32 text-left">Jenis</th>
                  <th className="p-1.5 text-left">Uraian Aset</th>
                  <th className="p-1.5 w-28 text-left">Lokasi</th>
                  <th className="p-1.5 w-16 text-center">Thn</th>
                  <th className="p-1.5 w-36 text-right">Nilai (Rp)</th>
                  <th className="p-1.5 w-40 text-left">Keterangan</th>
                  {canEdit && <th className="p-1.5 w-8" />}
                </tr>
              </thead>
              <tbody>
                {lampiran8.rows.map((row, idx) => (
                  <tr key={row.id} className="border-b border-slate-100">
                    <td className="p-1 text-center text-slate-500">{idx + 1}</td>
                    <td className="p-1">
                      <select
                        disabled={!canEdit}
                        value={row.jenisPemberian}
                        onChange={(e) => {
                          const next = [...lampiran8.rows];
                          next[idx] = { ...row, jenisPemberian: e.target.value as EvkinLampiran8Row['jenisPemberian'] };
                          onChange({ lampiran8: { rows: next } });
                        }}
                        className="w-full border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                      >
                        <option value="Penyertaan Modal">Penyertaan Modal</option>
                        <option value="Hibah">Hibah</option>
                        <option value="Subsidi">Subsidi</option>
                      </select>
                    </td>
                    <td className="p-1">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={row.uraianAset}
                        onChange={(e) => {
                          const next = [...lampiran8.rows];
                          next[idx] = { ...row, uraianAset: e.target.value };
                          onChange({ lampiran8: { rows: next } });
                        }}
                        className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                      />
                    </td>
                    <td className="p-1">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={row.lokasi}
                        onChange={(e) => {
                          const next = [...lampiran8.rows];
                          next[idx] = { ...row, lokasi: e.target.value };
                          onChange({ lampiran8: { rows: next } });
                        }}
                        className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                      />
                    </td>
                    <td className="p-1">
                      <input
                        type="number"
                        disabled={!canEdit}
                        value={row.tahunPerolehan}
                        onChange={(e) => {
                          const next = [...lampiran8.rows];
                          next[idx] = { ...row, tahunPerolehan: num(e.target.value) };
                          onChange({ lampiran8: { rows: next } });
                        }}
                        className="w-full text-center border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                      />
                    </td>
                    <td className="p-1">
                      <input
                        type="number"
                        disabled={!canEdit}
                        value={row.nilaiRp}
                        onChange={(e) => {
                          const next = [...lampiran8.rows];
                          next[idx] = { ...row, nilaiRp: num(e.target.value) };
                          onChange({ lampiran8: { rows: next } });
                        }}
                        className="w-full text-right border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                      />
                    </td>
                    <td className="p-1">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={row.keterangan}
                        onChange={(e) => {
                          const next = [...lampiran8.rows];
                          next[idx] = { ...row, keterangan: e.target.value };
                          onChange({ lampiran8: { rows: next } });
                        }}
                        className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                      />
                    </td>
                    {canEdit && (
                      <td className="p-1 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            onChange({ lampiran8: { rows: lampiran8.rows.filter((r) => r.id !== row.id) } })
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
      )}

      {/* LAMPIRAN 9: BPYBDS */}
      {tab === 'l9' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-sm font-bold text-slate-800">
                Lampiran 9 — Daftar BPYBDS ({lampiran9.rows.length} Paket)
              </h4>
              <p className="text-xs text-slate-500">Total BPYBDS: {formatIdCurrency(totalL9, 2)}</p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  const row: EvkinLampiran9Row = {
                    id: `l9_${Date.now()}`,
                    balanceSheetStatus: 'ON',
                    jenisPemberian: 'Penyertaan Modal',
                    namaPemberi: 'Pemerintah Pusat',
                    uraianAset: '',
                    satuan: 'Paket',
                    jumlah: 1,
                    lokasi: 'Kabupaten Pasaman',
                    tahunPerolehan: year,
                    nilaiRp: 0,
                    sumberDana: 'APBN',
                    unitPemberi: 'Pemerintah Pusat',
                    digunakan: true,
                    keterangan: 'Dimanfaatkan',
                  };
                  onChange({ lampiran9: { rows: [...lampiran9.rows, row] } });
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah BPYBDS
              </button>
            )}
          </div>
          <div className="overflow-x-auto max-h-[480px] overflow-y-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 bg-slate-100">
                <tr className="border-b border-slate-200">
                  <th className="p-1.5 w-8">No</th>
                  <th className="p-1.5 text-left">Uraian Barang / Aset</th>
                  <th className="p-1.5 w-28 text-left">Lokasi</th>
                  <th className="p-1.5 w-16 text-center">Thn</th>
                  <th className="p-1.5 w-36 text-right">Nilai (Rp)</th>
                  <th className="p-1.5 w-20 text-center">Neraca</th>
                  <th className="p-1.5 w-20 text-center">Dipakai</th>
                  {canEdit && <th className="p-1.5 w-8" />}
                </tr>
              </thead>
              <tbody>
                {lampiran9.rows.map((row, idx) => (
                  <tr key={row.id} className="border-b border-slate-100">
                    <td className="p-1 text-center text-slate-500">{idx + 1}</td>
                    <td className="p-1">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={row.uraianAset}
                        onChange={(e) => {
                          const next = [...lampiran9.rows];
                          next[idx] = { ...row, uraianAset: e.target.value };
                          onChange({ lampiran9: { rows: next } });
                        }}
                        className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                      />
                    </td>
                    <td className="p-1">
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={row.lokasi}
                        onChange={(e) => {
                          const next = [...lampiran9.rows];
                          next[idx] = { ...row, lokasi: e.target.value };
                          onChange({ lampiran9: { rows: next } });
                        }}
                        className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                      />
                    </td>
                    <td className="p-1">
                      <input
                        type="number"
                        disabled={!canEdit}
                        value={row.tahunPerolehan}
                        onChange={(e) => {
                          const next = [...lampiran9.rows];
                          next[idx] = { ...row, tahunPerolehan: num(e.target.value) };
                          onChange({ lampiran9: { rows: next } });
                        }}
                        className="w-full text-center border border-slate-200 rounded px-1 py-1 disabled:bg-slate-50"
                      />
                    </td>
                    <td className="p-1">
                      <input
                        type="number"
                        step="any"
                        disabled={!canEdit}
                        value={row.nilaiRp}
                        onChange={(e) => {
                          const next = [...lampiran9.rows];
                          next[idx] = { ...row, nilaiRp: num(e.target.value) };
                          onChange({ lampiran9: { rows: next } });
                        }}
                        className="w-full text-right border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                      />
                    </td>
                    <td className="p-1 text-center">
                      <select
                        disabled={!canEdit}
                        value={row.balanceSheetStatus}
                        onChange={(e) => {
                          const next = [...lampiran9.rows];
                          next[idx] = { ...row, balanceSheetStatus: e.target.value as 'ON' | 'OFF' };
                          onChange({ lampiran9: { rows: next } });
                        }}
                        className="border border-slate-200 rounded px-1 py-0.5 disabled:bg-slate-50"
                      >
                        <option value="ON">ON</option>
                        <option value="OFF">OFF</option>
                      </select>
                    </td>
                    <td className="p-1 text-center">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={row.digunakan}
                        onChange={(e) => {
                          const next = [...lampiran9.rows];
                          next[idx] = { ...row, digunakan: e.target.checked };
                          onChange({ lampiran9: { rows: next } });
                        }}
                      />
                    </td>
                    {canEdit && (
                      <td className="p-1 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            onChange({ lampiran9: { rows: lampiran9.rows.filter((r) => r.id !== row.id) } })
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
      )}

      {/* LAMPIRAN 12: PENDAPATAN AIR & TARIF */}
      {tab === 'l12' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-bold text-slate-800">
              Lampiran 12 — Pendapatan Air, Tarif & Pemakaian Rata-Rata
            </h4>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-600">Rata-rata jiwa/KK (BPS):</span>
              <input
                type="number"
                step="0.01"
                disabled={!canEdit}
                value={lampiran12.rataJiwaPerKk}
                onChange={(e) => onChange({ lampiran12: { ...lampiran12, rataJiwaPerKk: num(e.target.value) } })}
                className="w-20 text-right border border-slate-200 rounded px-2 py-1 disabled:bg-slate-50"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 border-y border-slate-200">
                  <th className="p-2 text-left">Kelompok / Golongan Tarif</th>
                  <th className="p-2 text-right w-32">Pemakaian (m³)</th>
                  <th className="p-2 text-right w-36">Pendapatan Air (Rp)</th>
                  <th className="p-2 text-right w-28">Tarif Rata² (Rp/m³)</th>
                  <th className="p-2 text-right w-24">Pelanggan (SL)</th>
                  <th className="p-2 text-right w-28">m³/SL/Thn</th>
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    { label: 'A. Pelanggan Domestik', rows: domRows12 },
                    { label: 'B. Pelanggan Non Domestik', rows: nonDomRows12 },
                  ] as const
                ).map((grp) => {
                  const subM3 = sumM3(grp.rows);
                  const subRev = sumRev(grp.rows);
                  const subSl = sumSl(grp.rows);
                  return (
                    <React.Fragment key={grp.label}>
                      <tr className="bg-emerald-50/70 font-bold text-emerald-900">
                        <td colSpan={6} className="p-2">{grp.label}</td>
                      </tr>
                      {grp.rows.map((row) => {
                        const globalIdx = lampiran12.rows.findIndex((r) => r.id === row.id);
                        const avgTarif = row.pemakaianAirM3 > 0 ? row.pendapatanAirRp / row.pemakaianAirM3 : 0;
                        const avgUse = row.jumlahPelanggan > 0 ? row.pemakaianAirM3 / row.jumlahPelanggan : 0;
                        return (
                          <tr key={row.id} className="border-b border-slate-100">
                            <td className="p-1.5 pl-4 font-medium text-slate-700">{row.namaGolongan}</td>
                            <td className="p-1">
                              <input
                                type="number"
                                disabled={!canEdit}
                                value={row.pemakaianAirM3}
                                onChange={(e) => {
                                  const next = [...lampiran12.rows];
                                  next[globalIdx] = { ...row, pemakaianAirM3: num(e.target.value) };
                                  onChange({ lampiran12: { ...lampiran12, rows: next } });
                                }}
                                className="w-full text-right border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1">
                              <input
                                type="number"
                                disabled={!canEdit}
                                value={row.pendapatanAirRp}
                                onChange={(e) => {
                                  const next = [...lampiran12.rows];
                                  next[globalIdx] = { ...row, pendapatanAirRp: num(e.target.value) };
                                  onChange({ lampiran12: { ...lampiran12, rows: next } });
                                }}
                                className="w-full text-right border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1.5 text-right text-slate-700">
                              {row.pemakaianAirM3 > 0 ? formatIdNumber(avgTarif, 2) : '~'}
                            </td>
                            <td className="p-1">
                              <input
                                type="number"
                                disabled={!canEdit}
                                value={row.jumlahPelanggan}
                                onChange={(e) => {
                                  const next = [...lampiran12.rows];
                                  next[globalIdx] = { ...row, jumlahPelanggan: num(e.target.value) };
                                  onChange({ lampiran12: { ...lampiran12, rows: next } });
                                }}
                                className="w-full text-right border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                              />
                            </td>
                            <td className="p-1.5 text-right text-slate-700">
                              {row.jumlahPelanggan > 0 ? formatIdNumber(avgUse, 2) : '~'}
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="bg-slate-50 font-bold">
                        <td className="p-2 text-right">Sub Jumlah</td>
                        <td className="p-2 text-right">{formatIdNumber(subM3, 2)}</td>
                        <td className="p-2 text-right">{formatIdNumber(subRev, 2)}</td>
                        <td className="p-2 text-right">{subM3 > 0 ? formatIdNumber(subRev / subM3, 2) : '~'}</td>
                        <td className="p-2 text-right">{formatIdNumber(subSl, 0)}</td>
                        <td className="p-2 text-right">{subSl > 0 ? formatIdNumber(subM3 / subSl, 2) : '~'}</td>
                      </tr>
                    </React.Fragment>
                  );
                })}
                {(() => {
                  const totM3 = sumM3(lampiran12.rows);
                  const totRev = sumRev(lampiran12.rows);
                  const totSl = sumSl(lampiran12.rows);
                  return (
                    <tr className="bg-slate-900 text-white font-bold">
                      <td className="p-2 text-right">TOTAL KESELURUHAN</td>
                      <td className="p-2 text-right">{formatIdNumber(totM3, 2)}</td>
                      <td className="p-2 text-right">{formatIdNumber(totRev, 2)}</td>
                      <td className="p-2 text-right">{totM3 > 0 ? formatIdNumber(totRev / totM3, 2) : '0,00'}</td>
                      <td className="p-2 text-right">{formatIdNumber(totSl, 0)}</td>
                      <td className="p-2 text-right">{totSl > 0 ? formatIdNumber(totM3 / totSl, 2) : '0,00'}</td>
                    </tr>
                  );
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LAMPIRAN 13: STRUKTUR HARGA POKOK / FCR */}
      {tab === 'l13' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-3.5">
              <div className="text-xs text-slate-500 font-semibold">Tarif Air Rata-Rata</div>
              <div className="text-xl font-extrabold text-slate-900 mt-1">
                {formatIdCurrency(lampiran13.tarifRataRata, 2)}/m³
              </div>
              <div className="text-[11px] text-slate-500">
                Pendapatan / Volume Terjual ({formatIdNumber(lampiran13.volumeAirDijual, 0)} m³)
              </div>
            </div>
            <div className="bg-emerald-50 rounded-xl border border-emerald-200 p-3.5">
              <div className="text-xs text-emerald-700 font-semibold">
                HPP (NRW Standar {lampiran13.nrwStandarPct}%)
              </div>
              <div className="text-xl font-extrabold text-emerald-900 mt-1">
                {formatIdCurrency(lampiran13.hppNrwStandar, 2)}/m³
              </div>
              <div className="text-xs font-bold text-emerald-700">
                Rasio FCR: {formatIdNumber(lampiran13.rasioFcrStandarPct, 2)}% (Selisih: {formatIdCurrency(lampiran13.selisihNrwStandar, 2)})
              </div>
            </div>
            <div className="bg-blue-50 rounded-xl border border-blue-200 p-3.5">
              <div className="text-xs text-blue-700 font-semibold">
                HPP (NRW Riil {formatIdNumber(lampiran13.nrwRiilPct, 2)}%)
              </div>
              <div className="text-xl font-extrabold text-blue-900 mt-1">
                {formatIdCurrency(lampiran13.hppNrwRiil, 2)}/m³
              </div>
              <div className="text-xs font-bold text-blue-700">
                Rasio FCR: {formatIdNumber(lampiran13.rasioFcrRiilPct, 2)}% (Selisih: {formatIdCurrency(lampiran13.selisihNrwRiil, 2)})
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
              <h4 className="text-sm font-bold text-slate-800">Komponen Beban Usaha / Operasional</h4>
              {lampiran13.bebanItems.map((item, idx) => (
                <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-700 flex-1">{item.uraian}</span>
                  <input
                    type="number"
                    disabled={!canEdit}
                    value={item.nilaiRp}
                    onChange={(e) => {
                      const bebanItems = [...lampiran13.bebanItems];
                      bebanItems[idx] = { ...item, nilaiRp: num(e.target.value) };
                      onChange({ lampiran13: calculateLampiran13Fcr({ ...lampiran13, bebanItems }) });
                    }}
                    className="w-40 text-right border border-slate-200 rounded px-2 py-1 disabled:bg-slate-50"
                  />
                </div>
              ))}
              <div className="pt-2 border-t border-slate-200 flex items-center justify-between text-xs font-extrabold text-slate-900">
                <span>Jumlah Beban Usaha / Operasional</span>
                <span>{formatIdCurrency(lampiran13.totalBebanUsaha, 2)}</span>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
              <h4 className="text-sm font-bold text-slate-800">Parameter Volume & Pendapatan FCR</h4>
              {(
                [
                  { key: 'pendapatanAir', label: 'Pendapatan Air (Rp)' },
                  { key: 'volumeProduksiAir', label: 'Volume Produksi Air (m³)' },
                  { key: 'volumeDidistribusikan', label: 'Volume Air Didistribusikan (m³)' },
                  { key: 'volumeAirDijual', label: 'Volume Air yang Dijual (m³)' },
                  { key: 'nrwStandarPct', label: 'NRW Standar (%)' },
                ] as const
              ).map((f) => (
                <div key={f.key} className="flex items-center justify-between gap-2 text-xs">
                  <label className="font-semibold text-slate-700">{f.label}</label>
                  <input
                    type="number"
                    step="any"
                    disabled={!canEdit}
                    value={lampiran13[f.key]}
                    onChange={(e) =>
                      onChange({
                        lampiran13: calculateLampiran13Fcr({ ...lampiran13, [f.key]: num(e.target.value) }),
                      })
                    }
                    className="w-44 text-right border border-slate-200 rounded px-2 py-1 disabled:bg-slate-50"
                  />
                </div>
              ))}
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-600">NRW Distribusi (m³)</span>
                  <span className="font-bold">{formatIdNumber(lampiran13.nrwM3, 2)} m³</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">% NRW Riil</span>
                  <span className="font-bold">{formatIdNumber(lampiran13.nrwRiilPct, 2)}%</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* LAMPIRAN 14: RINCIAN BEBAN USAHA 4 SEKTOR */}
      {tab === 'l14' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-800">
              Lampiran 14 — Rincian Beban Usaha per Sektor (4 Sektor)
            </h4>
            <span className="text-xs font-extrabold text-emerald-800 bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-200">
              Total Beban Operasional:{' '}
              {formatIdCurrency(lampiran14.items.reduce((s, i) => s + i.nilaiRp, 0), 2)}
            </span>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {l14Sectors.map((sec) => {
              const items = lampiran14.items.filter((i) => i.sektor === sec.key);
              const sub = items.reduce((s, i) => s + i.nilaiRp, 0);
              return (
                <div key={sec.key} className="border border-slate-200 rounded-xl p-3 space-y-2">
                  <h5 className="text-xs font-bold text-emerald-900 bg-emerald-50 px-2.5 py-1.5 rounded-lg">
                    {sec.title}
                  </h5>
                  {items.map((item) => {
                    const globalIdx = lampiran14.items.findIndex((x) => x.id === item.id);
                    return (
                      <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-700 flex-1">{item.uraian}</span>
                        <input
                          type="number"
                          disabled={!canEdit}
                          value={item.nilaiRp}
                          onChange={(e) => {
                            const next = [...lampiran14.items];
                            next[globalIdx] = { ...item, nilaiRp: num(e.target.value) };
                            onChange({ lampiran14: { items: next } });
                          }}
                          className="w-36 text-right border border-slate-200 rounded px-2 py-1 disabled:bg-slate-50"
                        />
                      </div>
                    );
                  })}
                  <div className="pt-2 border-t border-slate-200 flex justify-between text-xs font-bold text-slate-900">
                    <span>Sub Jumlah</span>
                    <span>{formatIdCurrency(sub, 2)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
