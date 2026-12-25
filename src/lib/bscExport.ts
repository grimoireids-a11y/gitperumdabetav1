import * as XLSX from 'xlsx';
import {
  BSC_PERSPECTIVE_LABELS,
  BSC_PERSPECTIVE_ORDER,
  BSC_PERSPECTIVE_SHORT_LABELS,
  BscScorecard,
  BscTrafficLight,
} from '../types/bsc';
import { formatBscCurrency, formatBscNumber } from './bscEngine';

export interface BscExportBranding {
  institutionName?: string;
  address?: string;
  logoUrl?: string;
}

function escapeHtml(text: string | number | null | undefined): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function trafficLightLabel(status: BscTrafficLight): string {
  switch (status) {
    case 'HIJAU':
      return 'Tercapai (Hijau)';
    case 'KUNING':
      return 'Perhatian (Kuning)';
    case 'MERAH':
      return 'Kritis (Merah)';
    default:
      return 'Belum Diisi';
  }
}

function trafficLightHex(status: BscTrafficLight): string {
  switch (status) {
    case 'HIJAU':
      return '#047857';
    case 'KUNING':
      return '#b45309';
    case 'MERAH':
      return '#be123c';
    default:
      return '#64748b';
  }
}

function polarityLabel(polarity: string): string {
  if (polarity === 'MAXIMIZE') return 'Makin Tinggi Makin Baik';
  if (polarity === 'MINIMIZE') return 'Makin Rendah Makin Baik';
  return 'Mendekati Target';
}

function buildBscReportHtml(
  scorecard: BscScorecard,
  branding?: BscExportBranding
): string {
  const institutionName =
    branding?.institutionName ||
    'PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO KABUPATEN PASAMAN';
  const address =
    branding?.address ||
    'Jalan Pemandian Puti Sangka Bulan No. 12, Lubuk Sikaping, Kabupaten Pasaman, Sumatera Barat';

  const todayFormatted = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const objectivesById = new Map(scorecard.objectives.map((o) => [o.id, o]));

  const perspectiveRows = scorecard.perspectives
    .map((p, idx) => {
      const objCount = scorecard.objectives.filter((o) => o.perspectiveId === p.id).length;
      const measureCount = scorecard.measures.filter((m) => m.perspectiveId === p.id).length;
      return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td><strong>${escapeHtml(p.name)}</strong><br/><span style="font-size:10px;color:#475569;">${escapeHtml(p.description)}</span></td>
          <td style="text-align:center;">${objCount} / ${measureCount}</td>
          <td style="text-align:right;">${formatBscNumber(p.weightPct, 0)}%</td>
          <td style="text-align:right;"><strong>${formatBscNumber(p.computedScore, 2)}</strong></td>
          <td style="text-align:right;"><strong>${formatBscNumber(p.weightedContribution, 2)}</strong></td>
          <td style="text-align:center;color:${trafficLightHex(p.status)};font-weight:bold;">${escapeHtml(trafficLightLabel(p.status))}</td>
        </tr>
      `;
    })
    .join('');

  const strategyMapSections = BSC_PERSPECTIVE_ORDER.map((pid) => {
    const pConfig = scorecard.perspectives.find((p) => p.id === pid);
    const pObjectives = scorecard.objectives.filter((o) => o.perspectiveId === pid);
    const objRows = pObjectives
      .map((obj) => {
        const drivers = obj.causalParentIds
          .map((did) => objectivesById.get(did)?.code)
          .filter(Boolean)
          .join(', ');
        const objMeasures = scorecard.measures.filter((m) => m.objectiveId === obj.id);

        if (objMeasures.length === 0) {
          return `
            <tr>
              <td style="font-weight:bold;">${escapeHtml(obj.code)}</td>
              <td><strong>${escapeHtml(obj.title)}</strong><br/><span style="font-size:9.5px;color:#475569;">PIC: ${escapeHtml(obj.ownerUnitName)}${drivers ? ` · Pendorong: ${escapeHtml(drivers)}` : ''}</span></td>
              <td colspan="7" style="color:#64748b;font-style:italic;">Belum ada indikator ukuran pada sasaran ini.</td>
            </tr>
          `;
        }

        return objMeasures
          .map((m, mIdx) => {
            const objCell =
              mIdx === 0
                ? `<td rowspan="${objMeasures.length}" style="vertical-align:top;font-weight:bold;">${escapeHtml(obj.code)}<br/><span style="font-size:9.5px;font-weight:normal;color:#334155;">Skor: ${formatBscNumber(obj.computedScore, 1)}</span></td>
                   <td rowspan="${objMeasures.length}" style="vertical-align:top;"><strong>${escapeHtml(obj.title)}</strong><br/><span style="font-size:9.5px;color:#475569;">PIC: ${escapeHtml(obj.ownerUnitName)}${drivers ? `<br/>Pendorong: ${escapeHtml(drivers)}` : ''}</span></td>`
                : '';

            return `
              <tr>
                ${objCell}
                <td><strong>${escapeHtml(m.code)}</strong> — ${escapeHtml(m.name)}<br/><span style="font-size:9px;color:#64748b;">${escapeHtml(polarityLabel(m.polarity))} · Sumber: ${escapeHtml(m.dataSource)}</span></td>
                <td style="text-align:right;">${formatBscNumber(m.weightPct, 0)}%</td>
                <td style="text-align:right;">${formatBscNumber(m.target, 2)} ${escapeHtml(m.unit)}</td>
                <td style="text-align:right;">${m.actual === null ? '—' : `${formatBscNumber(m.actual, 2)} ${escapeHtml(m.unit)}`}</td>
                <td style="text-align:right;">${m.status === 'BELUM_DIISI' ? '—' : `${formatBscNumber(m.achievementPct, 1)}%`}</td>
                <td style="text-align:right;"><strong>${m.status === 'BELUM_DIISI' ? '—' : formatBscNumber(m.score, 1)}</strong></td>
                <td style="text-align:center;color:${trafficLightHex(m.status)};font-weight:bold;">${escapeHtml(m.status === 'BELUM_DIISI' ? 'Belum' : m.status)}</td>
              </tr>
            `;
          })
          .join('');
      })
      .join('');

    return `
      <h3 style="margin:14px 0 6px;font-size:12px;color:#0f172a;border-bottom:1px solid #cbd5e1;padding-bottom:3px;">
        ${escapeHtml(BSC_PERSPECTIVE_LABELS[pid])} — Bobot ${formatBscNumber(pConfig?.weightPct || 0, 0)}% · Skor ${formatBscNumber(pConfig?.computedScore || 0, 2)}
      </h3>
      <table>
        <thead>
          <tr>
            <th style="width:7%;">Kode</th>
            <th style="width:20%;">Sasaran Strategis</th>
            <th style="width:28%;">Indikator Ukuran (KPI)</th>
            <th style="width:6%;">Bobot</th>
            <th style="width:11%;">Target</th>
            <th style="width:11%;">Realisasi</th>
            <th style="width:6%;">Cap.%</th>
            <th style="width:5%;">Skor</th>
            <th style="width:6%;">Status</th>
          </tr>
        </thead>
        <tbody>
          ${
            objRows ||
            '<tr><td colspan="9" style="text-align:center;color:#64748b;">Belum ada sasaran strategis pada perspektif ini.</td></tr>'
          }
        </tbody>
      </table>
    `;
  }).join('');

  const initiativeRows = scorecard.initiatives
    .map((init) => {
      const obj = objectivesById.get(init.objectiveId);
      return `
        <tr>
          <td style="font-weight:bold;text-align:center;">${escapeHtml(init.code)}</td>
          <td><strong>${escapeHtml(init.title)}</strong><br/><span style="font-size:9.5px;color:#475569;">Keluaran: ${escapeHtml(init.deliverable || '—')}</span></td>
          <td>${escapeHtml(obj ? `${obj.code} (${BSC_PERSPECTIVE_SHORT_LABELS[init.perspectiveId]})` : BSC_PERSPECTIVE_SHORT_LABELS[init.perspectiveId])}</td>
          <td>${escapeHtml(init.picUnit)}</td>
          <td>${escapeHtml(init.rkaLinkCode || '—')}</td>
          <td style="text-align:right;">${escapeHtml(formatBscCurrency(init.budgetEstimate))}</td>
          <td style="text-align:center;">${escapeHtml(init.startDate)} s.d. ${escapeHtml(init.endDate)}</td>
          <td style="text-align:right;"><strong>${init.progressPct}%</strong></td>
          <td style="text-align:center;">${escapeHtml(init.status)}</td>
        </tr>
      `;
    })
    .join('');

  const totalBudget = scorecard.initiatives.reduce(
    (sum, i) => sum + (Number(i.budgetEstimate) || 0),
    0
  );

  const missionItems = scorecard.mission
    .map((m) => `<li>${escapeHtml(m)}</li>`)
    .join('');

  return `
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="utf-8" />
      <title>${escapeHtml(scorecard.title)}</title>
      <style>
        @page { size: A4 landscape; margin: 14mm; }
        body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; font-size: 10.5px; line-height: 1.45; margin: 0; padding: 0; }
        .kop { display: flex; align-items: center; gap: 14px; border-bottom: 2.5px solid #0f172a; padding-bottom: 8px; margin-bottom: 14px; }
        .kop img { height: 54px; width: auto; object-fit: contain; }
        .kop-text { flex: 1; text-align: center; }
        .kop-text h1 { margin: 0; font-size: 14px; text-transform: uppercase; letter-spacing: 0.3px; }
        .kop-text h2 { margin: 2px 0 0; font-size: 11.5px; color: #065f46; font-weight: bold; }
        .kop-text p { margin: 2px 0 0; font-size: 9.5px; color: #475569; }
        .doc-title { text-align: center; margin: 10px 0 14px; }
        .doc-title h2 { margin: 0; font-size: 13.5px; text-transform: uppercase; }
        .doc-title p { margin: 3px 0 0; font-size: 10.5px; color: #334155; }
        .summary-grid { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
        .summary-grid td { border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: top; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 9.8px; }
        th, td { border: 1px solid #cbd5e1; padding: 5px 6px; }
        th { background-color: #f1f5f9; color: #0f172a; font-weight: bold; text-align: left; }
        h3.sec { font-size: 12px; margin: 14px 0 6px; text-transform: uppercase; color: #064e3b; }
        .sign-grid { width: 100%; border-collapse: collapse; margin-top: 22px; page-break-inside: avoid; }
        .sign-grid td { border: none; width: 50%; text-align: center; vertical-align: top; padding: 6px 16px; }
        .sign-space { height: 64px; }
        .page-break { page-break-before: always; }
      </style>
    </head>
    <body>
      <div class="kop">
        ${branding?.logoUrl ? `<img src="${escapeHtml(branding.logoUrl)}" alt="Logo" />` : ''}
        <div class="kop-text">
          <h1>${escapeHtml(institutionName)}</h1>
          <h2>SATUAN PENGAWASAN INTERN (SPI) — SISTEM MANAJEMEN KINERJA STRATEGIS</h2>
          <p>${escapeHtml(address)}</p>
        </div>
      </div>

      <div class="doc-title">
        <h2>${escapeHtml(scorecard.title)}</h2>
        <p>Periode: <strong>${escapeHtml(scorecard.periodLabel)}</strong> · Horizon: ${escapeHtml(scorecard.strategicHorizon)} · Status: <strong>${escapeHtml(scorecard.approvalStatus)}</strong></p>
      </div>

      <table class="summary-grid">
        <tr>
          <td style="width:34%;">
            <strong>VISI PERUSAHAAN</strong><br/>
            ${escapeHtml(scorecard.vision)}
          </td>
          <td style="width:44%;">
            <strong>MISI PERUSAHAAN</strong>
            <ol style="margin:4px 0 0 16px;padding:0;">${missionItems}</ol>
          </td>
          <td style="width:22%;text-align:center;background:#f8fafc;">
            <div style="font-size:10px;color:#475569;text-transform:uppercase;">Skor Total BSC</div>
            <div style="font-size:26px;font-weight:bold;color:#065f46;margin:4px 0;">${formatBscNumber(scorecard.totalScore, 2)}</div>
            <div style="font-size:11px;font-weight:bold;color:#0f172a;">Predikat: ${escapeHtml(scorecard.overallPredicate)}</div>
          </td>
        </tr>
      </table>

      <h3 class="sec">I. Ringkasan Capaian 4 Perspektif Balanced Scorecard</h3>
      <table>
        <thead>
          <tr>
            <th style="width:5%;text-align:center;">No</th>
            <th style="width:41%;">Perspektif</th>
            <th style="width:12%;text-align:center;">Sasaran / KPI</th>
            <th style="width:9%;text-align:right;">Bobot</th>
            <th style="width:10%;text-align:right;">Skor</th>
            <th style="width:11%;text-align:right;">Kontribusi</th>
            <th style="width:12%;text-align:center;">Status</th>
          </tr>
        </thead>
        <tbody>
          ${perspectiveRows}
          <tr style="background:#f8fafc;font-weight:bold;">
            <td colspan="3" style="text-align:right;">TOTAL BALANCED SCORECARD</td>
            <td style="text-align:right;">${formatBscNumber(scorecard.perspectives.reduce((s, p) => s + p.weightPct, 0), 0)}%</td>
            <td style="text-align:right;">—</td>
            <td style="text-align:right;color:#065f46;">${formatBscNumber(scorecard.totalScore, 2)}</td>
            <td style="text-align:center;">${escapeHtml(scorecard.overallPredicate)}</td>
          </tr>
        </tbody>
      </table>

      <h3 class="sec">II. Matriks Sasaran Strategis & Indikator Kinerja (4 Perspektif)</h3>
      ${strategyMapSections}

      <div class="page-break"></div>
      <h3 class="sec">III. Daftar Inisiatif Strategis & Program Kerja Terkait</h3>
      <table>
        <thead>
          <tr>
            <th style="width:6%;text-align:center;">Kode</th>
            <th style="width:27%;">Program / Inisiatif Strategis</th>
            <th style="width:13%;">Sasaran</th>
            <th style="width:13%;">Unit PIC</th>
            <th style="width:9%;">Kode RKA</th>
            <th style="width:11%;text-align:right;">Anggaran</th>
            <th style="width:10%;text-align:center;">Jadwal</th>
            <th style="width:5%;text-align:right;">Prog.</th>
            <th style="width:6%;text-align:center;">Status</th>
          </tr>
        </thead>
        <tbody>
          ${
            initiativeRows ||
            '<tr><td colspan="9" style="text-align:center;color:#64748b;">Belum ada inisiatif strategis yang tercatat.</td></tr>'
          }
          <tr style="background:#f8fafc;font-weight:bold;">
            <td colspan="5" style="text-align:right;">TOTAL ESTIMASI ANGGARAN INISIATIF STRATEGIS</td>
            <td style="text-align:right;">${escapeHtml(formatBscCurrency(totalBudget))}</td>
            <td colspan="3"></td>
          </tr>
        </tbody>
      </table>

      <table class="sign-grid">
        <tr>
          <td>
            Lubuk Sikaping, ${escapeHtml(todayFormatted)}<br/>
            Mengetahui / Mengesahkan,<br/>
            <strong>${escapeHtml(scorecard.approvedTitle || 'Direktur')}</strong>
            <div class="sign-space"></div>
            <strong><u>${escapeHtml(scorecard.approvedBy || '........................................')}</u></strong>
          </td>
          <td>
            Lubuk Sikaping, ${escapeHtml(todayFormatted)}<br/>
            Disusun / Diverifikasi Oleh,<br/>
            <strong>${escapeHtml(scorecard.preparedTitle || 'Kepala Satuan Pengawasan Intern (SPI)')}</strong>
            <div class="sign-space"></div>
            <strong><u>${escapeHtml(scorecard.preparedBy || '........................................')}</u></strong>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;
}

/**
 * Print / Save as PDF via hidden iframe (complies with iframe-safe constraint; never uses window.open).
 */
export function exportBscToPrintPdf(
  scorecard: BscScorecard,
  branding?: BscExportBranding
): void {
  const html = buildBscReportHtml(scorecard, branding);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const cleanup = () => {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  };

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    cleanup();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(cleanup, 1500);
    }
  };

  if (iframe.contentWindow) {
    iframe.contentWindow.onafterprint = cleanup;
  }
  window.setTimeout(triggerPrint, 350);
}

/**
 * Download formatted Word (.doc) report.
 */
export function exportBscToWord(
  scorecard: BscScorecard,
  branding?: BscExportBranding
): void {
  const html = buildBscReportHtml(scorecard, branding);
  const wordContent = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:w="urn:schemas-microsoft-com:office:word"
          xmlns="http://www.w3.org/TR/REC-html40">
      ${html.replace(/^[\s\S]*?<head>/i, '<head>')}
    </html>
  `;
  const blob = new Blob(['\ufeff', wordContent], {
    type: 'application/msword;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = scorecard.id.replace(/[^a-zA-Z0-9_-]/g, '_');
  a.href = url;
  a.download = `Balanced_Scorecard_${safeName}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Download multi-sheet Excel (.xlsx) workbook.
 */
export function exportBscToExcel(scorecard: BscScorecard): void {
  const wb = XLSX.utils.book_new();
  const objectivesById = new Map(scorecard.objectives.map((o) => [o.id, o]));

  // Sheet 1: Ringkasan BSC
  const summaryRows: (string | number)[][] = [
    ['BALANCED SCORECARD KORPORAT — PERUMDA AIR MINUM TIRTA SAIYO KABUPATEN PASAMAN'],
    ['Judul Dokumen', scorecard.title],
    ['Periode', scorecard.periodLabel],
    ['Horizon Strategis', scorecard.strategicHorizon],
    ['Status Pengesahan', scorecard.approvalStatus],
    ['Skor Total BSC', scorecard.totalScore],
    ['Predikat', scorecard.overallPredicate],
    ['Visi', scorecard.vision],
    ['Misi', scorecard.mission.map((m, i) => `${i + 1}. ${m}`).join(' | ')],
    [],
    ['No', 'Perspektif', 'Bobot (%)', 'Skor (0-100)', 'Kontribusi Tertimbang', 'Status'],
    ...scorecard.perspectives.map((p, idx) => [
      idx + 1,
      p.name,
      p.weightPct,
      p.computedScore,
      p.weightedContribution,
      trafficLightLabel(p.status),
    ]),
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan BSC');

  // Sheet 2: Sasaran Strategis
  const objRows = scorecard.objectives.map((o) => ({
    Kode: o.code,
    Perspektif: BSC_PERSPECTIVE_SHORT_LABELS[o.perspectiveId],
    'Sasaran Strategis': o.title,
    'Tema Strategis': o.strategicTheme,
    'Unit Pemilik': o.ownerUnitName,
    'Pendorong Sebab-Akibat': o.causalParentIds
      .map((id) => objectivesById.get(id)?.code)
      .filter(Boolean)
      .join(', '),
    'Bobot (%)': o.weightPct,
    Skor: o.computedScore,
    Status: trafficLightLabel(o.status),
    Keterangan: o.description,
  }));
  const wsObj = XLSX.utils.json_to_sheet(objRows);
  XLSX.utils.book_append_sheet(wb, wsObj, 'Sasaran Strategis');

  // Sheet 3: Indikator Ukuran
  const measureRows = scorecard.measures.map((m) => {
    const obj = objectivesById.get(m.objectiveId);
    return {
      Kode: m.code,
      'Kode Sasaran': obj?.code || '',
      Perspektif: BSC_PERSPECTIVE_SHORT_LABELS[m.perspectiveId],
      'Indikator Ukuran (KPI)': m.name,
      Rumus: m.formula,
      Polaritas: polarityLabel(m.polarity),
      'Bobot (%)': m.weightPct,
      Baseline: m.baseline,
      Target: m.target,
      Realisasi: m.actual ?? '',
      Satuan: m.unit,
      'Capaian (%)': m.achievementPct,
      'Skor (0-100)': m.score,
      Status: trafficLightLabel(m.status),
      'Sumber Data': m.dataSource,
      'Unit Pemilik': m.ownerUnitName,
      Catatan: m.notes,
    };
  });
  const wsMeasures = XLSX.utils.json_to_sheet(measureRows);
  XLSX.utils.book_append_sheet(wb, wsMeasures, 'Indikator Ukuran');

  // Sheet 4: Inisiatif Strategis
  const initRows = scorecard.initiatives.map((init) => {
    const obj = objectivesById.get(init.objectiveId);
    return {
      Kode: init.code,
      'Kode Sasaran': obj?.code || '',
      Perspektif: BSC_PERSPECTIVE_SHORT_LABELS[init.perspectiveId],
      'Program / Inisiatif Strategis': init.title,
      'Unit PIC': init.picUnit,
      'Kode RKA': init.rkaLinkCode,
      'Estimasi Anggaran (Rp)': init.budgetEstimate,
      Mulai: init.startDate,
      Selesai: init.endDate,
      'Progres (%)': init.progressPct,
      Status: init.status,
      Keluaran: init.deliverable,
    };
  });
  const wsInit = XLSX.utils.json_to_sheet(initRows);
  XLSX.utils.book_append_sheet(wb, wsInit, 'Inisiatif Strategis');

  const safeName = scorecard.id.replace(/[^a-zA-Z0-9_-]/g, '_');
  XLSX.writeFile(wb, `Balanced_Scorecard_${safeName}.xlsx`);
}
