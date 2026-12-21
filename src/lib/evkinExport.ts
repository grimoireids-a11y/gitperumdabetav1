import * as XLSX from 'xlsx';
import { EvkinReport } from '../types/evkin';
import {
  formatIdAccounting,
  formatIdCurrency,
  formatIdInt,
  formatIdNumber,
  summarizeLampiran11,
} from './evkinEngine';

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function nl2br(val: unknown): string {
  return esc(val).replace(/\n/g, '<br/>');
}

function fmt2(n: number): string {
  return formatIdNumber(Number(n) || 0, 2);
}

function fmt0(n: number): string {
  return formatIdInt(Number(n) || 0);
}

function fmtRp(n: number): string {
  return formatIdAccounting(Number(n) || 0);
}

function safeFileSlug(str: string): string {
  return String(str || 'evkin')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

function buildLampiranHeader(
  report: EvkinReport,
  lampNo: string,
  title: string,
  subtitle?: string
): string {
  return `
    <div class="lamp-meta">
      <div><strong>Lampiran ${esc(lampNo)}</strong></div>
      <div>Nomor Laporan : ${esc(report.cover.reportNumber)}</div>
      <div>Tanggal : ${esc(report.cover.reportDate)}</div>
    </div>
    <div class="lamp-title-block">
      <div class="lamp-inst">${esc(report.cover.institutionHeader)}</div>
      <div class="lamp-subinst">${esc(report.cover.institutionSubHeader)}</div>
      <div class="lamp-main-title">${esc(title)}</div>
      ${subtitle ? `<div class="lamp-subtitle">${esc(subtitle)}</div>` : ''}
    </div>
  `;
}

function buildAccountLinesTable(
  lines: EvkinReport['lampiran1']['lines'],
  colCurrent: string,
  colPrev: string
): string {
  const rowsHtml = lines
    .map((l) => {
      const cls =
        l.level === 0
          ? 'row-l0'
          : l.level === 1
          ? 'row-l1'
          : l.isSubtotal
          ? 'row-sub'
          : 'row-l2';
      const pad = l.level === 0 ? 4 : l.level === 1 ? 10 : l.level === 2 ? 20 : 30;
      return `
        <tr class="${cls}">
          <td style="padding-left:${pad}px;">${esc(l.label)}</td>
          <td class="num">${fmtRp(l.currentYear)}</td>
          <td class="num">${fmtRp(l.prevYear)}</td>
        </tr>
      `;
    })
    .join('');

  return `
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:56%;">Uraian</th>
          <th style="width:22%;" class="num">${esc(colCurrent)} (Rp)</th>
          <th style="width:22%;" class="num">${esc(colPrev)} (Rp)</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;
}

export function buildEvkinHtmlDocument(
  report: EvkinReport,
  options?: { logoUrl?: string; forWord?: boolean }
): string {
  const align = report.textAlignment || 'justify';
  const prevYear = report.year - 1;
  const logoImg = options?.logoUrl
    ? `<img src="${esc(options.logoUrl)}" alt="Logo" style="height:68px;width:auto;object-fit:contain;margin-bottom:8px;" />`
    : '';
  const kopLogo = options?.logoUrl
    ? `<td style="width:74px;vertical-align:middle;text-align:center;border:none;padding:0 10px 0 0;"><img src="${esc(options.logoUrl)}" alt="Logo" style="height:62px;width:62px;object-fit:contain;" /></td>`
    : '';

  const c = report.cover;
  const b1 = report.bab1;
  const b2 = report.bab2;
  const he = b2.hasilEvaluasi;

  // SOTK totals
  const sotkTot = b2.infoUmum.sotkRows.reduce(
    (acc, r) => ({
      tetap: acc.tetap + (Number(r.tetap) || 0),
      tidakTetap: acc.tidakTetap + (Number(r.tidakTetap) || 0),
      teknis: acc.teknis + (Number(r.teknis) || 0),
      nonTeknis: acc.nonTeknis + (Number(r.nonTeknis) || 0),
    }),
    { tetap: 0, tidakTetap: 0, teknis: 0, nonTeknis: 0 }
  );

  const l11Summary = summarizeLampiran11(report.lampiran11);

  // RKA groups
  const rkaAir = he.sub4RkaCompareRows.filter((r) => r.group === 'PENDAPATAN_AIR');
  const rkaNonAir = he.sub4RkaCompareRows.filter((r) => r.group === 'PENDAPATAN_NON_AIR');
  const rkaBeban = he.sub4RkaCompareRows.filter((r) => r.group === 'BEBAN_OPERASI');

  const renderRkaGroup = (rows: typeof rkaAir, subtotalLabel: string) => {
    const sumAng = rows.reduce((s, r) => s + (Number(r.anggaran) || 0), 0);
    const sumReal = rows.reduce((s, r) => s + (Number(r.realisasi) || 0), 0);
    const sumDiff = sumReal - sumAng;
    const sumPct = sumAng > 0 ? (sumDiff / sumAng) * 100 : 0;
    return `
      ${rows
        .map((r) => {
          const diff = (Number(r.realisasi) || 0) - (Number(r.anggaran) || 0);
          const pct = r.anggaran > 0 ? (diff / r.anggaran) * 100 : 0;
          return `
            <tr>
              <td>${esc(r.uraian)}</td>
              <td class="num">${fmtRp(r.anggaran)}</td>
              <td class="num">${fmtRp(r.realisasi)}</td>
              <td class="num">${fmtRp(diff)}</td>
              <td class="num">${r.anggaran > 0 ? fmt2(pct) + '%' : '-'}</td>
            </tr>
          `;
        })
        .join('')}
      <tr class="row-sub">
        <td><strong>${esc(subtotalLabel)}</strong></td>
        <td class="num"><strong>${fmtRp(sumAng)}</strong></td>
        <td class="num"><strong>${fmtRp(sumReal)}</strong></td>
        <td class="num"><strong>${fmtRp(sumDiff)}</strong></td>
        <td class="num"><strong>${sumAng > 0 ? fmt2(sumPct) + '%' : '-'}</strong></td>
      </tr>
    `;
  };

  // Lampiran 14 sectors
  const l14Sectors: { key: 'SUMBER_POMPA' | 'PENGOLAHAN' | 'TRANSMISI_DISTRIBUSI' | 'ADM_UMUM'; title: string }[] = [
    { key: 'SUMBER_POMPA', title: 'Beban Instalasi Sumber / Pompa' },
    { key: 'PENGOLAHAN', title: 'Beban Instalasi Pengolahan' },
    { key: 'TRANSMISI_DISTRIBUSI', title: 'Beban Instalasi Transmisi dan Distribusi' },
    { key: 'ADM_UMUM', title: 'Beban Administrasi dan Umum' },
  ];

  // Lampiran 12 totals
  const l12Dom = report.lampiran12.rows.filter((r) => r.kelompok === 'DOMESTIK');
  const l12NonDom = report.lampiran12.rows.filter((r) => r.kelompok === 'NON_DOMESTIK');
  const sumL12 = (rows: typeof l12Dom) => ({
    vol: rows.reduce((s, r) => s + (Number(r.pemakaianAirM3) || 0), 0),
    rev: rows.reduce((s, r) => s + (Number(r.pendapatanAirRp) || 0), 0),
    cust: rows.reduce((s, r) => s + (Number(r.jumlahPelanggan) || 0), 0),
  });
  const l12DomSum = sumL12(l12Dom);
  const l12NonDomSum = sumL12(l12NonDom);
  const l12TotVol = l12DomSum.vol + l12NonDomSum.vol;
  const l12TotRev = l12DomSum.rev + l12NonDomSum.rev;
  const l12TotCust = l12DomSum.cust + l12NonDomSum.cust;

  // Lampiran 16 L/dtk conversion (m3 / (365*86400/1000) = m3 / 31536)
  const toLd = (m3: number) => (Number(m3) || 0) / 31536;

  // SPIP Average
  const spipList = report.lampiran18.spipSubElements || [];
  const spipAvg =
    spipList.length > 0
      ? spipList.reduce((s, e) => s + (Number(e.level) || 1), 0) / spipList.length
      : 0;

  return `<!DOCTYPE html>
<html lang="id" ${options?.forWord ? 'xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"' : ''}>
<head>
  <meta charset="utf-8" />
  <title>${esc(c.reportTitle)} - ${esc(report.periodLabel)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 18mm 18mm 18mm 20mm;
    }
    body {
      font-family: "Times New Roman", "Liberation Serif", Georgia, serif;
      font-size: 10.5pt;
      line-height: 1.45;
      color: #111827;
      margin: 0;
      padding: 0;
    }
    p, li, .narrative {
      text-align: ${align};
      margin: 0 0 6pt 0;
    }
    .page-break {
      page-break-before: always;
      break-before: page;
    }
    .cover-page {
      text-align: center;
      padding: 28mm 10mm 20mm 10mm;
      min-height: 230mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      border: 2px solid #064e3b;
      box-sizing: border-box;
    }
    .cover-org {
      font-size: 14pt;
      font-weight: bold;
      letter-spacing: 0.6px;
      color: #064e3b;
      text-transform: uppercase;
      margin-bottom: 4pt;
    }
    .cover-suborg {
      font-size: 12pt;
      font-weight: bold;
      color: #0f172a;
      text-transform: uppercase;
      margin-bottom: 4pt;
    }
    .cover-spi {
      font-size: 11pt;
      font-weight: bold;
      color: #047857;
      border-top: 1.5px solid #064e3b;
      border-bottom: 1.5px solid #064e3b;
      display: inline-block;
      padding: 4pt 16pt;
      margin-top: 6pt;
    }
    .cover-title {
      font-size: 16pt;
      font-weight: bold;
      text-transform: uppercase;
      line-height: 1.35;
      margin: 18pt 0 8pt 0;
      color: #111827;
    }
    .cover-subtitle {
      font-size: 12.5pt;
      font-weight: bold;
      color: #1e293b;
    }
    .cover-meta-table {
      margin: 16pt auto 0 auto;
      border-collapse: collapse;
      text-align: left;
      font-size: 10.5pt;
    }
    .cover-meta-table td {
      padding: 3pt 6pt;
      border: none;
    }
    .kop-table {
      width: 100%;
      border-collapse: collapse;
      border-bottom: 3px double #064e3b;
      margin-bottom: 12pt;
      padding-bottom: 6pt;
    }
    .kop-title {
      font-size: 12.5pt;
      font-weight: bold;
      color: #064e3b;
      text-transform: uppercase;
    }
    .kop-sub {
      font-size: 11pt;
      font-weight: bold;
      color: #111827;
      text-transform: uppercase;
    }
    .kop-addr {
      font-size: 8.5pt;
      color: #374151;
    }
    h1.bab-title {
      text-align: center;
      font-size: 13pt;
      font-weight: bold;
      text-transform: uppercase;
      margin: 0 0 12pt 0;
      line-height: 1.35;
    }
    h2.sec-title {
      font-size: 11pt;
      font-weight: bold;
      margin: 12pt 0 6pt 0;
      text-align: left;
      color: #064e3b;
    }
    h3.sub-title {
      font-size: 10.5pt;
      font-weight: bold;
      margin: 9pt 0 4pt 0;
      text-align: left;
    }
    h4.mini-title {
      font-size: 10pt;
      font-weight: bold;
      margin: 7pt 0 3pt 0;
      text-align: left;
    }
    table.data-table {
      width: 100%;
      border-collapse: collapse;
      margin: 6pt 0 10pt 0;
      font-size: 8.5pt;
    }
    table.data-table th,
    table.data-table td {
      border: 1px solid #4b5563;
      padding: 3.5pt 4.5pt;
      vertical-align: top;
    }
    table.data-table th {
      background-color: #ecfdf5;
      color: #064e3b;
      font-weight: bold;
      text-align: center;
    }
    table.data-table td.num,
    table.data-table th.num {
      text-align: right;
      white-space: nowrap;
    }
    table.data-table td.ctr,
    table.data-table th.ctr {
      text-align: center;
    }
    tr.row-l0 td {
      background-color: #d1fae5;
      font-weight: bold;
      color: #064e3b;
    }
    tr.row-l1 td {
      background-color: #f3f4f6;
      font-weight: bold;
    }
    tr.row-sub td {
      background-color: #f8fafc;
      font-weight: bold;
      border-top: 1.5px solid #374151;
    }
    .lamp-meta {
      text-align: right;
      font-size: 8.5pt;
      color: #374151;
      margin-bottom: 6pt;
      line-height: 1.3;
    }
    .lamp-title-block {
      text-align: center;
      margin-bottom: 10pt;
      border-bottom: 1.5px solid #064e3b;
      padding-bottom: 6pt;
    }
    .lamp-inst {
      font-size: 10.5pt;
      font-weight: bold;
      color: #064e3b;
    }
    .lamp-subinst {
      font-size: 9.5pt;
      font-weight: bold;
    }
    .lamp-main-title {
      font-size: 11pt;
      font-weight: bold;
      text-transform: uppercase;
      margin-top: 3pt;
    }
    .lamp-subtitle {
      font-size: 9pt;
      color: #4b5563;
    }
    .sig-box {
      width: 48%;
      margin-left: auto;
      margin-top: 22pt;
      text-align: center;
      page-break-inside: avoid;
    }
    .sig-space {
      height: 56pt;
    }
    .toc-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10pt;
    }
    .toc-table td {
      padding: 3pt 4pt;
      border-bottom: 1px dotted #9ca3af;
    }
    .kpi-grid {
      width: 100%;
      border-collapse: collapse;
      margin: 8pt 0;
    }
    .kpi-grid td {
      border: 1px solid #065f46;
      padding: 6pt;
      text-align: center;
      background: #f0fdf4;
      width: 25%;
    }
    .kpi-label {
      font-size: 8pt;
      color: #065f46;
      text-transform: uppercase;
    }
    .kpi-val {
      font-size: 13pt;
      font-weight: bold;
      color: #064e3b;
    }
    .check-grid {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8pt;
      font-size: 8.5pt;
    }
    .check-grid td {
      width: 50%;
      vertical-align: top;
      border: 1px solid #d1d5db;
      padding: 6pt;
    }
    ol, ul {
      padding-left: 18pt;
      margin: 4pt 0 8pt 0;
    }
  </style>
</head>
<body>

  <!-- ==================== SAMPUL RESMI SPI ==================== -->
  <div class="cover-page">
    <div>
      ${logoImg}
      <div class="cover-org">${esc(c.institutionHeader)}</div>
      <div class="cover-suborg">${esc(c.institutionSubHeader)}</div>
      <div class="cover-spi">${esc(c.spiUnitName)}</div>
    </div>

    <div>
      <div class="cover-title">${esc(c.reportTitle)}</div>
      <div class="cover-subtitle">${esc(c.reportSubtitle)}</div>
      <div class="cover-subtitle" style="margin-top:4pt;color:#065f46;">${esc(report.periodLabel.toUpperCase())}</div>
    </div>

    <div>
      <table class="cover-meta-table">
        <tr><td><strong>Nomor Laporan</strong></td><td>:</td><td>${esc(c.reportNumber)}</td></tr>
        <tr><td><strong>Tanggal Laporan</strong></td><td>:</td><td>${esc(c.reportDate)}</td></tr>
        <tr><td><strong>Status Dokumen</strong></td><td>:</td><td>${esc(report.status)}</td></tr>
      </table>
      <div style="margin-top:16pt;font-size:9pt;color:#4b5563;">
        <div>${esc(c.addressLine)}</div>
        <div>${esc(c.contactLine)}</div>
      </div>
    </div>
  </div>

  <!-- ==================== DAFTAR ISI ==================== -->
  <div class="page-break">
    <h1 class="bab-title">DAFTAR ISI</h1>
    <table class="toc-table">
      <tr><td><strong>SURAT PENGANTAR SATUAN PENGAWASAN INTERN (SPI)</strong></td><td class="num">i</td></tr>
      <tr><td><strong>BAB I : SIMPULAN DAN REKOMENDASI</strong></td><td class="num">Bab I</td></tr>
      <tr><td style="padding-left:16pt;">A. Simpulan (${b1.simpulanPoints.length} Poin Utama)</td><td class="num">I.A</td></tr>
      <tr><td style="padding-left:16pt;">B. Rekomendasi SPI (${b1.rekomendasiItems.length} Butir Rekomendasi)</td><td class="num">I.B</td></tr>
      <tr><td><strong>BAB II : URAIAN HASIL EVALUASI</strong></td><td class="num">Bab II</td></tr>
      <tr><td style="padding-left:16pt;">A. Dasar Evaluasi (${b2.dasarEvaluasi.length} Ketentuan)</td><td class="num">II.A</td></tr>
      <tr><td style="padding-left:16pt;">B. Tujuan, Ruang Lingkup, Sasaran, dan Metodologi Evaluasi</td><td class="num">II.B</td></tr>
      <tr><td style="padding-left:16pt;">C. Informasi Umum BUMD Air Minum &amp; SOTK</td><td class="num">II.C</td></tr>
      <tr><td style="padding-left:16pt;">D. Hasil Evaluasi Penyelenggaraan SPAM Perpipaan Perkotaan (D.1 s.d. D.10)</td><td class="num">II.D</td></tr>
      <tr><td><strong>LAMPIRAN KERTAS KERJA EVALUASI (LAMPIRAN 1 s.d. LAMPIRAN 19)</strong></td><td class="num">Lamp.</td></tr>
      <tr><td style="padding-left:16pt;">Lampiran 1 – 4 : Neraca, Laba Rugi, Perubahan Ekuitas, dan Arus Kas</td><td class="num">1 – 4</td></tr>
      <tr><td style="padding-left:16pt;">Lampiran 5 – 6 : Penilaian Kinerja KemenPUPR (BPPSPAM) &amp; Kepmendagri 47/1999</td><td class="num">5 – 6</td></tr>
      <tr><td style="padding-left:16pt;">Lampiran 7 – 9 : Utang Pemerintah Pusat, Penyertaan Modal/Hibah, dan BPYBDS</td><td class="num">7 – 9</td></tr>
      <tr><td style="padding-left:16pt;">Lampiran 10 – 11 : Cakupan Pelayanan &amp; Uji Kualitas Air (Daftar 1–3)</td><td class="num">10 – 11</td></tr>
      <tr><td style="padding-left:16pt;">Lampiran 12 – 14 : Pendapatan/Tarif, Analisis FCR, dan Rincian Beban Usaha</td><td class="num">12 – 14</td></tr>
      <tr><td style="padding-left:16pt;">Lampiran 15 – 17 : Aspek Manajerial/Teknis/Diklat, Rincian Produksi, dan Kerja Sama</td><td class="num">15 – 17</td></tr>
      <tr><td style="padding-left:16pt;">Lampiran 18 – 19 : Penerapan GCG, MR, SPI, 25 Sub-Unsur SPIP &amp; Analisa Springate</td><td class="num">18 – 19</td></tr>
    </table>
  </div>

  <!-- ==================== SURAT PENGANTAR SPI ==================== -->
  <div class="page-break">
    <table class="kop-table">
      <tr>
        ${kopLogo}
        <td style="border:none;text-align:center;vertical-align:middle;">
          <div class="kop-title">${esc(c.institutionHeader)}</div>
          <div class="kop-sub">${esc(c.spiUnitName)}</div>
          <div class="kop-addr">${esc(c.addressLine)} | ${esc(c.contactLine)}</div>
        </td>
      </tr>
    </table>

    <table style="width:100%;border-collapse:collapse;margin-bottom:14pt;font-size:10pt;">
      <tr>
        <td style="width:14%;border:none;padding:2pt 0;">Nomor</td>
        <td style="width:2%;border:none;">:</td>
        <td style="width:54%;border:none;">${esc(c.reportNumber)}</td>
        <td style="width:30%;border:none;text-align:right;">${esc(c.reportDate)}</td>
      </tr>
      <tr>
        <td style="border:none;padding:2pt 0;">Lampiran</td>
        <td style="border:none;">:</td>
        <td colspan="2" style="border:none;">${esc(c.attachmentNote)}</td>
      </tr>
      <tr>
        <td style="border:none;padding:2pt 0;vertical-align:top;">Hal</td>
        <td style="border:none;vertical-align:top;">:</td>
        <td colspan="2" style="border:none;"><strong>${esc(c.reportTitle)} (${esc(report.periodLabel)})</strong></td>
      </tr>
    </table>

    <p>Kepada Yth.<br/><strong>${nl2br(c.recipientLine)}</strong><br/>di Tempat</p>

    <p class="narrative">${nl2br(c.letterIntro)}</p>

    <table style="width:80%;margin:10pt 0 14pt 20pt;border-collapse:collapse;font-size:10pt;">
      <tr><td style="width:22%;border:none;padding:3pt 0;"><strong>BAB I</strong></td><td style="width:4%;border:none;">:</td><td style="border:none;">SIMPULAN DAN REKOMENDASI</td></tr>
      <tr><td style="border:none;padding:3pt 0;"><strong>BAB II</strong></td><td style="border:none;">:</td><td style="border:none;">URAIAN HASIL EVALUASI</td></tr>
      <tr><td style="border:none;padding:3pt 0;"><strong>LAMPIRAN</strong></td><td style="border:none;">:</td><td style="border:none;">LAMPIRAN 1 S.D. LAMPIRAN 19</td></tr>
    </table>

    <table class="kpi-grid">
      <tr>
        <td>
          <div class="kpi-label">Kinerja KemenPUPR</div>
          <div class="kpi-val">${fmt2(report.lampiran5.aspectScores.total)}</div>
          <div style="font-size:8.5pt;font-weight:bold;">${esc(report.lampiran5.category)}</div>
        </td>
        <td>
          <div class="kpi-label">Kepmendagri 47/1999</div>
          <div class="kpi-val">${fmt2(report.lampiran6.totalScoreCurrent)}</div>
          <div style="font-size:8.5pt;font-weight:bold;">${esc(report.lampiran6.categoryCurrent)}</div>
        </td>
        <td>
          <div class="kpi-label">Rasio FCR (NRW Riil)</div>
          <div class="kpi-val">${fmt2(report.lampiran13.rasioFcrRiilPct)}%</div>
          <div style="font-size:8.5pt;">Tarif Rp${fmt2(report.lampiran13.tarifRataRata)}/m&sup3;</div>
        </td>
        <td>
          <div class="kpi-label">Maturitas SPIP</div>
          <div class="kpi-val">${fmt2(spipAvg)}</div>
          <div style="font-size:8.5pt;">dari 5,00 (25 Sub-Unsur)</div>
        </td>
      </tr>
    </table>

    <div style="font-size:9pt;color:#374151;margin-top:10pt;">
      <strong>Dasar Penugasan SPI:</strong> ${esc(c.assignmentLetterNumber)} tanggal ${esc(c.assignmentLetterDate)}
      ${c.extensionLetterNumber ? ` jo. ${esc(c.extensionLetterNumber)} tanggal ${esc(c.extensionLetterDate)}` : ''}.<br/>
      <strong>Tim Evaluasi SPI:</strong> Pengendali Mutu: ${esc(c.reviewerName)} | Ketua Tim: ${esc(c.teamLeaderName)}${c.teamMembers ? ` | Anggota: ${esc(c.teamMembers)}` : ''}.
    </div>

    <div class="sig-box">
      <div>${esc(c.signerTitle)},</div>
      <div class="sig-space"></div>
      <div><strong><u>${esc(c.signerName)}</u></strong></div>
      ${c.signerNip ? `<div style="font-size:9pt;">NIP/NIK. ${esc(c.signerNip)}</div>` : ''}
    </div>
  </div>

  <!-- ==================== BAB I ==================== -->
  <div class="page-break">
    <h1 class="bab-title">BAB I<br/>SIMPULAN DAN REKOMENDASI</h1>
    <h2 class="sec-title">A. SIMPULAN</h2>
    <p class="narrative">${nl2br(b1.introParagraph)}</p>

    ${b1.simpulanPoints
      .map(
        (pt, idx) => `
      <h3 class="sub-title">${pt.no || idx + 1}. ${esc(pt.title)}</h3>
      <p class="narrative">${nl2br(pt.content)}</p>
    `
      )
      .join('')}

    <h2 class="sec-title">B. REKOMENDASI</h2>
    <p class="narrative">${nl2br(b1.rekomendasiIntro)}</p>

    <table class="data-table">
      <thead>
        <tr>
          <th style="width:5%;">No</th>
          <th style="width:20%;">Pihak / Sasaran</th>
          <th style="width:45%;">Uraian Rekomendasi SPI</th>
          <th style="width:18%;">Dasar / Acuan</th>
          <th style="width:12%;">Target Waktu</th>
        </tr>
      </thead>
      <tbody>
        ${b1.rekomendasiItems
          .map(
            (rec, i) => `
          <tr>
            <td class="ctr">${rec.no || i + 1}</td>
            <td>${esc(rec.targetParty)}</td>
            <td>
              <div>${nl2br(rec.description)}</div>
              ${
                rec.subItems && rec.subItems.length > 0
                  ? `<ol type="a" style="margin:3pt 0 0 0;">${rec.subItems
                      .map((s) => `<li>${esc(s)}</li>`)
                      .join('')}</ol>`
                  : ''
              }
            </td>
            <td>${esc(rec.legalRef || '-')}</td>
            <td class="ctr">${esc(rec.targetTimeline || '-')}</td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>

    <p class="narrative">${nl2br(b1.rekomendasiClosing)}</p>

    <div class="sig-box">
      <div>${esc(c.signerTitle)},</div>
      <div class="sig-space"></div>
      <div><strong><u>${esc(c.signerName)}</u></strong></div>
      ${c.signerNip ? `<div style="font-size:9pt;">NIP/NIK. ${esc(c.signerNip)}</div>` : ''}
    </div>
  </div>

  <!-- ==================== BAB II ==================== -->
  <div class="page-break">
    <h1 class="bab-title">BAB II<br/>URAIAN HASIL EVALUASI</h1>

    <h2 class="sec-title">A. Dasar Evaluasi</h2>
    <ol>
      ${b2.dasarEvaluasi.map((d) => `<li>${esc(d)}</li>`).join('')}
    </ol>

    <h2 class="sec-title">B. Tujuan, Ruang Lingkup, Sasaran, dan Metodologi Evaluasi</h2>
    <h3 class="sub-title">1. Tujuan Evaluasi</h3>
    <ol>
      ${b2.tujuanEvaluasi.map((t) => `<li>${esc(t)}</li>`).join('')}
    </ol>
    <h3 class="sub-title">2. Ruang Lingkup Evaluasi</h3>
    <p class="narrative">${nl2br(b2.ruangLingkupIntro)}</p>
    <h3 class="sub-title">3. Sasaran Evaluasi</h3>
    <ol>
      ${b2.sasaranEvaluasi.map((s) => `<li>${esc(s)}</li>`).join('')}
    </ol>
    <h3 class="sub-title">4. Metodologi dan Standar Evaluasi</h3>
    <p class="narrative">${nl2br(b2.metodologiEvaluasi)}</p>

    <h2 class="sec-title">C. Informasi Umum</h2>
    <h3 class="sub-title">1. Uraian Ringkas Penyelenggaraan SPAM Perpipaan Perkotaan</h3>
    <p class="narrative">${nl2br(b2.infoUmum.ringkasSpamKabupaten)}</p>
    <h3 class="sub-title">2. Pendirian dan Data Umum BUMD Air Minum</h3>
    <p class="narrative">${nl2br(b2.infoUmum.pendirian)}</p>
    <table class="data-table">
      <tbody>
        <tr><td style="width:28%;"><strong>Nama BUMD Air Minum</strong></td><td>${esc(b2.infoUmum.namaBumd)}</td></tr>
        <tr><td><strong>Alamat</strong></td><td>${esc(b2.infoUmum.alamat)}</td></tr>
        <tr><td><strong>Telepon / Email / Website</strong></td><td>${esc(b2.infoUmum.telepon)} | ${esc(b2.infoUmum.email)} | ${esc(b2.infoUmum.website)}</td></tr>
        <tr><td><strong>Visi</strong></td><td>${esc(b2.infoUmum.visi)}</td></tr>
        <tr><td><strong>Misi</strong></td><td><ol style="margin:0;">${b2.infoUmum.misi.map((m) => `<li>${esc(m)}</li>`).join('')}</ol></td></tr>
      </tbody>
    </table>

    <h3 class="sub-title">3. Tujuan dan Fungsi Perusahaan</h3>
    <ol>${b2.infoUmum.tujuanPerusahaan.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>
    <p class="narrative">${nl2br(b2.infoUmum.fungsiPerusahaan)}</p>

    <h3 class="sub-title">4. Struktur Organisasi dan Komposisi Pegawai (SOTK)</h3>
    <p class="narrative"><strong>Susunan Organisasi:</strong> ${nl2br(b2.infoUmum.susunanOrganisasi)}</p>
    <p class="narrative"><strong>Dewan Pengawas:</strong> ${nl2br(b2.infoUmum.dewanPengawas)}</p>
    <p class="narrative"><strong>Direksi:</strong> ${nl2br(b2.infoUmum.direksi)}</p>
    <table class="data-table">
      <thead>
        <tr>
          <th>No</th>
          <th>SOTK</th>
          <th class="num">Pegawai Tetap</th>
          <th class="num">Tidak Tetap</th>
          <th class="num">Teknis</th>
          <th class="num">Non Teknis</th>
          <th class="num">Jumlah</th>
        </tr>
      </thead>
      <tbody>
        ${b2.infoUmum.sotkRows
          .map(
            (r, i) => `
          <tr>
            <td class="ctr">${i + 1}</td>
            <td>${esc(r.sotk)}</td>
            <td class="num">${fmt0(r.tetap)}</td>
            <td class="num">${fmt0(r.tidakTetap)}</td>
            <td class="num">${fmt0(r.teknis)}</td>
            <td class="num">${fmt0(r.nonTeknis)}</td>
            <td class="num"><strong>${fmt0((Number(r.tetap) || 0) + (Number(r.tidakTetap) || 0))}</strong></td>
          </tr>
        `
          )
          .join('')}
        <tr class="row-sub">
          <td colspan="2" class="ctr"><strong>Jumlah</strong></td>
          <td class="num"><strong>${fmt0(sotkTot.tetap)}</strong></td>
          <td class="num"><strong>${fmt0(sotkTot.tidakTetap)}</strong></td>
          <td class="num"><strong>${fmt0(sotkTot.teknis)}</strong></td>
          <td class="num"><strong>${fmt0(sotkTot.nonTeknis)}</strong></td>
          <td class="num"><strong>${fmt0(sotkTot.tetap + sotkTot.tidakTetap)}</strong></td>
        </tr>
      </tbody>
    </table>
    <p class="narrative"><strong>Keberadaan dan Kedudukan SPI:</strong> ${nl2br(b2.infoUmum.keberadaanSpi)}</p>
    <h3 class="sub-title">5. Laporan Keuangan (${esc(b2.infoUmum.opiniAuditor)})</h3>
    <p class="narrative">${nl2br(b2.infoUmum.laporanKeuanganNarasi)}</p>

    <h2 class="sec-title">D. Hasil Evaluasi Penyelenggaraan SPAM Perpipaan Perkotaan BUMD Air Minum</h2>

    <h3 class="sub-title">1. Capaian Target Kegiatan Prioritas Nasional Penyediaan Akses Air Minum</h3>
    <p class="narrative">${nl2br(he.sub1Intro)}</p>
    <h4 class="mini-title">a. Akses Air Minum Jaringan Perpipaan</h4>
    <p class="narrative">${nl2br(he.sub1RtPerpipaan)}</p>
    <h4 class="mini-title">b. Akses Air Minum Aman</h4>
    <p class="narrative">${nl2br(he.sub1RtAman)}</p>
    <h4 class="mini-title">c. Pengukuran Kinerja BUMD Air Minum (KemenPUPR / BPPSPAM &amp; Kepmendagri 47/1999)</h4>
    <table class="data-table">
      <thead>
        <tr><th>Aspek KemenPUPR</th><th class="num">Tahun ${report.year}</th><th class="num">Tahun ${prevYear}</th><th class="num">Naik / (Turun)</th></tr>
      </thead>
      <tbody>
        <tr><td>Keuangan</td><td class="num">${fmt2(report.lampiran5.aspectScores.keuangan)}</td><td class="num">${fmt2(report.lampiran5.prevAspectScores.keuangan)}</td><td class="num">${fmt2(report.lampiran5.aspectScores.keuangan - report.lampiran5.prevAspectScores.keuangan)}</td></tr>
        <tr><td>Pelayanan</td><td class="num">${fmt2(report.lampiran5.aspectScores.pelayanan)}</td><td class="num">${fmt2(report.lampiran5.prevAspectScores.pelayanan)}</td><td class="num">${fmt2(report.lampiran5.aspectScores.pelayanan - report.lampiran5.prevAspectScores.pelayanan)}</td></tr>
        <tr><td>Operasional</td><td class="num">${fmt2(report.lampiran5.aspectScores.operasional)}</td><td class="num">${fmt2(report.lampiran5.prevAspectScores.operasional)}</td><td class="num">${fmt2(report.lampiran5.aspectScores.operasional - report.lampiran5.prevAspectScores.operasional)}</td></tr>
        <tr><td>SDM</td><td class="num">${fmt2(report.lampiran5.aspectScores.sdm)}</td><td class="num">${fmt2(report.lampiran5.prevAspectScores.sdm)}</td><td class="num">${fmt2(report.lampiran5.aspectScores.sdm - report.lampiran5.prevAspectScores.sdm)}</td></tr>
        <tr class="row-sub"><td><strong>Total Skor (${esc(report.lampiran5.category)})</strong></td><td class="num"><strong>${fmt2(report.lampiran5.aspectScores.total)}</strong></td><td class="num"><strong>${fmt2(report.lampiran5.prevAspectScores.total)}</strong></td><td class="num"><strong>${fmt2(report.lampiran5.aspectScores.total - report.lampiran5.prevAspectScores.total)}</strong></td></tr>
      </tbody>
    </table>
    <p class="narrative">${nl2br(he.sub1PuprNarasi)}</p>

    <table class="data-table">
      <thead>
        <tr><th>Aspek Kepmendagri 47/1999</th><th class="num">Tahun ${report.year}</th><th class="num">Tahun ${prevYear}</th><th class="num">Naik / (Turun)</th></tr>
      </thead>
      <tbody>
        <tr><td>Keuangan (Bobot 45)</td><td class="num">${fmt2(report.lampiran6.keuanganScoreCurrent)}</td><td class="num">${fmt2(report.lampiran6.keuanganScorePrev)}</td><td class="num">${fmt2(report.lampiran6.keuanganScoreCurrent - report.lampiran6.keuanganScorePrev)}</td></tr>
        <tr><td>Operasional (Bobot 40)</td><td class="num">${fmt2(report.lampiran6.operasionalScoreCurrent)}</td><td class="num">${fmt2(report.lampiran6.operasionalScorePrev)}</td><td class="num">${fmt2(report.lampiran6.operasionalScoreCurrent - report.lampiran6.operasionalScorePrev)}</td></tr>
        <tr><td>Administrasi (Bobot 15)</td><td class="num">${fmt2(report.lampiran6.administrasiScoreCurrent)}</td><td class="num">${fmt2(report.lampiran6.administrasiScorePrev)}</td><td class="num">${fmt2(report.lampiran6.administrasiScoreCurrent - report.lampiran6.administrasiScorePrev)}</td></tr>
        <tr class="row-sub"><td><strong>Total Nilai (${esc(report.lampiran6.categoryCurrent)})</strong></td><td class="num"><strong>${fmt2(report.lampiran6.totalScoreCurrent)}</strong></td><td class="num"><strong>${fmt2(report.lampiran6.totalScorePrev)}</strong></td><td class="num"><strong>${fmt2(report.lampiran6.totalScoreCurrent - report.lampiran6.totalScorePrev)}</strong></td></tr>
      </tbody>
    </table>
    <p class="narrative">${nl2br(he.sub1KepmendagriNarasi)}</p>

    <h3 class="sub-title">2. Capaian Target Proyek Prioritas Nasional (RPJMN)</h3>
    <table class="data-table">
      <thead>
        <tr>
          <th>No</th>
          <th>Proyek Prioritas</th>
          <th>Indikator</th>
          <th class="ctr">Target Nasional</th>
          <th class="ctr">Target Kabupaten</th>
          <th class="ctr">Realisasi Kabupaten</th>
          <th class="ctr">% Capaian</th>
        </tr>
      </thead>
      <tbody>
        ${he.sub2RpjmnRows
          .map(
            (r) => `
          <tr>
            <td class="ctr">${esc(r.noGroup)}</td>
            <td>${esc(r.proyekPrioritas)}</td>
            <td>${esc(r.indikator)}</td>
            <td class="ctr">${esc(r.targetNasional)}</td>
            <td class="ctr">${esc(r.targetKabupaten)}</td>
            <td class="ctr">${esc(r.realisasiKabupaten)}</td>
            <td class="ctr">${esc(r.persenCapaian)}</td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>
    <p class="narrative">${nl2br(he.sub2RpjmnNarasi)}</p>

    <h4 class="mini-title">Rincian Kategori Kehilangan Air (NRW Distribusi)</h4>
    <table class="data-table">
      <thead>
        <tr><th>Kelompok</th><th>Sub Kelompok</th><th class="num">Volume (m&sup3;)</th><th class="num">% NRW</th></tr>
      </thead>
      <tbody>
        ${he.sub2NrwCategories
          .map(
            (r) => `
          <tr>
            <td>${esc(r.kelompok)}</td>
            <td>${esc(r.subKelompok)}</td>
            <td class="num">${fmt2(r.volumeM3)}</td>
            <td class="num">${fmt2(r.persenNrw)}%</td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>
    <p class="narrative">${nl2br(he.sub2FcrNarasi)}</p>

    <h3 class="sub-title">3. Penyelenggaraan SPAM Jaringan Perpipaan Perkotaan</h3>
    <p class="narrative">${nl2br(he.sub3SpamIntro)}</p>

    <h4 class="mini-title">Realisasi Pembiayaan Pengembangan SPAM</h4>
    <table class="data-table">
      <thead>
        <tr>
          <th>No</th><th>Sumber Pembiayaan</th>
          <th class="num">Air Baku (Rp)</th><th class="num">Produksi (Rp)</th>
          <th class="num">Distribusi (Rp)</th><th class="num">Pelayanan (Rp)</th><th class="num">Jumlah (Rp)</th>
        </tr>
      </thead>
      <tbody>
        ${he.sub3PembiayaanRows
          .map((r, i) => {
            const tot =
              (Number(r.unitAirBaku) || 0) +
              (Number(r.unitProduksi) || 0) +
              (Number(r.unitDistribusi) || 0) +
              (Number(r.unitPelayanan) || 0);
            return `
              <tr>
                <td class="ctr">${i + 1}</td>
                <td>${esc(r.sumberPembiayaan)}</td>
                <td class="num">${fmtRp(r.unitAirBaku)}</td>
                <td class="num">${fmtRp(r.unitProduksi)}</td>
                <td class="num">${fmtRp(r.unitDistribusi)}</td>
                <td class="num">${fmtRp(r.unitPelayanan)}</td>
                <td class="num"><strong>${fmtRp(tot)}</strong></td>
              </tr>
            `;
          })
          .join('')}
      </tbody>
    </table>
    <p class="narrative">${nl2br(he.sub3PembiayaanNarasi)}</p>

    <h4 class="mini-title">a. Unit Air Baku (Izin SIPA, Baku Mutu, Intake &amp; Potensi)</h4>
    <p class="narrative">${nl2br(he.sub3UnitAirBakuIzinNarasi)}</p>
    <table class="data-table">
      <thead>
        <tr><th>No</th><th>Kategori</th><th>Sumber Air Baku</th><th>Jenis</th><th>Lokasi Intake</th><th>Baku Mutu</th><th class="num">Realisasi (L/d)</th></tr>
      </thead>
      <tbody>
        ${he.sub3BakuMutuRows
          .map(
            (r, i) => `
          <tr>
            <td class="ctr">${i + 1}</td>
            <td>${esc(r.kategori)}</td>
            <td>${esc(r.sumberAirBaku)}</td>
            <td>${esc(r.jenisSumber)}</td>
            <td>${esc(r.lokasiIntake)}</td>
            <td>${esc(r.bakuMutuStatus)}</td>
            <td class="num">${fmt2(r.realisasiLd)}</td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>
    <table class="data-table">
      <thead>
        <tr><th>No</th><th>Unit Intake</th><th class="num">Kap. Terpasang (L/d)</th><th>Sumber</th><th class="ctr">Izin</th><th class="num">Real (L/d)</th><th>IPA Tujuan</th><th class="num">Kap. IPA (L/d)</th><th class="num">Riil IPA (L/d)</th></tr>
      </thead>
      <tbody>
        ${he.sub3UnitIntakeRows
          .map(
            (r, i) => `
          <tr>
            <td class="ctr">${i + 1}</td>
            <td>${esc(r.namaIntake)}</td>
            <td class="num">${fmt2(r.kapTerpasangLd)}</td>
            <td>${esc(r.sumberAirBaku)}</td>
            <td class="ctr">${esc(r.izinLd)}</td>
            <td class="num">${fmt2(r.realLd)}</td>
            <td>${esc(r.ipaTujuan)}</td>
            <td class="num">${r.ipaKapTerpasangLd ? fmt2(r.ipaKapTerpasangLd) : '-'}</td>
            <td class="num">${r.ipaKapRiilLd ? fmt2(r.ipaKapRiilLd) : '-'}</td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>
    <p class="narrative">${nl2br(he.sub3PotensiAirBakuNarasi)}</p>

    <h4 class="mini-title">b. Unit Produksi</h4>
    <table class="data-table">
      <thead>
        <tr>
          <th>No</th><th>Unit SPAM</th><th>Thn</th><th class="num">L/d</th>
          <th class="num">Terpasang (m&sup3;)</th><th class="num">Idle Sumber</th>
          <th class="num">Riil (m&sup3;)</th><th class="num">Produksi (m&sup3;)</th>
          <th class="num">Idle Prod</th><th class="num">Hilang (m&sup3;)</th><th class="num">Distribusi (m&sup3;)</th>
        </tr>
      </thead>
      <tbody>
        ${he.sub3UnitProduksiRows
          .map(
            (r, i) => `
          <tr>
            <td class="ctr">${i + 1}</td>
            <td>${esc(r.namaUnit)}</td>
            <td class="ctr">${esc(r.tahun)}</td>
            <td class="num">${fmt2(r.terpasangLd)}</td>
            <td class="num">${fmt0(r.terpasangM3)}</td>
            <td class="num">${fmt0(r.idleSumberM3)}</td>
            <td class="num">${fmt0(r.riilM3)}</td>
            <td class="num">${fmt0(r.produksiM3)}</td>
            <td class="num">${fmt0(r.idleProduksiM3)}</td>
            <td class="num">${fmt0(r.hilangProduksiM3)}</td>
            <td class="num">${fmt0(r.distribusiM3)}</td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>
    <p class="narrative">${nl2br(he.sub3UnitProduksiNarasi)}</p>

    <h4 class="mini-title">c. Unit Distribusi, Reservoir &amp; Sebaran Distribusi</h4>
    <table class="data-table">
      <thead>
        <tr><th>No</th><th>Unit Distribusi</th><th class="num">Vol. Dist (m&sup3;)</th><th>Reservoir</th><th class="ctr">Unit</th><th class="num">Kap (m&sup3;)</th><th>Lokasi</th><th class="num">SR</th><th class="num">NRW (m&sup3;)</th><th class="num">% NRW</th></tr>
      </thead>
      <tbody>
        ${he.sub3UnitDistribusiRows
          .map(
            (r, i) => `
          <tr>
            <td class="ctr">${i + 1}</td>
            <td>${esc(r.unitDistribusi)}</td>
            <td class="num">${r.volumeDistribusiM3 ? fmt0(r.volumeDistribusiM3) : '-'}</td>
            <td>${esc(r.reservoirNama)}</td>
            <td class="ctr">${fmt0(r.reservoirUnit)}</td>
            <td class="num">${fmt0(r.reservoirM3)}</td>
            <td>${esc(r.areaLokasi)}</td>
            <td class="num">${r.areaSr ? fmt0(r.areaSr) : '-'}</td>
            <td class="num">${r.nrwM3 ? fmt0(r.nrwM3) : '-'}</td>
            <td class="num">${r.nrwPersen ? fmt2(r.nrwPersen) + '%' : '-'}</td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>
    <p class="narrative">${nl2br(he.sub3DistribusiNarasi)}</p>

    <h4 class="mini-title">d. Unit Pelayanan (4K &amp; Tekanan Air)</h4>
    <p class="narrative">${nl2br(he.sub3UnitPelayananNarasi)}</p>

    <h3 class="sub-title">4. Penyusunan dan Pelaksanaan RKA BUMD Air Minum</h3>
    <p class="narrative">${nl2br(he.sub4RkaPenyusunanNarasi)}</p>
    <table class="data-table">
      <thead>
        <tr><th>Uraian Pendapatan &amp; Beban Operasi</th><th class="num">Anggaran RKA (Rp)</th><th class="num">Realisasi (Rp)</th><th class="num">Selisih (Rp)</th><th class="num">%</th></tr>
      </thead>
      <tbody>
        ${renderRkaGroup(rkaAir, 'Jumlah Pendapatan Penjualan Air')}
        ${renderRkaGroup(rkaNonAir, 'Jumlah Pendapatan Non Air')}
        ${renderRkaGroup(rkaBeban, 'Jumlah Beban Operasi')}
      </tbody>
    </table>
    <p class="narrative">${nl2br(he.sub4RkaPelaksanaanNarasi)}</p>

    <h3 class="sub-title">5. Penyertaan Modal, Subsidi, dan Hibah Pemerintah Daerah</h3>
    <table class="data-table">
      <thead>
        <tr><th>Kategori</th><th>Uraian</th><th>Nomor</th><th>Tanggal</th><th class="num">Target (Rp)</th><th class="num">Realisasi (Rp)</th><th class="num">Sisa (Rp)</th><th>Peruntukan</th></tr>
      </thead>
      <tbody>
        ${he.sub5DukunganPemdaRows
          .map(
            (r) => `
          <tr>
            <td>${esc(r.kategori)}</td>
            <td>${esc(r.uraian)}</td>
            <td>${esc(r.nomor)}</td>
            <td>${esc(r.tanggal)}</td>
            <td class="num">${fmtRp(r.target)}</td>
            <td class="num">${fmtRp(r.realisasi)}</td>
            <td class="num">${fmtRp(r.sisa)}</td>
            <td>${esc(r.peruntukan)}</td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>
    <p class="narrative">${nl2br(he.sub5DukunganNarasi)}</p>

    <h3 class="sub-title">6. Bantuan Pemerintah yang Belum Ditetapkan Statusnya (BPYBDS)</h3>
    <p class="narrative">${nl2br(he.sub6BpybdsNarasi)}</p>

    <h3 class="sub-title">7. Kontribusi Fiskal / Laba kepada Pemerintah Pusat dan Pemerintah Daerah</h3>
    <table class="data-table">
      <thead>
        <tr>
          <th>Kode</th><th>Uraian</th>
          ${he.sub7FiskalYears.map((y) => `<th class="num">${y} (Rp)</th>`).join('')}
        </tr>
      </thead>
      <tbody>
        ${he.sub7FiskalRows
          .map(
            (r) => `
          <tr>
            <td class="ctr">${esc(r.kode)}</td>
            <td>${esc(r.uraian)}</td>
            <td class="num">${fmtRp(r.tahunMinus3)}</td>
            <td class="num">${fmtRp(r.tahunMinus2)}</td>
            <td class="num">${fmtRp(r.tahunMinus1)}</td>
            <td class="num">${fmtRp(r.tahunIni)}</td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>
    <p class="narrative">${nl2br(he.sub7FiskalNarasi)}</p>

    <h3 class="sub-title">8. Kerja Sama Penyelenggaraan SPAM</h3>
    <p class="narrative">${nl2br(he.sub8KerjasamaNarasi)}</p>

    <h3 class="sub-title">9. Pengelolaan Aset dan Penyelesaian Utang kepada Pemerintah Pusat</h3>
    <p class="narrative">${nl2br(he.sub9AsetUtangNarasi)}</p>

    <h3 class="sub-title">10. Hal-Hal Lainnya yang Perlu Mendapat Perhatian</h3>
    <h4 class="mini-title">a. Tata Kelola (GCG), Manajemen Risiko, Kepatuhan, dan Kapabilitas SPI</h4>
    <p class="narrative">${nl2br(he.sub10GcgMrSpiNarasi)}</p>
    <h4 class="mini-title">b. Identifikasi Risiko Fraud &amp; Penanganan WBS</h4>
    <p class="narrative">${nl2br(he.sub10FraudNarasi)}</p>
    <h4 class="mini-title">c. Informasi Going Concern &amp; Tren 5 Tahun</h4>
    <table class="data-table">
      <thead>
        <tr>
          <th>Uraian</th>
          ${he.sub10GoingConcernYears.map((y) => `<th class="ctr">${y}</th>`).join('')}
          <th class="ctr">Simpulan</th>
        </tr>
      </thead>
      <tbody>
        ${he.sub10Tren5TahunRows
          .map(
            (r) => `
          <tr>
            <td><strong>${esc(r.uraian)}</strong></td>
            ${r.values.map((v) => `<td class="ctr">${esc(v)}</td>`).join('')}
            <td class="ctr"><strong>${esc(r.simpulan)}</strong></td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>
    <p class="narrative">${nl2br(he.sub10GoingConcernNarasi)}</p>
    <h4 class="mini-title">d. Peristiwa Penting Sampai Saat Evaluasi</h4>
    <p class="narrative">${nl2br(he.sub10PeristiwaPentingNarasi)}</p>
    <h4 class="mini-title">e. Tindak Lanjut Rekomendasi Evaluasi Tahun Sebelumnya</h4>
    <p class="narrative">${nl2br(he.sub10TlrIntro)}</p>
    <table class="data-table">
      <thead>
        <tr><th style="width:5%;">No</th><th style="width:36%;">Rekomendasi</th><th style="width:12%;">Status</th><th style="width:25%;">Uraian Tindak Lanjut</th><th style="width:22%;">Penyebab Belum TL</th></tr>
      </thead>
      <tbody>
        ${he.sub10TlrPrevRows
          .map(
            (r, i) => `
          <tr>
            <td class="ctr">${r.no || i + 1}</td>
            <td>${esc(r.rekomendasi)}</td>
            <td class="ctr"><strong>${esc(r.statusTl)}</strong></td>
            <td>${esc(r.uraianTl)}</td>
            <td>${esc(r.penyebabBelum || '-')}</td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>

    ${
      b2.customTables && b2.customTables.length > 0
        ? b2.customTables
            .map(
              (tbl) => `
          <h4 class="mini-title">${esc(tbl.title)}</h4>
          <table class="data-table">
            <thead><tr>${tbl.headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
            <tbody>${tbl.rows.map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody>
          </table>
        `
            )
            .join('')
        : ''
    }
  </div>

  <!-- ==================== LAMPIRAN 1: NERACA ==================== -->
  <div class="page-break">
    ${buildLampiranHeader(report, '1', 'NERACA', `Per ${report.lampiran1.asOfDateCurrent} dan ${report.lampiran1.asOfDatePrev}`)}
    ${buildAccountLinesTable(report.lampiran1.lines, report.lampiran1.asOfDateCurrent, report.lampiran1.asOfDatePrev)}
  </div>

  <!-- ==================== LAMPIRAN 2: LABA RUGI ==================== -->
  <div class="page-break">
    ${buildLampiranHeader(report, '2', 'LAPORAN LABA RUGI', `${report.lampiran2.periodLabelCurrent} dan ${report.lampiran2.periodLabelPrev}`)}
    ${buildAccountLinesTable(report.lampiran2.lines, report.lampiran2.periodLabelCurrent, report.lampiran2.periodLabelPrev)}
  </div>

  <!-- ==================== LAMPIRAN 3: PERUBAHAN EKUITAS ==================== -->
  <div class="page-break">
    ${buildLampiranHeader(report, '3', 'LAPORAN PERUBAHAN EKUITAS', report.periodLabel)}
    <table class="data-table">
      <thead>
        <tr>
          <th>Uraian</th>
          <th class="num">Kekayaan Pemda</th>
          <th class="num">BPYBDS</th>
          <th class="num">Modal Lainnya</th>
          <th class="num">Cad. Tujuan</th>
          <th class="num">Cad. Umum</th>
          <th class="num">Saldo Laba Ditahan</th>
          <th class="num">Jumlah (Rp)</th>
        </tr>
      </thead>
      <tbody>
        ${report.lampiran3.rows
          .map((r) => {
            const sum =
              (Number(r.kekayaanPemda) || 0) +
              (Number(r.bpybds) || 0) +
              (Number(r.modalLainnya) || 0) +
              (Number(r.cadanganTujuan) || 0) +
              (Number(r.cadanganUmum) || 0) +
              (Number(r.saldoLabaDitahan) || 0);
            return `
              <tr class="${r.isEnding ? 'row-sub' : ''}">
                <td>${esc(r.uraian)}</td>
                <td class="num">${fmtRp(r.kekayaanPemda)}</td>
                <td class="num">${fmtRp(r.bpybds)}</td>
                <td class="num">${fmtRp(r.modalLainnya)}</td>
                <td class="num">${fmtRp(r.cadanganTujuan)}</td>
                <td class="num">${fmtRp(r.cadanganUmum)}</td>
                <td class="num">${fmtRp(r.saldoLabaDitahan)}</td>
                <td class="num"><strong>${fmtRp(sum)}</strong></td>
              </tr>
            `;
          })
          .join('')}
      </tbody>
    </table>
  </div>

  <!-- ==================== LAMPIRAN 4: ARUS KAS ==================== -->
  <div class="page-break">
    ${buildLampiranHeader(report, '4', 'LAPORAN ARUS KAS', report.periodLabel)}
    ${buildAccountLinesTable(report.lampiran4.lines, `Tahun ${report.year}`, `Tahun ${prevYear}`)}
  </div>

  <!-- ==================== LAMPIRAN 5: PENILAIAN KINERJA KEMENPUPR ==================== -->
  <div class="page-break">
    ${buildLampiranHeader(report, '5', 'PENILAIAN TINGKAT KESEHATAN MENURUT INDIKATOR KEMENPUPR (BPPSPAM)', report.periodLabel)}
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:6%;">Kode</th>
          <th style="width:24%;">Aspek / Indikator</th>
          <th style="width:26%;">Rumus</th>
          <th style="width:14%;" class="num">Capaian</th>
          <th style="width:10%;" class="num">Bobot</th>
          <th style="width:10%;" class="ctr">Nilai</th>
          <th style="width:10%;" class="num">Hasil</th>
        </tr>
      </thead>
      <tbody>
        ${(['KEUANGAN', 'PELAYANAN', 'OPERASIONAL', 'SDM'] as const)
          .map((asp) => {
            const labelMap = {
              KEUANGAN: 'I. ASPEK KEUANGAN',
              PELAYANAN: 'II. ASPEK PELAYANAN',
              OPERASIONAL: 'III. ASPEK OPERASIONAL',
              SDM: 'IV. ASPEK SUMBER DAYA MANUSIA',
            };
            const scoreKey = asp.toLowerCase() as 'keuangan' | 'pelayanan' | 'operasional' | 'sdm';
            const inds = report.lampiran5.indicators.filter((i) => i.aspect === asp);
            return `
              <tr class="row-l0">
                <td colspan="6">${labelMap[asp]}</td>
                <td class="num">${fmt2(report.lampiran5.aspectScores[scoreKey])}</td>
              </tr>
              ${inds
                .map(
                  (ind) => `
                <tr>
                  <td class="ctr">${esc(ind.code)}</td>
                  <td>${esc(ind.name)}</td>
                  <td style="font-size:7.5pt;">${esc(ind.formulaTop)} / ${esc(ind.formulaBottom)} ${esc(ind.formulaSuffix)}</td>
                  <td class="num">${fmt2(ind.rawValue)}${ind.unit === '%' ? '%' : ind.unit === 'm3' ? ' m&sup3;' : ind.unit === 'jam' ? ' jam' : ''}</td>
                  <td class="num">${formatIdNumber(ind.weight, 3)}</td>
                  <td class="ctr">${ind.score}</td>
                  <td class="num"><strong>${fmt2(ind.weightedScore)}</strong></td>
                </tr>
              `
                )
                .join('')}
            `;
          })
          .join('')}
        <tr class="row-sub">
          <td colspan="6" class="ctr"><strong>JUMLAH NILAI YANG DIPEROLEH / KATEGORI KEMENPUPR</strong></td>
          <td class="num"><strong>${fmt2(report.lampiran5.aspectScores.total)} (${esc(report.lampiran5.category)})</strong></td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- ==================== LAMPIRAN 6: KEPMENDAGRI 47/1999 ==================== -->
  <div class="page-break">
    ${buildLampiranHeader(report, '6', 'PERHITUNGAN DAN PENILAIAN INDIKATOR KINERJA KEPMENDAGRI NO. 47 TAHUN 1999', `Tahun ${report.year} dan ${prevYear}`)}
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:6%;">No</th>
          <th style="width:32%;">Indikator</th>
          <th style="width:22%;">Rumus / Kriteria</th>
          <th style="width:12%;" class="ctr">Capaian ${report.year}</th>
          <th style="width:8%;" class="ctr">Nilai ${report.year}</th>
          <th style="width:12%;" class="ctr">Capaian ${prevYear}</th>
          <th style="width:8%;" class="ctr">Nilai ${prevYear}</th>
        </tr>
      </thead>
      <tbody>
        ${(['KEUANGAN', 'OPERASIONAL', 'ADMINISTRASI'] as const)
          .map((asp) => {
            const inds = report.lampiran6.indicators.filter((i) => i.aspect === asp);
            const meta =
              asp === 'KEUANGAN'
                ? {
                    title: 'I. ASPEK KEUANGAN (Bobot 45 | Maks 60)',
                    pCur: report.lampiran6.keuanganPointsCurrent,
                    sCur: report.lampiran6.keuanganScoreCurrent,
                    pPrev: report.lampiran6.keuanganPointsPrev,
                    sPrev: report.lampiran6.keuanganScorePrev,
                  }
                : asp === 'OPERASIONAL'
                ? {
                    title: 'II. ASPEK OPERASIONAL (Bobot 40 | Maks 47)',
                    pCur: report.lampiran6.operasionalPointsCurrent,
                    sCur: report.lampiran6.operasionalScoreCurrent,
                    pPrev: report.lampiran6.operasionalPointsPrev,
                    sPrev: report.lampiran6.operasionalScorePrev,
                  }
                : {
                    title: 'III. ASPEK ADMINISTRASI (Bobot 15 | Maks 36)',
                    pCur: report.lampiran6.administrasiPointsCurrent,
                    sCur: report.lampiran6.administrasiScoreCurrent,
                    pPrev: report.lampiran6.administrasiPointsPrev,
                    sPrev: report.lampiran6.administrasiScorePrev,
                  };
            return `
              <tr class="row-l0"><td colspan="7">${meta.title}</td></tr>
              ${inds
                .map(
                  (ind) => `
                <tr>
                  <td class="ctr">${esc(ind.code)}</td>
                  <td>${esc(ind.name)}</td>
                  <td style="font-size:7.5pt;">${esc(ind.formulaDesc)}</td>
                  <td class="ctr">${esc(ind.displayValueCurrent)}</td>
                  <td class="ctr"><strong>${ind.pointsCurrent}</strong></td>
                  <td class="ctr">${esc(ind.displayValuePrev)}</td>
                  <td class="ctr">${ind.pointsPrev}</td>
                </tr>
              `
                )
                .join('')}
              <tr class="row-sub">
                <td colspan="3"><strong>Nilai Kinerja Aspek ${asp}</strong></td>
                <td class="ctr">Poin: ${meta.pCur}</td>
                <td class="ctr"><strong>${fmt2(meta.sCur)}</strong></td>
                <td class="ctr">Poin: ${meta.pPrev}</td>
                <td class="ctr"><strong>${fmt2(meta.sPrev)}</strong></td>
              </tr>
            `;
          })
          .join('')}
        <tr class="row-l0">
          <td colspan="3" class="ctr"><strong>TOTAL NILAI KINERJA &amp; KLASIFIKASI</strong></td>
          <td colspan="2" class="ctr"><strong>${fmt2(report.lampiran6.totalScoreCurrent)} (${esc(report.lampiran6.categoryCurrent)})</strong></td>
          <td colspan="2" class="ctr"><strong>${fmt2(report.lampiran6.totalScorePrev)} (${esc(report.lampiran6.categoryPrev)})</strong></td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- ==================== LAMPIRAN 7, 8, 9 ==================== -->
  <div class="page-break">
    ${buildLampiranHeader(report, '7', 'RINGKASAN PENYELESAIAN HUTANG KEPADA PEMERINTAH PUSAT', `Posisi s.d. ${report.lampiran7.posisiTanggal}`)}
    <table class="data-table">
      <thead><tr><th>Uraian</th><th class="num">Nilai (Rp)</th></tr></thead>
      <tbody>
        <tr><td>Pokok Hutang</td><td class="num">${fmtRp(report.lampiran7.pokokHutang)}</td></tr>
        <tr><td>Bunga</td><td class="num">${fmtRp(report.lampiran7.bunga)}</td></tr>
        <tr><td>Tunggakan Pokok</td><td class="num">${fmtRp(report.lampiran7.tunggakanPokok)}</td></tr>
        <tr class="row-sub"><td><strong>Jumlah Hutang</strong></td><td class="num"><strong>${fmtRp((Number(report.lampiran7.pokokHutang) || 0) + (Number(report.lampiran7.bunga) || 0) + (Number(report.lampiran7.tunggakanPokok) || 0))}</strong></td></tr>
      </tbody>
    </table>
    <p class="narrative"><em>Catatan: ${esc(report.lampiran7.catatan)}</em></p>

    <div style="margin-top:16pt;"></div>
    ${buildLampiranHeader(report, '8', 'PENYERTAAN MODAL DAN SUBSIDI PEMERINTAH PUSAT/DAERAH SERTA HIBAH', report.periodLabel)}
    <table class="data-table">
      <thead>
        <tr><th>No</th><th>Jenis</th><th>Uraian Aset</th><th>Lokasi</th><th class="ctr">Thn</th><th class="num">Nilai (Rp)</th><th>Sumber</th><th>Keterangan</th></tr>
      </thead>
      <tbody>
        ${report.lampiran8.rows
          .map(
            (r, i) => `
          <tr>
            <td class="ctr">${i + 1}</td>
            <td>${esc(r.jenisPemberian)}</td>
            <td>${esc(r.uraianAset)}</td>
            <td>${esc(r.lokasi)}</td>
            <td class="ctr">${r.tahunPerolehan}</td>
            <td class="num">${fmtRp(r.nilaiRp)}</td>
            <td>${esc(r.sumberDana)}</td>
            <td>${esc(r.keterangan)}</td>
          </tr>
        `
          )
          .join('')}
        <tr class="row-sub">
          <td colspan="5" class="ctr"><strong>Total Penyertaan Modal &amp; Hibah</strong></td>
          <td class="num"><strong>${fmtRp(report.lampiran8.rows.reduce((s, r) => s + (Number(r.nilaiRp) || 0), 0))}</strong></td>
          <td colspan="2"></td>
        </tr>
      </tbody>
    </table>
  </div>

  <div class="page-break">
    ${buildLampiranHeader(report, '9', 'BANTUAN PEMERINTAH YANG BELUM DITETAPKAN STATUSNYA (BPYBDS)', report.periodLabel)}
    <table class="data-table">
      <thead>
        <tr><th>No</th><th>Status Neraca</th><th>Uraian Aset</th><th>Lokasi</th><th class="ctr">Thn</th><th class="num">Nilai (Rp)</th><th>Sumber</th><th class="ctr">Digunakan</th></tr>
      </thead>
      <tbody>
        ${report.lampiran9.rows
          .map(
            (r, i) => `
          <tr>
            <td class="ctr">${i + 1}</td>
            <td class="ctr">${r.balanceSheetStatus === 'ON' ? 'On BS' : 'Off BS'}</td>
            <td>${esc(r.uraianAset)}</td>
            <td>${esc(r.lokasi)}</td>
            <td class="ctr">${r.tahunPerolehan}</td>
            <td class="num">${fmtRp(r.nilaiRp)}</td>
            <td>${esc(r.sumberDana)}</td>
            <td class="ctr">${r.digunakan ? 'Ya' : 'Tidak'}</td>
          </tr>
        `
          )
          .join('')}
        <tr class="row-sub">
          <td colspan="5" class="ctr"><strong>Total BPYBDS</strong></td>
          <td class="num"><strong>${fmtRp(report.lampiran9.rows.reduce((s, r) => s + (Number(r.nilaiRp) || 0), 0))}</strong></td>
          <td colspan="2"></td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- ==================== LAMPIRAN 10: CAKUPAN PELAYANAN ==================== -->
  <div class="page-break">
    ${buildLampiranHeader(report, '10', 'PERHITUNGAN CAKUPAN PELAYANAN & SEBARAN PELANGGAN PER KECAMATAN', report.periodLabel)}
    <table class="data-table">
      <thead><tr><th>Uraian Cakupan Pelayanan</th><th class="num">Administratif</th><th class="num">Teknis</th></tr></thead>
      <tbody>
        <tr><td>Jumlah Penduduk (Jiwa)</td><td class="num">${fmt0(report.lampiran10.pendudukAdmin)}</td><td class="num">${fmt0(report.lampiran10.pendudukTeknis)}</td></tr>
        <tr><td>Jumlah Kepala Keluarga (KK)</td><td class="num">${fmt0(report.lampiran10.kkAdmin)}</td><td class="num">${fmt0(report.lampiran10.kkTeknis)}</td></tr>
        <tr><td>Rata-rata Jiwa per KK</td><td class="num">${formatIdNumber(report.lampiran10.rataJiwaAdmin, 4)}</td><td class="num">${formatIdNumber(report.lampiran10.rataJiwaTeknis, 4)}</td></tr>
        <tr><td>Jumlah Kecamatan Dilayani</td><td class="num">${fmt0(report.lampiran10.kecDilayani)} dari ${fmt0(report.lampiran10.kecTotalAdmin)}</td><td class="num">${fmt0(report.lampiran10.kecDilayani)}</td></tr>
        <tr><td>Jumlah Pelanggan Domestik (RT + Niaga Kecil + Non Aktif)</td><td class="num">${fmt0(report.lampiran10.pelangganRumahTangga + report.lampiran10.pelangganNiagaKecilMenengah + report.lampiran10.pelangganHunianVertikal + report.lampiran10.pelangganHidranUmum + report.lampiran10.pelangganTidakAktifDomestik)} SL</td><td class="num">${fmt0(report.lampiran10.pelangganRumahTangga + report.lampiran10.pelangganNiagaKecilMenengah + report.lampiran10.pelangganHunianVertikal + report.lampiran10.pelangganHidranUmum + report.lampiran10.pelangganTidakAktifDomestik)} SL</td></tr>
        <tr><td>Jumlah Jiwa Terlayani</td><td class="num">${fmt0(report.lampiran10.jiwaTerlayaniAdmin)}</td><td class="num">${fmt0(report.lampiran10.jiwaTerlayaniTeknis)}</td></tr>
        <tr class="row-sub"><td><strong>Persentase Cakupan Pelayanan (%)</strong></td><td class="num"><strong>${fmt2(report.lampiran10.cakupanAdminPct)}%</strong></td><td class="num"><strong>${fmt2(report.lampiran10.cakupanTeknisPct)}%</strong></td></tr>
      </tbody>
    </table>

    <h4 class="mini-title">Sebaran Pelanggan per Kecamatan</h4>
    <table class="data-table">
      <thead>
        <tr>
          <th>Kode</th><th>Kecamatan</th>
          <th class="num">Dom Non-Aktif</th><th class="num">RT</th><th class="num">Niaga/UKM</th>
          <th class="num">Sosial</th><th class="num">Niaga Besar</th><th class="num">Lain2</th><th class="num">Total</th>
        </tr>
      </thead>
      <tbody>
        ${report.lampiran10.sebaranKecamatan
          .map((r) => {
            const tot =
              r.domNonAktif +
              r.domRumahTangga +
              r.domNiagaUkm +
              r.domKomunalVertikal +
              r.domHuTa +
              r.nonDomNonAktif +
              r.nonDomSosial +
              r.nonDomNiagaBesar +
              r.nonDomLain2;
            return `
              <tr>
                <td class="ctr">${esc(r.kode)}</td>
                <td>${esc(r.namaKecamatan)}</td>
                <td class="num">${fmt0(r.domNonAktif)}</td>
                <td class="num">${fmt0(r.domRumahTangga)}</td>
                <td class="num">${fmt0(r.domNiagaUkm)}</td>
                <td class="num">${fmt0(r.nonDomSosial)}</td>
                <td class="num">${fmt0(r.nonDomNiagaBesar)}</td>
                <td class="num">${fmt0(r.nonDomLain2)}</td>
                <td class="num"><strong>${fmt0(tot)}</strong></td>
              </tr>
            `;
          })
          .join('')}
      </tbody>
    </table>
  </div>

  <!-- ==================== LAMPIRAN 11: KUALITAS AIR ==================== -->
  <div class="page-break">
    ${buildLampiranHeader(report, '11', 'DATA UJI KUALITAS AIR DAN TEMPAT UJI KUALITAS AIR (DAFTAR 1–3)', `Jiwa Dilayani: ${fmt0(report.lampiran11.jumlahJiwaDilayani)} | Titik Sampel Minimal: ${fmt0(report.lampiran11.titikSampelMinimal)}`)}
    <table class="data-table">
      <thead>
        <tr>
          <th>Bulan</th>
          <th class="num">Min</th>
          <th class="num">Fisik (T/M)</th>
          <th class="num">Mikro (T/M)</th>
          <th class="num">Kimia Wjb (T/M)</th>
          <th class="num">Intern Terambil</th>
          <th class="num">MSAM</th>
          <th class="num">MSAB</th>
          <th class="num">TMS</th>
          <th>Tempat Uji</th>
        </tr>
      </thead>
      <tbody>
        ${report.lampiran11.bulanan
          .map(
            (b) => `
          <tr>
            <td>${esc(b.bulanNama)}</td>
            <td class="num">${fmt0(b.sampelMinimal)}</td>
            <td class="num">${b.fisikTerambil}/${b.fisikMemenuhi}</td>
            <td class="num">${b.mikroTerambil}/${b.mikroMemenuhi}</td>
            <td class="num">${b.kimiaWajibTerambil}/${b.kimiaWajibMemenuhi}</td>
            <td class="num">${fmt0(b.internTerambil)}</td>
            <td class="num">${fmt0(b.internMsam)}</td>
            <td class="num">${fmt0(b.internMsab)}</td>
            <td class="num">${fmt0(b.internTms)}</td>
            <td>${esc(b.tempatUji)}</td>
          </tr>
        `
          )
          .join('')}
        <tr class="row-sub">
          <td><strong>Total</strong></td>
          <td class="num"><strong>${fmt0(report.lampiran11.titikSampelMinimal)}</strong></td>
          <td class="num"><strong>${l11Summary.fisikTerambil}/${l11Summary.fisikMemenuhi}</strong></td>
          <td class="num"><strong>${l11Summary.mikroTerambil}/${l11Summary.mikroMemenuhi}</strong></td>
          <td class="num"><strong>${l11Summary.kimiaWajibTerambil}/${l11Summary.kimiaWajibMemenuhi}</strong></td>
          <td class="num"><strong>${fmt0(l11Summary.internTerambil)}</strong></td>
          <td class="num"><strong>${fmt0(l11Summary.internMsam)}</strong></td>
          <td class="num"><strong>${fmt0(l11Summary.internMsab)}</strong></td>
          <td class="num"><strong>${fmt0(l11Summary.internTms)}</strong></td>
          <td>MSAM: ${fmt2(l11Summary.pctInternMsam)}% | MSAB: ${fmt2(l11Summary.pctInternMsab)}%</td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- ==================== LAMPIRAN 12, 13, 14 ==================== -->
  <div class="page-break">
    ${buildLampiranHeader(report, '12', 'PENDAPATAN AIR, TARIF, DAN PEMAKAIAN RATA-RATA', report.periodLabel)}
    <table class="data-table">
      <thead>
        <tr><th>Kelompok / Golongan</th><th class="num">Pemakaian (m&sup3;)</th><th class="num">Tarif Rata2 (Rp/m&sup3;)</th><th class="num">Pendapatan Air (Rp)</th><th class="num">Pelanggan (SL)</th></tr>
      </thead>
      <tbody>
        <tr class="row-l0"><td colspan="5">A. Pelanggan Domestik</td></tr>
        ${l12Dom
          .map(
            (r) => `
          <tr>
            <td>${esc(r.namaGolongan)}</td>
            <td class="num">${fmt2(r.pemakaianAirM3)}</td>
            <td class="num">${r.pemakaianAirM3 > 0 ? fmt2(r.pendapatanAirRp / r.pemakaianAirM3) : '-'}</td>
            <td class="num">${fmtRp(r.pendapatanAirRp)}</td>
            <td class="num">${fmt0(r.jumlahPelanggan)}</td>
          </tr>
        `
          )
          .join('')}
        <tr class="row-sub">
          <td>Sub Jumlah Domestik</td>
          <td class="num">${fmt2(l12DomSum.vol)}</td>
          <td class="num">${l12DomSum.vol > 0 ? fmt2(l12DomSum.rev / l12DomSum.vol) : '-'}</td>
          <td class="num">${fmtRp(l12DomSum.rev)}</td>
          <td class="num">${fmt0(l12DomSum.cust)}</td>
        </tr>
        <tr class="row-l0"><td colspan="5">B. Pelanggan Non Domestik</td></tr>
        ${l12NonDom
          .map(
            (r) => `
          <tr>
            <td>${esc(r.namaGolongan)}</td>
            <td class="num">${fmt2(r.pemakaianAirM3)}</td>
            <td class="num">${r.pemakaianAirM3 > 0 ? fmt2(r.pendapatanAirRp / r.pemakaianAirM3) : '-'}</td>
            <td class="num">${fmtRp(r.pendapatanAirRp)}</td>
            <td class="num">${fmt0(r.jumlahPelanggan)}</td>
          </tr>
        `
          )
          .join('')}
        <tr class="row-sub">
          <td>Sub Jumlah Non Domestik</td>
          <td class="num">${fmt2(l12NonDomSum.vol)}</td>
          <td class="num">${l12NonDomSum.vol > 0 ? fmt2(l12NonDomSum.rev / l12NonDomSum.vol) : '-'}</td>
          <td class="num">${fmtRp(l12NonDomSum.rev)}</td>
          <td class="num">${fmt0(l12NonDomSum.cust)}</td>
        </tr>
        <tr class="row-l0">
          <td><strong>TOTAL KESELURUHAN</strong></td>
          <td class="num"><strong>${fmt2(l12TotVol)}</strong></td>
          <td class="num"><strong>${l12TotVol > 0 ? fmt2(l12TotRev / l12TotVol) : '-'}</strong></td>
          <td class="num"><strong>${fmtRp(l12TotRev)}</strong></td>
          <td class="num"><strong>${fmt0(l12TotCust)}</strong></td>
        </tr>
      </tbody>
    </table>

    <div style="margin-top:14pt;"></div>
    ${buildLampiranHeader(report, '13', 'STRUKTUR HARGA POKOK (FULL COST RECOVERY / FCR)', report.periodLabel)}
    <table class="data-table">
      <thead><tr><th>Komponen Analisis FCR</th><th class="num">NRW Standar (${fmt2(report.lampiran13.nrwStandarPct)}%)</th><th class="num">NRW Riil (${fmt2(report.lampiran13.nrwRiilPct)}%)</th></tr></thead>
      <tbody>
        <tr><td>Total Beban Usaha / Operasional</td><td class="num" colspan="2">${formatIdCurrency(report.lampiran13.totalBebanUsaha)}</td></tr>
        <tr><td>Pendapatan Air</td><td class="num" colspan="2">${formatIdCurrency(report.lampiran13.pendapatanAir)}</td></tr>
        <tr><td>Volume Produksi / Distribusi / Terjual (m&sup3;)</td><td class="num" colspan="2">${fmt0(report.lampiran13.volumeProduksiAir)} / ${fmt0(report.lampiran13.volumeDidistribusikan)} / ${fmt0(report.lampiran13.volumeAirDijual)}</td></tr>
        <tr><td>Rata-Rata Tarif Air per m&sup3;</td><td class="num" colspan="2"><strong>Rp${fmt2(report.lampiran13.tarifRataRata)}</strong></td></tr>
        <tr><td>Harga Pokok Air per m&sup3;</td><td class="num">Rp${fmt2(report.lampiran13.hppNrwStandar)}</td><td class="num">Rp${fmt2(report.lampiran13.hppNrwRiil)}</td></tr>
        <tr><td>Selisih Tarif vs Harga Pokok (Rp/m&sup3;)</td><td class="num">Rp${fmt2(report.lampiran13.selisihNrwStandar)}</td><td class="num">Rp${fmt2(report.lampiran13.selisihNrwRiil)}</td></tr>
        <tr class="row-sub"><td><strong>Rasio Full Cost Recovery (FCR)</strong></td><td class="num"><strong>${fmt2(report.lampiran13.rasioFcrStandarPct)}%</strong></td><td class="num"><strong>${fmt2(report.lampiran13.rasioFcrRiilPct)}%</strong></td></tr>
      </tbody>
    </table>
  </div>

  <div class="page-break">
    ${buildLampiranHeader(report, '14', 'RINCIAN BEBAN USAHA / OPERASIONAL', report.periodLabel)}
    <table class="data-table">
      <thead><tr><th>Sektor / Uraian Beban Operasional</th><th class="num">Nilai (Rp)</th></tr></thead>
      <tbody>
        ${l14Sectors
          .map((sec) => {
            const items = report.lampiran14.items.filter((i) => i.sektor === sec.key);
            const sub = items.reduce((s, i) => s + (Number(i.nilaiRp) || 0), 0);
            return `
              <tr class="row-l0"><td colspan="2">${esc(sec.title)}</td></tr>
              ${items.map((i) => `<tr><td style="padding-left:16px;">${esc(i.uraian)}</td><td class="num">${fmtRp(i.nilaiRp)}</td></tr>`).join('')}
              <tr class="row-sub"><td><strong>Jumlah ${esc(sec.title)}</strong></td><td class="num"><strong>${fmtRp(sub)}</strong></td></tr>
            `;
          })
          .join('')}
        <tr class="row-l0">
          <td><strong>JUMLAH BEBAN OPERASIONAL</strong></td>
          <td class="num"><strong>${fmtRp(report.lampiran14.items.reduce((s, i) => s + (Number(i.nilaiRp) || 0), 0))}</strong></td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- ==================== LAMPIRAN 15: MANAJERIAL, DIKLAT & TEKNIS ==================== -->
  <div class="page-break">
    ${buildLampiranHeader(report, '15', 'ASPEK MANAJERIAL, DATA DIKLAT, ASPEK TEKNIS & STATUS PENGELOLAAN SPAM', report.periodLabel)}
    <h4 class="mini-title">15.1 Aspek Manajerial</h4>
    <table class="data-table">
      <thead><tr><th>No</th><th>Uraian Dokumen / Kebijakan</th><th>Informasi</th><th>Masa</th><th>Keterangan / Penetapan</th></tr></thead>
      <tbody>
        ${report.lampiran15.manajerialDocs
          .map(
            (d) => `
          <tr>
            <td class="ctr">${d.no}</td>
            <td>${esc(d.uraian)}</td>
            <td class="ctr">${esc(d.informasi)}</td>
            <td class="ctr">${esc(d.masa)}</td>
            <td>${esc(d.keteranganPenetapan)}</td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>

    <h4 class="mini-title">15.2 Data Pegawai yang Memiliki Sertifikat Pelatihan (${report.lampiran15.pegawaiSertifikat.length} Sertifikat)</h4>
    <table class="data-table">
      <thead><tr><th>No</th><th>Nama Pegawai</th><th>Jabatan</th><th>Jenis Pelatihan</th><th class="ctr">Thn</th><th>Lembaga</th></tr></thead>
      <tbody>
        ${report.lampiran15.pegawaiSertifikat
          .map(
            (p, idx) => `
          <tr>
            <td class="ctr">${idx + 1}</td>
            <td>${esc(p.namaPegawai)}</td>
            <td>${esc(p.jabatan)}</td>
            <td>${esc(p.jenisPelatihan)}</td>
            <td class="ctr">${p.tahunSertifikat}</td>
            <td>${esc(p.lembaga)}</td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>

    <h4 class="mini-title">15.3 Ringkasan Aspek Teknis Unit SPAM</h4>
    <table class="data-table">
      <thead>
        <tr><th>No</th><th>Unit SPAM</th><th class="num">Air Baku (L/d)</th><th class="num">Transmisi (m)</th><th class="num">Terpasang (m&sup3;)</th><th class="num">Produksi (m&sup3;)</th><th class="num">Distribusi (m&sup3;)</th><th class="num">Jam Ops</th><th class="num">Reservoir (m&sup3;)</th><th class="num">Pipa Dist (m)</th></tr>
      </thead>
      <tbody>
        ${report.lampiran15.aspekTeknisUnits
          .map(
            (u, i) => `
          <tr>
            <td class="ctr">${i + 1}</td>
            <td>${esc(u.namaUnit)}</td>
            <td class="num">${fmt0(u.kapAirBakuLd)} / ${fmt0(u.debitAirBakuLd)}</td>
            <td class="num">${fmt0(u.transmisiPanjangM)}</td>
            <td class="num">${fmt0(u.ipaKapTerpasangM3)}</td>
            <td class="num">${fmt0(u.ipaProduksiM3)}</td>
            <td class="num">${fmt0(u.ipaVolDistM3)}</td>
            <td class="num">${fmt2(u.jamOperasi)}</td>
            <td class="num">${fmt0(u.reservoirKapM3)} (${u.reservoirUnit})</td>
            <td class="num">${fmt0(u.distribusiPanjangM)}</td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>

    <h4 class="mini-title">15.4 Kompilasi Status Pengelolaan Unit SPAM</h4>
    <table class="data-table">
      <thead>
        <tr><th>No</th><th>Unit SPAM</th><th class="ctr">Intake</th><th class="ctr">Transmisi</th><th class="ctr">IPA</th><th class="ctr">Reservoir</th><th class="ctr">Distribusi</th></tr>
      </thead>
      <tbody>
        ${report.lampiran15.statusPengelolaanUnits
          .map(
            (s, i) => `
          <tr>
            <td class="ctr">${i + 1}</td>
            <td>${esc(s.namaUnit)} (${esc(s.wilayah)})</td>
            <td class="ctr">${s.intakeDikelola} / ${s.intakePengembangan}</td>
            <td class="ctr">${s.transmisiDikelola} / ${s.transmisiPengembangan}</td>
            <td class="ctr">${s.ipaDikelola} / ${s.ipaPengembangan}</td>
            <td class="ctr">${s.reservoirDikelola} / ${s.reservoirPengembangan}</td>
            <td class="ctr">${s.distribusiDikelola} / ${s.distribusiPengembangan}</td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>
  </div>

  <!-- ==================== LAMPIRAN 16: RINCIAN PRODUKSI ==================== -->
  <div class="page-break">
    ${buildLampiranHeader(report, '16', 'RINCIAN PRODUKSI AIR MINUM & ANALISIS PENYEBAB KEHILANGAN', report.periodLabel)}
    <table class="data-table">
      <thead><tr><th>No</th><th>Uraian Produksi Air Minum</th><th class="num">Volume (m&sup3;)</th><th class="num">Debit (L/dtk)</th></tr></thead>
      <tbody>
        <tr><td class="ctr">1</td><td>Kapasitas Produksi Terpasang (Kapasitas Desain)</td><td class="num">${fmt2(report.lampiran16.kapTerpasangM3)}</td><td class="num">${fmt2(toLd(report.lampiran16.kapTerpasangM3))}</td></tr>
        <tr><td class="ctr">2</td><td>Kapasitas Produksi Terpasang yang Tidak Dapat Dimanfaatkan</td><td class="num">${fmt2(report.lampiran16.kapTakDapatDimanfaatkanM3)}</td><td class="num">${fmt2(toLd(report.lampiran16.kapTakDapatDimanfaatkanM3))}</td></tr>
        <tr class="row-sub"><td class="ctr">3</td><td>Kapasitas Produksi Riil (1 - 2)</td><td class="num">${fmt2(report.lampiran16.kapRiilM3)}</td><td class="num">${fmt2(toLd(report.lampiran16.kapRiilM3))}</td></tr>
        <tr><td class="ctr">4</td><td>Kapasitas Produksi Menganggur (Idle Capacity)</td><td class="num">${fmt2(report.lampiran16.kapMenganggurM3)}</td><td class="num">${fmt2(toLd(report.lampiran16.kapMenganggurM3))}</td></tr>
        <tr class="row-sub"><td class="ctr">5</td><td>Volume Produksi Air Riil (3 - 4)</td><td class="num">${fmt2(report.lampiran16.volProduksiRiilM3)}</td><td class="num">${fmt2(toLd(report.lampiran16.volProduksiRiilM3))}</td></tr>
        <tr><td class="ctr">6</td><td>Volume Kehilangan Air saat Produksi</td><td class="num">${fmt2(report.lampiran16.volKehilanganProduksiM3)}</td><td class="num">${fmt2(toLd(report.lampiran16.volKehilanganProduksiM3))}</td></tr>
        <tr class="row-sub"><td class="ctr">7</td><td>Volume Air yang Didistribusikan (5 - 6)</td><td class="num">${fmt2(report.lampiran16.volDidistribusikanM3)}</td><td class="num">${fmt2(toLd(report.lampiran16.volDidistribusikanM3))}</td></tr>
        <tr><td class="ctr">8</td><td>Volume Air yang Terjual</td><td class="num">${fmt2(report.lampiran16.volAirTerjualM3)}</td><td class="num">${fmt2(toLd(report.lampiran16.volAirTerjualM3))}</td></tr>
        <tr class="row-sub"><td class="ctr">9</td><td>Volume Air Tanpa Rekening / NRW Distribusi (7 - 8)</td><td class="num">${fmt2(report.lampiran16.volNrwDistribusiM3)}</td><td class="num">${fmt2(toLd(report.lampiran16.volNrwDistribusiM3))}</td></tr>
        <tr><td class="ctr">10</td><td>% Volume Kebocoran Air dari Produksi ke Distribusi</td><td class="num" colspan="2"><strong>${fmt2(report.lampiran16.persenKebocoranProduksi)}%</strong></td></tr>
        <tr><td class="ctr">11</td><td>% Volume Kebocoran Air dari Distribusi ke Pelanggan (NRW)</td><td class="num" colspan="2"><strong>${fmt2(report.lampiran16.persenKebocoranDistribusi)}%</strong></td></tr>
      </tbody>
    </table>

    <table class="check-grid">
      <tr>
        <td>
          <strong>1. Penyebab Kapasitas Terpasang Tidak Dapat Digunakan:</strong><br/>
          ${report.lampiran16.penyebabTakDapatDigunakan.map((o) => `[${o.checked ? 'V' : '&nbsp;'}] ${esc(o.label)}`).join('<br/>')}
          ${report.lampiran16.penyebabTakDapatDigunakanLainnya ? `<br/>Lainnya: ${esc(report.lampiran16.penyebabTakDapatDigunakanLainnya)}` : ''}
        </td>
        <td>
          <strong>2. Penyebab Kapasitas Produksi Menganggur:</strong><br/>
          ${report.lampiran16.penyebabMenganggur.map((o) => `[${o.checked ? 'V' : '&nbsp;'}] ${esc(o.label)}`).join('<br/>')}
          ${report.lampiran16.penyebabMenganggurLainnya ? `<br/>Lainnya: ${esc(report.lampiran16.penyebabMenganggurLainnya)}` : ''}
        </td>
      </tr>
      <tr>
        <td>
          <strong>3. Penyebab Kehilangan Air Produksi:</strong><br/>
          ${report.lampiran16.penyebabKehilanganProduksi.map((o) => `[${o.checked ? 'V' : '&nbsp;'}] ${esc(o.label)}`).join('<br/>')}
          ${report.lampiran16.penyebabKehilanganProduksiLainnya ? `<br/>Lainnya: ${esc(report.lampiran16.penyebabKehilanganProduksiLainnya)}` : ''}
        </td>
        <td>
          <strong>4. Penyebab Kebocoran Air Distribusi:</strong><br/>
          ${report.lampiran16.penyebabKebocoranDistribusi.map((o) => `[${o.checked ? 'V' : '&nbsp;'}] ${esc(o.label)}`).join('<br/>')}
          ${report.lampiran16.penyebabKebocoranDistribusiLainnya ? `<br/>Lainnya: ${esc(report.lampiran16.penyebabKebocoranDistribusiLainnya)}` : ''}
        </td>
      </tr>
    </table>
  </div>

  <!-- ==================== LAMPIRAN 17: KERJA SAMA ==================== -->
  <div class="page-break">
    ${buildLampiranHeader(report, '17', 'KERJASAMA BUMD AIR MINUM / PEMERINTAH DENGAN BADAN USAHA / MITRA', report.periodLabel)}
    ${report.lampiran17.items
      .map(
        (k, i) => `
      <table class="data-table">
        <thead><tr class="row-l0"><th colspan="2" style="text-align:left;">${i + 1}. ${esc(k.rekanan)} (${esc(k.bentukKerjasama)})</th></tr></thead>
        <tbody>
          <tr><td style="width:28%;">Alamat / Asal Negara</td><td>${esc(k.alamat)} (${esc(k.asalNegara)})</td></tr>
          <tr><td>Nomor &amp; Tanggal Perjanjian</td><td>${esc(k.nomorPerjanjian)} tanggal ${esc(k.tanggalPerjanjian)}</td></tr>
          <tr><td>Uraian Perjanjian</td><td>${esc(k.uraianPerjanjian)}</td></tr>
          <tr><td>Masa Periode &amp; Nilai</td><td>${esc(k.masaPeriode)} | Nilai: ${formatIdCurrency(k.nilaiPerjanjianRp)}</td></tr>
          <tr><td>Hak &amp; Kewajiban Rekanan</td><td><strong>Hak:</strong> ${esc(k.hakRekanan)}<br/><strong>Kewajiban:</strong> ${esc(k.kewajibanRekanan)}</td></tr>
          <tr><td>Hak &amp; Kewajiban Perumda</td><td><strong>Hak:</strong> ${esc(k.hakPdam)}<br/><strong>Kewajiban:</strong> ${esc(k.kewajibanPdam)}</td></tr>
          <tr><td>Informasi Lainnya</td><td>${esc(k.infoLainnya || '-')}</td></tr>
        </tbody>
      </table>
    `
      )
      .join('')}
  </div>

  <!-- ==================== LAMPIRAN 18: GCG, MR, SPI & 25 SUB-UNSUR SPIP ==================== -->
  <div class="page-break">
    ${buildLampiranHeader(report, '18', 'PENERAPAN GCG, MANAJEMEN RISIKO, KAPABILITAS SPI & MATURITAS SPIP', report.periodLabel)}
    <table class="data-table">
      <thead><tr><th colspan="2">A. Penerapan Good Corporate Governance (GCG)</th><th colspan="2">B. Penerapan Manajemen Risiko (MR)</th></tr></thead>
      <tbody>
        <tr><td>Kebijakan GCG</td><td>${esc(report.lampiran18.gcg.keberadaanKebijakan)}</td><td>Komite / Pengelola Risiko</td><td>${esc(report.lampiran18.mr.komitePengelolaRisiko)}</td></tr>
        <tr><td>Code of Corporate Governance</td><td>${esc(report.lampiran18.gcg.codeOfCorporateGovernance)}</td><td>Kebijakan MR</td><td>${esc(report.lampiran18.mr.kebijakanMr)}</td></tr>
        <tr><td>Code of Conduct</td><td>${esc(report.lampiran18.gcg.codeOfConduct)}</td><td>Risk Register</td><td>${esc(report.lampiran18.mr.riskRegister)}</td></tr>
        <tr><td>Board Manual</td><td>${esc(report.lampiran18.gcg.boardManual)}</td><td>Pelaksanaan Mitigasi</td><td>${esc(report.lampiran18.mr.pelaksanaanMitigasi)}</td></tr>
        <tr><td>Internal Audit Charter</td><td>${esc(report.lampiran18.gcg.internalAuditCharter)}</td><td>Rencana Mitigasi</td><td>${esc(report.lampiran18.mr.rencanaMitigasi)}</td></tr>
        <tr><td>Personil Direksi / Dewas</td><td>${report.lampiran18.gcg.jumlahDireksi} / ${report.lampiran18.gcg.jumlahDewas} orang</td><td>Maturitas MR / Skor</td><td>${esc(report.lampiran18.mr.maturitasMr)} (${esc(report.lampiran18.mr.skorMaturitas || '-')})</td></tr>
        <tr><td>Predikat / Skor GCG</td><td>${esc(report.lampiran18.gcg.predikat)} (${esc(report.lampiran18.gcg.skor || '-')})</td><td>Pengelola / Tersertifikasi</td><td>${report.lampiran18.mr.jumlahPengelolaRisiko} / ${report.lampiran18.mr.jumlahSertifikasiMr} orang</td></tr>
      </tbody>
    </table>

    <table class="data-table">
      <thead><tr><th colspan="4">C. Satuan Pengawas Intern (SPI)</th></tr></thead>
      <tbody>
        <tr><td>Piagam Internal Audit (IAC)</td><td>${esc(report.lampiran18.spi.piagamInternalAudit)}</td><td>Jumlah Personil SPI</td><td>${report.lampiran18.spi.jumlahPersonilSpi} orang</td></tr>
        <tr><td>Audit Universe</td><td>${esc(report.lampiran18.spi.auditUniverse)}</td><td>Level Kapabilitas SPI</td><td>${esc(report.lampiran18.spi.levelKapabilitasSpi)}</td></tr>
        <tr><td>Perencanaan Berbasis Risiko</td><td>${esc(report.lampiran18.spi.perencanaanBerbasisRisiko)}</td><td>Akses Informasi PDAM</td><td>${esc(report.lampiran18.spi.aksesInformasiPdam)}</td></tr>
        <tr>
          <td colspan="4">
            <strong>Lingkup Jasa dalam IAC:</strong>
            [${report.lampiran18.spi.jasaAuditKepatuhan ? 'V' : ' '}] Audit Kepatuhan &nbsp;
            [${report.lampiran18.spi.jasaSelfAssessmentGcg ? 'V' : ' '}] Self Assessment GCG &nbsp;
            [${report.lampiran18.spi.jasaTujuanTertentu ? 'V' : ' '}] Tujuan Tertentu &nbsp;
            [${report.lampiran18.spi.jasaPenjaminanLainnya ? 'V' : ' '}] Penjaminan Lainnya &nbsp;
            [${report.lampiran18.spi.jasaAudit3E ? 'V' : ' '}] Audit 3E/Kinerja &nbsp;
            [${report.lampiran18.spi.jasaOpiniTataKelola ? 'V' : ' '}] Opini Tata Kelola/MR &nbsp;
            [${report.lampiran18.spi.jasaAgenPerubahan ? 'V' : ' '}] Agen Perubahan
          </td>
        </tr>
      </tbody>
    </table>

    <h4 class="mini-title">D. Penilaian Mandiri Maturitas 25 Sub-Unsur SPIP (Skor Rata-rata: ${fmt2(spipAvg)})</h4>
    <table class="data-table">
      <thead><tr><th>No</th><th>Unsur SPIP</th><th>Sub-Unsur</th><th class="ctr">Level (1–5)</th><th>Bukti / Catatan</th></tr></thead>
      <tbody>
        ${spipList
          .map(
            (e, i) => `
          <tr>
            <td class="ctr">${i + 1}</td>
            <td>${esc(e.unsur)}</td>
            <td>${esc(e.subUnsur)}</td>
            <td class="ctr"><strong>${e.level}</strong></td>
            <td>${esc(e.bukti || '-')}</td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>
  </div>

  <!-- ==================== LAMPIRAN 19: ANALISA SPRINGATE ==================== -->
  <div class="page-break">
    ${buildLampiranHeader(report, '19', 'ANALISA SPRINGATE (GOING CONCERN MODEL)', report.periodLabel)}
    <table class="data-table">
      <thead>
        <tr>
          <th class="ctr">Tahun</th>
          <th class="num">Total Aset</th>
          <th class="num">Aktiva Lancar</th>
          <th class="num">Hutang Lancar</th>
          <th class="num">Laba Bruto (EBT)</th>
          <th class="num">Laba Bersih</th>
          <th class="num">Pendapatan Ops</th>
          <th class="num">X1</th>
          <th class="num">X2</th>
          <th class="num">X3</th>
          <th class="num">X4</th>
          <th class="num">Skor S</th>
          <th class="ctr">Status</th>
        </tr>
      </thead>
      <tbody>
        ${report.lampiran19.rows
          .map(
            (r) => `
          <tr>
            <td class="ctr"><strong>${r.tahun}</strong></td>
            <td class="num">${fmt0(r.totalAset)}</td>
            <td class="num">${fmt0(r.aktivaLancar)}</td>
            <td class="num">${fmt0(r.hutangLancar)}</td>
            <td class="num">${fmt0(r.labaBruto)}</td>
            <td class="num">${fmt0(r.labaBersih)}</td>
            <td class="num">${fmt0(r.pendapatanOperasional)}</td>
            <td class="num">${formatIdNumber(r.x1, 3)}</td>
            <td class="num">${formatIdNumber(r.x2, 3)}</td>
            <td class="num">${formatIdNumber(r.x3, 3)}</td>
            <td class="num">${formatIdNumber(r.x4, 3)}</td>
            <td class="num"><strong>${formatIdNumber(r.skor, 3)}</strong></td>
            <td class="ctr"><strong>${r.status}</strong></td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    </table>
    <p style="font-size:8.5pt;color:#374151;margin-top:8pt;">
      <strong>Keterangan Rumus Springate:</strong><br/>
      X1 = 1,03 &times; ((Aktiva Lancar - Hutang Lancar) / Total Aktiva) |
      X2 = 3,07 &times; (EBIT / Total Aktiva) |
      X3 = 0,66 &times; (EBT / Hutang Lancar) |
      X4 = 0,40 &times; (Pendapatan Operasional / Total Aktiva).<br/>
      Kriteria: Jika Skor &gt; 0,862 maka keberlangsungan usaha <strong>POSITIF</strong>; jika Skor &lt; 0,862 maka keberlangsungan usaha <strong>NEGATIF</strong>.
    </p>
  </div>

</body>
</html>`;
}

/**
 * Cetak PDF resmi via hidden iframe (tanpa window.open agar 100% aman di iframe).
 */
export function exportEvkinToPrintPdf(report: EvkinReport, logoUrl?: string): void {
  const html = buildEvkinHtmlDocument(report, { logoUrl, forWord: false });
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 2000);
    }
  }, 450);
}

/**
 * Unduh dokumen Word (.doc) lengkap (Sampul, BAB I, BAB II, Lampiran 1-19).
 */
export function exportEvkinToWord(report: EvkinReport, logoUrl?: string): void {
  const html = buildEvkinHtmlDocument(report, { logoUrl, forWord: true });
  const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `LHP_EVKIN_SPI_${safeFileSlug(report.periodLabel)}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Ekspor workbook Excel (.xlsx) multi-sheet (Ringkasan, BAB I, dan Lampiran 1-19).
 */
export function exportEvkinToExcel(report: EvkinReport): void {
  const wb = XLSX.utils.book_new();
  const prevYear = report.year - 1;

  const addSheet = (name: string, rows: (string | number | boolean | null | undefined)[][]) => {
    const ws = XLSX.utils.aoa_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  };

  // Sheet 0: Ringkasan
  const spipList = report.lampiran18.spipSubElements || [];
  const spipAvg =
    spipList.length > 0
      ? Number(
          (spipList.reduce((s, e) => s + (Number(e.level) || 1), 0) / spipList.length).toFixed(2)
        )
      : 0;
  const latestSpringate = report.lampiran19.rows[report.lampiran19.rows.length - 1];

  addSheet('Ringkasan', [
    ['LAPORAN HASIL EVALUASI KINERJA (LHP EVKIN SPI)'],
    ['Instansi', report.cover.institutionHeader],
    ['Unit Penerbit', report.cover.spiUnitName],
    ['Nomor Laporan', report.cover.reportNumber],
    ['Tanggal Laporan', report.cover.reportDate],
    ['Periode', report.periodLabel],
    ['Status', report.status],
    [],
    ['INDIKATOR UTAMA', 'NILAI', 'KATEGORI / KETERANGAN'],
    ['Skor KemenPUPR (BPPSPAM)', report.lampiran5.aspectScores.total, report.lampiran5.category],
    ['  - Aspek Keuangan', report.lampiran5.aspectScores.keuangan, ''],
    ['  - Aspek Pelayanan', report.lampiran5.aspectScores.pelayanan, ''],
    ['  - Aspek Operasional', report.lampiran5.aspectScores.operasional, ''],
    ['  - Aspek SDM', report.lampiran5.aspectScores.sdm, ''],
    ['Skor Kepmendagri 47/1999', report.lampiran6.totalScoreCurrent, report.lampiran6.categoryCurrent],
    ['Cakupan Administratif (%)', report.lampiran10.cakupanAdminPct, `${report.lampiran10.jiwaTerlayaniAdmin} jiwa`],
    ['Cakupan Teknis (%)', report.lampiran10.cakupanTeknisPct, `${report.lampiran10.jiwaTerlayaniTeknis} jiwa`],
    ['Tarif Rata-Rata (Rp/m3)', report.lampiran13.tarifRataRata, ''],
    ['FCR NRW Standar 25% (%)', report.lampiran13.rasioFcrStandarPct, `HPP Rp${fmt2(report.lampiran13.hppNrwStandar)}`],
    ['FCR NRW Riil (%)', report.lampiran13.rasioFcrRiilPct, `HPP Rp${fmt2(report.lampiran13.hppNrwRiil)}`],
    ['NRW Distribusi (%)', report.lampiran16.persenKebocoranDistribusi, `${report.lampiran16.volNrwDistribusiM3} m3`],
    ['Maturitas SPIP (25 Sub-Unsur)', spipAvg, 'Skala 1-5'],
    ['Skor Springate Terakhir', latestSpringate?.skor ?? 0, latestSpringate?.status ?? '-'],
  ]);

  // Sheet BAB I
  addSheet('BAB I Simpulan & Rekom', [
    ['SIMPULAN EVALUASI KINERJA SPI'],
    ['No', 'Judul Simpulan', 'Uraian'],
    ...report.bab1.simpulanPoints.map((p, i) => [p.no || i + 1, p.title, p.content]),
    [],
    ['REKOMENDASI SPI'],
    ['No', 'Pihak Sasaran', 'Uraian Rekomendasi', 'Sub-Poin', 'Acuan', 'Target Waktu'],
    ...report.bab1.rekomendasiItems.map((r, i) => [
      r.no || i + 1,
      r.targetParty,
      r.description,
      (r.subItems || []).join('; '),
      r.legalRef || '',
      r.targetTimeline || '',
    ]),
  ]);

  // Lampiran 1 - 4
  addSheet('Lamp 1 Neraca', [
    ['Uraian', report.lampiran1.asOfDateCurrent, report.lampiran1.asOfDatePrev],
    ...report.lampiran1.lines.map((l) => [l.label, l.currentYear, l.prevYear]),
  ]);

  addSheet('Lamp 2 Laba Rugi', [
    ['Uraian', report.lampiran2.periodLabelCurrent, report.lampiran2.periodLabelPrev],
    ...report.lampiran2.lines.map((l) => [l.label, l.currentYear, l.prevYear]),
  ]);

  addSheet('Lamp 3 Ekuitas', [
    ['Tahun', 'Uraian', 'Kekayaan Pemda', 'BPYBDS', 'Modal Lainnya', 'Cadangan Tujuan', 'Cadangan Umum', 'Saldo Laba Ditahan'],
    ...report.lampiran3.rows.map((r) => [
      r.yearGroup,
      r.uraian,
      r.kekayaanPemda,
      r.bpybds,
      r.modalLainnya,
      r.cadanganTujuan,
      r.cadanganUmum,
      r.saldoLabaDitahan,
    ]),
  ]);

  addSheet('Lamp 4 Arus Kas', [
    ['Uraian', `Tahun ${report.year}`, `Tahun ${prevYear}`],
    ...report.lampiran4.lines.map((l) => [l.label, l.currentYear, l.prevYear]),
  ]);

  // Lampiran 5
  addSheet('Lamp 5 KemenPUPR', [
    ['Kode', 'Aspek', 'Indikator', 'Pembilang', 'Penyebut', 'Capaian', 'Satuan', 'Bobot', 'Nilai', 'Hasil'],
    ...report.lampiran5.indicators.map((ind) => [
      ind.code,
      ind.aspect,
      ind.name,
      ind.numerator,
      ind.denominator,
      ind.rawValue,
      ind.unit,
      ind.weight,
      ind.score,
      ind.weightedScore,
    ]),
    ['TOTAL', '', report.lampiran5.category, '', '', '', '', '', '', report.lampiran5.aspectScores.total],
  ]);

  // Lampiran 6
  addSheet('Lamp 6 Kepmendagri 47', [
    ['Kode', 'Aspek', 'Indikator', `Capaian ${report.year}`, `Poin ${report.year}`, `Capaian ${prevYear}`, `Poin ${prevYear}`],
    ...report.lampiran6.indicators.map((ind) => [
      ind.code,
      ind.aspect,
      ind.name,
      ind.displayValueCurrent,
      ind.pointsCurrent,
      ind.displayValuePrev,
      ind.pointsPrev,
    ]),
    ['TOTAL', 'SKOR', report.lampiran6.categoryCurrent, '', report.lampiran6.totalScoreCurrent, '', report.lampiran6.totalScorePrev],
  ]);

  // Lampiran 7-9
  addSheet('Lamp 7 Utang Pusat', [
    ['Posisi Tanggal', report.lampiran7.posisiTanggal],
    ['Pokok Hutang', report.lampiran7.pokokHutang],
    ['Bunga', report.lampiran7.bunga],
    ['Tunggakan Pokok', report.lampiran7.tunggakanPokok],
    ['Catatan', report.lampiran7.catatan],
  ]);

  addSheet('Lamp 8 Penyertaan Hibah', [
    ['Jenis', 'Pemberi', 'Uraian Aset', 'Lokasi', 'Tahun', 'Nilai (Rp)', 'Sumber Dana', 'Keterangan'],
    ...report.lampiran8.rows.map((r) => [
      r.jenisPemberian,
      r.namaPemberi,
      r.uraianAset,
      r.lokasi,
      r.tahunPerolehan,
      r.nilaiRp,
      r.sumberDana,
      r.keterangan,
    ]),
  ]);

  addSheet('Lamp 9 BPYBDS', [
    ['Status', 'Uraian Aset', 'Lokasi', 'Tahun', 'Nilai (Rp)', 'Sumber Dana', 'Unit Pemberi', 'Digunakan', 'Keterangan'],
    ...report.lampiran9.rows.map((r) => [
      r.balanceSheetStatus,
      r.uraianAset,
      r.lokasi,
      r.tahunPerolehan,
      r.nilaiRp,
      r.sumberDana,
      r.unitPemberi,
      r.digunakan ? 'Ya' : 'Tidak',
      r.keterangan,
    ]),
  ]);

  // Lampiran 10
  addSheet('Lamp 10 Cakupan', [
    ['Uraian', 'Administratif', 'Teknis'],
    ['Penduduk', report.lampiran10.pendudukAdmin, report.lampiran10.pendudukTeknis],
    ['KK', report.lampiran10.kkAdmin, report.lampiran10.kkTeknis],
    ['Jiwa Terlayani', report.lampiran10.jiwaTerlayaniAdmin, report.lampiran10.jiwaTerlayaniTeknis],
    ['Cakupan (%)', report.lampiran10.cakupanAdminPct, report.lampiran10.cakupanTeknisPct],
    [],
    ['Kode', 'Kecamatan', 'Dom Non-Aktif', 'RT', 'Niaga/UKM', 'Komunal', 'HU/TA', 'NonDom Non-Aktif', 'Sosial', 'Niaga Besar', 'Lain2'],
    ...report.lampiran10.sebaranKecamatan.map((k) => [
      k.kode,
      k.namaKecamatan,
      k.domNonAktif,
      k.domRumahTangga,
      k.domNiagaUkm,
      k.domKomunalVertikal,
      k.domHuTa,
      k.nonDomNonAktif,
      k.nonDomSosial,
      k.nonDomNiagaBesar,
      k.nonDomLain2,
    ]),
  ]);

  // Lampiran 11
  addSheet('Lamp 11 Kualitas Air', [
    ['Bulan', 'Minimal', 'Fisik T', 'Fisik M', 'Mikro T', 'Mikro M', 'KimiaW T', 'KimiaW M', 'Intern T', 'MSAM', 'MSAB', 'TMS', 'Tempat Uji'],
    ...report.lampiran11.bulanan.map((b) => [
      b.bulanNama,
      b.sampelMinimal,
      b.fisikTerambil,
      b.fisikMemenuhi,
      b.mikroTerambil,
      b.mikroMemenuhi,
      b.kimiaWajibTerambil,
      b.kimiaWajibMemenuhi,
      b.internTerambil,
      b.internMsam,
      b.internMsab,
      b.internTms,
      b.tempatUji,
    ]),
  ]);

  // Lampiran 12-14
  addSheet('Lamp 12 Pendapatan Tarif', [
    ['Kelompok', 'Golongan', 'Pemakaian (m3)', 'Pendapatan (Rp)', 'Pelanggan (SL)'],
    ...report.lampiran12.rows.map((r) => [
      r.kelompok,
      r.namaGolongan,
      r.pemakaianAirM3,
      r.pendapatanAirRp,
      r.jumlahPelanggan,
    ]),
  ]);

  addSheet('Lamp 13 FCR', [
    ['Uraian Beban Usaha', 'Nilai (Rp)'],
    ...report.lampiran13.bebanItems.map((b) => [b.uraian, b.nilaiRp]),
    ['TOTAL BEBAN USAHA', report.lampiran13.totalBebanUsaha],
    [],
    ['Parameter FCR', 'Nilai'],
    ['Pendapatan Air (Rp)', report.lampiran13.pendapatanAir],
    ['Volume Produksi (m3)', report.lampiran13.volumeProduksiAir],
    ['Volume Distribusi (m3)', report.lampiran13.volumeDidistribusikan],
    ['Volume Terjual (m3)', report.lampiran13.volumeAirDijual],
    ['NRW Riil (%)', report.lampiran13.nrwRiilPct],
    ['Tarif Rata-Rata (Rp/m3)', report.lampiran13.tarifRataRata],
    ['HPP NRW Standar 25% (Rp/m3)', report.lampiran13.hppNrwStandar],
    ['Rasio FCR NRW 25% (%)', report.lampiran13.rasioFcrStandarPct],
    ['HPP NRW Riil (Rp/m3)', report.lampiran13.hppNrwRiil],
    ['Rasio FCR NRW Riil (%)', report.lampiran13.rasioFcrRiilPct],
  ]);

  addSheet('Lamp 14 Rincian Beban', [
    ['Sektor', 'Uraian', 'Nilai (Rp)'],
    ...report.lampiran14.items.map((i) => [i.sektor, i.uraian, i.nilaiRp]),
  ]);

  // Lampiran 15-19
  addSheet('Lamp 15 Manajerial & Teknis', [
    ['ASPEK MANAJERIAL'],
    ['No', 'Uraian', 'Informasi', 'Masa', 'Keterangan'],
    ...report.lampiran15.manajerialDocs.map((d) => [d.no, d.uraian, d.informasi, d.masa, d.keteranganPenetapan]),
    [],
    ['ASPEK TEKNIS UNIT SPAM'],
    ['Unit', 'Wilayah', 'Kap Air Baku (L/d)', 'Debit (L/d)', 'Transmisi (m)', 'Terpasang (m3)', 'Produksi (m3)', 'Distribusi (m3)', 'Jam Ops', 'Reservoir (m3)', 'Pipa Dist (m)'],
    ...report.lampiran15.aspekTeknisUnits.map((u) => [
      u.namaUnit,
      u.wilayahPelayanan,
      u.kapAirBakuLd,
      u.debitAirBakuLd,
      u.transmisiPanjangM,
      u.ipaKapTerpasangM3,
      u.ipaProduksiM3,
      u.ipaVolDistM3,
      u.jamOperasi,
      u.reservoirKapM3,
      u.distribusiPanjangM,
    ]),
  ]);

  addSheet('Lamp 15.2 Diklat', [
    ['No', 'Nama Pegawai', 'Jabatan', 'Jenis Pelatihan', 'Tahun', 'Lembaga'],
    ...report.lampiran15.pegawaiSertifikat.map((p, i) => [
      i + 1,
      p.namaPegawai,
      p.jabatan,
      p.jenisPelatihan,
      p.tahunSertifikat,
      p.lembaga,
    ]),
  ]);

  const toLd = (m3: number) => m3 / 31536;
  addSheet('Lamp 16 Produksi', [
    ['Uraian', 'Volume (m3)', 'Debit (L/dtk)'],
    ['Kapasitas Terpasang', report.lampiran16.kapTerpasangM3, Number(toLd(report.lampiran16.kapTerpasangM3).toFixed(2))],
    ['Tak Dapat Dimanfaatkan', report.lampiran16.kapTakDapatDimanfaatkanM3, Number(toLd(report.lampiran16.kapTakDapatDimanfaatkanM3).toFixed(2))],
    ['Kapasitas Riil', report.lampiran16.kapRiilM3, Number(toLd(report.lampiran16.kapRiilM3).toFixed(2))],
    ['Kapasitas Menganggur', report.lampiran16.kapMenganggurM3, Number(toLd(report.lampiran16.kapMenganggurM3).toFixed(2))],
    ['Volume Produksi Riil', report.lampiran16.volProduksiRiilM3, Number(toLd(report.lampiran16.volProduksiRiilM3).toFixed(2))],
    ['Kehilangan Produksi', report.lampiran16.volKehilanganProduksiM3, Number(toLd(report.lampiran16.volKehilanganProduksiM3).toFixed(2))],
    ['Volume Didistribusikan', report.lampiran16.volDidistribusikanM3, Number(toLd(report.lampiran16.volDidistribusikanM3).toFixed(2))],
    ['Volume Terjual', report.lampiran16.volAirTerjualM3, Number(toLd(report.lampiran16.volAirTerjualM3).toFixed(2))],
    ['NRW Distribusi', report.lampiran16.volNrwDistribusiM3, Number(toLd(report.lampiran16.volNrwDistribusiM3).toFixed(2))],
    ['% Kehilangan Produksi', report.lampiran16.persenKebocoranProduksi, ''],
    ['% NRW Distribusi', report.lampiran16.persenKebocoranDistribusi, ''],
  ]);

  addSheet('Lamp 17 Kerjasama', [
    ['Rekanan', 'Nomor Perjanjian', 'Tanggal', 'Bentuk', 'Masa', 'Nilai (Rp)', 'Uraian', 'Info Lainnya'],
    ...report.lampiran17.items.map((k) => [
      k.rekanan,
      k.nomorPerjanjian,
      k.tanggalPerjanjian,
      k.bentukKerjasama,
      k.masaPeriode,
      k.nilaiPerjanjianRp,
      k.uraianPerjanjian,
      k.infoLainnya,
    ]),
  ]);

  addSheet('Lamp 18 GCG MR SPIP', [
    ['Unsur SPIP', 'Sub-Unsur', 'Level (1-5)', 'Bukti'],
    ...spipList.map((e) => [e.unsur, e.subUnsur, e.level, e.bukti]),
    ['RATA-RATA MATURITAS SPIP', '', spipAvg, ''],
  ]);

  addSheet('Lamp 19 Springate', [
    ['Tahun', 'Total Aset', 'Aktiva Lancar', 'Hutang Lancar', 'Laba Bruto', 'Laba Bersih', 'Pendapatan Ops', 'X1', 'X2', 'X3', 'X4', 'Skor', 'Status'],
    ...report.lampiran19.rows.map((r) => [
      r.tahun,
      r.totalAset,
      r.aktivaLancar,
      r.hutangLancar,
      r.labaBruto,
      r.labaBersih,
      r.pendapatanOperasional,
      r.x1,
      r.x2,
      r.x3,
      r.x4,
      r.skor,
      r.status,
    ]),
  ]);

  XLSX.writeFile(wb, `LHP_EVKIN_SPI_${safeFileSlug(report.periodLabel)}.xlsx`);
}
