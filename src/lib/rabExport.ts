import * as XLSX from 'xlsx';
import {
  AssignmentRab,
  AssignmentRabCustomColumn,
  AssignmentRabRow,
} from '../types/audit';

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

export function formatRabDateIndo(dateStr?: string): string {
  if (!dateStr) return '-';
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const [y, m, d] = parts;
  const monthName = INDONESIAN_MONTHS[(m || 1) - 1] || '';
  return `${d} ${monthName} ${y}`;
}

export function formatRabNumber(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '-';
  return Math.round(value).toLocaleString('id-ID');
}

export function formatRabRupiah(value: number): string {
  if (!Number.isFinite(value) || value === 0) return 'Rp -';
  return `Rp ${Math.round(value).toLocaleString('id-ID')}`;
}

function escapeHtml(text?: string | number | null): string {
  if (text === null || text === undefined) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function parseNumericValue(raw?: string | number | null): number {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
  if (!raw) return 0;
  const normalized = String(raw).replace(/\s/g, '').replace(/\./g, '').replace(',', '.');
  const num = Number(normalized);
  return Number.isFinite(num) ? num : 0;
}

export function computeRabRowAmount(
  row: AssignmentRabRow,
  customColumns: AssignmentRabCustomColumn[] = []
): number {
  const vol = Number(row.volume) || 0;
  const price = Number(row.unitPrice) || 0;
  if (vol === 0 || price === 0) return 0;

  let total = vol * price;
  for (const col of customColumns) {
    if (col.type === 'multiplier') {
      const rawVal = row.customValues?.[col.id];
      if (rawVal !== undefined && rawVal !== '') {
        const mult = parseNumericValue(rawVal);
        if (mult > 0) {
          total *= mult;
        }
      }
    }
  }
  return Math.round(total);
}

export function computeRabGrandTotal(rab?: AssignmentRab | null): number {
  if (!rab || !Array.isArray(rab.rows)) return 0;
  return rab.rows.reduce(
    (sum, row) => sum + computeRabRowAmount(row, rab.customColumns || []),
    0
  );
}

const TERBILANG_UNITS = [
  '',
  'Satu',
  'Dua',
  'Tiga',
  'Empat',
  'Lima',
  'Enam',
  'Tujuh',
  'Delapan',
  'Sembilan',
  'Sepuluh',
  'Sebelas',
];

function convertNumberToIndonesianWords(n: number): string {
  const num = Math.floor(Math.abs(n));
  if (num < 12) return TERBILANG_UNITS[num];
  if (num < 20) return `${convertNumberToIndonesianWords(num - 10)} Belas`;
  if (num < 100) {
    const rem = num % 10;
    return `${convertNumberToIndonesianWords(Math.floor(num / 10))} Puluh${
      rem ? ` ${convertNumberToIndonesianWords(rem)}` : ''
    }`;
  }
  if (num < 200) {
    const rem = num - 100;
    return `Seratus${rem ? ` ${convertNumberToIndonesianWords(rem)}` : ''}`;
  }
  if (num < 1000) {
    const rem = num % 100;
    return `${convertNumberToIndonesianWords(Math.floor(num / 100))} Ratus${
      rem ? ` ${convertNumberToIndonesianWords(rem)}` : ''
    }`;
  }
  if (num < 2000) {
    const rem = num - 1000;
    return `Seribu${rem ? ` ${convertNumberToIndonesianWords(rem)}` : ''}`;
  }
  if (num < 1_000_000) {
    const rem = num % 1000;
    return `${convertNumberToIndonesianWords(Math.floor(num / 1000))} Ribu${
      rem ? ` ${convertNumberToIndonesianWords(rem)}` : ''
    }`;
  }
  if (num < 1_000_000_000) {
    const rem = num % 1_000_000;
    return `${convertNumberToIndonesianWords(Math.floor(num / 1_000_000))} Juta${
      rem ? ` ${convertNumberToIndonesianWords(rem)}` : ''
    }`;
  }
  if (num < 1_000_000_000_000) {
    const rem = num % 1_000_000_000;
    return `${convertNumberToIndonesianWords(Math.floor(num / 1_000_000_000))} Miliar${
      rem ? ` ${convertNumberToIndonesianWords(rem)}` : ''
    }`;
  }
  const rem = num % 1_000_000_000_000;
  return `${convertNumberToIndonesianWords(Math.floor(num / 1_000_000_000_000))} Triliun${
    rem ? ` ${convertNumberToIndonesianWords(rem)}` : ''
  }`;
}

export function terbilangRupiah(amount: number): string {
  const rounded = Math.round(amount);
  if (!Number.isFinite(rounded) || rounded <= 0) return '-';
  const words = convertNumberToIndonesianWords(rounded).replace(/\s+/g, ' ').trim();
  return `${words} Rupiah`;
}

export interface CreateDefaultRabInput {
  letterNumber?: string;
  letterDate?: string;
  basis?: string;
  objectName?: string;
  unitName?: string;
  supervisor?: string;
  teamLeader?: string;
  teamMembers?: string;
  startDate?: string;
  endDate?: string;
  institutionName?: string;
  preparedByName?: string;
  preparedByPosition?: string;
}

export function createEmptyRabRow(indexSeed = 0): AssignmentRabRow {
  return {
    id: `rab-row-${Date.now()}-${indexSeed}-${Math.random().toString(36).slice(2, 6)}`,
    description: '',
    unit: '',
    volume: 0,
    unitPrice: 0,
    customValues: {},
  };
}

export function createDefaultAssignmentRab(input: CreateDefaultRabInput): AssignmentRab {
  const today = new Date().toISOString().slice(0, 10);
  const inst = (input.institutionName || 'Perumda Air Minum Tirta Saiyo').toUpperCase();
  const titleActivity = (input.objectName || 'PELAKSANAAN SURAT PERINTAH TUGAS').toUpperCase();

  const dasarList: string[] = [];
  if (input.letterNumber) {
    dasarList.push(
      `Surat Perintah Tugas Nomor ${input.letterNumber}${
        input.letterDate ? ` tanggal ${formatRabDateIndo(input.letterDate)}` : ''
      }`
    );
  }
  if (input.basis && input.basis.trim()) {
    dasarList.push(input.basis.trim());
  }
  if (dasarList.length === 0) {
    dasarList.push('');
  }

  const personilSet: string[] = [];
  const pushUnique = (val?: string) => {
    const clean = (val || '').trim();
    if (!clean) return;
    if (!personilSet.includes(clean)) personilSet.push(clean);
  };
  pushUnique(input.teamLeader);
  if (input.teamMembers) {
    input.teamMembers
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach(pushUnique);
  }
  if (personilSet.length === 0 && input.supervisor) {
    pushUnique(input.supervisor);
  }
  while (personilSet.length < 3) {
    personilSet.push('');
  }

  const rows: AssignmentRabRow[] = Array.from({ length: 6 }, (_, i) => createEmptyRabRow(i));

  return {
    enabled: true,
    title: 'RENCANA ANGGARAN BIAYA (RAB)',
    subtitle: titleActivity.includes('PERUMDA') ? titleActivity : `${titleActivity} ${inst}`,
    dasarList,
    personilList: personilSet,
    destination: input.unitName || '',
    departureDate: input.startDate || today,
    returnDate: input.endDate || today,
    vehicle: '',
    customColumns: [],
    rows,
    terbilangOverride: '',
    place: 'Lubuk Sikaping',
    documentDate: input.letterDate || today,
    checkedBy: {
      headerLabel: 'Diperiksa Oleh :',
      position: 'Kabid. Umum & Keuangan,',
      name: '',
    },
    preparedBy: {
      headerLabel: 'Dibuat Oleh :',
      position: input.preparedByPosition || 'Kepala Satuan Pengawasan Intern,',
      name: input.preparedByName || '',
    },
    approvedBy: {
      headerLabel: 'Diketahui Oleh :',
      position: 'Direktur,',
      name: '',
    },
  };
}

export function buildAssignmentRabHtml(rab: AssignmentRab, letterNumber?: string): string {
  const customCols = rab.customColumns || [];
  const beforePriceCols = customCols.filter((c) => c.position === 'before_unit_price');
  const afterTotalCols = customCols.filter((c) => c.position === 'after_total');

  const grandTotal = computeRabGrandTotal(rab);
  const terbilangText =
    rab.terbilangOverride && rab.terbilangOverride.trim()
      ? rab.terbilangOverride.trim()
      : terbilangRupiah(grandTotal);

  const dasarItems = (rab.dasarList || []).length > 0 ? rab.dasarList : [''];
  const personilItems = (rab.personilList || []).length > 0 ? rab.personilList : [''];

  // Jumlah label spans: Uraian (1) + Satuan (1) + Volume (1) + beforePriceCols + Nilai Satuan (1)
  const jumlahLabelColSpan = 4 + beforePriceCols.length;
  // Terbilang value spans everything after No. and Terbilang label
  // Total columns = 1(No) + 1(Uraian) + 1(Satuan) + 1(Volume) + beforePriceCols + 1(Nilai Satuan) + 1(Jumlah Nilai) + afterTotalCols
  const totalColumns = 6 + beforePriceCols.length + afterTotalCols.length;
  const terbilangRestColSpan = totalColumns - 1;

  const isLandscape = customCols.length >= 2;

  const dasarRowsHtml = dasarItems
    .map(
      (item, idx) => `
        <tr>
          <td class="meta-label">${idx === 0 ? 'Dasar' : ''}</td>
          <td class="meta-colon">${idx === 0 ? ':' : ''}</td>
          <td class="meta-num">${idx + 1}.</td>
          <td class="meta-val">${escapeHtml(item)}</td>
        </tr>
      `
    )
    .join('');

  const personilRowsHtml = personilItems
    .map(
      (item, idx) => `
        <tr>
          <td class="meta-label">${idx === 0 ? 'Personil' : ''}</td>
          <td class="meta-colon">${idx === 0 ? ':' : ''}</td>
          <td class="meta-num">${idx + 1}.</td>
          <td class="meta-val">${escapeHtml(item)}</td>
        </tr>
      `
    )
    .join('');

  const bodyRowsHtml = (rab.rows || [])
    .map((row, idx) => {
      const isLast = idx === rab.rows.length - 1;
      const rowAmount = computeRabRowAmount(row, customCols);
      const rowClass = isLast ? 'data-row last-data-row' : 'data-row';

      const beforeCells = beforePriceCols
        .map((col) => {
          const rawVal = row.customValues?.[col.id] ?? '';
          const align = col.align || (col.type === 'text' ? 'left' : 'center');
          return `<td style="text-align:${align};">${escapeHtml(rawVal)}</td>`;
        })
        .join('');

      const afterCells = afterTotalCols
        .map((col) => {
          const rawVal = row.customValues?.[col.id] ?? '';
          const align = col.align || (col.type === 'text' ? 'left' : 'right');
          return `<td style="text-align:${align};">${escapeHtml(rawVal)}</td>`;
        })
        .join('');

      return `
        <tr class="${rowClass}">
          <td style="text-align:center;">${idx + 1}</td>
          <td style="text-align:left;">${escapeHtml(row.description)}</td>
          <td style="text-align:center;">${escapeHtml(row.unit)}</td>
          <td style="text-align:center;">${row.volume ? escapeHtml(row.volume) : ''}</td>
          ${beforeCells}
          <td style="text-align:right;">${row.unitPrice ? escapeHtml(formatRabNumber(row.unitPrice)) : ''}</td>
          <td style="text-align:right;">${rowAmount > 0 ? escapeHtml(formatRabNumber(rowAmount)) : ''}</td>
          ${afterCells}
        </tr>
      `;
    })
    .join('');

  const afterTotalEmptyCells = afterTotalCols.map(() => `<td></td>`).join('');

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>RAB - ${escapeHtml(letterNumber || rab.subtitle || 'Surat Perintah Tugas')}</title>
  <style>
    @page {
      size: A4 ${isLandscape ? 'landscape' : 'portrait'};
      margin: 15mm 14mm 15mm 14mm;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 0;
      font-family: Arial, Helvetica, sans-serif;
      font-size: 10.5pt;
      color: #000000;
      background: #ffffff;
      line-height: 1.35;
    }
    .rab-sheet {
      width: 100%;
      max-width: ${isLandscape ? '268mm' : '182mm'};
      margin: 0 auto;
    }
    .rab-header {
      text-align: center;
      margin-bottom: 14px;
    }
    .rab-title {
      font-size: 12pt;
      font-weight: 700;
      letter-spacing: 0.3px;
      text-transform: uppercase;
      margin: 0;
    }
    .rab-subtitle {
      font-size: 11pt;
      font-weight: 700;
      text-transform: uppercase;
      margin: 2px 0 0 0;
    }
    .meta-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 14px;
      font-size: 10pt;
    }
    .meta-table td {
      padding: 1.5px 2px;
      vertical-align: top;
      border: none;
    }
    .meta-label {
      width: 15%;
      white-space: nowrap;
    }
    .meta-colon {
      width: 2.5%;
      text-align: center;
    }
    .meta-num {
      width: 3.5%;
      white-space: nowrap;
    }
    .meta-val {
      width: 79%;
    }
    .rab-table {
      width: 100%;
      border-collapse: collapse;
      border: 1.5px solid #000000;
      font-size: 10pt;
    }
    .rab-table thead th {
      border: 1px solid #000000;
      border-bottom: 1.5px solid #000000;
      padding: 7px 6px;
      font-weight: 700;
      text-align: center;
      vertical-align: middle;
      background: #ffffff;
    }
    .rab-table tbody tr.data-row td {
      border-left: 1px solid #000000;
      border-right: 1px solid #000000;
      border-bottom: 1px dashed #000000;
      padding: 6px 6px;
      min-height: 24px;
      height: 26px;
      vertical-align: middle;
    }
    .rab-table tbody tr.last-data-row td {
      border-bottom: 1.5px solid #000000;
    }
    .rab-table tfoot tr.total-row td {
      border: 1px solid #000000;
      border-top: 1.5px solid #000000;
      border-bottom: 1.5px solid #000000;
      padding: 6px 8px;
      font-weight: 700;
      vertical-align: middle;
    }
    .rab-table tfoot tr.terbilang-row td {
      border: 1px solid #000000;
      border-bottom: 1.5px solid #000000;
      padding: 6px 8px;
      vertical-align: middle;
    }
    .sig-section {
      margin-top: 22px;
      width: 100%;
      page-break-inside: avoid;
      font-size: 10pt;
    }
    .sig-top-table {
      width: 100%;
      border-collapse: collapse;
    }
    .sig-top-table td {
      width: 50%;
      text-align: center;
      vertical-align: top;
      border: none;
      padding: 0 12px;
    }
    .sig-space {
      height: 68px;
    }
    .sig-name {
      font-weight: 700;
    }
    .sig-nip {
      font-size: 9pt;
      margin-top: 2px;
    }
    .sig-bottom {
      margin-top: 18px;
      text-align: center;
      page-break-inside: avoid;
    }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="rab-sheet">
    <div class="rab-header">
      <div class="rab-title">${escapeHtml(rab.title || 'RENCANA ANGGARAN BIAYA (RAB)')}</div>
      <div class="rab-subtitle">${escapeHtml(rab.subtitle || '')}</div>
    </div>

    <table class="meta-table">
      <tbody>
        ${dasarRowsHtml}
        ${personilRowsHtml}
        <tr>
          <td class="meta-label">Tujuan</td>
          <td class="meta-colon">:</td>
          <td colspan="2">${escapeHtml(rab.destination || '-')}</td>
        </tr>
        <tr>
          <td class="meta-label">Berangkat</td>
          <td class="meta-colon">:</td>
          <td colspan="2">${escapeHtml(formatRabDateIndo(rab.departureDate))}</td>
        </tr>
        <tr>
          <td class="meta-label">Kembali</td>
          <td class="meta-colon">:</td>
          <td colspan="2">${escapeHtml(formatRabDateIndo(rab.returnDate))}</td>
        </tr>
        <tr>
          <td class="meta-label">Kendaraan</td>
          <td class="meta-colon">:</td>
          <td colspan="2">${escapeHtml(rab.vehicle || '-')}</td>
        </tr>
      </tbody>
    </table>

    <table class="rab-table">
      <thead>
        <tr>
          <th style="width:6%;">No.</th>
          <th style="width:${customCols.length > 0 ? '28%' : '40%'};">Uraian</th>
          <th style="width:10%;">Satuan</th>
          <th style="width:10%;">Volume</th>
          ${beforePriceCols.map((c) => `<th>${escapeHtml(c.label)}</th>`).join('')}
          <th style="width:17%;">Nilai Satuan<br/>(Rp.)</th>
          <th style="width:17%;">Jumlah Nilai<br/>(Rp.)</th>
          ${afterTotalCols.map((c) => `<th>${escapeHtml(c.label)}</th>`).join('')}
        </tr>
      </thead>
      <tbody>
        ${bodyRowsHtml}
      </tbody>
      <tfoot>
        <tr class="total-row">
          <td></td>
          <td colspan="${jumlahLabelColSpan}" style="text-align:center;">Jumlah</td>
          <td style="text-align:right;">${escapeHtml(formatRabNumber(grandTotal))}</td>
          ${afterTotalEmptyCells}
        </tr>
        <tr class="terbilang-row">
          <td></td>
          <td colspan="${terbilangRestColSpan}" style="text-align:left;">
            <strong style="margin-right:16px;">Terbilang</strong>
            <span style="font-style:italic;">${escapeHtml(terbilangText)}</span>
          </td>
        </tr>
      </tfoot>
    </table>

    <div class="sig-section">
      <table class="sig-top-table">
        <tr>
          <td>
            <div style="height:18px;">&nbsp;</div>
            <div>${escapeHtml(rab.checkedBy?.headerLabel || 'Diperiksa Oleh :')}</div>
            <div>${escapeHtml(rab.checkedBy?.position || 'Kabid. Umum & Keuangan,')}</div>
            <div class="sig-space">&nbsp;</div>
            <div class="sig-name">${escapeHtml(rab.checkedBy?.name || 'nama')}</div>
            ${rab.checkedBy?.nip ? `<div class="sig-nip">NIP. ${escapeHtml(rab.checkedBy.nip)}</div>` : ''}
          </td>
          <td>
            <div>${escapeHtml(rab.place || 'Lubuk Sikaping')}, ${escapeHtml(formatRabDateIndo(rab.documentDate))}</div>
            <div>${escapeHtml(rab.preparedBy?.headerLabel || 'Dibuat Oleh :')}</div>
            <div>${escapeHtml(rab.preparedBy?.position || 'Jabatan')}</div>
            <div class="sig-space">&nbsp;</div>
            <div class="sig-name">${escapeHtml(rab.preparedBy?.name || 'nama')}</div>
            ${rab.preparedBy?.nip ? `<div class="sig-nip">NIP. ${escapeHtml(rab.preparedBy.nip)}</div>` : ''}
          </td>
        </tr>
      </table>

      <div class="sig-bottom">
        <div>${escapeHtml(rab.approvedBy?.headerLabel || 'Diketahui Oleh :')}</div>
        <div>${escapeHtml(rab.approvedBy?.position || 'Direktur,')}</div>
        <div class="sig-space">&nbsp;</div>
        <div class="sig-name">${escapeHtml(rab.approvedBy?.name || 'nama')}</div>
        ${rab.approvedBy?.nip ? `<div class="sig-nip">NIP. ${escapeHtml(rab.approvedBy.nip)}</div>` : ''}
      </div>
    </div>
  </div>
</body>
</html>`;
}

function printHtmlViaHiddenIframe(html: string): void {
  const existing = document.getElementById('spi-rab-print-iframe');
  if (existing && existing.parentNode) {
    existing.parentNode.removeChild(existing);
  }
  const iframe = document.createElement('iframe');
  iframe.id = 'spi-rab-print-iframe';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.visibility = 'hidden';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) return;
  doc.open();
  doc.write(html);
  doc.close();

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (e) {
      console.error('Failed to print RAB document:', e);
    }
    setTimeout(() => {
      if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    }, 1500);
  };

  if (iframe.contentWindow) {
    setTimeout(triggerPrint, 250);
  }
}

export function printAssignmentRabPdf(rab: AssignmentRab, letterNumber?: string): void {
  const html = buildAssignmentRabHtml(rab, letterNumber);
  printHtmlViaHiddenIframe(html);
}

export function exportAssignmentRabWord(rab: AssignmentRab, letterNumber?: string): void {
  const html = buildAssignmentRabHtml(rab, letterNumber);
  const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = (letterNumber || 'SPT').replace(/[^a-zA-Z0-9_-]/g, '_');
  a.href = url;
  a.download = `RAB_${safeName}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportAssignmentRabExcel(rab: AssignmentRab, letterNumber?: string): void {
  const customCols = rab.customColumns || [];
  const beforePriceCols = customCols.filter((c) => c.position === 'before_unit_price');
  const afterTotalCols = customCols.filter((c) => c.position === 'after_total');
  const grandTotal = computeRabGrandTotal(rab);
  const terbilangText =
    rab.terbilangOverride && rab.terbilangOverride.trim()
      ? rab.terbilangOverride.trim()
      : terbilangRupiah(grandTotal);

  const totalCols = 6 + beforePriceCols.length + afterTotalCols.length;
  const aoa: (string | number)[][] = [];

  aoa.push([rab.title || 'RENCANA ANGGARAN BIAYA (RAB)']);
  aoa.push([rab.subtitle || '']);
  aoa.push([]);

  (rab.dasarList || ['']).forEach((d, idx) => {
    aoa.push([idx === 0 ? 'Dasar' : '', idx === 0 ? ':' : '', `${idx + 1}. ${d}`]);
  });
  (rab.personilList || ['']).forEach((p, idx) => {
    aoa.push([idx === 0 ? 'Personil' : '', idx === 0 ? ':' : '', `${idx + 1}. ${p}`]);
  });
  aoa.push(['Tujuan', ':', rab.destination || '-']);
  aoa.push(['Berangkat', ':', formatRabDateIndo(rab.departureDate)]);
  aoa.push(['Kembali', ':', formatRabDateIndo(rab.returnDate)]);
  aoa.push(['Kendaraan', ':', rab.vehicle || '-']);
  aoa.push([]);

  const headerRow = [
    'No.',
    'Uraian',
    'Satuan',
    'Volume',
    ...beforePriceCols.map((c) => c.label),
    'Nilai Satuan (Rp.)',
    'Jumlah Nilai (Rp.)',
    ...afterTotalCols.map((c) => c.label),
  ];
  aoa.push(headerRow);

  (rab.rows || []).forEach((row, idx) => {
    const amount = computeRabRowAmount(row, customCols);
    aoa.push([
      idx + 1,
      row.description || '',
      row.unit || '',
      row.volume || '',
      ...beforePriceCols.map((c) => row.customValues?.[c.id] ?? ''),
      row.unitPrice || '',
      amount || '',
      ...afterTotalCols.map((c) => row.customValues?.[c.id] ?? ''),
    ]);
  });

  const totalRow: (string | number)[] = [
    '',
    'Jumlah',
    ...Array(2 + beforePriceCols.length).fill(''),
    '',
    grandTotal > 0 ? grandTotal : '-',
    ...afterTotalCols.map(() => ''),
  ];
  aoa.push(totalRow);

  const terbilangRow: (string | number)[] = ['', 'Terbilang', terbilangText];
  aoa.push(terbilangRow);

  aoa.push([]);
  aoa.push([
    '',
    '',
    '',
    '',
    `${rab.place || 'Lubuk Sikaping'}, ${formatRabDateIndo(rab.documentDate)}`,
  ]);
  aoa.push([
    '',
    rab.checkedBy?.headerLabel || 'Diperiksa Oleh :',
    '',
    '',
    rab.preparedBy?.headerLabel || 'Dibuat Oleh :',
  ]);
  aoa.push([
    '',
    rab.checkedBy?.position || 'Kabid. Umum & Keuangan,',
    '',
    '',
    rab.preparedBy?.position || 'Jabatan',
  ]);
  aoa.push([]);
  aoa.push([]);
  aoa.push([
    '',
    rab.checkedBy?.name || 'nama',
    '',
    '',
    rab.preparedBy?.name || 'nama',
  ]);
  aoa.push([]);
  aoa.push(['', '', rab.approvedBy?.headerLabel || 'Diketahui Oleh :']);
  aoa.push(['', '', rab.approvedBy?.position || 'Direktur,']);
  aoa.push([]);
  aoa.push([]);
  aoa.push(['', '', rab.approvedBy?.name || 'nama']);

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: totalCols - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: totalCols - 1 } },
  ];
  ws['!cols'] = [
    { wch: 12 },
    { wch: 38 },
    { wch: 12 },
    { wch: 12 },
    ...beforePriceCols.map(() => ({ wch: 14 })),
    { wch: 18 },
    { wch: 20 },
    ...afterTotalCols.map(() => ({ wch: 18 })),
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'RAB SPT');
  const safeName = (letterNumber || 'SPT').replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `RAB_${safeName}.xlsx`);
}
