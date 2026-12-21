import React, { useState } from 'react';
import { Plus, Trash2, AlertTriangle, CheckCircle2 } from 'lucide-react';
import {
  EvkinLampiran10Cakupan,
  EvkinLampiran11KualitasAir,
  EvkinLampiran15ManajerialTeknis,
  EvkinLampiran16Produksi,
  EvkinLampiran17Kerjasama,
  EvkinLampiran18GcgMrSpi,
  EvkinLampiran19Springate,
  EvkinKerjasamaItem,
  EvkinDiklatSertifikatRow,
  EvkinSpringateYearRow,
} from '../../types/evkin';
import {
  calculateLampiran10Cakupan,
  summarizeLampiran11,
  calculateLampiran16Produksi,
  calculateLampiran19Springate,
  formatIdNumber,
  formatIdInt,
  formatIdCurrency,
} from '../../lib/evkinEngine';

interface EvkinLampiranTeknisGcgEditorProps {
  year: number;
  lampiran10: EvkinLampiran10Cakupan;
  lampiran11: EvkinLampiran11KualitasAir;
  lampiran15: EvkinLampiran15ManajerialTeknis;
  lampiran16: EvkinLampiran16Produksi;
  lampiran17: EvkinLampiran17Kerjasama;
  lampiran18: EvkinLampiran18GcgMrSpi;
  lampiran19: EvkinLampiran19Springate;
  canEdit: boolean;
  onChange: (patch: {
    lampiran10?: EvkinLampiran10Cakupan;
    lampiran11?: EvkinLampiran11KualitasAir;
    lampiran15?: EvkinLampiran15ManajerialTeknis;
    lampiran16?: EvkinLampiran16Produksi;
    lampiran17?: EvkinLampiran17Kerjasama;
    lampiran18?: EvkinLampiran18GcgMrSpi;
    lampiran19?: EvkinLampiran19Springate;
  }) => void;
}

type TekTab = 'l10' | 'l11' | 'l15' | 'l16' | 'l17' | 'l18' | 'l19';

const TEK_TABS: { id: TekTab; label: string }[] = [
  { id: 'l10', label: 'Lamp. 10 Cakupan' },
  { id: 'l11', label: 'Lamp. 11 Kualitas Air' },
  { id: 'l15', label: 'Lamp. 15 Manajerial & Teknis' },
  { id: 'l16', label: 'Lamp. 16 Produksi & Penyebab' },
  { id: 'l17', label: 'Lamp. 17 Kerja Sama' },
  { id: 'l18', label: 'Lamp. 18 GCG, MR, SPI & SPIP' },
  { id: 'l19', label: 'Lamp. 19 Analisa Springate' },
];

const SECONDS_PER_YEAR = 31536000;
const m3ToLd = (m3: number) => (m3 * 1000) / SECONDS_PER_YEAR;

export const EvkinLampiranTeknisGcgEditor: React.FC<EvkinLampiranTeknisGcgEditorProps> = ({
  year,
  lampiran10,
  lampiran11,
  lampiran15,
  lampiran16,
  lampiran17,
  lampiran18,
  lampiran19,
  canEdit,
  onChange,
}) => {
  const [tab, setTab] = useState<TekTab>('l10');
  const [l15Sub, setL15Sub] = useState<'manajerial' | 'diklat' | 'teknis' | 'status'>('manajerial');
  const num = (v: string) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };

  const l11Summary = summarizeLampiran11(lampiran11);
  const avgSpip =
    lampiran18.spipSubElements.length > 0
      ? lampiran18.spipSubElements.reduce((s, e) => s + e.level, 0) / lampiran18.spipSubElements.length
      : 0;

  return (
    <div className="space-y-4">
      {/* Sub-tabs */}
      <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
        {TEK_TABS.map((t) => (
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

      {/* LAMPIRAN 10: CAKUPAN PELAYANAN & SEBARAN KECAMATAN */}
      {tab === 'l10' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-800">I. Cakupan Pelayanan Administratif</h4>
                <span className="text-sm font-extrabold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                  {formatIdNumber(lampiran10.cakupanAdminPct, 2)}%
                </span>
              </div>
              {(
                [
                  { key: 'pendudukAdmin', label: 'Jumlah Penduduk Wilayah Administratif' },
                  { key: 'kkAdmin', label: 'Jumlah KK Wilayah Administratif' },
                  { key: 'kecDilayani', label: 'Jumlah Kecamatan Dilayani' },
                  { key: 'kecTotalAdmin', label: 'Jumlah Total Kecamatan Administratif' },
                ] as const
              ).map((f) => (
                <div key={f.key} className="flex items-center justify-between text-xs gap-2">
                  <label className="text-slate-600">{f.label}</label>
                  <input
                    type="number"
                    disabled={!canEdit}
                    value={lampiran10[f.key]}
                    onChange={(e) =>
                      onChange({
                        lampiran10: calculateLampiran10Cakupan({ ...lampiran10, [f.key]: num(e.target.value) }),
                      })
                    }
                    className="w-32 text-right border border-slate-200 rounded px-2 py-1 disabled:bg-slate-50"
                  />
                </div>
              ))}
              <div className="text-xs bg-slate-50 p-2.5 rounded-lg flex justify-between">
                <span>Jiwa Terlayani Administratif (Rata² {formatIdNumber(lampiran10.rataJiwaAdmin, 3)} jiwa/KK)</span>
                <span className="font-bold">{formatIdInt(lampiran10.jiwaTerlayaniAdmin)} jiwa</span>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-800">II. Cakupan Pelayanan Teknis & Pelanggan Domestik</h4>
                <span className="text-sm font-extrabold text-blue-700 bg-blue-50 px-2.5 py-1 rounded-lg border border-blue-200">
                  {formatIdNumber(lampiran10.cakupanTeknisPct, 2)}%
                </span>
              </div>
              {(
                [
                  { key: 'pendudukTeknis', label: 'Jumlah Penduduk Wilayah Pelayanan Teknis' },
                  { key: 'kkTeknis', label: 'Jumlah KK Wilayah Pelayanan Teknis' },
                  { key: 'pelangganRumahTangga', label: 'Pelanggan Rumah Tangga (SL)' },
                  { key: 'pelangganNiagaKecilMenengah', label: 'Pelanggan Niaga Kecil + Menengah (SL)' },
                  { key: 'pelangganTidakAktifDomestik', label: 'Pelanggan Tidak Aktif Domestik (SL)' },
                ] as const
              ).map((f) => (
                <div key={f.key} className="flex items-center justify-between text-xs gap-2">
                  <label className="text-slate-600">{f.label}</label>
                  <input
                    type="number"
                    disabled={!canEdit}
                    value={lampiran10[f.key]}
                    onChange={(e) =>
                      onChange({
                        lampiran10: calculateLampiran10Cakupan({ ...lampiran10, [f.key]: num(e.target.value) }),
                      })
                    }
                    className="w-32 text-right border border-slate-200 rounded px-2 py-1 disabled:bg-slate-50"
                  />
                </div>
              ))}
              <div className="text-xs bg-slate-50 p-2.5 rounded-lg flex justify-between">
                <span>Jiwa Terlayani Teknis (Rata² {formatIdNumber(lampiran10.rataJiwaTeknis, 3)} jiwa/KK)</span>
                <span className="font-bold">{formatIdInt(lampiran10.jiwaTerlayaniTeknis)} jiwa</span>
              </div>
            </div>
          </div>

          {/* Sebaran Kecamatan */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
            <h4 className="text-sm font-bold text-slate-800">
              Sebaran Pelanggan per Kecamatan ({lampiran10.sebaranKecamatan.length} Kecamatan)
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 border-y border-slate-200">
                    <th className="p-1.5 text-left">Kode</th>
                    <th className="p-1.5 text-left">Kecamatan</th>
                    <th className="p-1.5 text-right">Dom NonAktif</th>
                    <th className="p-1.5 text-right">Dom RT</th>
                    <th className="p-1.5 text-right">Dom Niaga</th>
                    <th className="p-1.5 text-right">Sosial</th>
                    <th className="p-1.5 text-right">Niaga Bsr</th>
                    <th className="p-1.5 text-right">Lain²</th>
                    <th className="p-1.5 text-right">Total SL</th>
                  </tr>
                </thead>
                <tbody>
                  {lampiran10.sebaranKecamatan.map((row, idx) => {
                    const tot =
                      row.domNonAktif +
                      row.domRumahTangga +
                      row.domNiagaUkm +
                      row.domKomunalVertikal +
                      row.domHuTa +
                      row.nonDomNonAktif +
                      row.nonDomSosial +
                      row.nonDomNiagaBesar +
                      row.nonDomLain2;
                    return (
                      <tr key={row.id} className="border-b border-slate-100">
                        <td className="p-1 text-slate-500">{row.kode}</td>
                        <td className="p-1 font-medium text-slate-800">{row.namaKecamatan}</td>
                        {(
                          [
                            'domNonAktif',
                            'domRumahTangga',
                            'domNiagaUkm',
                            'nonDomSosial',
                            'nonDomNiagaBesar',
                            'nonDomLain2',
                          ] as const
                        ).map((f) => (
                          <td key={f} className="p-1">
                            <input
                              type="number"
                              disabled={!canEdit}
                              value={row[f]}
                              onChange={(e) => {
                                const sebaranKecamatan = [...lampiran10.sebaranKecamatan];
                                sebaranKecamatan[idx] = { ...row, [f]: num(e.target.value) };
                                onChange({ lampiran10: { ...lampiran10, sebaranKecamatan } });
                              }}
                              className="w-16 text-right border border-slate-200 rounded px-1 py-0.5 disabled:bg-slate-50"
                            />
                          </td>
                        ))}
                        <td className="p-1 text-right font-bold">{formatIdInt(tot)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* LAMPIRAN 11: KUALITAS AIR (DAFTAR 1-3, 12 BULAN) */}
      {tab === 'l11' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-slate-800">
                Lampiran 11 — Data Uji Kualitas Air Minum (Daftar 1, 2 & 3 — 12 Bulan)
              </h4>
              <p className="text-xs text-slate-500">
                Titik Sampel Minimal: {lampiran11.titikSampelMinimal} | Terambil Internal: {l11Summary.internTerambil} | MSAM: {l11Summary.internMsam} ({formatIdNumber(l11Summary.pctInternMsam, 2)}%) | MSAB: {l11Summary.internMsab} ({formatIdNumber(l11Summary.pctInternMsab, 2)}%) | TMS: {l11Summary.internTms}
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 border-y border-slate-200">
                  <th className="p-1.5 text-left">Bulan</th>
                  <th className="p-1.5 text-right w-16">Min</th>
                  <th className="p-1.5 text-right w-16">Fisik</th>
                  <th className="p-1.5 text-right w-16">Mikro</th>
                  <th className="p-1.5 text-right w-16">K.Wajib</th>
                  <th className="p-1.5 text-right w-20">Int.Ambil</th>
                  <th className="p-1.5 text-right w-16">MSAM</th>
                  <th className="p-1.5 text-right w-16">MSAB</th>
                  <th className="p-1.5 text-right w-16">TMS</th>
                  <th className="p-1.5 text-right w-20">Eks.Ambil</th>
                  <th className="p-1.5 text-right w-16">Eks.MSAM</th>
                </tr>
              </thead>
              <tbody>
                {lampiran11.bulanan.map((row, idx) => (
                  <tr key={row.bulanIndex} className="border-b border-slate-100">
                    <td className="p-1.5 font-medium text-slate-800">{row.bulanNama}</td>
                    {(
                      [
                        'sampelMinimal',
                        'fisikTerambil',
                        'mikroTerambil',
                        'kimiaWajibTerambil',
                        'internTerambil',
                        'internMsam',
                        'internMsab',
                        'internTms',
                        'externTerambil',
                        'externMsam',
                      ] as const
                    ).map((f) => (
                      <td key={f} className="p-1">
                        <input
                          type="number"
                          disabled={!canEdit}
                          value={row[f]}
                          onChange={(e) => {
                            const bulanan = [...lampiran11.bulanan];
                            bulanan[idx] = { ...row, [f]: num(e.target.value) };
                            onChange({ lampiran11: { ...lampiran11, bulanan } });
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
      )}

      {/* LAMPIRAN 15: ASPEK MANAJERIAL & TEKNIS */}
      {tab === 'l15' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
            {[
              { id: 'manajerial', label: '15.1 Aspek Manajerial & Target' },
              { id: 'diklat', label: `15.2 Diklat Sertifikat (${lampiran15.pegawaiSertifikat.length})` },
              { id: 'teknis', label: `15.3 Aspek Teknis (${lampiran15.aspekTeknisUnits.length} Unit)` },
              { id: 'status', label: `15.4 Status Pengelolaan (${lampiran15.statusPengelolaanUnits.length} Unit)` },
            ].map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setL15Sub(s.id as typeof l15Sub)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                  l15Sub === s.id
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {l15Sub === 'manajerial' && (
            <div className="space-y-4">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 border-y border-slate-200">
                    <th className="p-1.5 w-10">No</th>
                    <th className="p-1.5 text-left">Dokumen Manajerial</th>
                    <th className="p-1.5 w-32 text-left">Status / Info</th>
                    <th className="p-1.5 w-28 text-left">Masa</th>
                    <th className="p-1.5 w-40 text-left">Ket. / Tgl Penetapan</th>
                  </tr>
                </thead>
                <tbody>
                  {lampiran15.manajerialDocs.map((doc, idx) => (
                    <tr key={doc.id} className="border-b border-slate-100">
                      <td className="p-1 text-center">{doc.no}</td>
                      <td className="p-1 font-medium">{doc.uraian}</td>
                      {(['informasi', 'masa', 'keteranganPenetapan'] as const).map((f) => (
                        <td key={f} className="p-1">
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={doc[f]}
                            onChange={(e) => {
                              const manajerialDocs = [...lampiran15.manajerialDocs];
                              manajerialDocs[idx] = { ...doc, [f]: e.target.value };
                              onChange({ lampiran15: { ...lampiran15, manajerialDocs } });
                            }}
                            className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-slate-200 rounded-xl p-3 space-y-2">
                  <h5 className="text-xs font-bold text-slate-800">Target Akhir Periode Rencana Bisnis</h5>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <label className="text-slate-600">Tingkat Kesehatan</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={lampiran15.targetRenbis.tingkatKesehatan}
                      onChange={(e) =>
                        onChange({
                          lampiran15: {
                            ...lampiran15,
                            targetRenbis: { ...lampiran15.targetRenbis, tingkatKesehatan: e.target.value },
                          },
                        })
                      }
                      className="border border-slate-200 rounded px-2 py-1 text-right"
                    />
                    <label className="text-slate-600">Cakupan Admin (%)</label>
                    <input
                      type="number"
                      step="0.01"
                      disabled={!canEdit}
                      value={lampiran15.targetRenbis.cakupanAdminPct}
                      onChange={(e) =>
                        onChange({
                          lampiran15: {
                            ...lampiran15,
                            targetRenbis: { ...lampiran15.targetRenbis, cakupanAdminPct: num(e.target.value) },
                          },
                        })
                      }
                      className="border border-slate-200 rounded px-2 py-1 text-right"
                    />
                    <label className="text-slate-600">Jumlah SR Domestik</label>
                    <input
                      type="number"
                      disabled={!canEdit}
                      value={lampiran15.targetRenbis.jumlahSrDomestik}
                      onChange={(e) =>
                        onChange({
                          lampiran15: {
                            ...lampiran15,
                            targetRenbis: { ...lampiran15.targetRenbis, jumlahSrDomestik: num(e.target.value) },
                          },
                        })
                      }
                      className="border border-slate-200 rounded px-2 py-1 text-right"
                    />
                    <label className="text-slate-600">Target RPJMD Cakupan (%)</label>
                    <input
                      type="number"
                      step="0.01"
                      disabled={!canEdit}
                      value={lampiran15.targetRpjmdCakupanAdminPct}
                      onChange={(e) =>
                        onChange({
                          lampiran15: { ...lampiran15, targetRpjmdCakupanAdminPct: num(e.target.value) },
                        })
                      }
                      className="border border-slate-200 rounded px-2 py-1 text-right"
                    />
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl p-3 space-y-2">
                  <h5 className="text-xs font-bold text-slate-800">Kontribusi Fiskal & CSR (Rp)</h5>
                  {lampiran15.kontribusiFiskalItems.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between text-xs gap-2">
                      <span className="text-slate-600">{item.label}</span>
                      <input
                        type="number"
                        disabled={!canEdit}
                        value={item.nilaiRp}
                        onChange={(e) => {
                          const kontribusiFiskalItems = [...lampiran15.kontribusiFiskalItems];
                          kontribusiFiskalItems[idx] = { ...item, nilaiRp: num(e.target.value) };
                          onChange({ lampiran15: { ...lampiran15, kontribusiFiskalItems } });
                        }}
                        className="w-36 text-right border border-slate-200 rounded px-2 py-1"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {l15Sub === 'diklat' && (
            <div className="space-y-2">
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    const row: EvkinDiklatSertifikatRow = {
                      id: `dik_${Date.now()}`,
                      namaPegawai: '',
                      jabatan: '',
                      jenisPelatihan: '',
                      tahunSertifikat: year,
                      lembaga: '',
                    };
                    onChange({
                      lampiran15: {
                        ...lampiran15,
                        pegawaiSertifikat: [...lampiran15.pegawaiSertifikat, row],
                      },
                    });
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded bg-emerald-700 text-white"
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Sertifikat Diklat
                </button>
              )}
              <div className="overflow-x-auto max-h-96 overflow-y-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 bg-slate-100">
                    <tr>
                      <th className="p-1.5 w-8">No</th>
                      <th className="p-1.5 text-left">Nama Pegawai</th>
                      <th className="p-1.5 text-left">Jabatan</th>
                      <th className="p-1.5 text-left">Jenis Pelatihan</th>
                      <th className="p-1.5 w-16">Thn</th>
                      <th className="p-1.5 text-left">Lembaga</th>
                      {canEdit && <th className="p-1.5 w-8" />}
                    </tr>
                  </thead>
                  <tbody>
                    {lampiran15.pegawaiSertifikat.map((row, idx) => (
                      <tr key={row.id} className="border-b border-slate-100">
                        <td className="p-1 text-center text-slate-500">{idx + 1}</td>
                        {(['namaPegawai', 'jabatan', 'jenisPelatihan'] as const).map((f) => (
                          <td key={f} className="p-1">
                            <input
                              type="text"
                              disabled={!canEdit}
                              value={row[f]}
                              onChange={(e) => {
                                const pegawaiSertifikat = [...lampiran15.pegawaiSertifikat];
                                pegawaiSertifikat[idx] = { ...row, [f]: e.target.value };
                                onChange({ lampiran15: { ...lampiran15, pegawaiSertifikat } });
                              }}
                              className="w-full border border-slate-200 rounded px-1.5 py-0.5"
                            />
                          </td>
                        ))}
                        <td className="p-1">
                          <input
                            type="number"
                            disabled={!canEdit}
                            value={row.tahunSertifikat}
                            onChange={(e) => {
                              const pegawaiSertifikat = [...lampiran15.pegawaiSertifikat];
                              pegawaiSertifikat[idx] = { ...row, tahunSertifikat: num(e.target.value) };
                              onChange({ lampiran15: { ...lampiran15, pegawaiSertifikat } });
                            }}
                            className="w-full text-center border border-slate-200 rounded px-1 py-0.5"
                          />
                        </td>
                        <td className="p-1">
                          <input
                            type="text"
                            disabled={!canEdit}
                            value={row.lembaga}
                            onChange={(e) => {
                              const pegawaiSertifikat = [...lampiran15.pegawaiSertifikat];
                              pegawaiSertifikat[idx] = { ...row, lembaga: e.target.value };
                              onChange({ lampiran15: { ...lampiran15, pegawaiSertifikat } });
                            }}
                            className="w-full border border-slate-200 rounded px-1.5 py-0.5"
                          />
                        </td>
                        {canEdit && (
                          <td className="p-1 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                onChange({
                                  lampiran15: {
                                    ...lampiran15,
                                    pegawaiSertifikat: lampiran15.pegawaiSertifikat.filter((r) => r.id !== row.id),
                                  },
                                })
                              }
                              className="text-rose-500"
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

          {l15Sub === 'teknis' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 border-y border-slate-200">
                    <th className="p-1.5 text-left">Unit SPAM</th>
                    <th className="p-1.5 text-right">Air Baku (L/d)</th>
                    <th className="p-1.5 text-right">Transmisi (m)</th>
                    <th className="p-1.5 text-right">IPA Terp (m³)</th>
                    <th className="p-1.5 text-right">Produksi (m³)</th>
                    <th className="p-1.5 text-right">Distribusi (m³)</th>
                    <th className="p-1.5 text-right">Jam Ops</th>
                    <th className="p-1.5 text-right">Reservoir (m³)</th>
                    <th className="p-1.5 text-right">Pipa Dist (m)</th>
                  </tr>
                </thead>
                <tbody>
                  {lampiran15.aspekTeknisUnits.map((u, idx) => (
                    <tr key={u.id} className="border-b border-slate-100">
                      <td className="p-1.5 font-semibold text-slate-800">{u.namaUnit}</td>
                      {(
                        [
                          'kapAirBakuLd',
                          'transmisiPanjangM',
                          'ipaKapTerpasangM3',
                          'ipaProduksiM3',
                          'ipaVolDistM3',
                          'jamOperasi',
                          'reservoirKapM3',
                          'distribusiPanjangM',
                        ] as const
                      ).map((f) => (
                        <td key={f} className="p-1">
                          <input
                            type="number"
                            disabled={!canEdit}
                            value={u[f]}
                            onChange={(e) => {
                              const aspekTeknisUnits = [...lampiran15.aspekTeknisUnits];
                              aspekTeknisUnits[idx] = { ...u, [f]: num(e.target.value) };
                              onChange({ lampiran15: { ...lampiran15, aspekTeknisUnits } });
                            }}
                            className="w-24 text-right border border-slate-200 rounded px-1 py-0.5 disabled:bg-slate-50"
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {l15Sub === 'status' && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 border-y border-slate-200">
                    <th className="p-1.5 text-left">Unit SPAM</th>
                    <th className="p-1.5 text-center">Intake (Kelola/Kbg)</th>
                    <th className="p-1.5 text-center">Transmisi</th>
                    <th className="p-1.5 text-center">IPA</th>
                    <th className="p-1.5 text-center">Reservoir</th>
                    <th className="p-1.5 text-center">Distribusi</th>
                  </tr>
                </thead>
                <tbody>
                  {lampiran15.statusPengelolaanUnits.map((u, idx) => (
                    <tr key={u.id} className="border-b border-slate-100">
                      <td className="p-1.5 font-semibold">{u.namaUnit}</td>
                      {(
                        [
                          ['intakeDikelola', 'intakePengembangan'],
                          ['transmisiDikelola', 'transmisiPengembangan'],
                          ['ipaDikelola', 'ipaPengembangan'],
                          ['reservoirDikelola', 'reservoirPengembangan'],
                          ['distribusiDikelola', 'distribusiPengembangan'],
                        ] as const
                      ).map(([k1, k2]) => (
                        <td key={k1} className="p-1">
                          <div className="flex items-center justify-center gap-1">
                            <input
                              type="number"
                              disabled={!canEdit}
                              value={u[k1]}
                              onChange={(e) => {
                                const statusPengelolaanUnits = [...lampiran15.statusPengelolaanUnits];
                                statusPengelolaanUnits[idx] = { ...u, [k1]: num(e.target.value) };
                                onChange({ lampiran15: { ...lampiran15, statusPengelolaanUnits } });
                              }}
                              className="w-12 text-right border border-slate-200 rounded px-1 py-0.5"
                            />
                            <span className="text-slate-400">/</span>
                            <input
                              type="number"
                              disabled={!canEdit}
                              value={u[k2]}
                              onChange={(e) => {
                                const statusPengelolaanUnits = [...lampiran15.statusPengelolaanUnits];
                                statusPengelolaanUnits[idx] = { ...u, [k2]: num(e.target.value) };
                                onChange({ lampiran15: { ...lampiran15, statusPengelolaanUnits } });
                              }}
                              className="w-12 text-right border border-slate-200 rounded px-1 py-0.5"
                            />
                          </div>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* LAMPIRAN 16: RINCIAN PRODUKSI & 4 CHECKLIST PENYEBAB */}
      {tab === 'l16' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
            <h4 className="text-sm font-bold text-slate-800">Lampiran 16 — Rincian Produksi Air Minum (m³ & L/dtk)</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              {(
                [
                  { key: 'kapTerpasangM3', label: '1. Kapasitas Produksi Terpasang (m³)', editable: true },
                  { key: 'kapTakDapatDimanfaatkanM3', label: '2. Kapasitas Tak Dapat Dimanfaatkan (m³)', editable: true },
                  { key: 'kapRiilM3', label: '3. Kapasitas Produksi Riil (1 − 2)', editable: false },
                  { key: 'kapMenganggurM3', label: '4. Kapasitas Menganggur / Idle (m³)', editable: true },
                  { key: 'volProduksiRiilM3', label: '5. Volume Produksi Air Riil (3 − 4)', editable: false },
                  { key: 'volKehilanganProduksiM3', label: '6. Volume Kehilangan Air saat Produksi (m³)', editable: true },
                  { key: 'volDidistribusikanM3', label: '7. Volume Air Didistribusikan (5 − 6)', editable: false },
                  { key: 'volAirTerjualM3', label: '8. Volume Air Terjual (m³)', editable: true },
                  { key: 'volNrwDistribusiM3', label: '9. Volume NRW Distribusi (7 − 8)', editable: false },
                ] as const
              ).map((item) => {
                const val = lampiran16[item.key];
                return (
                  <div
                    key={item.key}
                    className={`flex items-center justify-between gap-2 p-2 rounded-lg border ${
                      item.editable ? 'border-slate-200 bg-white' : 'border-emerald-200 bg-emerald-50/50 font-bold'
                    }`}
                  >
                    <span className="text-slate-700">{item.label}</span>
                    <div className="flex items-center gap-2">
                      {item.editable ? (
                        <input
                          type="number"
                          disabled={!canEdit}
                          value={val}
                          onChange={(e) =>
                            onChange({
                              lampiran16: calculateLampiran16Produksi({
                                ...lampiran16,
                                [item.key]: num(e.target.value),
                              }),
                            })
                          }
                          className="w-32 text-right border border-slate-200 rounded px-2 py-1"
                        />
                      ) : (
                        <span className="w-32 text-right">{formatIdNumber(val, 2)}</span>
                      )}
                      <span className="w-20 text-right text-slate-500">
                        {formatIdNumber(m3ToLd(val), 2)} L/d
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="p-2.5 bg-amber-50 rounded-lg border border-amber-200 flex justify-between text-xs font-bold text-amber-900">
                <span>10. % Kebocoran Produksi ke Distribusi</span>
                <span>{formatIdNumber(lampiran16.persenKebocoranProduksi, 2)}%</span>
              </div>
              <div className="p-2.5 bg-rose-50 rounded-lg border border-rose-200 flex justify-between text-xs font-bold text-rose-900">
                <span>11. % Kebocoran Distribusi ke Pelanggan (NRW)</span>
                <span>{formatIdNumber(lampiran16.persenKebocoranDistribusi, 2)}%</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(
              [
                {
                  listKey: 'penyebabTakDapatDigunakan',
                  otherKey: 'penyebabTakDapatDigunakanLainnya',
                  title: '1. Penyebab Kapasitas Terpasang Tidak Dapat Digunakan',
                },
                {
                  listKey: 'penyebabMenganggur',
                  otherKey: 'penyebabMenganggurLainnya',
                  title: '2. Penyebab Kapasitas Produksi Menganggur',
                },
                {
                  listKey: 'penyebabKehilanganProduksi',
                  otherKey: 'penyebabKehilanganProduksiLainnya',
                  title: '3. Penyebab Kehilangan Air Produksi',
                },
                {
                  listKey: 'penyebabKebocoranDistribusi',
                  otherKey: 'penyebabKebocoranDistribusiLainnya',
                  title: '4. Penyebab Kebocoran Air Distribusi',
                },
              ] as const
            ).map((grp) => (
              <div key={grp.listKey} className="bg-white rounded-xl border border-slate-200 p-3.5 space-y-2">
                <h5 className="text-xs font-bold text-slate-800">{grp.title}</h5>
                {lampiran16[grp.listKey].map((opt, idx) => (
                  <label key={opt.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={opt.checked}
                      onChange={(e) => {
                        const nextList = [...lampiran16[grp.listKey]];
                        nextList[idx] = { ...opt, checked: e.target.checked };
                        onChange({ lampiran16: { ...lampiran16, [grp.listKey]: nextList } });
                      }}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
                <input
                  type="text"
                  disabled={!canEdit}
                  placeholder="Lainnya..."
                  value={lampiran16[grp.otherKey]}
                  onChange={(e) =>
                    onChange({ lampiran16: { ...lampiran16, [grp.otherKey]: e.target.value } })
                  }
                  className="w-full text-xs border border-slate-200 rounded px-2 py-1 mt-1 disabled:bg-slate-50"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* LAMPIRAN 17: KERJA SAMA */}
      {tab === 'l17' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-slate-800">
              Lampiran 17 — Kerja Sama BUMD Air Minum dengan Badan Usaha ({lampiran17.items.length} Perjanjian)
            </h4>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  const item: EvkinKerjasamaItem = {
                    id: `kso_${Date.now()}`,
                    rekanan: 'Rekanan Baru',
                    alamat: '',
                    asalNegara: 'Indonesia',
                    nomorPerjanjian: '',
                    tanggalPerjanjian: '',
                    uraianPerjanjian: '',
                    masaPeriode: '1 Tahun',
                    bentukKerjasama: 'Kerjasama Operasi (KSO)',
                    nilaiPerjanjianRp: 0,
                    hakRekanan: '',
                    kewajibanRekanan: '',
                    hakPdam: '',
                    kewajibanPdam: '',
                    infoLainnya: '',
                  };
                  onChange({ lampiran17: { items: [...lampiran17.items, item] } });
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Kerja Sama
              </button>
            )}
          </div>
          {lampiran17.items.map((item, idx) => (
            <div key={item.id} className="border border-slate-200 rounded-xl p-3.5 space-y-3 bg-slate-50/40">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-800">
                  #{idx + 1} — {item.rekanan || 'Rekanan'} ({formatIdCurrency(item.nilaiPerjanjianRp, 2)})
                </span>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange({ lampiran17: { items: lampiran17.items.filter((x) => x.id !== item.id) } })
                    }
                    className="text-rose-500 p-1 hover:bg-rose-50 rounded"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
                {(
                  [
                    { key: 'rekanan', label: 'Nama Rekanan' },
                    { key: 'nomorPerjanjian', label: 'Nomor Perjanjian' },
                    { key: 'tanggalPerjanjian', label: 'Tanggal Perjanjian' },
                    { key: 'alamat', label: 'Alamat' },
                    { key: 'bentukKerjasama', label: 'Bentuk Kerjasama' },
                    { key: 'masaPeriode', label: 'Masa Periode' },
                  ] as const
                ).map((f) => (
                  <div key={f.key}>
                    <label className="text-[11px] font-semibold text-slate-600 block mb-0.5">{f.label}</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={item[f.key]}
                      onChange={(e) => {
                        const items = [...lampiran17.items];
                        items[idx] = { ...item, [f.key]: e.target.value };
                        onChange({ lampiran17: { items } });
                      }}
                      className="w-full border border-slate-200 rounded px-2 py-1 bg-white disabled:bg-slate-50"
                    />
                  </div>
                ))}
                <div>
                  <label className="text-[11px] font-semibold text-slate-600 block mb-0.5">Nilai Perjanjian (Rp)</label>
                  <input
                    type="number"
                    disabled={!canEdit}
                    value={item.nilaiPerjanjianRp}
                    onChange={(e) => {
                      const items = [...lampiran17.items];
                      items[idx] = { ...item, nilaiPerjanjianRp: num(e.target.value) };
                      onChange({ lampiran17: { items } });
                    }}
                    className="w-full text-right border border-slate-200 rounded px-2 py-1 bg-white disabled:bg-slate-50"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                {(
                  [
                    { key: 'uraianPerjanjian', label: 'Uraian Perjanjian' },
                    { key: 'infoLainnya', label: 'Info Lainnya' },
                    { key: 'hakRekanan', label: 'Hak Rekanan' },
                    { key: 'kewajibanRekanan', label: 'Kewajiban Rekanan' },
                    { key: 'hakPdam', label: 'Hak Perumda' },
                    { key: 'kewajibanPdam', label: 'Kewajiban Perumda' },
                  ] as const
                ).map((f) => (
                  <div key={f.key}>
                    <label className="text-[11px] font-semibold text-slate-600 block mb-0.5">{f.label}</label>
                    <textarea
                      rows={2}
                      disabled={!canEdit}
                      value={item[f.key]}
                      onChange={(e) => {
                        const items = [...lampiran17.items];
                        items[idx] = { ...item, [f.key]: e.target.value };
                        onChange({ lampiran17: { items } });
                      }}
                      className="w-full border border-slate-200 rounded px-2 py-1 bg-white disabled:bg-slate-50"
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* LAMPIRAN 18: GCG, MR, SPI & 25 SUB-UNSUR SPIP */}
      {tab === 'l18' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* GCG */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
              <h4 className="text-sm font-bold text-slate-800 border-b pb-1.5">Penerapan GCG</h4>
              {(
                [
                  { key: 'keberadaanKebijakan', label: 'Kebijakan GCG' },
                  { key: 'codeOfCorporateGovernance', label: 'Code of Corporate Governance' },
                  { key: 'codeOfConduct', label: 'Code of Conduct' },
                  { key: 'boardManual', label: 'Board Manual' },
                  { key: 'internalAuditCharter', label: 'Internal Audit Charter' },
                  { key: 'committeeAuditCharter', label: 'Committee Audit Charter' },
                  { key: 'predikat', label: 'Predikat GCG' },
                  { key: 'skor', label: 'Skor GCG' },
                ] as const
              ).map((f) => (
                <div key={f.key} className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">{f.label}</span>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={lampiran18.gcg[f.key]}
                    onChange={(e) =>
                      onChange({
                        lampiran18: { ...lampiran18, gcg: { ...lampiran18.gcg, [f.key]: e.target.value } },
                      })
                    }
                    className="w-36 border border-slate-200 rounded px-2 py-1 disabled:bg-slate-50"
                  />
                </div>
              ))}
            </div>

            {/* MR */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
              <h4 className="text-sm font-bold text-slate-800 border-b pb-1.5">Penerapan Manajemen Risiko (MR)</h4>
              {(
                [
                  { key: 'komitePengelolaRisiko', label: 'Komite / Pengelola Risiko' },
                  { key: 'kebijakanMr', label: 'Kebijakan MR' },
                  { key: 'riskRegister', label: 'Risk Register' },
                  { key: 'pelaksanaanMitigasi', label: 'Pelaksanaan Mitigasi' },
                  { key: 'rencanaMitigasi', label: 'Rencana Mitigasi' },
                  { key: 'maturitasMr', label: 'Maturitas MR' },
                  { key: 'skorMaturitas', label: 'Skor Maturitas MR' },
                ] as const
              ).map((f) => (
                <div key={f.key} className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">{f.label}</span>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={lampiran18.mr[f.key]}
                    onChange={(e) =>
                      onChange({
                        lampiran18: { ...lampiran18, mr: { ...lampiran18.mr, [f.key]: e.target.value } },
                      })
                    }
                    className="w-36 border border-slate-200 rounded px-2 py-1 disabled:bg-slate-50"
                  />
                </div>
              ))}
            </div>

            {/* SPI */}
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
              <h4 className="text-sm font-bold text-slate-800 border-b pb-1.5">Satuan Pengawas Intern (SPI)</h4>
              {(
                [
                  { key: 'piagamInternalAudit', label: 'Piagam Internal Audit (IAC)' },
                  { key: 'auditUniverse', label: 'Audit Universe' },
                  { key: 'perencanaanBerbasisRisiko', label: 'Perencanaan Berbasis Risiko' },
                  { key: 'levelKapabilitasSpi', label: 'Level Kapabilitas SPI' },
                  { key: 'kebijakanSdmSpi', label: 'Kebijakan SDM SPI' },
                  { key: 'aksesInformasiPdam', label: 'Akses Informasi' },
                ] as const
              ).map((f) => (
                <div key={f.key} className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">{f.label}</span>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={lampiran18.spi[f.key]}
                    onChange={(e) =>
                      onChange({
                        lampiran18: { ...lampiran18, spi: { ...lampiran18.spi, [f.key]: e.target.value } },
                      })
                    }
                    className="w-36 border border-slate-200 rounded px-2 py-1 disabled:bg-slate-50"
                  />
                </div>
              ))}
              <div className="pt-1 border-t space-y-1">
                {(
                  [
                    { key: 'jasaAuditKepatuhan', label: '1. Audit Kepatuhan' },
                    { key: 'jasaSelfAssessmentGcg', label: '2. Self Assessment GCG' },
                    { key: 'jasaTujuanTertentu', label: '3. Audit Tujuan Tertentu' },
                    { key: 'jasaPenjaminanLainnya', label: '4. Penjaminan Lainnya' },
                    { key: 'jasaAudit3E', label: '5. Audit 3E / Kinerja' },
                    { key: 'jasaOpiniTataKelola', label: '6. Opini Tata Kelola & MR' },
                    { key: 'jasaAgenPerubahan', label: '7. Agen Perubahan' },
                  ] as const
                ).map((c) => (
                  <label key={c.key} className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={lampiran18.spi[c.key]}
                      onChange={(e) =>
                        onChange({
                          lampiran18: { ...lampiran18, spi: { ...lampiran18.spi, [c.key]: e.target.checked } },
                        })
                      }
                    />
                    <span>{c.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* 25 Sub-Unsur SPIP */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-800">
                Penilaian Maturitas 25 Sub-Unsur SPIP Terintegrasi (PP 60/2008)
              </h4>
              <span className="text-xs font-extrabold text-emerald-800 bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-200">
                Rata-rata Maturitas SPIP: Level {formatIdNumber(avgSpip, 2)} / 5,00
              </span>
            </div>
            <div className="overflow-x-auto max-h-96 overflow-y-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 bg-slate-100">
                  <tr className="border-b border-slate-200">
                    <th className="p-1.5 w-10">No</th>
                    <th className="p-1.5 text-left w-44">Unsur SPIP</th>
                    <th className="p-1.5 text-left">Sub-Unsur</th>
                    <th className="p-1.5 text-center w-24">Level (1–5)</th>
                    <th className="p-1.5 text-left">Bukti Dukung / Catatan</th>
                  </tr>
                </thead>
                <tbody>
                  {lampiran18.spipSubElements.map((el, idx) => (
                    <tr key={el.id} className="border-b border-slate-100">
                      <td className="p-1 text-center text-slate-500">{idx + 1}</td>
                      <td className="p-1 font-semibold text-slate-700">{el.unsur}</td>
                      <td className="p-1 text-slate-800">{el.subUnsur}</td>
                      <td className="p-1">
                        <select
                          disabled={!canEdit}
                          value={el.level}
                          onChange={(e) => {
                            const spipSubElements = [...lampiran18.spipSubElements];
                            spipSubElements[idx] = { ...el, level: num(e.target.value) };
                            onChange({ lampiran18: { ...lampiran18, spipSubElements } });
                          }}
                          className="w-full text-center border border-slate-200 rounded px-1 py-1 font-bold"
                        >
                          {[1, 2, 3, 4, 5].map((lv) => (
                            <option key={lv} value={lv}>
                              Level {lv}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-1">
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={el.bukti}
                          onChange={(e) => {
                            const spipSubElements = [...lampiran18.spipSubElements];
                            spipSubElements[idx] = { ...el, bukti: e.target.value };
                            onChange({ lampiran18: { ...lampiran18, spipSubElements } });
                          }}
                          className="w-full border border-slate-200 rounded px-1.5 py-1 disabled:bg-slate-50"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* LAMPIRAN 19: ANALISA SPRINGATE 8 TAHUN */}
      {tab === 'l19' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-slate-800">
                Lampiran 19 — Analisa Kebangkrutan / Going Concern Model Springate (S-Score)
              </h4>
              <p className="text-xs text-slate-500">
                S = 1,03(WC/TA) + 3,07(EBIT/TA) + 0,66(EBT/CL) + 0,4(Sales/TA) | Ambang batas: S &gt; 0,862 Positif; S &lt; 0,862 Negatif
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => {
                  const maxYr = lampiran19.rows.reduce((m, r) => Math.max(m, r.tahun), year - 1);
                  const row: EvkinSpringateYearRow = {
                    id: `sp_${Date.now()}`,
                    tahun: maxYr + 1,
                    totalAset: 0,
                    aktivaLancar: 0,
                    hutangLancar: 0,
                    labaBruto: 0,
                    labaBersih: 0,
                    pendapatanOperasional: 0,
                    x1: 0,
                    x2: 0,
                    x3: 0,
                    x4: 0,
                    skor: 0,
                    status: 'NEGATIF',
                  };
                  onChange({
                    lampiran19: calculateLampiran19Springate({ rows: [...lampiran19.rows, row] }),
                  });
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Tahun
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 border-y border-slate-200">
                  <th className="p-1.5 w-16">Tahun</th>
                  <th className="p-1.5 text-right">Total Aset</th>
                  <th className="p-1.5 text-right">Aktiva Lancar</th>
                  <th className="p-1.5 text-right">Hutang Lancar</th>
                  <th className="p-1.5 text-right">Laba Bruto (EBT)</th>
                  <th className="p-1.5 text-right">Pendapatan Ops</th>
                  <th className="p-1.5 text-right w-16">X1</th>
                  <th className="p-1.5 text-right w-16">X2</th>
                  <th className="p-1.5 text-right w-16">X3</th>
                  <th className="p-1.5 text-right w-16">X4</th>
                  <th className="p-1.5 text-right w-20">Skor S</th>
                  <th className="p-1.5 text-center w-24">Status</th>
                </tr>
              </thead>
              <tbody>
                {lampiran19.rows.map((row, idx) => (
                  <tr key={row.id} className="border-b border-slate-100">
                    <td className="p-1 font-bold text-center">{row.tahun}</td>
                    {(
                      [
                        'totalAset',
                        'aktivaLancar',
                        'hutangLancar',
                        'labaBruto',
                        'pendapatanOperasional',
                      ] as const
                    ).map((f) => (
                      <td key={f} className="p-1">
                        <input
                          type="number"
                          disabled={!canEdit}
                          value={row[f]}
                          onChange={(e) => {
                            const rows = [...lampiran19.rows];
                            rows[idx] = { ...row, [f]: num(e.target.value) };
                            onChange({ lampiran19: calculateLampiran19Springate({ rows }) });
                          }}
                          className="w-28 text-right border border-slate-200 rounded px-1 py-0.5 disabled:bg-slate-50"
                        />
                      </td>
                    ))}
                    <td className="p-1 text-right text-slate-600">{formatIdNumber(row.x1, 3)}</td>
                    <td className="p-1 text-right text-slate-600">{formatIdNumber(row.x2, 3)}</td>
                    <td className="p-1 text-right text-slate-600">{formatIdNumber(row.x3, 3)}</td>
                    <td className="p-1 text-right text-slate-600">{formatIdNumber(row.x4, 3)}</td>
                    <td
                      className={`p-1 text-right font-extrabold ${
                        row.status === 'POSITIF' ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {formatIdNumber(row.skor, 3)}
                    </td>
                    <td className="p-1 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          row.status === 'POSITIF'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {row.status === 'POSITIF' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <AlertTriangle className="w-3 h-3" />
                        )}
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
