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

function buildNumberedListTableHtml(
  items: string[],
  fontSize = '11pt',
  indentLeftPx = 0
): string {
  const clean = (items || []).map((s) => s.trim()).filter(Boolean);
  if (clean.length === 0) return '';

  const rows = clean
    .map(
      (item, idx) => `
      <tr>
        <td style="width:24px;vertical-align:top;padding:2px 4px 4px 0;border:none;text-align:left;font-size:${fontSize};line-height:1.5;color:#0f172a;">
          ${idx + 1}.
        </td>
        <td style="vertical-align:top;padding:2px 0 4px 0;border:none;text-align:justify;font-size:${fontSize};line-height:1.5;color:#0f172a;word-wrap:break-word;overflow-wrap:break-word;">
          ${formatMultiline(item)}
        </td>
      </tr>
    `
    )
    .join('');

  return `
    <div style="padding-left:${indentLeftPx}px;margin:4px 0 10px 0;">
      <table cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;border:none;table-layout:fixed;">
        <tbody>
          ${rows}
        </tbody>
      </table>
    </div>
  `;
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

  const hasLogo = branding.logoType === 'image' && Boolean(branding.logoUrl);
  const logoCell = hasLogo
    ? `<td style="width:76px;vertical-align:middle;text-align:center;padding:0 10px 0 0;border:none;">
        <img src="${escapeHtml(branding.logoUrl || '')}" alt="Logo" style="width:64px;height:64px;object-fit:contain;display:block;margin:0 auto;" />
      </td>`
    : '';

  return `
    <div style="border-bottom:3px solid #0f172a;padding-bottom:8px;margin-bottom:2px;">
      <table cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;border:none;">
        <tbody>
          <tr>
            ${logoCell}
            <td style="vertical-align:middle;text-align:center;border:none;padding:0;">
              <div style="font-size:13pt;font-weight:700;letter-spacing:0.3px;line-height:1.25;color:#0f172a;">
                ${escapeHtml(institutionName)}
              </div>
              <div style="font-size:11pt;font-weight:700;letter-spacing:0.4px;margin-top:2px;line-height:1.25;color:#0f172a;">
                ${escapeHtml(subtitle)}
              </div>
              <div style="font-size:9pt;color:#334155;margin-top:3px;line-height:1.35;">
                ${escapeHtml(address)}
                ${contactLine ? `<br/>${escapeHtml(contactLine)}` : ''}
              </div>
            </td>
            ${hasLogo ? '<td style="width:76px;border:none;padding:0;"></td>' : ''}
          </tr>
        </tbody>
      </table>
    </div>
    <div style="border-bottom:1px solid #0f172a;margin-bottom:16px;"></div>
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
      line-height: 1.5;
      color: #0f172a;
      background: #ffffff;
    }
    p {
      margin: 0 0 10px 0;
      text-align: justify;
      line-height: 1.5;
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
      table-layout: fixed;
      margin: 10px 0 14px 0;
      font-size: 9.8pt;
      line-height: 1.4;
    }
    .official-table th,
    .official-table td {
      border: 1px solid #0f172a;
      padding: 6px 7px;
      vertical-align: top;
      word-wrap: break-word;
      overflow-wrap: break-word;
    }
    .official-table th {
      background-color: #e2e8f0;
      font-weight: 700;
      text-align: center;
      vertical-align: middle;
    }
    .no-break {
      page-break-inside: avoid;
      break-inside: avoid;
    }
    @media print {
      body {
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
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
          <div style="font-weight:700;margin-bottom:4px;text-align:left;font-size:11pt;color:#0f172a;">
            Dasar Pelaksanaan:
          </div>
          ${buildNumberedListTableHtml(basisItems, '11pt', 6)}
        </div>
      `
      : '';

  const cellBase =
    'border:1px solid #0f172a;padding:6px 7px;vertical-align:top;font-size:9.8pt;line-height:1.4;color:#0f172a;word-wrap:break-word;overflow-wrap:break-word;';
  const thBase =
    'border:1px solid #0f172a;background-color:#e2e8f0;padding:7px 6px;font-weight:700;text-align:center;vertical-align:middle;font-size:9.8pt;line-height:1.35;color:#0f172a;';

  const witnessRowsHtml =
    letter.witnesses && letter.witnesses.length > 0
      ? letter.witnesses
          .map((w, idx) => {
            const rowBg = idx % 2 === 1 ? 'background-color:#f8fafc;' : 'background-color:#ffffff;';
            const jabatanUnit = [w.position?.trim(), w.unitName?.trim()]
              .filter(Boolean)
              .map((line, i) =>
                i === 0
                  ? `<div style="font-weight:600;color:#0f172a;">${escapeHtml(line)}</div>`
                  : `<div style="font-size:9pt;color:#334155;margin-top:2px;">${escapeHtml(line)}</div>`
              )
              .join('');

            return `
              <tr style="${rowBg}">
                <td style="${cellBase}text-align:center;">${idx + 1}</td>
                <td style="${cellBase}text-align:left;font-weight:700;">
                  ${escapeHtml(w.name || '-')}
                </td>
                <td style="${cellBase}text-align:center;">
                  ${escapeHtml(w.nip?.trim() || '-')}
                </td>
                <td style="${cellBase}text-align:left;">
                  ${jabatanUnit || '-'}
                </td>
                <td style="${cellBase}text-align:center;">
                  ${escapeHtml(w.witnessRole || 'Saksi Fakta')}
                </td>
                <td style="${cellBase}text-align:justify;">
                  ${formatMultiline(w.testimonyFocus)}
                </td>
              </tr>
            `;
          })
          .join('')
      : `
        <tr>
          <td colspan="6" style="${cellBase}text-align:center;color:#64748b;font-style:italic;padding:10px;">
            Belum ada daftar saksi yang dicantumkan.
          </td>
        </tr>
      `;

  const copiesList = (letter.copiesTo || []).filter((c) => c.trim().length > 0);
  const copiesHtml =
    copiesList.length > 0
      ? `
        <div class="no-break" style="margin-top:16px;font-size:10pt;color:#0f172a;">
          <div style="font-weight:700;text-decoration:underline;margin-bottom:4px;text-align:left;">
            Tembusan disampaikan kepada Yth.:
          </div>
          ${buildNumberedListTableHtml(copiesList, '10pt', 4)}
        </div>
      `
      : '';

  const dispositionBoxHtml = letter.includeDirectorDispositionBox
    ? `
      <div class="no-break" style="margin-top:18px;border:1.5px solid #0f172a;padding:10px 12px;font-size:10pt;line-height:1.45;color:#0f172a;">
        <div style="font-weight:700;text-align:center;text-transform:uppercase;letter-spacing:0.4px;border-bottom:1px solid #0f172a;padding-bottom:6px;margin-bottom:10px;">
          LEMBAR DISPOSISI / PERSETUJUAN DIREKTUR
        </div>
        <table cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;border:none;table-layout:fixed;">
          <tbody>
            <tr>
              <td style="width:58%;vertical-align:top;border:none;padding:0 12px 0 0;text-align:left;">
                <table cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;border:none;margin-bottom:8px;">
                  <tbody>
                    <tr>
                      <td style="width:20px;vertical-align:top;border:none;padding:0 0 4px 0;font-size:11pt;">&#9744;</td>
                      <td style="vertical-align:top;border:none;padding:0 0 4px 0;text-align:justify;">
                        Disetujui untuk dihadirkan sesuai jadwal
                      </td>
                    </tr>
                    <tr>
                      <td style="width:20px;vertical-align:top;border:none;padding:0;font-size:11pt;">&#9744;</td>
                      <td style="vertical-align:top;border:none;padding:0;text-align:justify;">
                        Disetujui dengan penyesuaian jadwal / saksi pengganti
                      </td>
                    </tr>
                  </tbody>
                </table>
                <div style="margin-top:6px;font-weight:700;">Catatan Disposisi Direktur:</div>
                <div style="min-height:42px;border-bottom:1px dotted #475569;margin-top:4px;padding-bottom:4px;text-align:justify;">
                  ${letter.directorDispositionNote ? formatMultiline(letter.directorDispositionNote) : '&nbsp;'}
                </div>
              </td>
              <td style="width:42%;vertical-align:top;text-align:center;border:none;border-left:1px solid #94a3b8;padding:0 0 0 12px;">
                <div>
                  Tanggal: ${
                    letter.directorApprovedDate
                      ? escapeHtml(formatIndonesianDate(letter.directorApprovedDate))
                      : '.......................... 20....'
                  }
                </div>
                <div style="font-weight:700;margin-top:4px;">
                  ${escapeHtml(letter.recipientTitle || 'Direktur')}
                </div>
                <div style="height:56px;"></div>
                <div style="font-weight:700;text-decoration:underline;">
                  ${escapeHtml(letter.recipientName || '........................................')}
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    `
    : '';

  return `
    <div style="font-family:'Times New Roman', Times, serif;font-size:11pt;line-height:1.5;color:#0f172a;">
      ${kopHtml}

      <table cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;border:none;margin-bottom:14px;table-layout:fixed;">
        <tbody>
          <tr>
            <td style="width:62%;vertical-align:top;border:none;padding:0 12px 0 0;">
              <table cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;border:none;font-size:11pt;line-height:1.45;">
                <tbody>
                  <tr>
                    <td style="width:78px;vertical-align:top;border:none;padding:2px 0;text-align:left;">Nomor</td>
                    <td style="width:14px;vertical-align:top;border:none;padding:2px 0;text-align:center;">:</td>
                    <td style="vertical-align:top;border:none;padding:2px 0;font-weight:700;text-align:left;">${escapeHtml(letter.letterNumber || '-')}</td>
                  </tr>
                  <tr>
                    <td style="vertical-align:top;border:none;padding:2px 0;text-align:left;">Sifat</td>
                    <td style="vertical-align:top;border:none;padding:2px 0;text-align:center;">:</td>
                    <td style="vertical-align:top;border:none;padding:2px 0;font-weight:700;text-align:left;">${escapeHtml(letter.classification || 'Penting / Rahasia')}</td>
                  </tr>
                  <tr>
                    <td style="vertical-align:top;border:none;padding:2px 0;text-align:left;">Lampiran</td>
                    <td style="vertical-align:top;border:none;padding:2px 0;text-align:center;">:</td>
                    <td style="vertical-align:top;border:none;padding:2px 0;text-align:left;">${escapeHtml(letter.attachmentText || '-')}</td>
                  </tr>
                  <tr>
                    <td style="vertical-align:top;border:none;padding:2px 0;text-align:left;">Hal</td>
                    <td style="vertical-align:top;border:none;padding:2px 0;text-align:center;">:</td>
                    <td style="vertical-align:top;border:none;padding:2px 0;font-weight:700;text-align:justify;">${escapeHtml(letter.subject || 'Permohonan Penunjukan dan Menghadirkan Saksi Pemeriksaan')}</td>
                  </tr>
                </tbody>
              </table>
            </td>
            <td style="width:38%;vertical-align:top;text-align:right;border:none;padding:2px 0 0 0;font-size:11pt;line-height:1.45;">
              ${escapeHtml(letter.location || 'Lubuk Sikaping')}, ${escapeHtml(formattedLetterDate)}
            </td>
          </tr>
        </tbody>
      </table>

      <div style="margin:10px 0 14px 0;text-align:left;line-height:1.45;">
        <div>Kepada Yth.</div>
        <div style="font-weight:700;">${escapeHtml(letter.recipientTitle || 'Direktur Perumda Air Minum Tirta Saiyo')}</div>
        ${letter.recipientName ? `<div>u.p. ${escapeHtml(letter.recipientName)}</div>` : ''}
        <div>di &ndash;</div>
        <div style="padding-left:26px;font-weight:700;">${escapeHtml(letter.recipientPlace || 'Tempat')}</div>
      </div>

      <p style="margin:0 0 10px 0;text-align:left;line-height:1.5;">Dengan hormat,</p>

      <p style="margin:0 0 10px 0;text-align:justify;text-indent:30px;line-height:1.5;">
        ${formatMultiline(letter.backgroundNarrative)}
      </p>

      ${basisHtml}

      <p style="margin:0 0 10px 0;text-align:justify;text-indent:30px;line-height:1.5;">
        Sehubungan dengan pelaksanaan pemeriksaan / klarifikasi mengenai <strong>${escapeHtml(letter.examinationTopic || '-')}</strong>${
          letter.linkedAssignmentNumber
            ? ` sesuai Surat Perintah Tugas Nomor <strong>${escapeHtml(letter.linkedAssignmentNumber)}</strong>`
            : ''
        }, dengan ini kami mohon kiranya Bapak/Ibu Direktur berkenan memberikan izin dan menugaskan pegawai sebagaimana tercantum pada tabel berikut untuk hadir memberikan keterangan sebagai <strong>Saksi</strong> di hadapan Tim Pemeriksa Satuan Pengawasan Intern (SPI):
      </p>

      <table class="official-table" border="1" cellspacing="0" cellpadding="6" style="width:100%;border-collapse:collapse;table-layout:fixed;margin:10px 0 14px 0;border:1px solid #0f172a;">
        <thead>
          <tr>
            <th style="${thBase}width:6%;">No.</th>
            <th style="${thBase}width:21%;">Nama Saksi</th>
            <th style="${thBase}width:13%;">NIP</th>
            <th style="${thBase}width:22%;">Jabatan / Unit Kerja</th>
            <th style="${thBase}width:13%;">Peran Saksi</th>
            <th style="${thBase}width:25%;">Materi / Fokus Keterangan</th>
          </tr>
        </thead>
        <tbody>
          ${witnessRowsHtml}
        </tbody>
      </table>

      <div class="no-break" style="margin:10px 0 12px 0;">
        <p style="margin:0 0 6px 0;text-align:justify;line-height:1.5;">
          Adapun pelaksanaan permintaan keterangan saksi tersebut direncanakan pada:
        </p>
        <div style="padding-left:24px;">
          <table cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;border:none;font-size:11pt;line-height:1.5;table-layout:fixed;">
            <tbody>
              <tr>
                <td style="width:140px;vertical-align:top;border:none;padding:2px 0;text-align:left;">Hari / Tanggal</td>
                <td style="width:14px;vertical-align:top;border:none;padding:2px 0;text-align:center;">:</td>
                <td style="vertical-align:top;border:none;padding:2px 0;font-weight:700;text-align:justify;">${escapeHtml(scheduleDay)}, ${escapeHtml(scheduleDateFormatted)}</td>
              </tr>
              <tr>
                <td style="vertical-align:top;border:none;padding:2px 0;text-align:left;">Waktu</td>
                <td style="vertical-align:top;border:none;padding:2px 0;text-align:center;">:</td>
                <td style="vertical-align:top;border:none;padding:2px 0;text-align:justify;">${escapeHtml(letter.scheduleTime || '09.00 WIB s.d. Selesai')}</td>
              </tr>
              <tr>
                <td style="vertical-align:top;border:none;padding:2px 0;text-align:left;">Tempat</td>
                <td style="vertical-align:top;border:none;padding:2px 0;text-align:center;">:</td>
                <td style="vertical-align:top;border:none;padding:2px 0;text-align:justify;">${escapeHtml(letter.schedulePlace || 'Ruang Rapat Satuan Pengawasan Intern (SPI)')}</td>
              </tr>
              ${
                letter.requiredDocuments?.trim()
                  ? `
                  <tr>
                    <td style="vertical-align:top;border:none;padding:2px 0;text-align:left;">Dokumen Dibawa</td>
                    <td style="vertical-align:top;border:none;padding:2px 0;text-align:center;">:</td>
                    <td style="vertical-align:top;border:none;padding:2px 0;text-align:justify;">${formatMultiline(letter.requiredDocuments)}</td>
                  </tr>
                `
                  : ''
              }
            </tbody>
          </table>
        </div>
      </div>

      <p style="margin:0 0 10px 0;text-align:justify;text-indent:30px;line-height:1.5;">
        ${formatMultiline(
          letter.closingNarrative ||
            'Sebagai bentuk penerapan prinsip independensi dan tata kelola pemeriksaan yang baik, setiap saksi yang hadir akan diminta menandatangani Surat Pernyataan Tidak Ada Benturan Kepentingan serta Menjaga Kerahasiaan Pemeriksaan. Demikian permohonan ini kami sampaikan, atas perhatian dan perkenan Bapak/Ibu Direktur kami ucapkan terima kasih.'
        )}
      </p>

      <table class="no-break" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;border:none;margin-top:22px;table-layout:fixed;">
        <tbody>
          <tr>
            <td style="width:52%;border:none;padding:0;"></td>
            <td style="width:48%;border:none;padding:0;text-align:center;vertical-align:top;line-height:1.45;">
              <div>${escapeHtml(letter.location || 'Lubuk Sikaping')}, ${escapeHtml(formattedLetterDate)}</div>
              <div style="font-weight:700;margin-top:2px;">${escapeHtml(letter.signatoryPosition || 'Kepala Satuan Pengawasan Intern')}</div>
              <div style="height:68px;"></div>
              <div style="font-weight:700;text-decoration:underline;">${escapeHtml(letter.signatoryName || '........................................')}</div>
              ${letter.signatoryNip ? `<div style="font-size:10pt;margin-top:1px;">NIP. ${escapeHtml(letter.signatoryNip)}</div>` : ''}
            </td>
          </tr>
        </tbody>
      </table>

      ${dispositionBoxHtml}
      ${copiesHtml}
    </div>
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

  // Word-safe centered Materai Rp 10.000 area with identical 72px height to empty signature space
  const stampAreaHtml = decl.showStampDutyBox
    ? `
      <table cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;border:none;height:72px;">
        <tbody>
          <tr>
            <td style="border:none;vertical-align:middle;text-align:center;padding:8px 0;">
              <table cellspacing="0" cellpadding="0" align="center" style="margin:0 auto;border-collapse:collapse;border:1px dashed #334155;width:96px;height:48px;">
                <tbody>
                  <tr>
                    <td style="border:none;text-align:center;vertical-align:middle;font-size:8.5pt;line-height:1.25;color:#334155;padding:4px 6px;">
                      Materai<br/><strong>Rp 10.000</strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            </td>
          </tr>
        </tbody>
      </table>
    `
    : `<div style="height:72px;"></div>`;

  const signatureBlockHtml = decl.showSupervisorWitness
    ? `
      <table class="no-break" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;border:none;margin-top:24px;table-layout:fixed;">
        <tbody>
          <tr>
            <td style="width:50%;border:none;text-align:center;vertical-align:top;padding:0 12px 0 0;line-height:1.45;">
              <div>Mengetahui,</div>
              <div style="font-weight:700;margin-top:2px;">${escapeHtml(decl.supervisorPosition || 'Kepala Satuan Pengawasan Intern')}</div>
              <div style="height:72px;"></div>
              <div style="font-weight:700;text-decoration:underline;">${escapeHtml(decl.supervisorName || '........................................')}</div>
              ${decl.supervisorNip ? `<div style="font-size:10pt;margin-top:1px;">NIP. ${escapeHtml(decl.supervisorNip)}</div>` : ''}
            </td>
            <td style="width:50%;border:none;text-align:center;vertical-align:top;padding:0 0 0 12px;line-height:1.45;">
              <div>${escapeHtml(decl.location || 'Lubuk Sikaping')}, ${escapeHtml(formattedDate)}</div>
              <div style="font-weight:700;margin-top:2px;">Yang Membuat Pernyataan,</div>
              ${stampAreaHtml}
              <div style="font-weight:700;text-decoration:underline;">${escapeHtml(decl.declarantName || '........................................')}</div>
              ${decl.declarantNip ? `<div style="font-size:10pt;margin-top:1px;">NIP. ${escapeHtml(decl.declarantNip)}</div>` : ''}
            </td>
          </tr>
        </tbody>
      </table>
    `
    : `
      <table class="no-break" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;border:none;margin-top:24px;table-layout:fixed;">
        <tbody>
          <tr>
            <td style="width:50%;border:none;padding:0;"></td>
            <td style="width:50%;border:none;padding:0;text-align:center;vertical-align:top;line-height:1.45;">
              <div>${escapeHtml(decl.location || 'Lubuk Sikaping')}, ${escapeHtml(formattedDate)}</div>
              <div style="font-weight:700;margin-top:2px;">Yang Membuat Pernyataan,</div>
              ${stampAreaHtml}
              <div style="font-weight:700;text-decoration:underline;">${escapeHtml(decl.declarantName || '........................................')}</div>
              ${decl.declarantNip ? `<div style="font-size:10pt;margin-top:1px;">NIP. ${escapeHtml(decl.declarantNip)}</div>` : ''}
            </td>
          </tr>
        </tbody>
      </table>
    `;

  return `
    <div style="font-family:'Times New Roman', Times, serif;font-size:11pt;line-height:1.5;color:#0f172a;">
      ${kopHtml}

      <div style="text-align:center;margin-bottom:16px;">
        <div style="font-size:12pt;font-weight:700;text-transform:uppercase;text-decoration:underline;letter-spacing:0.4px;line-height:1.35;">
          SURAT PERNYATAAN<br/>
          TIDAK ADA BENTURAN KEPENTINGAN DAN MENJAGA KERAHASIAAN PEMERIKSAAN
        </div>
        ${
          decl.documentNumber?.trim()
            ? `<div style="font-size:10.5pt;margin-top:4px;font-weight:600;">Nomor: ${escapeHtml(decl.documentNumber)}</div>`
            : ''
        }
      </div>

      <p style="margin:0 0 8px 0;text-align:justify;line-height:1.5;">
        Saya yang bertanda tangan di bawah ini:
      </p>

      <div style="padding-left:24px;margin:4px 0 12px 0;">
        <table cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;border:none;font-size:11pt;line-height:1.5;table-layout:fixed;">
          <tbody>
            <tr>
              <td style="width:168px;vertical-align:top;border:none;padding:2px 0;text-align:left;">Nama Lengkap</td>
              <td style="width:14px;vertical-align:top;border:none;padding:2px 0;text-align:center;">:</td>
              <td style="vertical-align:top;border:none;padding:2px 0;font-weight:700;text-align:justify;">${escapeHtml(decl.declarantName || '-')}</td>
            </tr>
            <tr>
              <td style="vertical-align:top;border:none;padding:2px 0;text-align:left;">NIP / Nomor Pegawai</td>
              <td style="vertical-align:top;border:none;padding:2px 0;text-align:center;">:</td>
              <td style="vertical-align:top;border:none;padding:2px 0;text-align:justify;">${escapeHtml(decl.declarantNip || '-')}</td>
            </tr>
            <tr>
              <td style="vertical-align:top;border:none;padding:2px 0;text-align:left;">Jabatan</td>
              <td style="vertical-align:top;border:none;padding:2px 0;text-align:center;">:</td>
              <td style="vertical-align:top;border:none;padding:2px 0;text-align:justify;">${escapeHtml(decl.declarantPosition || '-')}</td>
            </tr>
            <tr>
              <td style="vertical-align:top;border:none;padding:2px 0;text-align:left;">Unit Kerja / Bagian</td>
              <td style="vertical-align:top;border:none;padding:2px 0;text-align:center;">:</td>
              <td style="vertical-align:top;border:none;padding:2px 0;text-align:justify;">${escapeHtml(decl.declarantUnit || '-')}</td>
            </tr>
            <tr>
              <td style="vertical-align:top;border:none;padding:2px 0;text-align:left;">Kategori / Peran</td>
              <td style="vertical-align:top;border:none;padding:2px 0;text-align:center;">:</td>
              <td style="vertical-align:top;border:none;padding:2px 0;text-align:justify;">
                <strong>${escapeHtml(decl.roleInExamination || decl.declarationScope)}</strong> (${escapeHtml(decl.declarationScope)})
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <p style="margin:0 0 12px 0;text-align:justify;text-indent:30px;line-height:1.5;">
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
        <div style="font-weight:700;margin-bottom:4px;text-align:left;font-size:11pt;color:#0f172a;">
          A. PERNYATAAN BEBAS BENTURAN KEPENTINGAN (INDEPENDENSI &amp; OBJEKTIVITAS)
        </div>
        ${buildNumberedListTableHtml(conflictItems, '11pt', 6)}
      </div>

      <div style="margin:10px 0 10px 0;">
        <div style="font-weight:700;margin-bottom:4px;text-align:left;font-size:11pt;color:#0f172a;">
          B. PERNYATAAN MENJAGA KERAHASIAAN PEMERIKSAAN (NON-DISCLOSURE)
        </div>
        ${buildNumberedListTableHtml(confidentialityItems, '11pt', 6)}
      </div>

      <p style="margin:10px 0 0 0;text-align:justify;text-indent:30px;line-height:1.5;">
        ${formatMultiline(decl.closingStatement)}
      </p>

      ${signatureBlockHtml}
    </div>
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
