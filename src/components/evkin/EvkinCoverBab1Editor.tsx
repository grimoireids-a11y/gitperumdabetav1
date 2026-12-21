import React, { useState } from 'react';
import {
  ArrowRightCircle,
  CheckCircle2,
  FileText,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  EvkinBab1Data,
  EvkinCoverAndLetter,
  EvkinRekomendasiItem,
  EvkinReport,
} from '../../types/evkin';

interface EvkinCoverBab1EditorProps {
  report: EvkinReport;
  canEdit: boolean;
  onChangeCover: (next: EvkinCoverAndLetter) => void;
  onChangeBab1: (next: EvkinBab1Data) => void;
  onConvertRecommendationTo5C: (item: EvkinRekomendasiItem) => Promise<void>;
  convertingRecId: string | null;
}

export const EvkinCoverBab1Editor: React.FC<EvkinCoverBab1EditorProps> = ({
  report,
  canEdit,
  onChangeCover,
  onChangeBab1,
  onConvertRecommendationTo5C,
  convertingRecId,
}) => {
  const [subTab, setSubTab] = useState<'cover' | 'simpulan' | 'rekomendasi'>('cover');
  const { cover, bab1 } = report;

  const updateCoverField = <K extends keyof EvkinCoverAndLetter>(
    key: K,
    value: EvkinCoverAndLetter[K]
  ) => {
    onChangeCover({ ...cover, [key]: value });
  };

  const updateSimpulan = (idx: number, field: 'title' | 'content', value: string) => {
    const next = bab1.simpulanPoints.map((pt, i) =>
      i === idx ? { ...pt, [field]: value } : pt
    );
    onChangeBab1({ ...bab1, simpulanPoints: next });
  };

  const addSimpulan = () => {
    const nextNo = bab1.simpulanPoints.length + 1;
    onChangeBab1({
      ...bab1,
      simpulanPoints: [
        ...bab1.simpulanPoints,
        { no: nextNo, title: `Poin Simpulan ${nextNo}`, content: '' },
      ],
    });
  };

  const removeSimpulan = (idx: number) => {
    const filtered = bab1.simpulanPoints
      .filter((_, i) => i !== idx)
      .map((pt, i) => ({ ...pt, no: i + 1 }));
    onChangeBab1({ ...bab1, simpulanPoints: filtered });
  };

  const updateRek = (idx: number, patch: Partial<EvkinRekomendasiItem>) => {
    const next = bab1.rekomendasiItems.map((item, i) =>
      i === idx ? { ...item, ...patch } : item
    );
    onChangeBab1({ ...bab1, rekomendasiItems: next });
  };

  const addRek = () => {
    const nextNo = bab1.rekomendasiItems.length + 1;
    onChangeBab1({
      ...bab1,
      rekomendasiItems: [
        ...bab1.rekomendasiItems,
        {
          id: `rek-${Date.now()}`,
          no: nextNo,
          targetParty: 'Direktur Perumda Air Minum Tirta Saiyo',
          description: '',
          subItems: [],
          legalRef: 'Permendagri / Standar SPAM / Peraturan Direktur',
          targetTimeline: 'Triwulan berikutnya',
        },
      ],
    });
  };

  const removeRek = (idx: number) => {
    const filtered = bab1.rekomendasiItems
      .filter((_, i) => i !== idx)
      .map((item, i) => ({ ...item, no: i + 1 }));
    onChangeBab1({ ...bab1, rekomendasiItems: filtered });
  };

  const alignClass =
    report.textAlignment === 'justify'
      ? 'text-justify'
      : report.textAlignment === 'center'
      ? 'text-center'
      : report.textAlignment === 'right'
      ? 'text-right'
      : 'text-left';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'cover', label: 'Sampul & Surat Pengantar SPI' },
          { id: 'simpulan', label: `BAB I.A — Simpulan (${bab1.simpulanPoints.length} Poin)` },
          { id: 'rekomendasi', label: `BAB I.B — Rekomendasi (${bab1.rekomendasiItems.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
              subTab === t.id
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'cover' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm border-b border-slate-100 pb-2">
              <ShieldCheck className="w-4 h-4" />
              Identitas Resmi Laporan SPI (Kop & Sampul)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nama Instansi / BUMD
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={cover.institutionHeader}
                  onChange={(e) => updateCoverField('institutionHeader', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Wilayah / Kabupaten
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={cover.institutionSubHeader}
                  onChange={(e) => updateCoverField('institutionSubHeader', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Unit Penerbit Laporan
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={cover.spiUnitName}
                  onChange={(e) => updateCoverField('spiUnitName', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Alamat Kop Surat
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={cover.addressLine}
                  onChange={(e) => updateCoverField('addressLine', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Kontak / Email / Website
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={cover.contactLine}
                  onChange={(e) => updateCoverField('contactLine', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Judul Utama LHP EVKIN SPI
                </label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={cover.reportTitle}
                  onChange={(e) => updateCoverField('reportTitle', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Sub-Judul & Periode Buku
                </label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={cover.reportSubtitle}
                  onChange={(e) => updateCoverField('reportSubtitle', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50"
                />
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm border-b border-slate-100 pb-2">
              <FileText className="w-4 h-4" />
              Metadata Surat Pengantar, Penugasan & Penandatangan SPI
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nomor LHP EVKIN SPI
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={cover.reportNumber}
                  onChange={(e) => updateCoverField('reportNumber', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Tanggal Laporan
                </label>
                <input
                  type="date"
                  disabled={!canEdit}
                  value={cover.reportDate}
                  onChange={(e) => updateCoverField('reportDate', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nomor Surat Tugas SPI
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={cover.assignmentLetterNumber}
                  onChange={(e) => updateCoverField('assignmentLetterNumber', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Tanggal Surat Tugas
                </label>
                <input
                  type="date"
                  disabled={!canEdit}
                  value={cover.assignmentLetterDate}
                  onChange={(e) => updateCoverField('assignmentLetterDate', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Jabatan Penandatangan
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={cover.signerTitle}
                  onChange={(e) => updateCoverField('signerTitle', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Nama Kepala SPI
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={cover.signerName}
                  onChange={(e) => updateCoverField('signerName', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  NIP / NRP Penandatangan
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={cover.signerNip}
                  onChange={(e) => updateCoverField('signerNip', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Ketua Tim Evaluasi SPI
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={cover.teamLeaderName}
                  onChange={(e) => updateCoverField('teamLeaderName', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Tujuan Surat Pengantar
                </label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={cover.recipientLine}
                  onChange={(e) => updateCoverField('recipientLine', e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Pengantar Penyampaian LHP
                </label>
                <textarea
                  rows={3}
                  disabled={!canEdit}
                  value={cover.letterIntro}
                  onChange={(e) => updateCoverField('letterIntro', e.target.value)}
                  className={`w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50 ${alignClass}`}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'simpulan' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-800">BAB I — A. SIMPULAN EVALUASI KINERJA</h3>
              <p className="text-xs text-slate-500">
                10 poin utama simpulan kinerja SPAM perpipaan perkotaan dari hulu hingga hilir.
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={addSimpulan}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Poin
              </button>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Paragraf Pembuka Simpulan
            </label>
            <textarea
              rows={3}
              disabled={!canEdit}
              value={bab1.introParagraph}
              onChange={(e) => onChangeBab1({ ...bab1, introParagraph: e.target.value })}
              className={`w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50 ${alignClass}`}
            />
          </div>

          <div className="space-y-3">
            {bab1.simpulanPoints.map((pt, idx) => (
              <div
                key={`simpulan-${idx}`}
                className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/50 space-y-2"
              >
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-emerald-700 text-white text-xs font-bold shrink-0">
                    {pt.no}
                  </span>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={pt.title}
                    onChange={(e) => updateSimpulan(idx, 'title', e.target.value)}
                    className="flex-1 px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-md outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100"
                  />
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => removeSimpulan(idx)}
                      className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-md"
                      title="Hapus poin simpulan"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <textarea
                  rows={4}
                  disabled={!canEdit}
                  value={pt.content}
                  onChange={(e) => updateSimpulan(idx, 'content', e.target.value)}
                  placeholder="Uraian simpulan hasil evaluasi..."
                  className={`w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100 ${alignClass}`}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'rekomendasi' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-800">
                BAB I — B. REKOMENDASI SPI & INTEGRASI TEMUAN 5C
              </h3>
              <p className="text-xs text-slate-500">
                Konversikan setiap rekomendasi strategis EVKIN langsung ke modul Temuan Audit 5C & Monitoring TLR.
              </p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={addRek}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Tambah Rekomendasi
              </button>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Paragraf Pengantar Rekomendasi
            </label>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={bab1.rekomendasiIntro}
              onChange={(e) => onChangeBab1({ ...bab1, rekomendasiIntro: e.target.value })}
              className={`w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50 ${alignClass}`}
            />
          </div>

          <div className="space-y-3">
            {bab1.rekomendasiItems.map((item, idx) => (
              <div
                key={item.id}
                className="border border-slate-200 rounded-xl p-4 bg-slate-50/40 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-slate-800 text-white text-xs font-bold">
                      {item.no}
                    </span>
                    <span className="text-xs font-bold text-slate-700">
                      Rekomendasi #{item.no}
                    </span>
                    {item.syncedFindingId && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[11px] font-semibold">
                        <CheckCircle2 className="w-3 h-3" /> Terhubung ke Temuan 5C & TLR
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {canEdit && !item.syncedFindingId && (
                      <button
                        type="button"
                        disabled={convertingRecId === item.id || !item.description.trim()}
                        onClick={() => onConvertRecommendationTo5C(item)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-100 text-xs font-semibold disabled:opacity-50"
                      >
                        {convertingRecId === item.id ? (
                          <Sparkles className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ArrowRightCircle className="w-3.5 h-3.5" />
                        )}
                        Konversi ke Temuan 5C
                      </button>
                    )}
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => removeRek(idx)}
                        className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-md"
                        title="Hapus rekomendasi"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Pihak / Pejabat Tujuan
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={item.targetParty}
                      onChange={(e) => updateRek(idx, { targetParty: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Dasar Acuan / Regulasi
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={item.legalRef || ''}
                      onChange={(e) => updateRek(idx, { legalRef: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Target Waktu Penyelesaian
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={item.targetTimeline || ''}
                      onChange={(e) => updateRek(idx, { targetTimeline: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Uraian Rekomendasi Utama
                  </label>
                  <textarea
                    rows={2}
                    disabled={!canEdit}
                    value={item.description}
                    onChange={(e) => updateRek(idx, { description: e.target.value })}
                    className={`w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100 ${alignClass}`}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Rincian Sub-Butir (1 baris per sub-butir, opsional)
                  </label>
                  <textarea
                    rows={3}
                    disabled={!canEdit}
                    value={(item.subItems || []).join('\n')}
                    onChange={(e) =>
                      updateRek(idx, {
                        subItems: e.target.value
                          .split('\n')
                          .map((s) => s.trim())
                          .filter(Boolean),
                      })
                    }
                    placeholder="Masukkan sub-poin a, b, c..."
                    className={`w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md outline-none focus:ring-2 focus:ring-emerald-500 disabled:bg-slate-100 ${alignClass}`}
                  />
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Paragraf Penutup Rekomendasi
            </label>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={bab1.rekomendasiClosing}
              onChange={(e) => onChangeBab1({ ...bab1, rekomendasiClosing: e.target.value })}
              className={`w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none disabled:bg-slate-50 ${alignClass}`}
            />
          </div>
        </div>
      )}
    </div>
  );
};
