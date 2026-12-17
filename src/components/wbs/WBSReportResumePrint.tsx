import React, { useMemo, useState } from 'react';
import { Shield, Lock, EyeOff, Eye, FileText } from 'lucide-react';
import { WBSAssignment, WBSReport } from '../../types/audit';
import { formatRupiahId } from '../../lib/riskAnalytics';

interface WBSReportResumePrintProps {
  report: WBSReport;
  linkedAssignment?: WBSAssignment;
}

const formatDateId = (iso?: string): string => {
  if (!iso) return '-';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
};

const formatFileSize = (bytes?: number): string => {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const buildDefaultAuditFocus = (report: WBSReport): string => {
  const lines = [
    `1. Melakukan verifikasi dan pengujian dokumen sumber terkait dugaan "${report.category}" pada ${report.reportedUnitName}.`,
    `2. Melaksanakan klarifikasi / permintaan keterangan secara tertutup terhadap pihak terlapor (${report.reportedParty || 'pihak terkait'}) dan saksi relevan dengan tetap menjaga kerahasiaan identitas pelapor.`,
    `3. Memvalidasi keaslian dan kecukupan ${report.attachments?.length || 0} bukti permulaan yang masuk serta menghimpun bukti audit tambahan di lapangan.`,
  ];
  if (report.estimatedLoss && report.estimatedLoss > 0) {
    lines.push(
      `4. Menghitung dan memverifikasi nilai indikasi kerugian keuangan perusahaan (estimasi awal ${formatRupiahId(report.estimatedLoss)}) serta merumuskan simpulan dan rekomendasi perbaikan.`
    );
  } else {
    lines.push(
      `4. Menyusun Kertas Kerja Pemeriksaan (KKA WBS) dan Laporan Hasil Pemeriksaan WBS (LHWBS) untuk dilaporkan kepada Kepala SPI.`
    );
  }
  return lines.join('\n');
};

export const WBSReportResumePrint: React.FC<WBSReportResumePrintProps> = ({
  report,
  linkedAssignment,
}) => {
  const [stNumber, setStNumber] = useState<string>(
    linkedAssignment?.letterNumber || report.linkedAssignmentNumber || ''
  );
  const [stDate, setStDate] = useState<string>(
    linkedAssignment?.letterDate
      ? formatDateId(linkedAssignment.letterDate)
      : formatDateId(new Date().toISOString())
  );
  const [confidentiality, setConfidentiality] = useState<'RAHASIA' | 'SANGAT RAHASIA'>(() => {
    if (linkedAssignment?.confidentialityLevel === 'Sangat Rahasia') return 'SANGAT RAHASIA';
    if (report.urgencyLevel === 'Kritis') return 'SANGAT RAHASIA';
    return 'RAHASIA';
  });
  const [maskReporterIdentity, setMaskReporterIdentity] = useState<boolean>(true);
  const [auditFocusNotes, setAuditFocusNotes] = useState<string>(() =>
    buildDefaultAuditFocus(report)
  );

  const isIdentityHidden = report.identityMode === 'ANONIM' || maskReporterIdentity;

  const clarificationSummary = useMemo(() => {
    const msgs = report.messages || [];
    if (msgs.length === 0) return null;
    const fromReporter = msgs.filter((m) => m.sender === 'PELAPOR').length;
    const fromSpi = msgs.filter((m) => m.sender === 'SPI').length;
    const latest = msgs[msgs.length - 1];
    return {
      total: msgs.length,
      fromReporter,
      fromSpi,
      latestDate: formatDateId(latest?.createdAt),
    };
  }, [report.messages]);

  return (
    <div className="space-y-5 text-xs text-slate-900 leading-relaxed font-sans">
      {/* Panel Pengaturan Lampiran ST (Tidak ikut tercetak / diekspor) */}
      <div className="no-print print:hidden bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-700" />
            <div>
              <p className="text-xs font-bold text-slate-900">
                Pengaturan Lampiran Surat Tugas (Khusus Pratinjau — Tidak Ikut Tercetak)
              </p>
              <p className="text-[11px] text-slate-500">
                Sesuaikan acuan nomor Surat Tugas yang akan terbit, klasifikasi kerahasiaan, dan arahan awal tim sebelum mencetak.
              </p>
            </div>
          </div>
          {linkedAssignment ? (
            <span className="text-[11px] font-medium text-emerald-800">
              Terhubung otomatis dengan ST {linkedAssignment.letterNumber}
            </span>
          ) : (
            <span className="text-[11px] font-medium text-slate-500">
              ST belum terbit · Kosongkan nomor jika ingin diisi manual setelah cetak
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Nomor Surat Tugas (Acuan)
            </label>
            <input
              type="text"
              value={stNumber}
              onChange={(e) => setStNumber(e.target.value)}
              placeholder="Contoh: 012/SPT-WBS/SPI/2026 (kosongkan bila belum terbit)"
              className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Tanggal Surat Tugas
            </label>
            <input
              type="text"
              value={stDate}
              onChange={(e) => setStDate(e.target.value)}
              placeholder="Contoh: 16 Desember 2026"
              className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-700 mb-1">
              Klasifikasi Dokumen Lampiran
            </label>
            <select
              value={confidentiality}
              onChange={(e) => setConfidentiality(e.target.value as 'RAHASIA' | 'SANGAT RAHASIA')}
              className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
            >
              <option value="RAHASIA">RAHASIA</option>
              <option value="SANGAT RAHASIA">SANGAT RAHASIA</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            disabled={report.identityMode === 'ANONIM'}
            onClick={() => setMaskReporterIdentity((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              report.identityMode === 'ANONIM'
                ? 'bg-slate-100 text-slate-500 border-slate-200 cursor-not-allowed'
                : isIdentityHidden
                ? 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100 cursor-pointer'
                : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100 cursor-pointer'
            }`}
          >
            {isIdentityHidden ? (
              <EyeOff className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
            <span>
              {report.identityMode === 'ANONIM'
                ? 'Identitas Pelapor Anonim (Terkunci Rahasia)'
                : isIdentityHidden
                ? 'Identitas Pelapor Disembunyikan (Standar Lampiran ST)'
                : 'Identitas Pelapor Ditampilkan pada Cetak'}
            </span>
          </button>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 mb-1">
            Fokus &amp; Arahan Awal Tim Pemeriksa (Dapat Diedit Sebelum Cetak)
          </label>
          <textarea
            rows={3}
            value={auditFocusNotes}
            onChange={(e) => setAuditFocusNotes(e.target.value)}
            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/30 focus:border-emerald-600"
          />
        </div>
      </div>

      {/* ================================================================= */}
      {/* KONTEN RESMI LAMPIRAN SURAT TUGAS (TERCETAK)                      */}
      {/* ================================================================= */}

      {/* Blok Header Lampiran Kanan Atas (Format Surat Dinas Resmi) */}
      <div className="flex justify-between items-start gap-4 border-b border-slate-300 pb-3">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-rose-700 text-rose-800 font-bold text-[10px] tracking-wide uppercase">
          <Lock className="w-3 h-3" />
          <span>{confidentiality} · TERBATAS TIM PEMERIKSA</span>
        </div>

        <table className="borderless text-[11px] w-auto min-w-[270px]">
          <tbody>
            <tr>
              <td className="font-bold pr-2 py-0.5 whitespace-nowrap">LAMPIRAN</td>
              <td className="py-0.5 font-bold">: SURAT PERINTAH TUGAS PENANGANAN WBS</td>
            </tr>
            <tr>
              <td className="font-semibold pr-2 py-0.5 whitespace-nowrap">Nomor ST</td>
              <td className="py-0.5 font-mono">
                : {stNumber.trim() ? stNumber.trim() : '....................................................'}
              </td>
            </tr>
            <tr>
              <td className="font-semibold pr-2 py-0.5 whitespace-nowrap">Tanggal</td>
              <td className="py-0.5">
                : {stDate.trim() ? stDate.trim() : '....................................................'}
              </td>
            </tr>
            <tr>
              <td className="font-semibold pr-2 py-0.5 whitespace-nowrap">No. Tiket WBS</td>
              <td className="py-0.5 font-mono font-bold">: {report.ticketNumber}</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Judul Dokumen Resume */}
      <div className="text-center space-y-0.5">
        <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wide">
          RESUME LAPORAN PENGADUAN WHISTLEBLOWING SYSTEM (WBS)
        </h3>
        <p className="text-[11px] text-slate-600">
          Ringkasan Pengaduan &amp; Bahan Penelaahan Awal Sebagai Dasar Pelaksanaan Penugasan SPI
        </p>
      </div>

      {/* Bagian I: Identitas & Klasifikasi Pengaduan */}
      <div className="space-y-1.5">
        <h4 className="text-xs font-bold text-slate-900 uppercase border-b border-slate-400 pb-1">
          I. Identitas &amp; Klasifikasi Register Pengaduan
        </h4>
        <table className="w-full border-collapse border border-slate-400 text-[11px]">
          <tbody>
            <tr>
              <td className="w-48 bg-slate-50 font-semibold border border-slate-400 p-2">
                Nomor Tiket Register
              </td>
              <td className="border border-slate-400 p-2 font-mono font-bold">
                {report.ticketNumber}
              </td>
              <td className="w-40 bg-slate-50 font-semibold border border-slate-400 p-2">
                Tanggal &amp; Saluran Masuk
              </td>
              <td className="border border-slate-400 p-2">
                {formatDateId(report.createdAt)} · {report.sourceChannel || 'Portal WBS Publik'}
              </td>
            </tr>
            <tr>
              <td className="bg-slate-50 font-semibold border border-slate-400 p-2">
                Kategori Pelanggaran
              </td>
              <td className="border border-slate-400 p-2 font-semibold">{report.category}</td>
              <td className="bg-slate-50 font-semibold border border-slate-400 p-2">
                Tingkat Urgensi
              </td>
              <td className="border border-slate-400 p-2 font-bold">{report.urgencyLevel}</td>
            </tr>
            <tr>
              <td className="bg-slate-50 font-semibold border border-slate-400 p-2">
                Status Penanganan
              </td>
              <td className="border border-slate-400 p-2">{report.status}</td>
              <td className="bg-slate-50 font-semibold border border-slate-400 p-2">
                Batas SLA Telaah
              </td>
              <td className="border border-slate-400 p-2 font-mono">
                {report.slaDeadlineDate ? formatDateId(report.slaDeadlineDate) : '-'}
              </td>
            </tr>
            <tr>
              <td className="bg-slate-50 font-semibold border border-slate-400 p-2 align-top">
                Identitas Pelapor
              </td>
              <td colSpan={3} className="border border-slate-400 p-2">
                {isIdentityHidden ? (
                  <span className="font-semibold text-slate-800">
                    DIRAHASIAKAN ({report.identityMode === 'ANONIM' ? 'Pelapor Anonim' : 'Dilindungi Kebijakan Perlindungan Pelapor WBS — Data Tersimpan Terbatas di Register Induk SPI'})
                  </span>
                ) : (
                  <div className="space-y-0.5">
                    <div>
                      <strong>Nama:</strong> {report.reporterName || '-'} · <strong>NIP/NIK:</strong>{' '}
                      <span className="font-mono">{report.reporterIdentityNumber || '-'}</span>
                    </div>
                    <div>
                      <strong>Telepon/WA:</strong>{' '}
                      <span className="font-mono">{report.reporterPhone || '-'}</span> ·{' '}
                      <strong>Email:</strong> {report.reporterEmail || '-'}
                    </div>
                  </div>
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Bagian II: Pokok Dugaan & Objek Penugasan */}
      <div className="space-y-1.5">
        <h4 className="text-xs font-bold text-slate-900 uppercase border-b border-slate-400 pb-1">
          II. Pokok Dugaan &amp; Objek Pemeriksaan
        </h4>
        <table className="w-full border-collapse border border-slate-400 text-[11px]">
          <tbody>
            <tr>
              <td className="w-48 bg-slate-50 font-semibold border border-slate-400 p-2 align-top">
                Judul / Perihal Pengaduan
              </td>
              <td colSpan={3} className="border border-slate-400 p-2 font-bold text-slate-900">
                {report.title}
              </td>
            </tr>
            <tr>
              <td className="bg-slate-50 font-semibold border border-slate-400 p-2">
                Unit Kerja Terlapor
              </td>
              <td className="border border-slate-400 p-2 font-semibold">
                {report.reportedUnitName}
              </td>
              <td className="w-40 bg-slate-50 font-semibold border border-slate-400 p-2">
                Pihak / Oknum Terlapor
              </td>
              <td className="border border-slate-400 p-2 font-semibold">
                {report.reportedParty || '-'}
              </td>
            </tr>
            <tr>
              <td className="bg-slate-50 font-semibold border border-slate-400 p-2">
                Waktu Kejadian
              </td>
              <td className="border border-slate-400 p-2">
                {report.incidentDate ? formatDateId(report.incidentDate) : '-'}
              </td>
              <td className="bg-slate-50 font-semibold border border-slate-400 p-2">
                Lokasi Kejadian
              </td>
              <td className="border border-slate-400 p-2">{report.incidentLocation || '-'}</td>
            </tr>
            <tr>
              <td className="bg-slate-50 font-semibold border border-slate-400 p-2">
                Estimasi Indikasi Kerugian
              </td>
              <td colSpan={3} className="border border-slate-400 p-2 font-mono font-bold text-rose-800">
                {report.estimatedLoss && report.estimatedLoss > 0
                  ? formatRupiahId(report.estimatedLoss)
                  : 'Belum teridentifikasi / Bersifat non-finansial'}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Bagian III: Uraian Kronologi Pengaduan */}
      <div className="space-y-1.5">
        <h4 className="text-xs font-bold text-slate-900 uppercase border-b border-slate-400 pb-1">
          III. Uraian Kronologi Pengaduan
        </h4>
        <div className="border border-slate-400 p-3 bg-white text-[11px] whitespace-pre-line text-justify leading-relaxed">
          {report.chronology || 'Tidak ada uraian kronologi tambahan.'}
        </div>
      </div>

      {/* Bagian IV: Inventarisasi Bukti Permulaan */}
      <div className="space-y-1.5">
        <h4 className="text-xs font-bold text-slate-900 uppercase border-b border-slate-400 pb-1">
          IV. Daftar Bukti Permulaan ({report.attachments?.length || 0} Berkas / Tautan)
        </h4>
        {report.evidenceSummaryNote && (
          <p className="text-[11px] text-slate-800">
            <strong>Catatan Bukti dari Pelapor:</strong> {report.evidenceSummaryNote}
          </p>
        )}
        {!report.attachments || report.attachments.length === 0 ? (
          <p className="text-[11px] italic text-slate-600 border border-slate-300 p-2.5 bg-slate-50">
            Belum terdapat lampiran bukti digital pada pengaduan awal. Tim pemeriksa agar melakukan pengumpulan dan konfirmasi bukti pendukung pada saat pelaksanaan tugas.
          </p>
        ) : (
          <table className="w-full border-collapse border border-slate-400 text-[11px]">
            <thead>
              <tr className="bg-slate-100">
                <th className="border border-slate-400 p-1.5 text-center w-10">No</th>
                <th className="border border-slate-400 p-1.5 text-left">Nama Berkas / Dokumen Bukti</th>
                <th className="border border-slate-400 p-1.5 text-left w-24">Jenis</th>
                <th className="border border-slate-400 p-1.5 text-right w-24">Ukuran</th>
                <th className="border border-slate-400 p-1.5 text-left w-32">Tgl Unggah</th>
              </tr>
            </thead>
            <tbody>
              {report.attachments.map((att, idx) => (
                <tr key={att.id || idx}>
                  <td className="border border-slate-400 p-1.5 text-center font-mono">
                    {idx + 1}
                  </td>
                  <td className="border border-slate-400 p-1.5">
                    <div className="font-semibold text-slate-900">{att.fileName}</div>
                    {att.kind === 'LINK' && att.linkUrl && (
                      <div className="text-[10px] font-mono text-slate-600 break-all">
                        {att.linkUrl}
                      </div>
                    )}
                  </td>
                  <td className="border border-slate-400 p-1.5">
                    {att.kind === 'PHOTO'
                      ? 'Foto / Gambar'
                      : att.kind === 'LINK'
                      ? 'Tautan Bukti'
                      : 'Dokumen'}
                  </td>
                  <td className="border border-slate-400 p-1.5 text-right font-mono tabular-nums">
                    {att.kind === 'LINK' ? 'Tautan' : formatFileSize(att.sizeBytes)}
                  </td>
                  <td className="border border-slate-400 p-1.5">
                    {formatDateId(att.uploadedAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Bagian V: Hasil Penelaahan Awal SPI & Arahan Fokus Penugasan */}
      <div className="space-y-1.5">
        <h4 className="text-xs font-bold text-slate-900 uppercase border-b border-slate-400 pb-1">
          V. Hasil Telaah Awal SPI &amp; Fokus Penugasan Tim Pemeriksa
        </h4>
        <table className="w-full border-collapse border border-slate-400 text-[11px]">
          <tbody>
            <tr>
              <td className="w-48 bg-slate-50 font-semibold border border-slate-400 p-2 align-top">
                Catatan Telaah Internal SPI
              </td>
              <td className="border border-slate-400 p-2 whitespace-pre-line text-justify">
                {report.triageNotes?.trim()
                  ? report.triageNotes
                  : 'Pengaduan telah diregister dan memenuhi unsur awal (apa, siapa, di mana, dan indikasi kejadian) sehingga layak ditindaklanjuti melalui penugasan penelaahan/pemeriksaan SPI.'}
              </td>
            </tr>
            {clarificationSummary && (
              <tr>
                <td className="bg-slate-50 font-semibold border border-slate-400 p-2 align-top">
                  Status Klarifikasi Awal
                </td>
                <td className="border border-slate-400 p-2">
                  Tercatat <strong className="font-mono">{clarificationSummary.total}</strong> pesan komunikasi klarifikasi anonim ({clarificationSummary.fromSpi} dari SPI, {clarificationSummary.fromReporter} dari Pelapor; komunikasi terakhir pada {clarificationSummary.latestDate}).
                </td>
              </tr>
            )}
            <tr>
              <td className="bg-slate-50 font-semibold border border-slate-400 p-2 align-top">
                Fokus &amp; Langkah Awal Tim
              </td>
              <td className="border border-slate-400 p-2 whitespace-pre-line text-justify">
                {auditFocusNotes.trim() || buildDefaultAuditFocus(report)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Bagian VI: Klausul Kerahasiaan */}
      <div className="border border-slate-400 bg-slate-50 p-3 text-[11px] space-y-1">
        <div className="flex items-center gap-1.5 font-bold text-slate-900">
          <Shield className="w-3.5 h-3.5 text-slate-800" />
          <span>KETENTUAN KERAHASIAAN LAMPIRAN SURAT TUGAS</span>
        </div>
        <p className="text-justify text-slate-700 leading-relaxed">
          Dokumen Resume Laporan Pengaduan WBS ini merupakan bagian yang tidak terpisahkan dari Surat Perintah Tugas Penanganan WBS. Seluruh personil Tim Pemeriksa wajib menjaga kerahasiaan isi laporan, bukti permulaan, serta perlindungan identitas pelapor, dan dilarang keras menggandakan atau menyebarluaskan dokumen ini kepada pihak yang tidak berkepentingan sesuai ketentuan kode etik auditor intern.
        </p>
      </div>
    </div>
  );
};
