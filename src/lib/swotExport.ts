import * as XLSX from 'xlsx';
import {
  SWOT_ASPECT_META,
  SwotAnalysisResult,
  SwotFactor,
  SwotQuadrant,
  TowsStrategyType,
} from '../types/swot';

function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtNum(val: number, digits = 2): string {
  if (!Number.isFinite(val)) return '0,00';
  return val.toLocaleString('id-ID', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

function fmtSigned(val: number, digits = 2): string {
  const prefix = val > 0 ? '+' : '';
  return `${prefix}${fmtNum(val, digits)}`;
}

const QUADRANT_LABELS: Record<SwotQuadrant, string> = {
  S: 'Kekuatan (Strengths)',
  W: 'Kelemahan (Weaknesses)',
  O: 'Peluang (Opportunities)',
  T: 'Ancaman (Threats)',
};

const TOWS_TITLES: Record<TowsStrategyType, string> = {
  SO: 'Strategi SO (Agresif — Optimalkan Kekuatan untuk Meraih Peluang)',
  WO: 'Strategi WO (Pembenahan — Atasi Kelemahan dengan Memanfaatkan Peluang)',
  ST: 'Strategi ST (Diversifikasi — Gunakan Kekuatan untuk Menangkal Ancaman)',
  WT: 'Strategi WT (Defensif — Minimalkan Kelemahan dan Hindari Ancaman)',
};

function buildQuadrantSvgHtml(result: SwotAnalysisResult): string {
  const w = 360;
  const h = 280;
  const padL = 44;
  const padR = 24;
  const padT = 26;
  const padB = 34;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const cx = padL + plotW / 2;
  const cy = padT + plotH / 2;
  const maxAxis = 4;

  const clampedX = Math.max(-maxAxis, Math.min(maxAxis, result.axisX));
  const clampedY = Math.max(-maxAxis, Math.min(maxAxis, result.axisY));
  const px = cx + (clampedX / maxAxis) * (plotW / 2);
  const py = cy - (clampedY / maxAxis) * (plotH / 2);

  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block;margin:0 auto;font-family:Arial,sans-serif;">
      <rect x="${cx}" y="${padT}" width="${plotW / 2}" height="${plotH / 2}" fill="#ecfdf5" />
      <rect x="${cx}" y="${cy}" width="${plotW / 2}" height="${plotH / 2}" fill="#fffbeb" />
      <rect x="${padL}" y="${padT}" width="${plotW / 2}" height="${plotH / 2}" fill="#eff6ff" />
      <rect x="${padL}" y="${cy}" width="${plotW / 2}" height="${plotH / 2}" fill="#fff1f2" />
      <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="none" stroke="#94a3b8" stroke-width="1" />
      <line x1="${padL}" y1="${cy}" x2="${w - padR}" y2="${cy}" stroke="#334155" stroke-width="1.3" />
      <line x1="${cx}" y1="${padT}" x2="${cx}" y2="${h - padB}" stroke="#334155" stroke-width="1.3" />

      <text x="${cx + plotW / 4}" y="${padT + 16}" text-anchor="middle" font-size="9" font-weight="700" fill="#065f46">KUADRAN I (SO)</text>
      <text x="${cx + plotW / 4}" y="${padT + 27}" text-anchor="middle" font-size="8" fill="#047857">Agresif / Ekspansi</text>

      <text x="${cx + plotW / 4}" y="${h - padB - 18}" text-anchor="middle" font-size="9" font-weight="700" fill="#92400e">KUADRAN II (ST)</text>
      <text x="${cx + plotW / 4}" y="${h - padB - 7}" text-anchor="middle" font-size="8" fill="#b45309">Diversifikasi</text>

      <text x="${padL + plotW / 4}" y="${padT + 16}" text-anchor="middle" font-size="9" font-weight="700" fill="#1e40af">KUADRAN III (WO)</text>
      <text x="${padL + plotW / 4}" y="${padT + 27}" text-anchor="middle" font-size="8" fill="#1d4ed8">Pembenahan</text>

      <text x="${padL + plotW / 4}" y="${h - padB - 18}" text-anchor="middle" font-size="9" font-weight="700" fill="#9f1239">KUADRAN IV (WT)</text>
      <text x="${padL + plotW / 4}" y="${h - padB - 7}" text-anchor="middle" font-size="8" fill="#be123c">Defensif</text>

      <line x1="${cx}" y1="${cy}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="#0f172a" stroke-width="2" />
      <circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="5.5" fill="#047857" stroke="#ffffff" stroke-width="2" />
      <text x="${(px + (clampedX >= 0 ? -8 : 8)).toFixed(1)}" y="${(py - 9).toFixed(1)}" text-anchor="${clampedX >= 0 ? 'end' : 'start'}" font-size="9" font-weight="700" fill="#0f172a">
        (${fmtSigned(result.axisX)}, ${fmtSigned(result.axisY)})
      </text>

      <text x="${cx}" y="${h - 8}" text-anchor="middle" font-size="9" font-weight="700" fill="#334155">Sumbu X: IFAS (Kekuatan − Kelemahan)</text>
      <text x="14" y="${cy}" text-anchor="middle" font-size="9" font-weight="700" fill="#334155" transform="rotate(-90 14 ${cy})">Sumbu Y: EFAS (Peluang − Ancaman)</text>
    </svg>
  `;
}

function buildFactorTableRows(factors: SwotFactor[]): string {
  if (factors.length === 0) {
    return `<tr><td colspan="7" style="text-align:center;color:#64748b;padding:8px;">Tidak ada faktor pada kelompok ini.</td></tr>`;
  }
  return factors
    .map(
      (f, idx) => `
      <tr>
        <td style="text-align:center;">${idx + 1}</td>
        <td>
          <strong>${escapeHtml(f.title)}</strong><br/>
          <span style="color:#475569;font-size:9px;">${escapeHtml(f.description)}</span>
        </td>
        <td>${escapeHtml(SWOT_ASPECT_META[f.aspectId]?.shortLabel || f.aspectLabel)}</td>
        <td>${escapeHtml(f.metricLabel)}: <strong>${escapeHtml(f.metricValue)}</strong></td>
        <td style="text-align:right;">${fmtNum(f.weight, 3)}</td>
        <td style="text-align:center;">${f.rating}</td>
        <td style="text-align:right;font-weight:700;">${fmtNum(f.weightedScore, 2)}</td>
      </tr>
    `
    )
    .join('');
}

export function printSwotReportPdf(
  result: SwotAnalysisResult,
  institutionName = 'Perumda Air Minum Tirta Saiyo Kabupaten Pasaman',
  generatedBy = 'Kepala Satuan Pengawasan Intern (SPI)'
): void {
  const sFactors = result.factors.filter((f) => f.quadrant === 'S');
  const wFactors = result.factors.filter((f) => f.quadrant === 'W');
  const oFactors = result.factors.filter((f) => f.quadrant === 'O');
  const tFactors = result.factors.filter((f) => f.quadrant === 'T');

  const todayFormatted = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const yearLabel = result.year === 0 ? 'Semua Tahun' : `Tahun Buku ${result.year}`;

  const towsSections = (['SO', 'WO', 'ST', 'WT'] as TowsStrategyType[])
    .map((type) => {
      const items = result.towsStrategies.filter((t) => t.type === type);
      const rows = items
        .map(
          (item) => `
          <tr>
            <td style="font-weight:700;text-align:center;">${escapeHtml(item.code)}</td>
            <td>
              <strong>${escapeHtml(item.title)}</strong><br/>
              <span style="color:#475569;font-size:9px;">${escapeHtml(item.rationale)}</span>
              <ol style="margin:4px 0 0 14px;padding:0;font-size:9px;">
                ${item.actionSteps.map((st) => `<li>${escapeHtml(st)}</li>`).join('')}
              </ol>
            </td>
            <td style="text-align:center;">${escapeHtml(item.priority)}</td>
            <td>${escapeHtml(item.ownerUnit)}</td>
          </tr>
        `
        )
        .join('');
      return `
        <h4 style="margin:12px 0 4px 0;font-size:10.5px;color:#0f172a;">${escapeHtml(TOWS_TITLES[type])}</h4>
        <table>
          <thead>
            <tr>
              <th style="width:8%;">Kode</th>
              <th style="width:58%;">Strategi & Rencana Aksi</th>
              <th style="width:15%;">Prioritas</th>
              <th style="width:19%;">Penanggung Jawab</th>
            </tr>
          </thead>
          <tbody>
            ${rows || '<tr><td colspan="4" style="text-align:center;color:#64748b;">Belum ada strategi.</td></tr>'}
          </tbody>
        </table>
      `;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>Laporan Analisa SWOT Terpadu - ${escapeHtml(institutionName)}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm 14mm 16mm 14mm; }
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; color: #0f172a; font-size: 10px; line-height: 1.45; margin: 0; }
    .kop { border-bottom: 2.5px solid #0f172a; padding-bottom: 8px; margin-bottom: 12px; text-align: center; }
    .kop h1 { margin: 0; font-size: 13.5px; text-transform: uppercase; letter-spacing: 0.4px; }
    .kop h2 { margin: 2px 0 0 0; font-size: 11px; font-weight: 700; color: #047857; }
    .kop p { margin: 3px 0 0 0; font-size: 9px; color: #475569; }
    .meta-grid { display: table; width: 100%; border-collapse: collapse; margin-bottom: 10px; }
    .meta-cell { display: table-cell; width: 25%; border: 1px solid #cbd5e1; padding: 6px 8px; vertical-align: top; }
    .meta-label { font-size: 8.5px; text-transform: uppercase; color: #64748b; font-weight: 700; }
    .meta-val { font-size: 12px; font-weight: 700; color: #0f172a; margin-top: 2px; }
    .meta-sub { font-size: 8.5px; color: #475569; margin-top: 2px; }
    h3 { font-size: 11px; text-transform: uppercase; border-bottom: 1px solid #cbd5e1; padding-bottom: 3px; margin: 14px 0 6px 0; color: #0f172a; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 6px; vertical-align: top; font-size: 9.5px; }
    th { background: #f1f5f9; font-weight: 700; text-align: left; color: #0f172a; }
    .two-col { display: table; width: 100%; margin-bottom: 10px; }
    .col-left { display: table-cell; width: 52%; vertical-align: top; padding-right: 10px; }
    .col-right { display: table-cell; width: 48%; vertical-align: top; }
    .box { border: 1px solid #cbd5e1; padding: 8px 10px; background: #f8fafc; }
    .page-break { page-break-before: always; }
    .sig-grid { display: table; width: 100%; margin-top: 24px; page-break-inside: avoid; }
    .sig-cell { display: table-cell; width: 50%; text-align: center; vertical-align: top; }
    .sig-space { height: 54px; }
  </style>
</head>
<body>
  <div class="kop">
    <h1>${escapeHtml(institutionName)}</h1>
    <h2>SATUAN PENGAWASAN INTERN (SPI) — LAPORAN ANALISA SWOT TERPADU LINTAS 11 ASPEK</h2>
    <p>Periode: ${escapeHtml(yearLabel)} · Cakupan Unit: ${escapeHtml(result.unitScopeLabel)} · Tanggal Cetak: ${escapeHtml(todayFormatted)}</p>
  </div>

  <div class="meta-grid">
    <div class="meta-cell">
      <div class="meta-label">Posisi Kuadran Strategi</div>
      <div class="meta-val">${escapeHtml(result.quadrantCode)} — ${escapeHtml(result.quadrantStrategyMode)}</div>
      <div class="meta-sub">Koordinat X: ${fmtSigned(result.axisX)} · Y: ${fmtSigned(result.axisY)}</div>
    </div>
    <div class="meta-cell">
      <div class="meta-label">Skor Internal (IFAS)</div>
      <div class="meta-val">${fmtNum(result.ifasTotalScore, 2)}</div>
      <div class="meta-sub">Kekuatan ${fmtNum(result.strengthScore, 2)} · Kelemahan ${fmtNum(result.weaknessScore, 2)}</div>
    </div>
    <div class="meta-cell">
      <div class="meta-label">Skor Eksternal (EFAS)</div>
      <div class="meta-val">${fmtNum(result.efasTotalScore, 2)}</div>
      <div class="meta-sub">Peluang ${fmtNum(result.opportunityScore, 2)} · Ancaman ${fmtNum(result.threatScore, 2)}</div>
    </div>
    <div class="meta-cell">
      <div class="meta-label">Indeks Kesiapan & Cakupan</div>
      <div class="meta-val">${result.overallReadinessScore}%</div>
      <div class="meta-sub">${result.activeAspectsCount}/${result.totalAspectsCount} Aspek Aktif · ${result.totalRecordsAnalyzed.toLocaleString('id-ID')} Data</div>
    </div>
  </div>

  <h3>1. Posisi Diagram Cartesius & Arahan Strategis</h3>
  <div class="two-col">
    <div class="col-left">
      ${buildQuadrantSvgHtml(result)}
    </div>
    <div class="col-right">
      <div class="box">
        <div style="font-size:9px;font-weight:700;color:#047857;text-transform:uppercase;">${escapeHtml(result.quadrantCode)} · ${escapeHtml(result.quadrantTitle)}</div>
        <p style="margin:6px 0 8px 0;text-align:justify;">${escapeHtml(result.quadrantRecommendation)}</p>
        <div style="font-size:9px;color:#334155;">
          <strong>Distribusi Faktor:</strong>
          Kekuatan (${sFactors.length}) · Kelemahan (${wFactors.length}) · Peluang (${oFactors.length}) · Ancaman (${tFactors.length})
        </div>
        ${
          result.executiveNotes
            ? `<div style="margin-top:8px;padding-top:8px;border-top:1px solid #cbd5e1;">
                <div style="font-size:9px;font-weight:700;color:#0f172a;">Catatan Eksekutif SPI:</div>
                <p style="margin:3px 0 0 0;text-align:justify;">${escapeHtml(result.executiveNotes)}</p>
              </div>`
            : ''
        }
      </div>
    </div>
  </div>

  <h3>2. Ringkasan Kesehatan 11 Aspek Operasional & Tata Kelola</h3>
  <table>
    <thead>
      <tr>
        <th style="width:4%;text-align:center;">No</th>
        <th style="width:24%;">Aspek Evaluasi</th>
        <th style="width:12%;text-align:center;">Status</th>
        <th style="width:8%;text-align:right;">Indeks</th>
        <th style="width:20%;">Metrik Utama</th>
        <th style="width:10%;text-align:center;">S/W/O/T</th>
        <th style="width:22%;">Ringkasan Kondisi</th>
      </tr>
    </thead>
    <tbody>
      ${result.aspects
        .map(
          (a, idx) => `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td><strong>${escapeHtml(a.label)}</strong></td>
            <td style="text-align:center;">${escapeHtml(a.status)}</td>
            <td style="text-align:right;font-weight:700;">${a.healthScore}</td>
            <td>${escapeHtml(a.primaryMetricLabel)}: <strong>${escapeHtml(a.primaryMetricValue)}</strong><br/><span style="color:#64748b;font-size:8.5px;">${escapeHtml(a.secondaryMetricText)}</span></td>
            <td style="text-align:center;">${a.counts.S}/${a.counts.W}/${a.counts.O}/${a.counts.T}</td>
            <td>${escapeHtml(a.keySummary)}</td>
          </tr>
        `
        )
        .join('')}
    </tbody>
  </table>

  <div class="page-break"></div>
  <h3>3. Evaluasi Faktor Internal — Matriks IFAS (Kekuatan & Kelemahan)</h3>
  <h4 style="margin:6px 0 4px 0;font-size:10px;color:#065f46;">A. ${QUADRANT_LABELS.S} (Skor: ${fmtNum(result.strengthScore, 2)})</h4>
  <table>
    <thead>
      <tr>
        <th style="width:4%;text-align:center;">No</th>
        <th style="width:39%;">Faktor Strategis</th>
        <th style="width:14%;">Aspek</th>
        <th style="width:21%;">Bukti / Metrik</th>
        <th style="width:8%;text-align:right;">Bobot</th>
        <th style="width:6%;text-align:center;">Rating</th>
        <th style="width:8%;text-align:right;">Skor</th>
      </tr>
    </thead>
    <tbody>${buildFactorTableRows(sFactors)}</tbody>
  </table>

  <h4 style="margin:10px 0 4px 0;font-size:10px;color:#9f1239;">B. ${QUADRANT_LABELS.W} (Skor: ${fmtNum(result.weaknessScore, 2)})</h4>
  <table>
    <thead>
      <tr>
        <th style="width:4%;text-align:center;">No</th>
        <th style="width:39%;">Faktor Strategis</th>
        <th style="width:14%;">Aspek</th>
        <th style="width:21%;">Bukti / Metrik</th>
        <th style="width:8%;text-align:right;">Bobot</th>
        <th style="width:6%;text-align:center;">Rating</th>
        <th style="width:8%;text-align:right;">Skor</th>
      </tr>
    </thead>
    <tbody>${buildFactorTableRows(wFactors)}</tbody>
    <tfoot>
      <tr style="background:#f1f5f9;font-weight:700;">
        <td colspan="4">TOTAL IFAS (S + W = ${fmtNum(result.ifasTotalScore, 2)} · Selisih Sumbu X = S − W)</td>
        <td style="text-align:right;">1,000</td>
        <td style="text-align:center;">—</td>
        <td style="text-align:right;">${fmtSigned(result.axisX, 2)}</td>
      </tr>
    </tfoot>
  </table>

  <h3>4. Evaluasi Faktor Eksternal — Matriks EFAS (Peluang & Ancaman)</h3>
  <h4 style="margin:6px 0 4px 0;font-size:10px;color:#1e40af;">C. ${QUADRANT_LABELS.O} (Skor: ${fmtNum(result.opportunityScore, 2)})</h4>
  <table>
    <thead>
      <tr>
        <th style="width:4%;text-align:center;">No</th>
        <th style="width:39%;">Faktor Strategis</th>
        <th style="width:14%;">Aspek</th>
        <th style="width:21%;">Bukti / Metrik</th>
        <th style="width:8%;text-align:right;">Bobot</th>
        <th style="width:6%;text-align:center;">Rating</th>
        <th style="width:8%;text-align:right;">Skor</th>
      </tr>
    </thead>
    <tbody>${buildFactorTableRows(oFactors)}</tbody>
  </table>

  <h4 style="margin:10px 0 4px 0;font-size:10px;color:#92400e;">D. ${QUADRANT_LABELS.T} (Skor: ${fmtNum(result.threatScore, 2)})</h4>
  <table>
    <thead>
      <tr>
        <th style="width:4%;text-align:center;">No</th>
        <th style="width:39%;">Faktor Strategis</th>
        <th style="width:14%;">Aspek</th>
        <th style="width:21%;">Bukti / Metrik</th>
        <th style="width:8%;text-align:right;">Bobot</th>
        <th style="width:6%;text-align:center;">Rating</th>
        <th style="width:8%;text-align:right;">Skor</th>
      </tr>
    </thead>
    <tbody>${buildFactorTableRows(tFactors)}</tbody>
    <tfoot>
      <tr style="background:#f1f5f9;font-weight:700;">
        <td colspan="4">TOTAL EFAS (O + T = ${fmtNum(result.efasTotalScore, 2)} · Selisih Sumbu Y = O − T)</td>
        <td style="text-align:right;">1,000</td>
        <td style="text-align:center;">—</td>
        <td style="text-align:right;">${fmtSigned(result.axisY, 2)}</td>
      </tr>
    </tfoot>
  </table>

  <div class="page-break"></div>
  <h3>5. Matriks Strategi TOWS (SO, WO, ST, WT)</h3>
  ${towsSections}

  <div class="sig-grid">
    <div class="sig-cell">
      <div>Mengetahui / Menyetujui,</div>
      <div style="font-weight:700;">Direktur ${escapeHtml(institutionName)}</div>
      <div class="sig-space"></div>
      <div style="font-weight:700;text-decoration:underline;">( ................................................ )</div>
    </div>
    <div class="sig-cell">
      <div>Lubuk Sikaping, ${escapeHtml(todayFormatted)}</div>
      <div style="font-weight:700;">Disusun oleh, Kepala Satuan Pengawasan Intern (SPI)</div>
      <div class="sig-space"></div>
      <div style="font-weight:700;text-decoration:underline;">${escapeHtml(generatedBy)}</div>
    </div>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const iframeDoc = iframe.contentWindow?.document;
  if (!iframeDoc) {
    document.body.removeChild(iframe);
    return;
  }

  iframeDoc.open();
  iframeDoc.write(html);
  iframeDoc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 1500);
    }
  }, 250);
}

export function exportSwotToExcel(result: SwotAnalysisResult): void {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Ringkasan & Kuadran
  const summaryRows = [
    ['LAPORAN ANALISA SWOT TERPADU LINTAS 11 ASPEK'],
    ['Instansi', 'Perumda Air Minum Tirta Saiyo Kabupaten Pasaman'],
    ['Periode', result.year === 0 ? 'Semua Tahun' : `Tahun Buku ${result.year}`],
    ['Cakupan Unit', result.unitScopeLabel],
    ['Tanggal Analisa', new Date(result.analyzedAt).toLocaleString('id-ID')],
    [],
    ['RINGKASAN KUANTITATIF IFAS & EFAS', 'Nilai'],
    ['Skor Kekuatan (Strengths / S)', result.strengthScore],
    ['Skor Kelemahan (Weaknesses / W)', result.weaknessScore],
    ['Total Skor IFAS (S + W)', result.ifasTotalScore],
    ['Koordinat Sumbu X (S - W)', result.axisX],
    ['Skor Peluang (Opportunities / O)', result.opportunityScore],
    ['Skor Ancaman (Threats / T)', result.threatScore],
    ['Total Skor EFAS (O + T)', result.efasTotalScore],
    ['Koordinat Sumbu Y (O - T)', result.axisY],
    [],
    ['POSISI KUADRAN STRATEGI'],
    ['Kuadran', `${result.quadrantCode} — ${result.quadrantTitle}`],
    ['Mode Strategi', result.quadrantStrategyMode],
    ['Rekomendasi Utama', result.quadrantRecommendation],
    ['Indeks Kesiapan Keseluruhan (%)', result.overallReadinessScore],
    ['Aspek Aktif', `${result.activeAspectsCount} dari ${result.totalAspectsCount}`],
    ['Total Data Dianalisis', result.totalRecordsAnalyzed],
    ['Catatan Eksekutif SPI', result.executiveNotes || '-'],
  ];
  const wsSummary = XLSX.utils.aoa_to_sheet(summaryRows);
  wsSummary['!cols'] = [{ wch: 36 }, { wch: 72 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan & Kuadran');

  // Sheet 2: IFAS & EFAS (SWOT)
  const factorHeader = [
    'Kelompok',
    'Matriks',
    'Aspek',
    'Judul Faktor',
    'Uraian Bukti / Kondisi',
    'Label Metrik',
    'Nilai Metrik',
    'Bobot Relatif (1-10)',
    'Bobot Normal',
    'Rating (1-4)',
    'Skor Tertimbang',
    'Prioritas',
    'Sumber',
  ];
  const factorRows = result.factors.map((f) => [
    QUADRANT_LABELS[f.quadrant],
    f.quadrant === 'S' || f.quadrant === 'W' ? 'IFAS (Internal)' : 'EFAS (Eksternal)',
    f.aspectLabel,
    f.title,
    f.description,
    f.metricLabel,
    f.metricValue,
    f.rawWeight,
    f.weight,
    f.rating,
    f.weightedScore,
    f.priority,
    f.isAuto ? 'Otomatis Sistem' : 'Input Manual SPI',
  ]);
  const wsFactors = XLSX.utils.aoa_to_sheet([factorHeader, ...factorRows]);
  wsFactors['!cols'] = [
    { wch: 24 },
    { wch: 16 },
    { wch: 28 },
    { wch: 34 },
    { wch: 52 },
    { wch: 22 },
    { wch: 18 },
    { wch: 16 },
    { wch: 14 },
    { wch: 12 },
    { wch: 16 },
    { wch: 12 },
    { wch: 16 },
  ];
  XLSX.utils.book_append_sheet(wb, wsFactors, 'IFAS & EFAS (SWOT)');

  // Sheet 3: Kesehatan 11 Aspek
  const aspectHeader = [
    'No',
    'Aspek Evaluasi',
    'Status',
    'Indeks Kesehatan (0-100)',
    'Jumlah Data',
    'Metrik Utama',
    'Nilai Metrik',
    'Keterangan Tambahan',
    'Kekuatan (S)',
    'Kelemahan (W)',
    'Peluang (O)',
    'Ancaman (T)',
    'Ringkasan Diagnosa',
  ];
  const aspectRows = result.aspects.map((a, idx) => [
    idx + 1,
    a.label,
    a.status,
    a.healthScore,
    a.recordCount,
    a.primaryMetricLabel,
    a.primaryMetricValue,
    a.secondaryMetricText,
    a.counts.S,
    a.counts.W,
    a.counts.O,
    a.counts.T,
    a.keySummary,
  ]);
  const wsAspects = XLSX.utils.aoa_to_sheet([aspectHeader, ...aspectRows]);
  wsAspects['!cols'] = [
    { wch: 5 },
    { wch: 34 },
    { wch: 16 },
    { wch: 20 },
    { wch: 12 },
    { wch: 24 },
    { wch: 18 },
    { wch: 32 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 48 },
  ];
  XLSX.utils.book_append_sheet(wb, wsAspects, 'Kesehatan 11 Aspek');

  // Sheet 4: Matriks Strategi TOWS
  const towsHeader = [
    'Tipe',
    'Kode',
    'Judul Strategi',
    'Rasional',
    'Langkah Aksi Konkret',
    'Prioritas',
    'Unit Penanggung Jawab',
  ];
  const towsRows = result.towsStrategies.map((t) => [
    t.type,
    t.code,
    t.title,
    t.rationale,
    t.actionSteps.map((s, i) => `${i + 1}. ${s}`).join('\n'),
    t.priority,
    t.ownerUnit,
  ]);
  const wsTows = XLSX.utils.aoa_to_sheet([towsHeader, ...towsRows]);
  wsTows['!cols'] = [
    { wch: 8 },
    { wch: 10 },
    { wch: 36 },
    { wch: 44 },
    { wch: 56 },
    { wch: 22 },
    { wch: 30 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTows, 'Matriks Strategi TOWS');

  const suffix = result.year === 0 ? 'Semua_Tahun' : String(result.year);
  XLSX.writeFile(wb, `Analisa_SWOT_Terpadu_TirtaSaiyo_${suffix}.xlsx`);
}
