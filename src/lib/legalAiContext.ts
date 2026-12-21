import { LegalProductDocument } from '../types/legalProduct';
import { SOPDocument } from '../types/sop';
import { Regulation } from '../types/audit';
import {
  formatLegalProductAsPlainText,
  getLegalCategoryMeta,
} from './legalProductEngine';
import { collectTableSearchText } from './legalTableParser';

export interface LegalCorpusItem {
  id: string;
  sourceType: 'LEGAL_PRODUCT' | 'SOP' | 'REGULATION';
  category: string;
  categoryLabel: string;
  hierarchyOrder: number;
  docNumber: string;
  year: number;
  title: string;
  status: string;
  summary: string;
  fullText: string;
  keyClausesSnippet: string;
}

export interface LegalReviewRiskClause {
  clauseRef: string;
  riskLevel: 'Tinggi' | 'Sedang' | 'Rendah';
  issue: string;
  legalImpact: string;
  suggestedRevision: string;
}

export interface LegalReviewCrossRef {
  refDocId: string;
  refDocNumber: string;
  refDocTitle: string;
  refCategory: string;
  relationType:
    | 'Dasar Hukum / Selaras'
    | 'Tumpang Tindih / Duplikasi'
    | 'Potensi Bertentangan'
    | 'Perlu Diselaraskan / Turunan'
    | 'Rujukan SOP Terkait';
  analysisNote: string;
}

export interface LegalAiReviewResult {
  overallComplianceScore: number;
  complianceVerdict:
    | 'Selaras & Memadai'
    | 'Perlu Penyesuaian Minor'
    | 'Perlu Revisi Substansial'
    | 'Berpotensi Bertentangan';
  executiveSummary: string;
  hierarchyAndConsistencyAnalysis: string;
  riskArticles: LegalReviewRiskClause[];
  crossReferences: LegalReviewCrossRef[];
  spipAndGovernanceNotes: string;
  recommendations: string[];
  aiModel?: string;
}

export type AuditReportAiType =
  | 'LHA'
  | 'SPI_PERIODIC'
  | 'FINANCIAL_PERFORMANCE'
  | 'WBS_RESULT'
  | 'INVESTIGATION'
  | 'EVKIN_SPI';

export interface AuditLegalComplianceMapping {
  docId: string;
  docNumber: string;
  docTitle: string;
  docType: string;
  relevantClause: string;
  auditRelevance: string;
  complianceStatus:
    | 'Patuh'
    | 'Perlu Perhatian'
    | 'Indikasi Penyimpangan'
    | 'Acuan Kriteria';
  recommendation: string;
}

export interface AuditLegalAiResult {
  legalBasisNarrative: string;
  complianceMapping: AuditLegalComplianceMapping[];
  enrichedAnalysis: string;
  strategicRecommendations: string;
  executiveSummaryAddition: string;
  citedDocCount: number;
  aiModel?: string;
}

export interface InDocMatchItem {
  index: number;
  sectionLabel: string;
  snippet: string;
  matchedWord: string;
}

function truncateText(text: string, maxLen: number): string {
  const clean = String(text || '').replace(/\s+\n/g, '\n').trim();
  if (clean.length <= maxLen) return clean;
  return clean.slice(0, maxLen).trimEnd() + '\n...[terpotong]';
}

export function buildSopPlainText(sop: SOPDocument): string {
  const lines: string[] = [];
  lines.push(`SOP NOMOR: ${sop.sopNumber}`);
  lines.push(`JUDUL SOP: ${sop.title}`);
  lines.push(`KELOMPOK: ${sop.group} | UNIT PEMILIK: ${sop.ownerUnit} | STATUS: ${sop.status}`);
  if (sop.summaryObjective) lines.push(`TUJUAN: ${sop.summaryObjective}`);
  if (sop.legalBasis?.length) {
    lines.push(`DASAR HUKUM:\n${sop.legalBasis.map((b, i) => `${i + 1}. ${b}`).join('\n')}`);
  }
  if (sop.relatedSops?.length) {
    lines.push(`KETERKAITAN:\n${sop.relatedSops.map((b, i) => `${i + 1}. ${b}`).join('\n')}`);
  }
  if (sop.warnings) lines.push(`PERINGATAN: ${sop.warnings}`);
  if (sop.steps?.length) {
    lines.push('PROSEDUR / LANGKAH KERJA:');
    sop.steps.forEach((st, idx) => {
      lines.push(
        `Langkah ${st.stepNumber || idx + 1}: ${st.activity} (Waktu: ${st.mutuBaku?.waktu || '-'}, Output: ${st.mutuBaku?.output || '-'}, Kelengkapan: ${st.mutuBaku?.kelengkapan || '-'})`
      );
    });
  }
  return lines.join('\n');
}

export function buildLegalCorpus(
  legalProducts: LegalProductDocument[],
  sopDocs: SOPDocument[],
  regulations: Regulation[] = []
): LegalCorpusItem[] {
  const items: LegalCorpusItem[] = [];
  const seenSopIds = new Set<string>();

  for (const doc of legalProducts) {
    if (doc.sourceSopId) {
      seenSopIds.add(doc.sourceSopId);
    }
    const meta = getLegalCategoryMeta(doc.category);
    const fullText = formatLegalProductAsPlainText(doc);
    const displayNum = doc.numberLineDisplay || doc.docNumber || `Dokumen ${doc.year || ''}`.trim();
    const displayTitle =
      doc.structureMode === 'TEKS_ASLI'
        ? doc.titleSubject
        : `${doc.documentHeading} ${displayNum} tentang ${doc.titleSubject}`.trim();

    items.push({
      id: doc.id,
      sourceType: doc.linkedSop ? 'SOP' : 'LEGAL_PRODUCT',
      category: doc.category,
      categoryLabel: doc.linkedSop ? 'SOP (PermenPAN-RB 35/2012)' : meta.label,
      hierarchyOrder: doc.linkedSop ? 9 : meta.order,
      docNumber: doc.docNumber || doc.numberLineDisplay || '-',
      year: doc.year || new Date().getFullYear(),
      title: displayTitle,
      status: doc.status || 'Draft',
      summary: doc.summaryNote || doc.menetapkanText || doc.titleSubject,
      fullText,
      keyClausesSnippet: truncateText(fullText, 3800),
    });
  }

  for (const sop of sopDocs) {
    if (seenSopIds.has(sop.id)) continue;
    const fullText = buildSopPlainText(sop);
    const yearMatch = (sop.effectiveDate || sop.createdAt || '').match(/\d{4}/);
    const year = yearMatch ? parseInt(yearMatch[0], 10) : new Date().getFullYear();
    items.push({
      id: `sop-legal-${sop.id}`,
      sourceType: 'SOP',
      category: 'SOP',
      categoryLabel: `SOP (${sop.group || 'Operasional'})`,
      hierarchyOrder: 9,
      docNumber: sop.sopNumber || '-',
      year,
      title: `SOP ${sop.sopNumber} - ${sop.title}`,
      status: sop.status || 'Berlaku / Disahkan',
      summary: sop.summaryObjective || sop.title,
      fullText,
      keyClausesSnippet: truncateText(fullText, 3200),
    });
  }

  // Include standalone regulations that aren't already mirrored from a legal_product
  const linkedLpIds = new Set(items.map((i) => i.id));
  for (const reg of regulations) {
    if (reg.linkedLegalProductId && linkedLpIds.has(reg.linkedLegalProductId)) continue;
    const fullText = [
      `${reg.regNumber} (${reg.year}) - ${reg.title}`,
      `Kategori: ${reg.category} | Status: ${reg.status}`,
      `Substansi: ${reg.about}`,
      reg.riskArticles ? `Pasal Berisiko: ${reg.riskArticles}` : '',
      reg.recommendation ? `Catatan/Rekomendasi SPI: ${reg.recommendation}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const orderMap: Record<string, number> = {
      'UU/PP/Permen': 2,
      Perdir: 7,
      'SK Direksi': 8,
      SOP: 9,
      'Standar Audit': 4,
      'Perjanjian/Kontrak': 10,
    };

    items.push({
      id: `reg-ref-${reg.id}`,
      sourceType: 'REGULATION',
      category: reg.category,
      categoryLabel: `Katalog Regulasi (${reg.category})`,
      hierarchyOrder: orderMap[reg.category] ?? 8,
      docNumber: reg.regNumber || '-',
      year: reg.year || new Date().getFullYear(),
      title: reg.title,
      status: reg.status || 'Berlaku',
      summary: reg.about || reg.title,
      fullText,
      keyClausesSnippet: truncateText(fullText, 1800),
    });
  }

  items.sort(
    (a, b) =>
      a.hierarchyOrder - b.hierarchyOrder ||
      (b.year || 0) - (a.year || 0) ||
      a.docNumber.localeCompare(b.docNumber)
  );

  return items;
}

const STOP_WORDS = new Set([
  'yang',
  'dan',
  'di',
  'ke',
  'dari',
  'pada',
  'untuk',
  'dengan',
  'atau',
  'oleh',
  'dalam',
  'atas',
  'tentang',
  'tahun',
  'nomor',
  'peraturan',
  'perusahaan',
  'daerah',
  'umum',
  'tirta',
  'saiyo',
  'pasaman',
  'kabupaten',
  'adalah',
  'serta',
  'sebagai',
  'bahwa',
  'sesuai',
  'tidak',
  'telah',
  'dapat',
  'akan',
  'belum',
  'sudah',
  'secara',
  'lain',
]);

function tokenizeForRelevance(text: string): string[] {
  return Array.from(
    new Set(
      String(text || '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !STOP_WORDS.has(w))
    )
  ).slice(0, 60);
}

export function selectRelevantLegalCorpus(
  corpus: LegalCorpusItem[],
  queryText: string,
  options?: {
    excludeId?: string;
    pinnedIds?: string[];
    maxDetailed?: number;
  }
) {
  const excludeId = options?.excludeId;
  const pinnedSet = new Set(options?.pinnedIds || []);
  const maxDetailed = options?.maxDetailed ?? 12;

  const eligible = corpus.filter((item) => item.id !== excludeId);
  const tokens = tokenizeForRelevance(queryText);

  const scored = eligible.map((item) => {
    const haystack = `${item.title} ${item.docNumber} ${item.categoryLabel} ${item.summary} ${item.fullText.slice(0, 4000)}`.toLowerCase();
    let score = 0;
    if (pinnedSet.has(item.id)) score += 1000;
    if (item.status === 'Berlaku / Disahkan' || item.status === 'Berlaku') score += 5;
    if (item.sourceType === 'LEGAL_PRODUCT' || item.sourceType === 'SOP') score += 4;
    for (const tok of tokens) {
      if (haystack.includes(tok)) {
        score += item.title.toLowerCase().includes(tok) ? 6 : 2;
      }
    }
    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score || a.item.hierarchyOrder - b.item.hierarchyOrder);

  const detailedRefs = scored.slice(0, maxDetailed).map(({ item }) => ({
    id: item.id,
    sourceType: item.sourceType,
    categoryLabel: item.categoryLabel,
    hierarchyOrder: item.hierarchyOrder,
    docNumber: item.docNumber,
    year: item.year,
    title: item.title,
    status: item.status,
    excerpt: truncateText(item.keyClausesSnippet, 2800),
  }));

  const catalogIndex = eligible.slice(0, 150).map((item) => ({
    id: item.id,
    sourceType: item.sourceType,
    categoryLabel: item.categoryLabel,
    hierarchyOrder: item.hierarchyOrder,
    docNumber: item.docNumber,
    year: item.year,
    title: item.title,
    status: item.status,
    summary: truncateText(item.summary, 220),
  }));

  return {
    totalAvailable: eligible.length,
    catalogIndex,
    detailedRefs,
  };
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function collectInDocumentSearchMatches(
  docItem: LegalProductDocument,
  rawQuery: string
): InDocMatchItem[] {
  const q = rawQuery.trim();
  if (!q) return [];
  const regex = new RegExp(escapeRegExp(q), 'gi');
  const results: InDocMatchItem[] = [];

  const scanText = (sectionLabel: string, text?: string) => {
    const src = String(text || '');
    if (!src) return;
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(src)) !== null) {
      const start = Math.max(0, m.index - 45);
      const end = Math.min(src.length, m.index + m[0].length + 55);
      const prefix = start > 0 ? '…' : '';
      const suffix = end < src.length ? '…' : '';
      const snippet = `${prefix}${src.slice(start, end).replace(/\s+/g, ' ').trim()}${suffix}`;
      results.push({
        index: results.length,
        sectionLabel,
        snippet,
        matchedWord: m[0],
      });
      if (results.length >= 400) break;
    }
  };

  if (docItem.linkedSop) {
    const sop = docItem.linkedSop;
    scanText('Identitas SOP', `${sop.sopNumber} ${sop.title} ${sop.group} ${sop.ownerUnit}`);
    scanText('Tujuan SOP', sop.summaryObjective);
    (sop.legalBasis || []).forEach((item, i) => scanText(`Dasar Hukum #${i + 1}`, item));
    (sop.executorQualifications || []).forEach((item, i) => scanText(`Kualifikasi #${i + 1}`, item));
    (sop.relatedSops || []).forEach((item, i) => scanText(`Keterkaitan #${i + 1}`, item));
    (sop.equipmentAndTools || []).forEach((item, i) => scanText(`Peralatan #${i + 1}`, item));
    scanText('Peringatan', sop.warnings);
    scanText('Pencatatan & Pendataan', sop.recordingAndFiling);
    (sop.steps || []).forEach((st, i) =>
      scanText(
        `Langkah SOP #${st.stepNumber || i + 1}`,
        `${st.activity} ${st.mutuBaku?.kelengkapan || ''} ${st.mutuBaku?.waktu || ''} ${st.mutuBaku?.output || ''} ${st.notes || ''}`
      )
    );
    return results;
  }

  if (docItem.structureMode === 'TEKS_ASLI') {
    scanText('Judul Dokumen', `${docItem.numberLineDisplay} ${docItem.titleSubject}`);
    scanText('Isi Naskah', docItem.convertedPlainText || docItem.summaryNote);
    if (docItem.plainTextTables?.length) {
      scanText('Isi Naskah (Tabel)', collectTableSearchText(docItem.plainTextTables));
    }
    (docItem.attachments || []).forEach((att, idx) => {
      const label = `Lampiran ${idx + 1}: ${att.headingTitle}`;
      scanText(label, `${att.headingTitle} ${att.introNote || ''}`);
      (att.rows || []).forEach((r) => scanText(label, `${r.label}: ${r.value}`));
      if (att.freeBodyText) scanText(label, att.freeBodyText);
      if (att.tables?.length) {
        scanText(`${label} (Tabel)`, collectTableSearchText(att.tables));
      }
    });
    return results;
  }

  scanText(
    'Judul & Kepala Naskah',
    `${docItem.documentHeading} ${docItem.institutionTitleLine} ${docItem.numberLineDisplay} ${docItem.titleSubject}`
  );
  (docItem.menimbang || []).forEach((item, i) =>
    scanText(`Konsiderans Menimbang (${String.fromCharCode(97 + i)})`, item)
  );
  if (docItem.menimbangTables?.length) {
    scanText('Konsiderans Menimbang (Tabel)', collectTableSearchText(docItem.menimbangTables));
  }
  (docItem.mengingat || []).forEach((item, i) => scanText(`Konsiderans Mengingat (${i + 1})`, item));
  if (docItem.mengingatTables?.length) {
    scanText('Konsiderans Mengingat (Tabel)', collectTableSearchText(docItem.mengingatTables));
  }
  (docItem.memperhatikan || []).forEach((item, i) =>
    scanText(`Konsiderans Memperhatikan (${i + 1})`, item)
  );
  if (docItem.memperhatikanTables?.length) {
    scanText(
      'Konsiderans Memperhatikan (Tabel)',
      collectTableSearchText(docItem.memperhatikanTables)
    );
  }
  scanText('Menetapkan', docItem.menetapkanText);
  if (docItem.menetapkanTables?.length) {
    scanText('Menetapkan (Tabel)', collectTableSearchText(docItem.menetapkanTables));
  }

  if (docItem.structureMode === 'BAB_PASAL') {
    (docItem.chapters || []).forEach((bab) => {
      scanText(`BAB ${bab.babNumber}`, `${bab.babTitle} ${bab.bagianLabel || ''}`);
      (bab.pasals || []).forEach((pasal) => {
        const label = `BAB ${bab.babNumber} · Pasal ${pasal.pasalNumber}${
          pasal.pasalTitle ? ` (${pasal.pasalTitle})` : ''
        }`;
        scanText(label, `${pasal.pasalTitle || ''} ${pasal.bodyText}`);
        if (pasal.tables?.length) {
          scanText(`${label} (Tabel)`, collectTableSearchText(pasal.tables));
        }
      });
    });
  } else {
    (docItem.dictums || []).forEach((diktum) => {
      const label = `Diktum ${diktum.label}`;
      scanText(label, `${diktum.title || ''} ${diktum.bodyText}`);
      if (diktum.tables?.length) {
        scanText(`${label} (Tabel)`, collectTableSearchText(diktum.tables));
      }
    });
  }

  (docItem.attachments || []).forEach((att, idx) => {
    const label = `Lampiran ${idx + 1}: ${att.headingTitle}`;
    scanText(label, `${att.headingTitle} ${att.introNote || ''}`);
    (att.rows || []).forEach((r) => scanText(label, `${r.label}: ${r.value}`));
    if (att.freeBodyText) scanText(label, att.freeBodyText);
    if (att.tables?.length) {
      scanText(`${label} (Tabel)`, collectTableSearchText(att.tables));
    }
  });

  return results;
}

export async function requestAiLegalReview(payload: {
  targetDocument: {
    id?: string;
    docNumber: string;
    title: string;
    category: string;
    year: number;
    status: string;
    fullText: string;
  };
  focusNotes?: string;
  corpus: ReturnType<typeof selectRelevantLegalCorpus>;
}): Promise<LegalAiReviewResult> {
  const response = await fetch('/api/gemini/legal-review', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      data?.error || 'Gagal menjalankan Reviu Produk Hukum AI pada server.'
    );
  }
  return data as LegalAiReviewResult;
}

export async function requestAuditLegalAssist(payload: {
  reportType: AuditReportAiType;
  reportTitle: string;
  reportNumber?: string;
  unitName?: string;
  periodLabel?: string;
  contextSummary: string;
  findingsSummary?: string;
  customFocus?: string;
  corpus: ReturnType<typeof selectRelevantLegalCorpus>;
}): Promise<AuditLegalAiResult> {
  const response = await fetch('/api/gemini/audit-legal-assist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      data?.error || 'Gagal menjalankan Analisis AI Kaitan Produk Hukum untuk Laporan Audit.'
    );
  }
  return data as AuditLegalAiResult;
}
