import type { AppBrandingConfig } from '../context/AppBrandingContext';
import {
  escapeHtml,
  formatIndonesianDate,
  formatIndonesianDayName,
} from './clarificationExport';
import type {
  IntegrityConfidentialityDeclaration,
  LetterKopOptions,
  WitnessRequestLetter,
} from '../types/witnessIntegrity';

function formatMultiline(raw?: string | null): string {
  const txt = (raw || '').trim();
  if (!txt) return '-';
  return escapeHtml(txt).replace(/\r?\n/g, '<br/>');
}

function buildKopHeaderHtml(
  branding: AppBrandingConfig,
  kopOptions: LetterKopOptions,
  subtitle = 'SATUAN PENGAWASAN INTERN (SPI)'
): string {
  if (kopOptions.mode === 'none') {
    return '';
  }

  if (kopOptions.mode === 'manual') {
    const cm = Math.max(0.5, Math.min(8, Number(kopOptions.manualTopSpaceCm) || 3.5));
    return `<div style="height:${cm}cm;width:100%;"></div>`;
  }

  const institutionName = (
    branding.institutionName || 'PERUMDA AIR MINUM TIRTA SAIYO KABUPATEN PASAMAN'
  ).toUpperCase();
  const address =
    branding.address ||
    'Jalan Pemandian Puti Sangka Bulan No. 12, Lubuk Sikaping, Kabupaten Pasaman';
  const contactParts: string[] = [];
  if (branding.phone) contactParts.push(`Telp. ${branding.phone}`);
  if (branding.email) contactParts.push(`Email: ${branding.email}`);
  if (branding.website) contactParts.push(`Website: ${branding.website}`);
  const contactLine = contactParts.join('  |  ');

  const logoCell =
    branding.logoType === 'image' && branding.logoUrl
      ? `<td style="width:74px;vertical-align:middle;text-align:center;padding-right:10px;border:none;">
          <img src="${escapeHtml(branding.logoUrl)}" alt="Logo" style="width:64px;height:64px;object-fit:contain;" />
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
            <div style="font-size:11pt;font-weight:700;letter-spacing:0.4px;margin-top:2px;color:#0f172a;">
              ${escapeHtml(subtitle)}
            </div>
            <div style="font-size:9pt;color:#334155;margin-top:3px;line-height:1.35;">
              ${escapeHtml(address)}
              ${contactLine ? `<br/>${escapeHtml(contactLine)}` : ''}
            </div>
          </td>
          ${logoCell ? '<td style="width:74px;border:none;"></td>' : ''}
        </tr>
      </table>
    </div>
    <div style="border-bottom:1px solid #0f172a;margin-bottom:14px;"></div>
  `;
}

function wrapPrintableDocument(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="id" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 1.8cm 2cm 1.8cm 2.2cm;
    }
    * {
      box-sizing: border-box;
    }
    body {
      margin: 0;
      padding: 0;
      font-family: 'Times New Roman', Times, serif;
      font-size: 11pt;
      line-height: 1.48;
      color: #0f172a;
      background: #ffffff;
    }
    p {
      margin: 0 0 8px 0;
      text-align: justify;
    }
    table {
      border-collapse: collapse;
    }
    .doc-page {
      width: 100%;
      max-width: 21cm;
      margin: 0 auto;
    }
    .official-table {
      width: 100%;
      border-collapse: collapse;
      margin: 10px 0 12px 0;
      font-size: 10pt;
    }
    .official-table th,
    .official-table td {
      border: 1px solid #1e293b;
      padding: 5px 7px;
      vertical-align: top;
    }
    .official-table th {
      background-color: #f1f5f9;
      font-weight: 700;
      text-align: center;
    }
    .no-break {
      page-break-inside: avoid;
      break-inside: avoid;
    }
    ol.legal-list {
      margin: 4px 0 10px 0;
      padding-left: 22px;
    }
    ol.legal-list li {
      margin-bottom: 4px;
      text-align: justify;
    }
  </style>
</head>
<body>
  <div class="doc-page">
    ${bodyHtml}
  </div>
</body>
</html>`;
}

function triggerHiddenIframePrint(fullHtml: string): void {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(fullHtml);
  doc.close();

  const runPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 1500);
    }
  };

  window.setTimeout(runPrint, 350);
}

function triggerWordDownload(fullHtml: string, filename: string): void {
  const blob = new Blob(['\ufeff', fullHtml], {
    type: 'application/msword;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.doc') ? filename : `${filename}.doc`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function sanitizeFileSlug(text: string): string {
  return (text || 'dokumen')
    .replace(/[^a-zA-Z0-9-_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

// =========================================================================
// 1. SURAT PERMINTAAN SAKSI KEPADA DIREKTUR
// =========================================================================

export function buildWitnessRequestInnerHtml(
  letter: WitnessRequestLetter,
  branding: AppBrandingConfig,
  kopOptions: LetterKopOptions
): string {
  const kopHtml = buildKopHeaderHtml(branding, kopOptions, 'SATUAN PENGAWASAN INTERN (SPI)');
  const formattedLetterDate = formatIndonesianDate(letter.letterDate);
  const scheduleDay = formatIndonesianDayName(letter.scheduleDate);
  const scheduleDateFormatted = formatIndonesianDate(letter.scheduleDate);

  const basisItems = (letter.legalBasis || []).filter((item) => item.trim().length > 0);
  const basisHtml =
    basisItems.length > 0
      ? `
        <div style="margin:8px 0 10px 0;">
          <div style="font-weight:700;margin-bottom:4px;">Dasar Pelaksanaan:</div>
          <ol class="legal-list">
            ${basisItems.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
          </ol>
        </div>
      `
      : '';

  const witnessRowsHtml =
    letter.witnesses && letter.witnesses.length > 0
      ? letter.witnesses
          .map(
            (w, idx) => `
          <tr>
            <td style="text-align:center;width:34px;">${idx + 1}</td>
            <td>
              <div style="font-weight:700;">${escapeHtml(w.name || '-')}</div>
              ${w.nip ? `<div style="font-size:9.5pt;color:#334155;">NIP: ${escapeHtml(w.nip)}</div>` : ''}
            </td>
            <td>
              <div>${escapeHtml(w.position || '-')}</div>
              ${w.unitName ? `<div style="font-size:9.5pt;color:#334155;">${escapeHtml(w.unitName)}</div>` : ''}
            </td>
            <td style="text-align:center;">${escapeHtml(w.witnessRole || 'Saksi Fakta')}</td>
            <td style="text-align:justify;">${formatMultiline(w.testimonyFocus)}</td>
          </tr>
        `
          )
          .join('')
      : `
        <tr>
          <td colspan="5" style="text-align:center;color:#64748b;font-style:italic;">
            Belum ada daftar saksi yang dicantumkan.
          </td>
        </tr>
      `;

  const copiesList = (letter.copiesTo || []).filter((c) => c.trim().length > 0);
  const copiesHtml =
    copiesList.length > 0
      ? `
        <div class="no-break" style="margin-top:16px;font-size:10pt;">
          <div style="font-weight:700;text-decoration:underline;margin-bottom:4px;">Tembusan disampaikan kepada Yth.:</div>
          <ol style="margin:0;padding-left:20px;">
            ${copiesList.map((c) => `<li style="margin-bottom:2px;">${escapeHtml(c)}</li>`).join('')}
          </ol>
        </div>
      `
      : '';

  const dispositionBoxHtml = letter.includeDirectorDispositionBox
    ? `
      <div class="no-break" style="margin-top:18px;border:1.5px solid #1e293b;padding:10px 12px;font-size:10pt;">
        <div style="font-weight:700;text-align:center;text-transform:uppercase;letter-spacing:0.4px;border-bottom:1px solid #1e293b;padding-bottom:5px;margin-bottom:8px;">
          LEMBAR DISPOSISI / PERSETUJUAN DIREKTUR
        </div>
        <table style="width:100%;border:none;">
          <tr>
            <td style="width:60%;vertical-align:top;border:none;padding-right:10px;">
              <div style="margin-bottom:6px;">
                <span style="display:inline-block;width:12px;height:12px;border:1px solid #0f172a;margin-right:6px;vertical-align:middle;"></span>
                Disetujui untuk dihadirkan sesuai jadwal
              </div>
              <div style="margin-bottom:6px;">
                <span style="display:inline-block;width:12px;height:12px;border:1px solid #0f172a;margin-right:6px;vertical-align:middle;"></span>
                Disetujui dengan penyesuaian jadwal / saksi pengganti
              </div>
              <div style="margin-top:8px;font-weight:700;">Catatan Disposisi Direktur:</div>
              <div style="min-height:38px;border-bottom:1px dotted #475569;margin-top:4px;padding-bottom:4px;">
                ${letter.directorDispositionNote ? formatMultiline(letter.directorDispositionNote) : '&nbsp;'}
              </div>
            </td>
            <td style="width:40%;vertical-align:top;text-align:center;border-left:1px solid #cbd5e1;padding-left:10px;">
              <div>Tanggal: ${letter.directorApprovedDate ? escapeHtml(formatIndonesianDate(letter.directorApprovedDate)) : '.......................... 20....'}</div>
              <div style="font-weight:700;margin-top:4px;">${escapeHtml(letter.recipientTitle || 'Direktur')}</div>
              <div style="height:56px;"></div>
              <div style="font-weight:700;text-decoration:underline;">
                ${escapeHtml(letter.recipientName || '........................................')}
              </div>
            </td>
          </tr>
        </table>
      </div>
    `
    : '';

  return `
    ${kopHtml}

    <table style="width:100%;border:none;margin-bottom:12px;">
      <tr>
        <td style="width:60%;vertical-align:top;border:none;">
          <table style="width:100%;border:none;font-size:11pt;">
            <tr>
              <td style="width:76px;border:none;padding:1px 0;">Nomor</td>
              <td style="width:12px;border:none;padding:1px 0;">:</td>
              <td style="border:none;padding:1px 0;font-weight:700;">${escapeHtml(letter.letterNumber || '-')}</td>
            </tr>
            <tr>
              <td style="border:none;padding:1px 0;">Sifat</td>
              <td style="border:none;padding:1px 0;">:</td>
              <td style="border:none;padding:1px 0;"><strong>${escapeHtml(letter.classification || 'Penting / Rahasia')}</strong></td>
            </tr>
            <tr>
              <td style="border:none;padding:1px 0;">Lampiran</td>
              <td style="border:none;padding:1px 0;">:</td>
              <td style="border:none;padding:1px 0;">${escapeHtml(letter.attachmentText || '-')}</td>
            </tr>
            <tr>
              <td style="border:none;padding:1px 0;vertical-align:top;">Hal</td>
              <td style="border:none;padding:1px 0;vertical-align:top;">:</td>
              <td style="border:none;padding:1px 0;font-weight:700;">${escapeHtml(letter.subject || 'Permohonan Penunjukan dan Menghadirkan Saksi Pemeriksaan')}</td>
            </tr>
          </table>
        </td>
        <td style="width:40%;vertical-align:top;text-align:right;border:none;font-size:11pt;">
          ${escapeHtml(letter.location || 'Lubuk Sikaping')}, ${escapeHtml(formattedLetterDate)}
        </td>
      </tr>
    </table>

    <div style="margin:10px 0 14px 0;">
      <div>Kepada Yth.</div>
      <div style="font-weight:700;">${escapeHtml(letter.recipientTitle || 'Direktur Perumda Air Minum Tirta Saiyo')}</div>
      ${letter.recipientName ? `<div>u.p. ${escapeHtml(letter.recipientName)}</div>` : ''}
      <div>di &ndash;</div>
      <div style="padding-left:24px;font-weight:700;">${escapeHtml(letter.recipientPlace || 'Tempat')}</div>
    </div>

    <p>Dengan hormat,</p>

    <p style="text-indent:28px;">
      ${formatMultiline(letter.backgroundNarrative)}
    </p>

    ${basisHtml}

    <p style="text-indent:28px;">
      Sehubungan dengan pelaksanaan pemeriksaan / klarifikasi mengenai <strong>${escapeHtml(letter.examinationTopic || '-')}</strong>${
        letter.linkedAssignmentNumber
          ? ` sesuai Surat Perintah Tugas Nomor <strong>${escapeHtml(letter.linkedAssignmentNumber)}</strong>`
          : ''
      }, dengan ini kami mohon kiranya Bapak/Ibu Direktur berkenan memberikan izin dan menugaskan pegawai berikut untuk hadir memberikan keterangan sebagai <strong>Saksi</strong> di hadapan Tim Pemeriksa Satuan Pengawasan Intern (SPI):
    </p>

    <table class="official-table">
      <thead>
        <tr>
          <th style="width:34px;">No.</th>
          <th style="width:24%;">Nama / NIP</th>
          <th style="width:22%;">Jabatan / Unit Kerja</th>
          <th style="width:18%;">Peran Saksi</th>
          <th>Materi / Fokus Keterangan</th>
        </tr>
      </thead>
      <tbody>
        ${witnessRowsHtml}
      </tbody>
    </table>

    <div class="no-break" style="margin:10px 0 12px 0;">
      <p style="margin-bottom:4px;">Adapun pelaksanaan permintaan keterangan saksi tersebut direncanakan pada:</p>
      <table style="width:100%;border:none;margin-left:18px;font-size:11pt;">
        <tr>
          <td style="width:140px;border:none;padding:2px 0;">Hari / Tanggal</td>
          <td style="width:14px;border:none;padding:2px 0;">:</td>
          <td style="border:none;padding:2px 0;font-weight:700;">${escapeHtml(scheduleDay)}, ${escapeHtml(scheduleDateFormatted)}</td>
        </tr>
        <tr>
          <td style="border:none;padding:2px 0;">Waktu</td>
          <td style="border:none;padding:2px 0;">:</td>
          <td style="border:none;padding:2px 0;">${escapeHtml(letter.scheduleTime || '09.00 WIB s.d. Selesai')}</td>
        </tr>
        <tr>
          <td style="border:none;padding:2px 0;">Tempat</td>
          <td style="border:none;padding:2px 0;">:</td>
          <td style="border:none;padding:2px 0;">${escapeHtml(letter.schedulePlace || 'Ruang Rapat Satuan Pengawasan Intern (SPI)')}</td>
        </tr>
        ${
          letter.requiredDocuments?.trim()
            ? `
            <tr>
              <td style="border:none;padding:2px 0;vertical-align:top;">Dokumen Dibawa</td>
              <td style="border:none;padding:2px 0;vertical-align:top;">:</td>
              <td style="border:none;padding:2px 0;">${formatMultiline(letter.requiredDocuments)}</td>
            </tr>
          `
            : ''
        }
      </table>
    </div>

    <p style="text-indent:28px;">
      ${formatMultiline(
        letter.closingNarrative ||
          'Sebagai bentuk penerapan prinsip independensi dan tata kelola pemeriksaan yang baik, setiap saksi yang hadir akan diminta menandatangani Surat Pernyataan Tidak Ada Benturan Kepentingan serta Menjaga Kerahasiaan Pemeriksaan. Demikian permohonan ini kami sampaikan, atas perhatian dan perkenan Bapak/Ibu Direktur kami ucapkan terima kasih.'
      )}
    </p>

    <table class="no-break" style="width:100%;border:none;margin-top:20px;">
      <tr>
        <td style="width:52%;border:none;"></td>
        <td style="width:48%;border:none;text-align:center;vertical-align:top;">
          <div>${escapeHtml(letter.location || 'Lubuk Sikaping')}, ${escapeHtml(formattedLetterDate)}</div>
          <div style="font-weight:700;margin-top:2px;">${escapeHtml(letter.signatoryPosition || 'Kepala Satuan Pengawasan Intern')}</div>
          <div style="height:68px;"></div>
          <div style="font-weight:700;text-decoration:underline;">${escapeHtml(letter.signatoryName || '........................................')}</div>
          ${letter.signatoryNip ? `<div style="font-size:10pt;">NIP. ${escapeHtml(letter.signatoryNip)}</div>` : ''}
        </td>
      </tr>
    </table>

    ${dispositionBoxHtml}
    ${copiesHtml}
  `;
}

export function buildWitnessRequestLetterHtml(
  letter: WitnessRequestLetter,
  branding: AppBrandingConfig,
  kopOptions: LetterKopOptions
): string {
  const inner = buildWitnessRequestInnerHtml(letter, branding, kopOptions);
  return wrapPrintableDocument(
    `Surat Permintaan Saksi - ${letter.letterNumber || letter.id}`,
    inner
  );
}

export function printWitnessRequestLetterPdf(
  letter: WitnessRequestLetter,
  branding: AppBrandingConfig,
  kopOptions: LetterKopOptions
): void {
  const html = buildWitnessRequestLetterHtml(letter, branding, kopOptions);
  triggerHiddenIframePrint(html);
}

export function exportWitnessRequestLetterWord(
  letter: WitnessRequestLetter,
  branding: AppBrandingConfig,
  kopOptions: LetterKopOptions
): void {
  const html = buildWitnessRequestLetterHtml(letter, branding, kopOptions);
  const slug = sanitizeFileSlug(letter.letterNumber || letter.subject || 'surat_permintaan_saksi');
  triggerWordDownload(html, `Surat_Permintaan_Saksi_${slug}.doc`);
}

// =========================================================================
// 2. SURAT PERNYATAAN TIDAK ADA BENTURAN KEPENTINGAN & KERAHASIAAN PEMERIKSAAN
// =========================================================================

export function buildIntegrityDeclarationInnerHtml(
  decl: IntegrityConfidentialityDeclaration,
  branding: AppBrandingConfig,
  kopOptions: LetterKopOptions
): string {
  const kopHtml = buildKopHeaderHtml(branding, kopOptions, 'SATUAN PENGAWASAN INTERN (SPI)');
  const formattedDate = formatIndonesianDate(decl.declarationDate);
  const institutionName =
    branding.institutionName || 'Perumda Air Minum Tirta Saiyo Kabupaten Pasaman';

  const conflictItems = (decl.conflictStatements || []).filter((s) => s.trim().length > 0);
  const confidentialityItems = (decl.confidentialityStatements || []).filter(
    (s) => s.trim().length > 0
  );

  const stampBoxHtml = decl.showStampDutyBox
    ? `<div style="display:inline-block;border:1px dashed #475569;padding:6px 12px;margin:10px auto 10px auto;font-size:8.5pt;color:#475569;line-height:1.25;">
        Materai<br/><strong>Rp 10.000</strong>
      </div>`
    : `<div style="height:66px;"></div>`;

  const signatureBlockHtml = decl.showSupervisorWitness
    ? `
      <table class="no-break" style="width:100%;border:none;margin-top:22px;">
        <tr>
          <td style="width:50%;border:none;text-align:center;vertical-align:top;padding-right:10px;">
            <div>Mengetahui,</div>
            <div style="font-weight:700;margin-top:2px;">${escapeHtml(decl.supervisorPosition || 'Kepala Satuan Pengawasan Intern')}</div>
            <div style="height:68px;"></div>
            <div style="font-weight:700;text-decoration:underline;">${escapeHtml(decl.supervisorName || '........................................')}</div>
            ${decl.supervisorNip ? `<div style="font-size:10pt;">NIP. ${escapeHtml(decl.supervisorNip)}</div>` : ''}
          </td>
          <td style="width:50%;border:none;text-align:center;vertical-align:top;padding-left:10px;">
            <div>${escapeHtml(decl.location || 'Lubuk Sikaping')}, ${escapeHtml(formattedDate)}</div>
            <div style="font-weight:700;margin-top:2px;">Yang Membuat Pernyataan,</div>
            <div style="min-height:68px;display:flex;align-items:center;justify-content:center;">
              ${stampBoxHtml}
            </div>
            <div style="font-weight:700;text-decoration:underline;">${escapeHtml(decl.declarantName || '........................................')}</div>
            ${decl.declarantNip ? `<div style="font-size:10pt;">NIP. ${escapeHtml(decl.declarantNip)}</div>` : ''}
          </td>
        </tr>
      </table>
    `
    : `
      <table class="no-break" style="width:100%;border:none;margin-top:22px;">
        <tr>
          <td style="width:50%;border:none;"></td>
          <td style="width:50%;border:none;text-align:center;vertical-align:top;">
            <div>${escapeHtml(decl.location || 'Lubuk Sikaping')}, ${escapeHtml(formattedDate)}</div>
            <div style="font-weight:700;margin-top:2px;">Yang Membuat Pernyataan,</div>
            <div style="min-height:68px;display:flex;align-items:center;justify-content:center;">
              ${stampBoxHtml}
            </div>
            <div style="font-weight:700;text-decoration:underline;">${escapeHtml(decl.declarantName || '........................................')}</div>
            ${decl.declarantNip ? `<div style="font-size:10pt;">NIP. ${escapeHtml(decl.declarantNip)}</div>` : ''}
          </td>
        </tr>
      </table>
    `;

  return `
    ${kopHtml}

    <div style="text-align:center;margin-bottom:14px;">
      <div style="font-size:12.5pt;font-weight:700;text-transform:uppercase;text-decoration:underline;letter-spacing:0.4px;line-height:1.35;">
        SURAT PERNYATAAN<br/>
        TIDAK ADA BENTURAN KEPENTINGAN DAN MENJAGA KERAHASIAAN PEMERIKSAAN
      </div>
      ${
        decl.documentNumber?.trim()
          ? `<div style="font-size:10.5pt;margin-top:4px;">Nomor: ${escapeHtml(decl.documentNumber)}</div>`
          : ''
      }
    </div>

    <p>Saya yang bertanda tangan di bawah ini:</p>

    <table style="width:100%;border:none;margin:6px 0 12px 18px;font-size:11pt;">
      <tr>
        <td style="width:165px;border:none;padding:2px 0;">Nama Lengkap</td>
        <td style="width:14px;border:none;padding:2px 0;">:</td>
        <td style="border:none;padding:2px 0;font-weight:700;">${escapeHtml(decl.declarantName || '-')}</td>
      </tr>
      <tr>
        <td style="border:none;padding:2px 0;">NIP / Nomor Pegawai</td>
        <td style="border:none;padding:2px 0;">:</td>
        <td style="border:none;padding:2px 0;">${escapeHtml(decl.declarantNip || '-')}</td>
      </tr>
      <tr>
        <td style="border:none;padding:2px 0;">Jabatan</td>
        <td style="border:none;padding:2px 0;">:</td>
        <td style="border:none;padding:2px 0;">${escapeHtml(decl.declarantPosition || '-')}</td>
      </tr>
      <tr>
        <td style="border:none;padding:2px 0;">Unit Kerja / Bagian</td>
        <td style="border:none;padding:2px 0;">:</td>
        <td style="border:none;padding:2px 0;">${escapeHtml(decl.declarantUnit || '-')}</td>
      </tr>
      <tr>
        <td style="border:none;padding:2px 0;">Kategori / Peran</td>
        <td style="border:none;padding:2px 0;">:</td>
        <td style="border:none;padding:2px 0;"><strong>${escapeHtml(decl.roleInExamination || decl.declarationScope)}</strong> (${escapeHtml(decl.declarationScope)})</td>
      </tr>
    </table>

    <p>
      Sehubungan dengan penugasan / pelaksanaan pemeriksaan internal pada <strong>${escapeHtml(institutionName)}</strong> mengenai <strong>${escapeHtml(decl.examinationTitle || '-')}</strong>${
        decl.examinationUnitName ? ` pada <strong>${escapeHtml(decl.examinationUnitName)}</strong>` : ''
      }${
        decl.linkedAssignmentNumber
          ? ` berdasarkan Surat Perintah Tugas Nomor <strong>${escapeHtml(decl.linkedAssignmentNumber)}</strong>${
              decl.linkedAssignmentDate
                ? ` tanggal ${escapeHtml(formatIndonesianDate(decl.linkedAssignmentDate))}`
                : ''
            }`
          : ''
      }, dengan ini saya menyatakan dengan sesungguhnya bahwa:
    </p>

    <div style="margin:10px 0 8px 0;">
      <div style="font-weight:700;margin-bottom:4px;">A. PERNYATAAN BEBAS BENTURAN KEPENTINGAN (INDEPENDENSI &amp; OBJEKTIVITAS)</div>
      <ol class="legal-list">
        ${conflictItems.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
      </ol>
    </div>

    <div style="margin:10px 0 10px 0;">
      <div style="font-weight:700;margin-bottom:4px;">B. PERNYATAAN MENJAGA KERAHASIAAN PEMERIKSAAN (NON-DISCLOSURE)</div>
      <ol class="legal-list">
        ${confidentialityItems.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
      </ol>
    </div>

    <p style="text-indent:28px;margin-top:10px;">
      ${formatMultiline(decl.closingStatement)}
    </p>

    ${signatureBlockHtml}
  `;
}

export function buildIntegrityDeclarationHtml(
  decl: IntegrityConfidentialityDeclaration,
  branding: AppBrandingConfig,
  kopOptions: LetterKopOptions
): string {
  const inner = buildIntegrityDeclarationInnerHtml(decl, branding, kopOptions);
  return wrapPrintableDocument(
    `Surat Pernyataan Benturan Kepentingan & Kerahasiaan - ${decl.declarantName || decl.id}`,
    inner
  );
}

export function printIntegrityDeclarationPdf(
  decl: IntegrityConfidentialityDeclaration,
  branding: AppBrandingConfig,
  kopOptions: LetterKopOptions
): void {
  const html = buildIntegrityDeclarationHtml(decl, branding, kopOptions);
  triggerHiddenIframePrint(html);
}

export function exportIntegrityDeclarationWord(
  decl: IntegrityConfidentialityDeclaration,
  branding: AppBrandingConfig,
  kopOptions: LetterKopOptions
): void {
  const html = buildIntegrityDeclarationHtml(decl, branding, kopOptions);
  const slug = sanitizeFileSlug(
    `${decl.declarantName || 'pernyataan'}_${decl.documentNumber || decl.declarationDate}`
  );
  triggerWordDownload(html, `Surat_Pernyataan_Benturan_Kerahasiaan_${slug}.doc`);
}
