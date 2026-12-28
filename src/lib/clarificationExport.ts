import * as XLSX from 'xlsx';
import type { AppBrandingConfig } from '../context/AppBrandingContext';
import type { OfficialSignatory } from '../types/audit';
import {
  CLARIFICATION_SOURCE_LABELS,
  CLARIFICATION_STATUS_META,
  type ClarificationCase,
  type ClarificationSummonRecord,
} from '../types/clarification';

const INDONESIAN_MONTHS = [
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

const INDONESIAN_DAYS = [
  'Minggu',
  'Senin',
  'Selasa',
  'Rabu',
  'Kamis',
  'Jumat',
  'Sabtu',
];

export function escapeHtml(raw?: string | number | null): string {
  if (raw === undefined || raw === null) return '';
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMultilineHtml(raw?: string | null): string {
  const text = (raw || '').trim();
  if (!text) return '-';
  return escapeHtml(text).replace(/\r?\n/g, '<br/>');
}

function parseIsoDateParts(isoDate?: string): { year: number; month: number; day: number } | null {
  if (!isoDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day) || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  return { year, month, day };
}

export function formatIndonesianDate(isoDate?: string): string {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return isoDate || '-';
  return `${parts.day} ${INDONESIAN_MONTHS[parts.month - 1]} ${parts.year}`;
}

export function formatIndonesianDayName(isoDate?: string): string {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return '-';
  const d = new Date(parts.year, parts.month - 1, parts.day);
  return INDONESIAN_DAYS[d.getDay()] || '-';
}

export function numberToIndonesianWords(n: number): string {
  const units = [
    '',
    'satu',
    'dua',
    'tiga',
    'empat',
    'lima',
    'enam',
    'tujuh',
    'delapan',
    'sembilan',
    'sepuluh',
    'sebelas',
  ];
  const clean = Math.floor(Math.abs(n));
  if (clean === 0) return 'nol';
  if (clean < 12) return units[clean];
  if (clean < 20) return `${units[clean - 10]} belas`;
  if (clean < 100) {
    const tens = Math.floor(clean / 10);
    const rem = clean % 10;
    return `${units[tens]} puluh${rem ? ` ${units[rem]}` : ''}`;
  }
  if (clean < 200) {
    const rem = clean - 100;
    return `seratus${rem ? ` ${numberToIndonesianWords(rem)}` : ''}`;
  }
  if (clean < 1000) {
    const hundreds = Math.floor(clean / 100);
    const rem = clean % 100;
    return `${units[hundreds]} ratus${rem ? ` ${numberToIndonesianWords(rem)}` : ''}`;
  }
  if (clean < 2000) {
    const rem = clean - 1000;
    return `seribu${rem ? ` ${numberToIndonesianWords(rem)}` : ''}`;
  }
  if (clean < 1000000) {
    const thousands = Math.floor(clean / 1000);
    const rem = clean % 1000;
    return `${numberToIndonesianWords(thousands)} ribu${rem ? ` ${numberToIndonesianWords(rem)}` : ''}`;
  }
  return String(clean);
}

export function formatLegalSpelledDate(isoDate?: string): string {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) {
    return 'Pada hari ini, ... tanggal ... bulan ... tahun ...';
  }
  const dayName = formatIndonesianDayName(isoDate);
  const dayWords = numberToIndonesianWords(parts.day);
  const monthName = INDONESIAN_MONTHS[parts.month - 1];
  const yearWords = numberToIndonesianWords(parts.year);
  const numericDate = `${String(parts.day).padStart(2, '0')} ${monthName} ${parts.year}`;
  return `Pada hari ini, ${dayName} tanggal ${dayWords} bulan ${monthName} tahun ${yearWords} (${numericDate})`;
}

export function getStageRoman(stage: 1 | 2 | 3): string {
  if (stage === 1) return 'I (Kesatu)';
  if (stage === 2) return 'II (Kedua)';
  return 'III (Ketiga / Terakhir)';
}

function buildKopSuratHtml(branding: AppBrandingConfig): string {
  const institutionName = (branding.institutionName || 'PERUMDA AIR MINUM TIRTA SAIYO KABUPATEN PASAMAN').toUpperCase();
  const address = branding.address || 'Jl. Pemandian Puti Sangka Bulan No. 12, Lubuk Sikaping, Kabupaten Pasaman';
  const contactParts: string[] = [];
  if (branding.phone) contactParts.push(`Telp. ${branding.phone}`);
  if (branding.email) contactParts.push(`Email: ${branding.email}`);
  if (branding.website) contactParts.push(`Web: ${branding.website}`);
  const contactLine = contactParts.join('  |  ');

  const logoCell =
    branding.logoType === 'image' && branding.logoUrl
      ? `<td style="width:76px;vertical-align:middle;text-align:center;padding-right:10px;border:none;">
          <img src="${escapeHtml(branding.logoUrl)}" alt="Logo" style="width:66px;height:66px;object-fit:contain;" />
        </td>`
      : '';

  return `
    <div style="border-bottom:3px solid #0f172a;padding-bottom:6px;margin-bottom:2px;">
      <table style="width:100%;border-collapse:collapse;border:none;">
        <tr>
          ${logoCell}
          <td style="vertical-align:middle;text-align:center;border:none;">
            <div style="font-size:13pt;font-weight:700;letter-spacing:0.3px;line-height:1.25;color:#0f172a;">
              ${escapeHtml(institutionName)}
            </div>
            <div style="font-size:11.5pt;font-weight:700;letter-spacing:0.5px;margin-top:2px;color:#0f172a;">
              SATUAN PENGAWASAN INTERN (SPI)
            </div>
            <div style="font-size:9pt;color:#334155;margin-top:3px;line-height:1.35;">
              ${escapeHtml(address)}
              ${contactLine ? `<br/>${escapeHtml(contactLine)}` : ''}
            </div>
          </td>
          ${logoCell ? '<td style="width:76px;border:none;"></td>' : ''}
        </tr>
      </table>
    </div>
    <div style="border-bottom:1px solid #0f172a;margin-bottom:14px;"></div>
  `;
}

function getCommonDocumentCss(alignment: 'left' | 'justify' = 'justify'): string {
  return `
    @page {
      size: A4 portrait;
      margin: 18mm 18mm 18mm 20mm;
    }
    body {
      font-family: "Times New Roman", Times, Georgia, serif;
      font-size: 11pt;
      line-height: 1.5;
      color: #0f172a;
      margin: 0;
      padding: 0;
    }
    .doc-container {
      width: 100%;
    }
    p {
      margin: 0 0 8px 0;
      text-align: ${alignment};
    }
    .meta-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 12px;
    }
    .meta-table td {
      padding: 2px 4px;
      vertical-align: top;
      font-size: 10.5pt;
      border: none;
    }
    .data-table {
      width: 100%;
      border-collapse: collapse;
      margin: 8px 0 12px 0;
      font-size: 10pt;
    }
    .data-table th,
    .data-table td {
      border: 1px solid #334155;
      padding: 6px 8px;
      vertical-align: top;
      text-align: left;
    }
    .data-table th {
      background-color: #f1f5f9;
      font-weight: 700;
      text-align: center;
    }
    .kv-table {
      width: 100%;
      border-collapse: collapse;
      margin: 6px 0 10px 0;
      font-size: 10.5pt;
    }
    .kv-table td {
      padding: 3px 4px;
      vertical-align: top;
      border: none;
    }
    .section-heading {
      font-size: 11pt;
      font-weight: 700;
      margin: 14px 0 6px 0;
      text-transform: uppercase;
      letter-spacing: 0.2px;
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 2px;
    }
    .doc-title {
      text-align: center;
      font-size: 13pt;
      font-weight: 700;
      text-decoration: underline;
      letter-spacing: 0.4px;
      margin: 6px 0 2px 0;
    }
    .doc-number {
      text-align: center;
      font-size: 10.5pt;
      margin-bottom: 14px;
    }
    .legal-list {
      margin: 4px 0 10px 0;
      padding-left: 20px;
    }
    .legal-list li {
      margin-bottom: 4px;
      text-align: ${alignment};
    }
    .signature-table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 16px;
      page-break-inside: avoid;
    }
    .signature-table td {
      vertical-align: top;
      text-align: center;
      padding: 6px 8px;
      border: none;
    }
    .sig-space {
      height: 62px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .sig-img {
      max-height: 56px;
      max-width: 150px;
      object-fit: contain;
    }
    .cut-line {
      border-top: 1.5px dashed #475569;
      margin: 22px 0 12px 0;
      padding-top: 8px;
      page-break-inside: avoid;
    }
    .notice-box {
      border: 1px solid #334155;
      background: #f8fafc;
      padding: 8px 10px;
      font-size: 10pt;
      margin: 10px 0;
      text-align: ${alignment};
    }
    .qa-item {
      margin-bottom: 8px;
      page-break-inside: avoid;
    }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  `;
}

export function buildSummonLetterHtml(
  item: ClarificationCase,
  summon: ClarificationSummonRecord,
  branding: AppBrandingConfig,
  headSignatory?: OfficialSignatory
): string {
  const stageLabel = getStageRoman(summon.stage);
  const city = 'Lubuk Sikaping';
  const letterDateFormatted = formatIndonesianDate(summon.letterDate);
  const scheduledDay = formatIndonesianDayName(summon.scheduledDate);
  const scheduledDateFormatted = formatIndonesianDate(summon.scheduledDate);

  const headName = headSignatory?.name || item.signatoryHeadName || 'Kepala Satuan Pengawasan Intern';
  const headNip = headSignatory?.nip || item.signatoryHeadNip || '-';
  const headPos = headSignatory?.position || item.signatoryHeadPosition || 'Kepala Satuan Pengawasan Intern';
  const sigImgHtml = headSignatory?.digitalSignatureUrl
    ? `<img src="${escapeHtml(headSignatory.digitalSignatureUrl)}" class="sig-img" alt="TTD" />`
    : '';

  const basesHtml =
    item.legalBases.length > 0
      ? `<ol class="legal-list">${item.legalBases.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ol>`
      : '<p>-</p>';

  const docsHtml =
    summon.requiredDocuments.length > 0
      ? `<ol class="legal-list">${summon.requiredDocuments
          .filter((d) => d.trim())
          .map((d) => `<li>${escapeHtml(d)}</li>`)
          .join('')}</ol>`
      : '<p>Identitas diri (Kartu Pegawai / KTP) serta dokumen pendukung terkait pokok permasalahan.</p>';

  const priorSummons = item.summons
    .filter((s) => s.stage < summon.stage)
    .sort((a, b) => a.stage - b.stage);

  const assignmentPhrase = item.assignmentNumber
    ? `berdasarkan <strong>Surat Perintah Tugas (SPT) Nomor ${escapeHtml(item.assignmentNumber)}</strong>${
        item.assignmentDate ? ` tanggal ${escapeHtml(formatIndonesianDate(item.assignmentDate))}` : ''
      }`
    : '';

  const stageBannerHtml =
    summon.stage === 2
      ? `
        <div style="margin:6px 0 12px 0;padding:7px 10px;border:1.5px solid #b45309;background:#fffbeb;text-align:center;font-size:10.5pt;font-weight:700;color:#92400e;letter-spacing:0.4px;">
          SURAT PEMANGGILAN II (KEDUA) — TINDAK LANJUT KETIDAKHADIRAN PEMANGGILAN I
        </div>
      `
      : summon.stage === 3
      ? `
        <div style="margin:6px 0 12px 0;padding:8px 10px;border:2px solid #991b1b;background:#fef2f2;text-align:center;font-size:10.5pt;font-weight:700;color:#991b1b;letter-spacing:0.4px;">
          SURAT PEMANGGILAN III (TERAKHIR / FINAL) — PERINGATAN TERAKHIR KLARIFIKASI
        </div>
      `
      : '';

  const priorSummonsHtml =
    summon.stage > 1 && (priorSummons.length > 0 || (summon.previousSummonRefs && summon.previousSummonRefs.length > 0))
      ? `
        <p style="margin-bottom:4px;"><strong>Riwayat Pemanggilan Sebelumnya yang Telah Diterbitkan:</strong></p>
        <table class="data-table" style="font-size:9.5pt;">
          <thead>
            <tr>
              <th style="width:16%;">Tahap</th>
              <th style="width:28%;">Nomor &amp; Tanggal Surat</th>
              <th style="width:24%;">Jadwal Klarifikasi</th>
              <th style="width:32%;">Status Kehadiran / Keterangan</th>
            </tr>
          </thead>
          <tbody>
            ${
              priorSummons.length > 0
                ? priorSummons
                    .map(
                      (ps) => `
                <tr>
                  <td style="text-align:center;font-weight:700;">Panggilan ${ps.stage === 1 ? 'I' : 'II'}</td>
                  <td>${escapeHtml(ps.letterNumber || '-')}<br/><span style="font-size:8.5pt;color:#475569;">Tgl: ${escapeHtml(formatIndonesianDate(ps.letterDate))}</span></td>
                  <td>${escapeHtml(formatIndonesianDate(ps.scheduledDate))}<br/>${escapeHtml(ps.scheduledTime || '-')}</td>
                  <td><strong>${escapeHtml(ps.attendanceStatus)}</strong>${ps.attendanceNote ? `<br/><span style="font-size:8.5pt;">${escapeHtml(ps.attendanceNote)}</span>` : ''}</td>
                </tr>
              `
                    )
                    .join('')
                : (summon.previousSummonRefs || [])
                    .map(
                      (ref, idx) => `
                <tr>
                  <td style="text-align:center;font-weight:700;">Panggilan ${idx + 1}</td>
                  <td colspan="3">${escapeHtml(ref)}</td>
                </tr>
              `
                    )
                    .join('')
            }
          </tbody>
        </table>
        ${
          summon.escalationReason
            ? `<p style="font-size:10pt;margin-top:-4px;"><strong>Dasar Penerbitan Panggilan ${escapeHtml(stageLabel)}:</strong> ${escapeHtml(summon.escalationReason)}</p>`
            : ''
        }
      `
      : '';

  const escalationWarning =
    summon.stage === 1
      ? 'Apabila Saudara/i tidak dapat hadir sesuai jadwal di atas tanpa alasan yang sah secara tertulis, maka Satuan Pengawasan Intern (SPI) akan menerbitkan Surat Pemanggilan II (Kedua) sesuai ketentuan Peraturan Direktur tentang Kepegawaian.'
      : summon.stage === 2
      ? 'Surat ini merupakan Pemanggilan II (Kedua). Apabila Saudara/i kembali tidak hadir tanpa keterangan sah secara tertulis, maka SPI akan menerbitkan Surat Pemanggilan III (Terakhir / Final) dan mencatat ketidakhadiran dalam berkas pemeriksaan resmi.'
      : 'PERHATIAN TERAKHIR (FINAL): Surat ini merupakan Pemanggilan III (Terakhir). Apabila Saudara/i tetap tidak hadir memenuhi panggilan ini tanpa alasan yang sah, maka hak klarifikasi dinyatakan tidak digunakan dan SPI akan menerbitkan Berita Acara Ketidakhadiran Klarifikasi (Final) serta meneruskan hasil pemeriksaan menjadi Laporan Hasil Investigasi (LHI) dan rekomendasi sanksi berdasarkan alat bukti serta keterangan sekurang-kurangnya 2 (dua) orang saksi yang sah (Pasal 59 ayat (2) Perdir No. 01 Tahun 2023).';

  const noticeBoxStyle =
    summon.stage === 3
      ? 'border:1.5px solid #991b1b;background:#fef2f2;color:#7f1d1d;'
      : summon.stage === 2
      ? 'border:1.5px solid #b45309;background:#fffbeb;color:#78350f;'
      : '';

  const ccHtml =
    item.ccRecipients && item.ccRecipients.filter((c) => c.trim()).length > 0
      ? `
        <div style="margin-top:12px;font-size:10pt;page-break-inside:avoid;">
          <strong>Tembusan disampaikan kepada Yth.:</strong>
          <ol style="margin:4px 0 0 0;padding-left:20px;">
            ${item.ccRecipients
              .filter((c) => c.trim())
              .map((c) => `<li>${escapeHtml(c)}</li>`)
              .join('')}
          </ol>
        </div>
      `
      : '';

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Surat Pemanggilan Klarifikasi ${escapeHtml(stageLabel)} - ${escapeHtml(summon.letterNumber || item.caseCode)}</title>
  <style>${getCommonDocumentCss('justify')}</style>
</head>
<body>
  <div class="doc-container">
    ${buildKopSuratHtml(branding)}
    ${stageBannerHtml}

    <table class="meta-table">
      <tr>
        <td style="width:16%;">Nomor</td>
        <td style="width:2%;">:</td>
        <td style="width:46%;"><strong>${escapeHtml(summon.letterNumber || '-')}</strong></td>
        <td style="width:36%;text-align:right;">${escapeHtml(city)}, ${escapeHtml(letterDateFormatted)}</td>
      </tr>
      <tr>
        <td>Sifat</td>
        <td>:</td>
        <td><strong>${escapeHtml(summon.sifat || 'RAHASIA — PRIBADI')}</strong></td>
        <td></td>
      </tr>
      <tr>
        <td>Lampiran</td>
        <td>:</td>
        <td>${escapeHtml(summon.lampiran || '-')}</td>
        <td></td>
      </tr>
      ${
        item.assignmentNumber
          ? `
      <tr>
        <td>Dasar SPT</td>
        <td>:</td>
        <td colspan="2"><strong>${escapeHtml(item.assignmentNumber)}</strong>${item.assignmentDate ? ` (Tanggal ${escapeHtml(formatIndonesianDate(item.assignmentDate))})` : ''}</td>
      </tr>
      `
          : ''
      }
      <tr>
        <td>Hal</td>
        <td>:</td>
        <td colspan="2"><strong>${escapeHtml(summon.perihal || `Pemanggilan Klarifikasi ${stageLabel}`)}</strong></td>
      </tr>
    </table>

    <div style="margin:10px 0 12px 0;font-size:10.5pt;">
      Kepada Yth.<br/>
      <strong>Sdr/i. ${escapeHtml(item.subjectName)}</strong><br/>
      NIP: ${escapeHtml(item.subjectNip || '-')}<br/>
      Jabatan: ${escapeHtml(item.subjectPosition || '-')}<br/>
      Unit Kerja: ${escapeHtml(item.subjectUnitName || '-')}<br/>
      di Tempat
    </div>

    <p>Dengan hormat,</p>
    <p>
      Sehubungan dengan pelaksanaan tugas pengawasan dan pemeriksaan oleh Satuan Pengawasan Intern (SPI)
      ${escapeHtml(branding.institutionName || 'Perumda Air Minum Tirta Saiyo Kabupaten Pasaman')}
      ${assignmentPhrase ? `${assignmentPhrase} ` : ''}${
        item.sourceRefNumber
          ? `terkait referensi <strong>${escapeHtml(item.sourceRefNumber)}</strong> (${escapeHtml(CLARIFICATION_SOURCE_LABELS[item.sourceType])})`
          : `berdasarkan laporan/penugasan (${escapeHtml(CLARIFICATION_SOURCE_LABELS[item.sourceType])})`
      }, bersama ini kami menyampaikan surat pemanggilan <strong>Tahap ${escapeHtml(stageLabel)}</strong> dengan dasar sebagai berikut:
    </p>

    ${basesHtml}
    ${priorSummonsHtml}

    <p>
      Guna memperoleh penjelasan, keterangan, dan konfirmasi secara objektif, adil, dan berimbang
      (<em>due process</em>) terkait pokok permasalahan <strong>"${escapeHtml(item.topicTitle)}"</strong>,
      dengan ini kami mengharap kehadiran Saudara/i secara pribadi (tidak dapat diwakilkan) pada:
    </p>

    <table class="data-table">
      <tbody>
        ${
          item.assignmentNumber
            ? `
        <tr>
          <td style="width:28%;font-weight:700;background:#f8fafc;">Dasar Surat Perintah Tugas</td>
          <td><strong>${escapeHtml(item.assignmentNumber)}</strong>${item.assignmentDate ? ` tanggal ${escapeHtml(formatIndonesianDate(item.assignmentDate))}` : ''}${item.assignmentTitle ? ` — ${escapeHtml(item.assignmentTitle)}` : ''}</td>
        </tr>
        `
            : ''
        }
        <tr>
          <td style="width:28%;font-weight:700;background:#f8fafc;">Hari / Tanggal</td>
          <td>${escapeHtml(scheduledDay)}, ${escapeHtml(scheduledDateFormatted)}</td>
        </tr>
        <tr>
          <td style="font-weight:700;background:#f8fafc;">Pukul</td>
          <td>${escapeHtml(summon.scheduledTime || '09:00 WIB')} s.d. selesai</td>
        </tr>
        <tr>
          <td style="font-weight:700;background:#f8fafc;">Tempat</td>
          <td>${escapeHtml(summon.location || 'Ruang Rapat Satuan Pengawasan Intern (SPI)')}</td>
        </tr>
        <tr>
          <td style="font-weight:700;background:#f8fafc;">Agenda / Materi Klarifikasi</td>
          <td>${formatMultilineHtml(summon.agendaSummary || item.allegationSummary || item.topicTitle)}</td>
        </tr>
        <tr>
          <td style="font-weight:700;background:#f8fafc;">Tim Pemeriksa / Pengklarifikasi</td>
          <td>${
            item.examiners.length > 0
              ? item.examiners.map((ex) => `${escapeHtml(ex.name)} (${escapeHtml(ex.roleInTeam)})`).join('; ')
              : 'Tim Pemeriksa Satuan Pengawasan Intern (SPI)'
          }</td>
        </tr>
      </tbody>
    </table>

    <p style="margin-bottom:4px;"><strong>Dokumen / Bukti Pendukung yang Wajib Dibawa:</strong></p>
    ${docsHtml}

    <div class="notice-box" style="${noticeBoxStyle}">
      <strong>Perhatian:</strong> ${escapeHtml(escalationWarning)} Seluruh materi pemanggilan dan pelaksanaan
      klarifikasi ini bersifat <strong>RAHASIA</strong> dan dilarang disebarluaskan kepada pihak yang tidak berwenang.
    </div>

    <p>
      Demikian surat pemanggilan klarifikasi ini disampaikan. Atas perhatian dan kehadiran Saudara/i tepat pada waktunya,
      diucapkan terima kasih.
    </p>

    <table class="signature-table">
      <tr>
        <td style="width:52%;"></td>
        <td style="width:48%;">
          <div>${escapeHtml(city)}, ${escapeHtml(letterDateFormatted)}</div>
          <div style="font-weight:700;margin-top:2px;">${escapeHtml(headPos)}</div>
          <div class="sig-space">${sigImgHtml}</div>
          <div style="font-weight:700;text-decoration:underline;">${escapeHtml(headName)}</div>
          <div style="font-size:10pt;">NIP. ${escapeHtml(headNip)}</div>
        </td>
      </tr>
    </table>

    ${ccHtml}

    <div class="cut-line">
      <div style="text-align:center;font-size:10pt;font-weight:700;letter-spacing:0.3px;margin-bottom:6px;">
        TANDA TERIMA SURAT PEMANGGILAN KLARIFIKASI (${escapeHtml(stageLabel.toUpperCase())})
      </div>
      <table class="data-table" style="font-size:9.5pt;margin-top:4px;">
        <tbody>
          <tr>
            <td style="width:24%;background:#f8fafc;font-weight:700;">Nomor Surat / Kode</td>
            <td style="width:26%;">${escapeHtml(summon.letterNumber || '-')} / ${escapeHtml(item.caseCode)}</td>
            <td style="width:24%;background:#f8fafc;font-weight:700;">Tanggal &amp; Jam Terima</td>
            <td style="width:26%;">${summon.deliveredDate ? escapeHtml(formatIndonesianDate(summon.deliveredDate)) : '..... / ..... / ' + item.year} &nbsp; Pkl: ..... WIB</td>
          </tr>
          <tr>
            <td style="background:#f8fafc;font-weight:700;">Karyawan Dipanggil</td>
            <td>${escapeHtml(item.subjectName)} (${escapeHtml(item.subjectNip || '-')})</td>
            <td style="background:#f8fafc;font-weight:700;">Diterima Oleh</td>
            <td>${escapeHtml(summon.receivedBy || '............................................')}</td>
          </tr>
          <tr>
            <td style="background:#f8fafc;font-weight:700;">Metode Penyampaian</td>
            <td>${escapeHtml(summon.deliveryMethod)}</td>
            <td style="background:#f8fafc;font-weight:700;">Jadwal Klarifikasi</td>
            <td>${escapeHtml(scheduledDay)}, ${escapeHtml(scheduledDateFormatted)} (${escapeHtml(summon.scheduledTime)})</td>
          </tr>
        </tbody>
      </table>
      <table style="width:100%;border-collapse:collapse;margin-top:8px;font-size:9.5pt;">
        <tr>
          <td style="width:50%;text-align:center;border:none;">
            <div>Petugas Penyampai Surat,</div>
            <div style="height:42px;"></div>
            <div>( ............................................ )</div>
          </td>
          <td style="width:50%;text-align:center;border:none;">
            <div>Penerima Surat (Karyawan / Perwakilan Unit),</div>
            <div style="height:42px;"></div>
            <div>( ${escapeHtml(summon.receivedBy || item.subjectName)} )</div>
          </td>
        </tr>
      </table>
    </div>
  </div>
</body>
</html>`;
}

export function buildBakDocumentHtml(
  item: ClarificationCase,
  branding: AppBrandingConfig,
  headSignatory?: OfficialSignatory
): string {
  const bak = item.bak;
  const alignment = bak.textAlignment || 'justify';
  const isAbsentFinal =
    item.status === 'TIDAK_HADIR_FINAL' || bak.subjectSignatureStatus === 'Tidak Hadir (Tanpa Keterangan)';

  const docTitle = isAbsentFinal
    ? 'BERITA ACARA KETIDAKHADIRAN KLARIFIKASI'
    : 'BERITA ACARA KLARIFIKASI (BAK)';

  const spelledDate = formatLegalSpelledDate(bak.bakDate);
  const bakDateFormatted = formatIndonesianDate(bak.bakDate);
  const city = 'Lubuk Sikaping';

  const headName = headSignatory?.name || item.signatoryHeadName || 'Kepala Satuan Pengawasan Intern';
  const headNip = headSignatory?.nip || item.signatoryHeadNip || '-';
  const headPos = headSignatory?.position || item.signatoryHeadPosition || 'Kepala Satuan Pengawasan Intern';
  const sigImgHtml = headSignatory?.digitalSignatureUrl
    ? `<img src="${escapeHtml(headSignatory.digitalSignatureUrl)}" class="sig-img" alt="TTD" />`
    : '';

  const leadExaminer =
    item.examiners.find((e) => e.roleInTeam === 'Ketua Tim Pemeriksa') ||
    item.examiners[0] || {
      name: headName,
      nip: headNip,
      position: headPos,
      roleInTeam: 'Ketua Tim Pemeriksa',
    };

  const examinersRows =
    item.examiners.length > 0
      ? item.examiners
          .map(
            (ex, idx) => `
          <tr>
            <td style="text-align:center;width:6%;">${idx + 1}</td>
            <td style="width:30%;"><strong>${escapeHtml(ex.name)}</strong></td>
            <td style="width:20%;">${escapeHtml(ex.nip || '-')}</td>
            <td style="width:24%;">${escapeHtml(ex.position || '-')}</td>
            <td style="width:20%;">${escapeHtml(ex.roleInTeam)}</td>
          </tr>
        `
          )
          .join('')
      : `<tr><td colspan="5" style="text-align:center;">Tim Pemeriksa Satuan Pengawasan Intern (SPI)</td></tr>`;

  const summonsRows =
    item.summons.length > 0
      ? item.summons
          .map(
            (s) => `
          <tr>
            <td style="text-align:center;width:16%;font-weight:700;">Panggilan ${s.stage === 1 ? 'I' : s.stage === 2 ? 'II' : 'III (Terakhir)'}</td>
            <td style="width:24%;">${escapeHtml(s.letterNumber || '-')}<br/><span style="font-size:8.5pt;color:#475569;">Tgl: ${escapeHtml(formatIndonesianDate(s.letterDate))}</span></td>
            <td style="width:18%;">${escapeHtml(formatIndonesianDate(s.scheduledDate))}<br/>${escapeHtml(s.scheduledTime)}</td>
            <td style="width:18%;">${escapeHtml(s.attendanceStatus)}</td>
            <td style="width:24%;">${escapeHtml(
              [
                s.receivedBy ? `Diterima: ${s.receivedBy}` : '',
                s.escalationReason ? `Eskalasi: ${s.escalationReason}` : '',
                s.attendanceNote || '',
              ]
                .filter(Boolean)
                .join(' | ') || '-'
            )}</td>
          </tr>
        `
          )
          .join('')
      : `<tr><td colspan="5" style="text-align:center;">Belum ada riwayat surat pemanggilan tercatat.</td></tr>`;

  const qaHtml =
    bak.qaItems.length > 0
      ? `
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:6%;">No</th>
              <th style="width:42%;">Pertanyaan Tim Pemeriksa</th>
              <th style="width:52%;">Jawaban / Keterangan Pihak Terklarifikasi</th>
            </tr>
          </thead>
          <tbody>
            ${bak.qaItems
              .map(
                (q, idx) => `
              <tr>
                <td style="text-align:center;">${idx + 1}</td>
                <td style="text-align:${alignment};">
                  ${formatMultilineHtml(q.question)}
                  ${
                    q.evidenceRef || q.ruleRef
                      ? `<div style="margin-top:4px;font-size:8.5pt;color:#475569;">
                          ${q.evidenceRef ? `Ref. Bukti: <strong>${escapeHtml(q.evidenceRef)}</strong>` : ''}
                          ${q.evidenceRef && q.ruleRef ? ' | ' : ''}
                          ${q.ruleRef ? `Acuan: ${escapeHtml(q.ruleRef)}` : ''}
                        </div>`
                      : ''
                  }
                </td>
                <td style="text-align:${alignment};">${formatMultilineHtml(q.answer)}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `
      : `<p style="font-style:italic;color:#475569;">${
          isAbsentFinal
            ? 'Tanya-jawab klarifikasi tidak dapat dilaksanakan karena Pihak yang Diklarifikasi tidak hadir memenuhi panggilan resmi hingga tahap pemanggilan terakhir.'
            : 'Belum ada butir tanya-jawab yang dicatat.'
        }</p>`;

  const evidenceHtml =
    bak.evidenceItems.length > 0
      ? `
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:11%;">Kode</th>
              <th style="width:26%;">Dokumen / Alat Bukti</th>
              <th style="width:29%;">Uraian Fakta / Materi Bukti</th>
              <th style="width:14%;">Tanggapan</th>
              <th style="width:20%;">Catatan Konfirmasi</th>
            </tr>
          </thead>
          <tbody>
            ${bak.evidenceItems
              .map(
                (ev) => `
              <tr>
                <td style="text-align:center;font-weight:700;">${escapeHtml(ev.code)}</td>
                <td>${escapeHtml(ev.title)}</td>
                <td style="text-align:${alignment};">${formatMultilineHtml(ev.description)}</td>
                <td style="text-align:center;font-weight:700;">${escapeHtml(ev.responseStatus)}</td>
                <td style="text-align:${alignment};">${formatMultilineHtml(ev.notes)}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `
      : '<p style="font-style:italic;color:#475569;">Tidak ada daftar bukti terpisah yang dicantumkan.</p>';

  const formalWitnessCount = bak.witnesses.filter(
    (w) => w.roleInSession === 'Saksi 1' || w.roleInSession === 'Saksi 2' || w.roleInSession === 'Saksi Tambahan'
  ).length;

  const witnessSectionHtml =
    bak.witnesses.length > 0
      ? `
        <div class="section-heading">VI. Keterangan Saksi / Pendamping</div>
        <p style="font-size:9.5pt;color:#334155;margin-bottom:6px;">
          ${
            formalWitnessCount >= 2
              ? `Syarat pembuktian formil minimal 2 (dua) orang saksi sebagaimana ketentuan Pasal 59 ayat (2) Perdir No. 01 Tahun 2023 telah <strong>TERPENUHI</strong> (${formalWitnessCount} orang saksi tercatat).`
              : `Jumlah saksi tercatat saat ini: ${formalWitnessCount} orang.`
          }
        </p>
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:6%;">No</th>
              <th style="width:24%;">Nama &amp; NIP</th>
              <th style="width:20%;">Jabatan / Unit Kerja</th>
              <th style="width:14%;">Peran</th>
              <th style="width:36%;">Ringkasan Keterangan Saksi</th>
            </tr>
          </thead>
          <tbody>
            ${bak.witnesses
              .map(
                (w, idx) => `
              <tr>
                <td style="text-align:center;">${idx + 1}</td>
                <td><strong>${escapeHtml(w.name)}</strong><br/><span style="font-size:9pt;">NIP: ${escapeHtml(w.nip || '-')}</span></td>
                <td>${escapeHtml(w.position || '-')}<br/><span style="font-size:9pt;">${escapeHtml(w.unitName || '-')}</span></td>
                <td style="text-align:center;">${escapeHtml(w.roleInSession)}</td>
                <td style="text-align:${alignment};">${formatMultilineHtml(w.statementSummary)}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `
      : '';

  const recListHtml =
    bak.recommendations.filter((r) => r.trim()).length > 0
      ? `<ol class="legal-list">${bak.recommendations
          .filter((r) => r.trim())
          .map((r) => `<li>${escapeHtml(r)}</li>`)
          .join('')}</ol>`
      : '<p>-</p>';

  const refusalNoteHtml =
    bak.subjectSignatureStatus === 'Menolak Menandatangani'
      ? `
        <div class="notice-box">
          <strong>Catatan Penolakan Tanda Tangan:</strong> Pihak yang Diklarifikasi (<strong>${escapeHtml(item.subjectName)}</strong>)
          telah mengikuti pemeriksaan klarifikasi, namun <strong>MENOLAK MENANDATANGANI</strong> Berita Acara Klarifikasi ini
          dengan alasan: <em>"${escapeHtml(bak.subjectRefusalReason || 'Tidak bersedia memberikan alasan tertulis')}"</em>.
          Ketidaksediaan menandatangani tidak mengurangi keabsahan Berita Acara ini sesuai kesaksian Tim Pemeriksa dan Saksi-Saksi.
        </div>
      `
      : bak.subjectSignatureStatus === 'Tidak Hadir (Tanpa Keterangan)'
      ? `
        <div class="notice-box">
          <strong>Catatan Ketidakhadiran:</strong> Pihak yang Diklarifikasi (<strong>${escapeHtml(item.subjectName)}</strong>)
          <strong>TIDAK HADIR</strong> memenuhi panggilan resmi yang sah dari Satuan Pengawasan Intern, sehingga Berita Acara ini
          ditandatangani oleh Tim Pemeriksa dan Saksi-Saksi sebagai dasar tindak lanjut sesuai peraturan perusahaan.
        </div>
      `
      : '';

  const witnessSigCells = bak.witnesses
    .slice(0, 4)
    .map(
      (w, idx) => `
        <td style="width:${bak.witnesses.length === 1 ? '100%' : '50%'};padding-top:10px;">
          <div style="font-weight:700;">${escapeHtml(w.roleInSession || `Saksi ${idx + 1}`)}</div>
          <div style="font-size:9.5pt;">${escapeHtml(w.position || w.unitName || '')}</div>
          <div class="sig-space"></div>
          <div style="font-weight:700;text-decoration:underline;">${escapeHtml(w.name)}</div>
          <div style="font-size:9.5pt;">NIP. ${escapeHtml(w.nip || '-')}</div>
        </td>
      `
    );

  const witnessSigRowsHtml =
    witnessSigCells.length > 0
      ? `
        <table class="signature-table" style="margin-top:8px;">
          <tr>${witnessSigCells.slice(0, 2).join('')}</tr>
          ${witnessSigCells.length > 2 ? `<tr>${witnessSigCells.slice(2, 4).join('')}</tr>` : ''}
        </table>
      `
      : '';

  const subjectSignBlock =
    bak.subjectSignatureStatus === 'Bersedia Menandatangani'
      ? `
        <div class="sig-space"></div>
        <div style="font-weight:700;text-decoration:underline;">${escapeHtml(item.subjectName)}</div>
        <div style="font-size:9.5pt;">NIP. ${escapeHtml(item.subjectNip || '-')}</div>
      `
      : `
        <div class="sig-space" style="font-size:9.5pt;font-style:italic;color:#64748b;">
          [ ${escapeHtml(bak.subjectSignatureStatus.toUpperCase())} ]
        </div>
        <div style="font-weight:700;text-decoration:underline;">${escapeHtml(item.subjectName)}</div>
        <div style="font-size:9.5pt;">NIP. ${escapeHtml(item.subjectNip || '-')}</div>
      `;

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(docTitle)} - ${escapeHtml(bak.bakNumber || item.caseCode)}</title>
  <style>${getCommonDocumentCss(alignment)}</style>
</head>
<body>
  <div class="doc-container">
    ${buildKopSuratHtml(branding)}

    <div class="doc-title">${escapeHtml(docTitle)}</div>
    <div class="doc-number">Nomor: <strong>${escapeHtml(bak.bakNumber || '-')}</strong></div>

    <p>
      ${escapeHtml(spelledDate)}, mulai pukul <strong>${escapeHtml(bak.startTime || '09:00')} WIB</strong>
      sampai dengan pukul <strong>${escapeHtml(bak.endTime || '11:00')} WIB</strong>, bertempat di
      <strong>${escapeHtml(bak.location || 'Ruang Rapat Satuan Pengawasan Intern (SPI)')}</strong>,
      ${
        item.assignmentNumber
          ? `berdasarkan <strong>Surat Perintah Tugas (SPT) Nomor ${escapeHtml(item.assignmentNumber)}</strong>${
              item.assignmentDate ? ` tanggal ${escapeHtml(formatIndonesianDate(item.assignmentDate))}` : ''
            }, `
          : ''
      }${escapeHtml(
        bak.openingNarrative ||
          `telah dilaksanakan pemeriksaan dan klarifikasi resmi oleh Tim Pemeriksa Satuan Pengawasan Intern (SPI) ${
            branding.institutionName || 'Perumda Air Minum Tirta Saiyo Kabupaten Pasaman'
          } terkait pokok permasalahan "${item.topicTitle}".`
      )}
    </p>

    <div class="section-heading">I. Identitas Tim Pemeriksa / Pejabat Pengklarifikasi</div>
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:6%;">No</th>
          <th style="width:30%;">Nama Lengkap</th>
          <th style="width:20%;">NIP</th>
          <th style="width:24%;">Jabatan</th>
          <th style="width:20%;">Peran dalam Tim</th>
        </tr>
      </thead>
      <tbody>${examinersRows}</tbody>
    </table>

    <div class="section-heading">II. Identitas Pihak yang Diklarifikasi</div>
    <table class="kv-table">
      <tr><td style="width:28%;">Nama Lengkap</td><td style="width:2%;">:</td><td><strong>${escapeHtml(item.subjectName)}</strong></td></tr>
      <tr><td>NIP / Nomor Pegawai</td><td>:</td><td>${escapeHtml(item.subjectNip || '-')}</td></tr>
      <tr><td>Jabatan</td><td>:</td><td>${escapeHtml(item.subjectPosition || '-')}</td></tr>
      <tr><td>Unit Kerja / Bagian</td><td>:</td><td>${escapeHtml(item.subjectUnitName || '-')}</td></tr>
      <tr><td>Status Kepegawaian</td><td>:</td><td>${escapeHtml(item.subjectEmploymentStatus || '-')}</td></tr>
      <tr><td>No. Telepon / Alamat</td><td>:</td><td>${escapeHtml([item.subjectPhone, item.subjectAddress].filter(Boolean).join(' — ') || '-')}</td></tr>
      <tr><td>Dasar Surat Perintah Tugas</td><td>:</td><td>${
        item.assignmentNumber
          ? `<strong>${escapeHtml(item.assignmentNumber)}</strong>${item.assignmentDate ? ` (Tanggal ${escapeHtml(formatIndonesianDate(item.assignmentDate))})` : ''}${item.assignmentTitle ? ` — ${escapeHtml(item.assignmentTitle)}` : ''}`
          : '-'
      }</td></tr>
      <tr><td>Sumber / Referensi Kasus</td><td>:</td><td>${escapeHtml(CLARIFICATION_SOURCE_LABELS[item.sourceType])}${item.sourceRefNumber ? ` (${escapeHtml(item.sourceRefNumber)})` : ''} — Kode Berkas: ${escapeHtml(item.caseCode)}</td></tr>
      ${
        item.linkedInvestigationNumber
          ? `<tr><td>Tautan Laporan Investigasi</td><td>:</td><td><strong>${escapeHtml(item.linkedInvestigationNumber)}</strong> (${escapeHtml(item.linkedInvestigationStatus || 'Terhubung')})</td></tr>`
          : ''
      }
    </table>

    <div class="section-heading">III. Dasar Pelaksanaan (SPT), Dasar Hukum &amp; Riwayat Pemanggilan (Tahap I–III)</div>
    ${
      item.assignmentNumber
        ? `<div class="notice-box" style="margin-bottom:8px;">
            <strong>Dasar Penugasan:</strong> Surat Perintah Tugas (SPT) Nomor <strong>${escapeHtml(item.assignmentNumber)}</strong>${
            item.assignmentDate ? ` tanggal <strong>${escapeHtml(formatIndonesianDate(item.assignmentDate))}</strong>` : ''
          }${item.assignmentTitle ? ` tentang <em>${escapeHtml(item.assignmentTitle)}</em>` : ''}.
          </div>`
        : ''
    }
    ${
      item.legalBases.length > 0
        ? `<ol class="legal-list">${item.legalBases.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ol>`
        : '<p>-</p>'
    }
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:16%;">Tahap</th>
          <th style="width:24%;">Nomor Surat Pemanggilan</th>
          <th style="width:18%;">Jadwal</th>
          <th style="width:18%;">Status Kehadiran</th>
          <th style="width:24%;">Keterangan Penyampaian &amp; Eskalasi</th>
        </tr>
      </thead>
      <tbody>${summonsRows}</tbody>
    </table>

    <div class="section-heading">IV. Pernyataan Kesiapan &amp; Pelaksanaan Tanya-Jawab Klarifikasi</div>
    ${
      bak.healthAndWillingnessStatement
        ? `<p><em>${escapeHtml(bak.healthAndWillingnessStatement)}</em></p>`
        : ''
    }
    ${qaHtml}

    <div class="section-heading">V. Daftar Alat Bukti yang Diperlihatkan &amp; Dikonfirmasi</div>
    ${evidenceHtml}

    ${witnessSectionHtml}

    <div class="section-heading">${bak.witnesses.length > 0 ? 'VII' : 'VI'}. Ringkasan Fakta, Analisis Peraturan, Simpulan &amp; Rekomendasi</div>
    <p style="margin-bottom:4px;"><strong>1. Pokok Permasalahan &amp; Ringkasan Fakta Hasil Klarifikasi:</strong></p>
    <p>${formatMultilineHtml(bak.summaryFacts || item.allegationSummary)}</p>

    <p style="margin-bottom:4px;margin-top:8px;"><strong>2. Analisis Kesesuaian Peraturan &amp; Ketentuan Perusahaan:</strong></p>
    <p>${formatMultilineHtml(bak.regulationAnalysis)}</p>

    <p style="margin-bottom:4px;margin-top:8px;"><strong>3. Simpulan Hasil Klarifikasi:</strong></p>
    <p>
      Status Simpulan: <strong>${escapeHtml(bak.conclusionStatus.toUpperCase())}</strong>.<br/>
      ${formatMultilineHtml(bak.conclusionNarrative)}
    </p>

    <p style="margin-bottom:4px;margin-top:8px;"><strong>4. Rekomendasi Tindak Lanjut:</strong></p>
    ${recListHtml}

    ${refusalNoteHtml}

    <p style="margin-top:10px;">
      ${escapeHtml(
        bak.closingNarrative ||
          'Demikian Berita Acara Klarifikasi ini dibuat dengan sebenarnya berdasarkan keterangan yang disampaikan secara sadar tanpa paksaan dari pihak mana pun, telah dibacakan kembali di hadapan para pihak, dan untuk dipergunakan sebagaimana mestinya sesuai peraturan yang berlaku.'
      )}
    </p>

    <table class="signature-table">
      <tr>
        <td style="width:50%;">
          <div style="margin-bottom:2px;">&nbsp;</div>
          <div style="font-weight:700;">Pihak yang Diklarifikasi,</div>
          ${subjectSignBlock}
        </td>
        <td style="width:50%;">
          <div>${escapeHtml(city)}, ${escapeHtml(bakDateFormatted)}</div>
          <div style="font-weight:700;">${escapeHtml(leadExaminer.roleInTeam || 'Ketua Tim Pemeriksa')},</div>
          <div class="sig-space"></div>
          <div style="font-weight:700;text-decoration:underline;">${escapeHtml(leadExaminer.name)}</div>
          <div style="font-size:9.5pt;">NIP. ${escapeHtml(leadExaminer.nip || '-')}</div>
        </td>
      </tr>
    </table>

    ${witnessSigRowsHtml}

    <table class="signature-table" style="margin-top:10px;">
      <tr>
        <td style="width:100%;">
          <div>Mengetahui / Mengesahkan,</div>
          <div style="font-weight:700;">${escapeHtml(headPos)}</div>
          <div class="sig-space">${sigImgHtml}</div>
          <div style="font-weight:700;text-decoration:underline;">${escapeHtml(headName)}</div>
          <div style="font-size:9.5pt;">NIP. ${escapeHtml(headNip)}</div>
        </td>
      </tr>
    </table>
  </div>
</body>
</html>`;
}

export function printHtmlViaIframe(html: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentWindow?.document;
  if (!iframeDoc) {
    document.body.removeChild(iframe);
    return;
  }

  iframeDoc.open();
  iframeDoc.write(html);
  iframeDoc.close();

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (err) {
      console.error('Print iframe error:', err);
    } finally {
      window.setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1500);
    }
  };

  window.setTimeout(triggerPrint, 350);
}

function downloadWordDoc(html: string, filename: string): void {
  const wordHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">${html.replace(
    /^<!DOCTYPE html>\s*<html[^>]*>/i,
    ''
  )}`;
  const blob = new Blob(['\ufeff', wordHtml], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.doc') ? filename : `${filename}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function printSummonLetterPdf(
  item: ClarificationCase,
  summon: ClarificationSummonRecord,
  branding: AppBrandingConfig,
  headSignatory?: OfficialSignatory
): void {
  const html = buildSummonLetterHtml(item, summon, branding, headSignatory);
  printHtmlViaIframe(html);
}

export function exportSummonLetterWord(
  item: ClarificationCase,
  summon: ClarificationSummonRecord,
  branding: AppBrandingConfig,
  headSignatory?: OfficialSignatory
): void {
  const html = buildSummonLetterHtml(item, summon, branding, headSignatory);
  const safeName = `${item.caseCode}_Panggilan_${summon.stage}_${item.subjectName}`
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 80);
  downloadWordDoc(html, `${safeName}.doc`);
}

export function printBakDocumentPdf(
  item: ClarificationCase,
  branding: AppBrandingConfig,
  headSignatory?: OfficialSignatory
): void {
  const html = buildBakDocumentHtml(item, branding, headSignatory);
  printHtmlViaIframe(html);
}

export function exportBakDocumentWord(
  item: ClarificationCase,
  branding: AppBrandingConfig,
  headSignatory?: OfficialSignatory
): void {
  const html = buildBakDocumentHtml(item, branding, headSignatory);
  const safeName = `${item.caseCode}_BAK_${item.subjectName}`
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 80);
  downloadWordDoc(html, `${safeName}.doc`);
}

export interface BakInvestigationReportOverrides {
  reportNumber?: string;
  reportDate?: string;
  estimatedLoss?: number;
  riskLevel?: 'Sedang' | 'Tinggi' | 'Kritis';
  addressedTo?: string;
  suspectedModus?: string;
  chronology?: string;
  analysis?: string;
  decision?: string;
}

export function buildBakInvestigationReportHtml(
  item: ClarificationCase,
  branding: AppBrandingConfig,
  headSignatory?: OfficialSignatory,
  overrides?: BakInvestigationReportOverrides
): string {
  const bak = item.bak;
  const alignment = bak.textAlignment || 'justify';
  const city = 'Lubuk Sikaping';
  const institutionName = branding.institutionName || 'Perusahaan Umum Daerah Air Minum Tirta Saiyo Kabupaten Pasaman';

  const reportNumber =
    overrides?.reportNumber ||
    item.linkedInvestigationNumber ||
    `LHI-KLAR/${item.caseCode.replace(/[^0-9]/g, '').slice(-3) || '001'}/SPI/${item.year}`;
  const reportDate = overrides?.reportDate || bak.bakDate || new Date().toISOString().slice(0, 10);
  const reportDateFormatted = formatIndonesianDate(reportDate);
  const addressedTo = overrides?.addressedTo || `Direktur ${institutionName}`;
  const estimatedLoss =
    overrides?.estimatedLoss !== undefined ? overrides.estimatedLoss : item.investigationEstimatedLoss || 0;
  const riskLevel = overrides?.riskLevel || item.investigationRiskLevel || 'Tinggi';

  const headName = headSignatory?.name || item.signatoryHeadName || 'Kepala Satuan Pengawasan Intern';
  const headNip = headSignatory?.nip || item.signatoryHeadNip || '-';
  const headPos = headSignatory?.position || item.signatoryHeadPosition || 'Kepala Satuan Pengawasan Intern (SPI)';
  const sigImgHtml = headSignatory?.digitalSignatureUrl
    ? `<img src="${escapeHtml(headSignatory.digitalSignatureUrl)}" class="sig-img" alt="TTD" />`
    : '';

  const leadExaminer =
    item.examiners.find((e) => e.roleInTeam === 'Ketua Tim Pemeriksa') ||
    item.examiners[0] || {
      name: headName,
      nip: headNip,
      position: headPos,
      roleInTeam: 'Ketua Tim Pemeriksa',
    };

  const formalWitnessCount = bak.witnesses.filter(
    (w) => w.roleInSession === 'Saksi 1' || w.roleInSession === 'Saksi 2' || w.roleInSession === 'Saksi Tambahan'
  ).length;

  const isAbsentFinal =
    item.status === 'TIDAK_HADIR_FINAL' || bak.subjectSignatureStatus === 'Tidak Hadir (Tanpa Keterangan)';

  const summonsRowsHtml =
    item.summons.length > 0
      ? item.summons
          .map(
            (s) => `
          <tr>
            <td style="text-align:center;font-weight:700;">Panggilan ${s.stage === 1 ? 'I' : s.stage === 2 ? 'II' : 'III (Terakhir)'}</td>
            <td>${escapeHtml(s.letterNumber || '-')}<br/><span style="font-size:8.5pt;color:#475569;">Tgl: ${escapeHtml(formatIndonesianDate(s.letterDate))}</span></td>
            <td>${escapeHtml(formatIndonesianDate(s.scheduledDate))} (${escapeHtml(s.scheduledTime || '-')})</td>
            <td><strong>${escapeHtml(s.attendanceStatus)}</strong></td>
            <td>${escapeHtml([s.receivedBy ? `Diterima: ${s.receivedBy}` : '', s.escalationReason || '', s.attendanceNote || ''].filter(Boolean).join(' | ') || '-')}</td>
          </tr>
        `
          )
          .join('')
      : `<tr><td colspan="5" style="text-align:center;">Tidak ada riwayat pemanggilan tercatat.</td></tr>`;

  const teamRowsHtml =
    item.examiners.length > 0
      ? item.examiners
          .map(
            (ex, idx) => `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td><strong>${escapeHtml(ex.name)}</strong></td>
            <td>${escapeHtml(ex.nip || '-')}</td>
            <td>${escapeHtml(ex.position || '-')}</td>
            <td>${escapeHtml(ex.roleInTeam)}</td>
          </tr>
        `
          )
          .join('')
      : `<tr><td colspan="5" style="text-align:center;">Tim Pemeriksa Satuan Pengawasan Intern (SPI)</td></tr>`;

  const qaRowsHtml =
    bak.qaItems.length > 0
      ? `
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:6%;">No</th>
              <th style="width:42%;">Pokok Pertanyaan Tim Pemeriksa</th>
              <th style="width:52%;">Keterangan / Jawaban Pihak Terklarifikasi</th>
            </tr>
          </thead>
          <tbody>
            ${bak.qaItems
              .map(
                (q, idx) => `
              <tr>
                <td style="text-align:center;">${idx + 1}</td>
                <td style="text-align:${alignment};">
                  ${formatMultilineHtml(q.question)}
                  ${
                    q.evidenceRef || q.ruleRef
                      ? `<div style="margin-top:3px;font-size:8.5pt;color:#475569;">${
                          q.evidenceRef ? `Bukti: <strong>${escapeHtml(q.evidenceRef)}</strong>` : ''
                        }${q.evidenceRef && q.ruleRef ? ' | ' : ''}${q.ruleRef ? `Acuan: ${escapeHtml(q.ruleRef)}` : ''}</div>`
                      : ''
                  }
                </td>
                <td style="text-align:${alignment};">${formatMultilineHtml(q.answer)}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `
      : `<p style="font-style:italic;color:#475569;">${
          isAbsentFinal
            ? 'Pihak Terlapor/Terklarifikasi tidak menghadiri klarifikasi hingga Pemanggilan III (Terakhir), sehingga pembuktian bertumpu pada alat bukti dokumenter dan keterangan saksi.'
            : 'Tidak terdapat catatan tanya-jawab terpisah.'
        }</p>`;

  const evidenceRowsHtml =
    bak.evidenceItems.length > 0
      ? `
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:10%;">Kode</th>
              <th style="width:24%;">Nama Bukti / Dokumen</th>
              <th style="width:32%;">Uraian Fakta &amp; Hasil Pengujian</th>
              <th style="width:14%;">Tanggapan</th>
              <th style="width:20%;">Catatan Pembuktian</th>
            </tr>
          </thead>
          <tbody>
            ${bak.evidenceItems
              .map(
                (ev) => `
              <tr>
                <td style="text-align:center;font-weight:700;">${escapeHtml(ev.code)}</td>
                <td>${escapeHtml(ev.title)}</td>
                <td style="text-align:${alignment};">${formatMultilineHtml(ev.description)}</td>
                <td style="text-align:center;font-weight:700;">${escapeHtml(ev.responseStatus)}</td>
                <td style="text-align:${alignment};">${formatMultilineHtml(ev.notes)}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `
      : '<p style="font-style:italic;color:#475569;">Alat bukti diuraikan dalam berkas lampiran pemeriksaan.</p>';

  const witnessRowsHtml =
    bak.witnesses.length > 0
      ? `
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:6%;">No</th>
              <th style="width:24%;">Nama &amp; NIP</th>
              <th style="width:20%;">Jabatan / Unit</th>
              <th style="width:14%;">Peran</th>
              <th style="width:36%;">Ringkasan Keterangan Saksi</th>
            </tr>
          </thead>
          <tbody>
            ${bak.witnesses
              .map(
                (w, idx) => `
              <tr>
                <td style="text-align:center;">${idx + 1}</td>
                <td><strong>${escapeHtml(w.name)}</strong><br/><span style="font-size:8.5pt;">NIP: ${escapeHtml(w.nip || '-')}</span></td>
                <td>${escapeHtml(w.position || '-')}<br/><span style="font-size:8.5pt;">${escapeHtml(w.unitName || '-')}</span></td>
                <td style="text-align:center;">${escapeHtml(w.roleInSession)}</td>
                <td style="text-align:${alignment};">${formatMultilineHtml(w.statementSummary)}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `
      : '<p style="font-style:italic;color:#475569;">Belum ada saksi formal yang dicatat dalam BAK.</p>';

  const recItems = bak.recommendations.filter((r) => r.trim());
  const recTableHtml =
    recItems.length > 0
      ? `
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:6%;">No</th>
              <th style="width:24%;">Pihak Penanggung Jawab</th>
              <th style="width:48%;">Uraian Rekomendasi Tindak Lanjut</th>
              <th style="width:22%;">Dasar Acuan</th>
            </tr>
          </thead>
          <tbody>
            ${recItems
              .map(
                (rec, idx) => `
              <tr>
                <td style="text-align:center;">${idx + 1}</td>
                <td>Direktur / Pimpinan Unit Terkait</td>
                <td style="text-align:${alignment};">${escapeHtml(rec)}</td>
                <td>Perdir No. 01/2023${item.assignmentNumber ? `; ${escapeHtml(item.assignmentNumber)}` : ''}</td>
              </tr>
            `
              )
              .join('')}
          </tbody>
        </table>
      `
      : `<p>${formatMultilineHtml(overrides?.decision || 'Menindaklanjuti hasil klarifikasi sesuai peraturan kepegawaian perusahaan.')}</p>`;

  const chronologyText = overrides?.chronology || bak.summaryFacts || item.allegationSummary;
  const analysisText = overrides?.analysis || bak.regulationAnalysis || 'Mengacu pada Peraturan Direktur Perumda Air Minum Tirta Saiyo Nomor 01 Tahun 2023 tentang Kepegawaian dan SOP terkait.';
  const suspectedModus = overrides?.suspectedModus || item.topicTitle;

  const attachmentsList: string[] = [];
  if (item.assignmentNumber) {
    attachmentsList.push(
      `Surat Perintah Tugas Nomor ${item.assignmentNumber}${item.assignmentDate ? ` tanggal ${formatIndonesianDate(item.assignmentDate)}` : ''}.`
    );
  }
  if (item.summons.length > 0) {
    attachmentsList.push(
      `Berkas Surat Pemanggilan Klarifikasi Tahap I s.d. ${
        item.summons[item.summons.length - 1].stage === 3
          ? 'III (Terakhir)'
          : item.summons[item.summons.length - 1].stage === 2
          ? 'II'
          : 'I'
      } beserta Tanda Terima (${item.summons.map((s) => s.letterNumber || `Tahap ${s.stage}`).join('; ')}).`
    );
  }
  attachmentsList.push(
    `${isAbsentFinal ? 'Berita Acara Ketidakhadiran Klarifikasi' : 'Berita Acara Klarifikasi (BAK)'} Nomor ${
      bak.bakNumber || '-'
    } tanggal ${formatIndonesianDate(bak.bakDate)}.`
  );
  if (bak.evidenceItems.length > 0) {
    attachmentsList.push(
      `Kumpulan Alat Bukti Pemeriksaan (${bak.evidenceItems.map((e) => e.code).join(', ')}).`
    );
  }

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Laporan Hasil Investigasi (LHI) - ${escapeHtml(reportNumber)}</title>
  <style>
    ${getCommonDocumentCss(alignment)}
    .chapter-title {
      text-align: center;
      font-size: 11.5pt;
      font-weight: 700;
      margin: 18px 0 8px 0;
      line-height: 1.35;
      text-transform: uppercase;
    }
    .sub-heading {
      font-size: 10.5pt;
      font-weight: 700;
      margin: 10px 0 4px 0;
    }
  </style>
</head>
<body>
  <div class="doc-container">
    ${buildKopSuratHtml(branding)}

    <div style="text-align:center;margin:6px 0 12px 0;">
      <div style="font-size:12.5pt;font-weight:700;letter-spacing:0.3px;">LAPORAN HASIL AUDIT INVESTIGATIF (LHAI) / INVESTIGASI</div>
      <div style="font-size:11pt;font-weight:700;margin-top:2px;">BERBASIS BERITA ACARA KLARIFIKASI (BAK)</div>
      <div style="font-size:10.5pt;font-weight:700;margin-top:3px;text-transform:uppercase;">${escapeHtml(item.topicTitle)}</div>
    </div>

    <table class="data-table">
      <thead>
        <tr>
          <th style="width:34%;text-align:left;">Atribut Dokumen</th>
          <th style="width:66%;text-align:left;">Keterangan</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="font-weight:700;background:#f8fafc;">Nomor Laporan</td>
          <td><strong>${escapeHtml(reportNumber)}</strong></td>
        </tr>
        <tr>
          <td style="font-weight:700;background:#f8fafc;">Tanggal Laporan</td>
          <td>${escapeHtml(reportDateFormatted)}</td>
        </tr>
        <tr>
          <td style="font-weight:700;background:#f8fafc;">Klasifikasi Dokumen</td>
          <td style="color:#b91c1c;font-weight:700;font-size:11pt;letter-spacing:0.4px;">RAHASIA — DISTRIBUSI TERBATAS</td>
        </tr>
        <tr>
          <td style="font-weight:700;background:#f8fafc;">Ditujukan Kepada</td>
          <td>${escapeHtml(addressedTo)}</td>
        </tr>
        <tr>
          <td style="font-weight:700;background:#f8fafc;">Nomor Surat Perintah Tugas (SPT)</td>
          <td>${
            item.assignmentNumber
              ? `<strong>${escapeHtml(item.assignmentNumber)}</strong>${item.assignmentDate ? ` (Tanggal ${escapeHtml(formatIndonesianDate(item.assignmentDate))})` : ''}`
              : '-'
          }</td>
        </tr>
        <tr>
          <td style="font-weight:700;background:#f8fafc;">Nomor Berita Acara Klarifikasi (BAK)</td>
          <td><strong>${escapeHtml(bak.bakNumber || '-')}</strong> (Tanggal ${escapeHtml(formatIndonesianDate(bak.bakDate))})</td>
        </tr>
        <tr>
          <td style="font-weight:700;background:#f8fafc;">Kode Berkas &amp; Sumber Kasus</td>
          <td>${escapeHtml(item.caseCode)} — ${escapeHtml(CLARIFICATION_SOURCE_LABELS[item.sourceType])}${item.sourceRefNumber ? ` (Ref: ${escapeHtml(item.sourceRefNumber)})` : ''}</td>
        </tr>
        <tr>
          <td style="font-weight:700;background:#f8fafc;">Pihak Terlapor / Terklarifikasi</td>
          <td><strong>${escapeHtml(item.subjectName)}</strong> (NIP: ${escapeHtml(item.subjectNip || '-')} — ${escapeHtml(item.subjectPosition || '-')}, ${escapeHtml(item.subjectUnitName || '-')})</td>
        </tr>
        <tr>
          <td style="font-weight:700;background:#f8fafc;">Indikasi Nilai Kerugian &amp; Risiko</td>
          <td>Rp ${estimatedLoss.toLocaleString('id-ID')} &nbsp;|&nbsp; Tingkat Risiko: <strong>${escapeHtml(riskLevel.toUpperCase())}</strong></td>
        </tr>
        <tr>
          <td style="font-weight:700;background:#f8fafc;">Status Simpulan Hasil Investigasi</td>
          <td><strong>${escapeHtml(bak.conclusionStatus.toUpperCase())}</strong> (${escapeHtml(bak.subjectSignatureStatus)})</td>
        </tr>
      </tbody>
    </table>

    <div class="chapter-title">BAB I<br/>RINGKASAN EKSEKUTIF</div>
    <p>
      ${
        item.assignmentNumber
          ? `Berdasarkan Surat Perintah Tugas Nomor <strong>${escapeHtml(item.assignmentNumber)}</strong>${
              item.assignmentDate ? ` tanggal ${escapeHtml(formatIndonesianDate(item.assignmentDate))}` : ''
            }, `
          : ''
      }Satuan Pengawasan Intern (SPI) ${escapeHtml(institutionName)} telah melaksanakan pemeriksaan investigatif dan klarifikasi resmi
      terhadap <strong>${escapeHtml(item.subjectName)}</strong> (${escapeHtml(item.subjectPosition || '-')} pada ${escapeHtml(item.subjectUnitName || '-')})
      terkait dugaan <strong>${escapeHtml(suspectedModus)}</strong>. Hasil pemeriksaan dan klarifikasi tersebut telah dituangkan secara sah
      dalam ${isAbsentFinal ? 'Berita Acara Ketidakhadiran Klarifikasi' : 'Berita Acara Klarifikasi (BAK)'} Nomor <strong>${escapeHtml(bak.bakNumber || '-')}</strong>
      tanggal ${escapeHtml(formatIndonesianDate(bak.bakDate))}.
    </p>
    <p>
      Berdasarkan rangkaian pengujian atas ${bak.evidenceItems.length} alat bukti, ${bak.qaItems.length} butir tanya-jawab klarifikasi,
      serta keterangan ${formalWitnessCount} orang saksi, Tim Pemeriksa SPI menyimpulkan bahwa dugaan penyimpangan dinyatakan
      <strong>${escapeHtml(bak.conclusionStatus.toUpperCase())}</strong>${
        estimatedLoss > 0 ? ` dengan indikasi nilai kerugian/penyimpangan sebesar <strong>Rp ${estimatedLoss.toLocaleString('id-ID')}</strong>` : ''
      }. ${formatMultilineHtml(bak.conclusionNarrative || item.allegationSummary)}
    </p>

    <div class="chapter-title">BAB II<br/>PENDAHULUAN</div>
    <div class="sub-heading">2.1 Dasar Hukum dan Dasar Penugasan (SPT)</div>
    <p>Pelaksanaan pemeriksaan investigatif dan klarifikasi ini berpedoman pada peraturan perundang-undangan serta penugasan berikut:</p>
    ${
      item.legalBases.length > 0
        ? `<ol class="legal-list">${item.legalBases.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ol>`
        : '<p>-</p>'
    }

    <div class="sub-heading">2.2 Ruang Lingkup, Pihak Terlapor &amp; Riwayat Pemanggilan (Tahap I–III)</div>
    <p>
      Pemeriksaan difokuskan pada unit kerja <strong>${escapeHtml(item.subjectUnitName || '-')}</strong> dengan Pihak Terlapor
      <strong>${escapeHtml(item.subjectName)}</strong> (NIP. ${escapeHtml(item.subjectNip || '-')}, ${escapeHtml(item.subjectPosition || '-')}).
      Sebagai bentuk pemenuhan asas keadilan dan <em>due process</em>, SPI telah menerbitkan ${item.summons.length} tahap surat pemanggilan sebagai berikut:
    </p>
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:16%;">Tahap</th>
          <th style="width:24%;">Nomor &amp; Tanggal Surat</th>
          <th style="width:20%;">Jadwal Klarifikasi</th>
          <th style="width:18%;">Status Kehadiran</th>
          <th style="width:22%;">Keterangan / Eskalasi</th>
        </tr>
      </thead>
      <tbody>${summonsRowsHtml}</tbody>
    </table>

    <div class="sub-heading">2.3 Susunan Tim Pemeriksa</div>
    <table class="data-table">
      <thead>
        <tr>
          <th style="width:6%;">No</th>
          <th style="width:28%;">Nama Lengkap</th>
          <th style="width:20%;">NIP</th>
          <th style="width:24%;">Jabatan</th>
          <th style="width:22%;">Peran dalam Tim</th>
        </tr>
      </thead>
      <tbody>${teamRowsHtml}</tbody>
    </table>

    <div class="chapter-title">BAB III<br/>URAIAN FAKTA, HASIL KLARIFIKASI, PENGUJIAN BUKTI &amp; KETERANGAN SAKSI</div>
    <div class="sub-heading">3.1 Kronologi dan Uraian Fakta Lapangan</div>
    <p>${formatMultilineHtml(chronologyText)}</p>

    <div class="sub-heading">3.2 Hasil Tanya-Jawab Berita Acara Klarifikasi (BAK)</div>
    ${qaRowsHtml}

    <div class="sub-heading">3.3 Hasil Pengujian &amp; Konfirmasi Alat Bukti</div>
    ${evidenceRowsHtml}

    <div class="sub-heading">3.4 Keterangan Saksi (Syarat Pembuktian Formil Pasal 59 Ayat (2))</div>
    <p>
      ${
        formalWitnessCount >= 2
          ? `Pemenuhan syarat pembuktian formil minimal 2 (dua) orang saksi sesuai Pasal 59 ayat (2) Perdir No. 01 Tahun 2023 dinyatakan <strong>TERPENUHI</strong> (${formalWitnessCount} orang saksi tercatat).`
          : `Jumlah saksi yang telah diambil keterangannya dalam BAK sebanyak ${formalWitnessCount} orang.`
      }
    </p>
    ${witnessRowsHtml}

    <div class="chapter-title">BAB IV<br/>PEMBAHASAN DAN ANALISIS PERATURAN</div>
    <div class="sub-heading">4.1 Analisis Kesesuaian Ketentuan dan Peraturan Kepegawaian</div>
    <p>${formatMultilineHtml(analysisText)}</p>
    <div class="sub-heading">4.2 Status Keabsahan Berita Acara &amp; Implikasi Pembuktian</div>
    <p>
      Status penandatanganan Berita Acara Klarifikasi oleh Pihak Terklarifikasi tercatat sebagai
      <strong>${escapeHtml(bak.subjectSignatureStatus)}</strong>.${
        bak.subjectSignatureStatus === 'Menolak Menandatangani' && bak.subjectRefusalReason
          ? ` Alasan penolakan: "${escapeHtml(bak.subjectRefusalReason)}".`
          : ''
      } Sesuai asas pembuktian pemeriksaan intern dan Pasal 59 ayat (2) Peraturan Direktur Nomor 01 Tahun 2023,
      hasil klarifikasi beserta kumpulan bukti dokumenter dan keterangan saksi sah dijadikan dasar pertimbangan
      keputusan Direksi.
    </p>

    <div class="chapter-title">BAB V<br/>SIMPULAN DAN REKOMENDASI</div>
    <div class="sub-heading">5.1 Simpulan Hasil Investigasi</div>
    <p>
      1. Dugaan permasalahan <strong>"${escapeHtml(item.topicTitle)}"</strong> yang melibatkan Sdr/i.
      <strong>${escapeHtml(item.subjectName)}</strong> dinyatakan <strong>${escapeHtml(bak.conclusionStatus.toUpperCase())}</strong>.<br/>
      2. ${formatMultilineHtml(bak.conclusionNarrative || 'Hasil klarifikasi telah didokumentasikan dalam BAK sebagai bukti pemeriksaan resmi.')}
      ${estimatedLoss > 0 ? `<br/>3. Estimasi nilai indikasi kerugian/penyimpangan keuangan tercatat sebesar <strong>Rp ${estimatedLoss.toLocaleString('id-ID')}</strong>.` : ''}
    </p>

    <div class="sub-heading">5.2 Rekomendasi Tindak Lanjut</div>
    ${recTableHtml}

    <div class="chapter-title">PENUTUP DAN LEMBAR PENGESAHAN</div>
    <p>
      Demikian Laporan Hasil Audit Investigatif (LHAI) berbasis Berita Acara Klarifikasi ini disusun secara objektif,
      independen, dan dapat dipertanggungjawabkan untuk menjadi bahan pertimbangan pengambilan keputusan ${escapeHtml(addressedTo)}.
      Seluruh isi laporan bersifat <strong>RAHASIA</strong> dan hanya diperuntukkan bagi pihak yang berwenang.
    </p>
    <p style="margin-top:8px;">${escapeHtml(city)}, ${escapeHtml(reportDateFormatted)}</p>

    <table class="signature-table">
      <tr>
        <td style="width:50%;">
          <div>Mengetahui / Menyetujui,</div>
          <div style="font-weight:700;">${escapeHtml(headPos)}</div>
          <div class="sig-space">${sigImgHtml}</div>
          <div style="font-weight:700;text-decoration:underline;">${escapeHtml(headName)}</div>
          <div style="font-size:9.5pt;">NIP. ${escapeHtml(headNip)}</div>
        </td>
        <td style="width:50%;">
          <div>Disusun Oleh,</div>
          <div style="font-weight:700;">${escapeHtml(leadExaminer.roleInTeam || 'Ketua Tim Pemeriksa')}</div>
          <div class="sig-space"></div>
          <div style="font-weight:700;text-decoration:underline;">${escapeHtml(leadExaminer.name)}</div>
          <div style="font-size:9.5pt;">NIP. ${escapeHtml(leadExaminer.nip || '-')}</div>
        </td>
      </tr>
    </table>

    <div style="margin-top:16px;page-break-inside:avoid;">
      <div style="font-weight:700;font-size:10.5pt;margin-bottom:4px;">DAFTAR LAMPIRAN:</div>
      <ol class="legal-list" style="font-size:10pt;">
        ${attachmentsList.map((att, idx) => `<li>Lampiran ${idx + 1}: ${escapeHtml(att)}</li>`).join('')}
      </ol>
    </div>

    <div style="margin-top:12px;font-size:10pt;page-break-inside:avoid;">
      <strong>Tembusan:</strong>
      <ol style="margin:4px 0 0 0;padding-left:20px;">
        <li>Dewan Pengawas ${escapeHtml(institutionName)}</li>
        <li>Arsip Satuan Pengawasan Intern (SPI)</li>
      </ol>
    </div>
  </div>
</body>
</html>`;
}

export function printBakInvestigationReportPdf(
  item: ClarificationCase,
  branding: AppBrandingConfig,
  headSignatory?: OfficialSignatory,
  overrides?: BakInvestigationReportOverrides
): void {
  const html = buildBakInvestigationReportHtml(item, branding, headSignatory, overrides);
  printHtmlViaIframe(html);
}

export function exportBakInvestigationReportWord(
  item: ClarificationCase,
  branding: AppBrandingConfig,
  headSignatory?: OfficialSignatory,
  overrides?: BakInvestigationReportOverrides
): void {
  const html = buildBakInvestigationReportHtml(item, branding, headSignatory, overrides);
  const safeName = `${item.linkedInvestigationNumber || item.caseCode}_LHI_${item.subjectName}`
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .slice(0, 80);
  downloadWordDoc(html, `${safeName}.doc`);
}

export function exportClarificationRegisterExcel(items: ClarificationCase[], year: number): void {
  const registerRows = items.map((c, idx) => {
    const latestSummon = c.summons[c.summons.length - 1];
    return {
      No: idx + 1,
      'Kode Kasus': c.caseCode,
      Tahun: c.year,
      'No. Surat Tugas (SPT)': c.assignmentNumber || '-',
      'Tgl. Surat Tugas': c.assignmentDate ? formatIndonesianDate(c.assignmentDate) : '-',
      'Sumber Kasus': CLARIFICATION_SOURCE_LABELS[c.sourceType] || c.sourceType,
      'No. Referensi': c.sourceRefNumber || '-',
      'Nama Karyawan': c.subjectName,
      NIP: c.subjectNip || '-',
      Jabatan: c.subjectPosition || '-',
      'Unit Kerja': c.subjectUnitName || '-',
      'Pokok Permasalahan': c.topicTitle,
      'Jumlah Panggilan': c.summons.length,
      'No. Surat Panggilan Terakhir': latestSummon?.letterNumber || '-',
      'Jadwal Panggilan Terakhir': latestSummon
        ? `${formatIndonesianDate(latestSummon.scheduledDate)} (${latestSummon.scheduledTime})`
        : '-',
      'Kehadiran Terakhir': latestSummon?.attendanceStatus || '-',
      'Nomor BAK': c.bak.bakNumber || '-',
      'Tanggal BAK': c.bak.bakDate ? formatIndonesianDate(c.bak.bakDate) : '-',
      'Jumlah Pertanyaan': c.bak.qaItems.length,
      'Jumlah Bukti': c.bak.evidenceItems.length,
      'Jumlah Saksi': c.bak.witnesses.length,
      'Simpulan BAK': c.bak.conclusionStatus || '-',
      'Status TTD Terklarifikasi': c.bak.subjectSignatureStatus || '-',
      'No. Laporan Investigasi (LHI)': c.linkedInvestigationNumber || '-',
      'Status LHI': c.linkedInvestigationStatus || '-',
      'Status Berkas': CLARIFICATION_STATUS_META[c.status]?.label || c.status,
    };
  });

  const summonHistoryRows: Array<Record<string, string | number>> = [];
  items.forEach((c) => {
    c.summons.forEach((s) => {
      summonHistoryRows.push({
        'Kode Kasus': c.caseCode,
        'No. Surat Tugas (SPT)': c.assignmentNumber || '-',
        'Nama Karyawan': c.subjectName,
        'Unit Kerja': c.subjectUnitName || '-',
        'Tahap Panggilan': s.stage === 3 ? 'Panggilan III (Terakhir)' : `Panggilan ${s.stage}`,
        'Nomor Surat': s.letterNumber || '-',
        'Tanggal Surat': formatIndonesianDate(s.letterDate),
        'Tanggal Jadwal': formatIndonesianDate(s.scheduledDate),
        Jam: s.scheduledTime || '-',
        Lokasi: s.location || '-',
        'Metode Penyampaian': s.deliveryMethod,
        'Tanggal Diterima': s.deliveredDate ? formatIndonesianDate(s.deliveredDate) : '-',
        'Diterima Oleh': s.receivedBy || '-',
        'Status Kehadiran': s.attendanceStatus,
        'Alasan Eskalasi': s.escalationReason || '-',
        Catatan: s.attendanceNote || '-',
      });
    });
  });

  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.json_to_sheet(
    registerRows.length > 0 ? registerRows : [{ Informasi: 'Belum ada data pemanggilan klarifikasi.' }]
  );
  const ws2 = XLSX.utils.json_to_sheet(
    summonHistoryRows.length > 0 ? summonHistoryRows : [{ Informasi: 'Belum ada riwayat surat pemanggilan.' }]
  );
  XLSX.utils.book_append_sheet(wb, ws1, 'Register Klarifikasi & BAK');
  XLSX.utils.book_append_sheet(wb, ws2, 'Riwayat Pemanggilan I-III');
  XLSX.writeFile(wb, `Register_Pemanggilan_BAK_Klarifikasi_${year}.xlsx`);
}
