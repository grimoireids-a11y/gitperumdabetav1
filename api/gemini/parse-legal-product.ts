import crypto from 'crypto';
import path from 'path';
import { pathToFileURL } from 'url';
import mammoth from 'mammoth';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { unwrapLegalParagraphText } from '../../src/lib/legalTableParser';

try {
  const workerPath = path.resolve(
    process.cwd(),
    'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs'
  );
  pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(workerPath).href;
} catch {
  // Ignore worker path resolution warning in environments without file worker
}

export const MAX_LEGAL_UPLOAD_BYTES = 50 * 1024 * 1024; // 50 MB
export const ALLOWED_LEGAL_MANAGER_ROLES = ['KEPALA_SPI', 'ADMIN_SISTEM'] as const;

export const ALLOWED_LEGAL_UPLOAD_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

function deriveTokenKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(`pdam-legal-upload:${secret}`).digest();
}

function encryptUploadUrl(uploadUrl: string, secret: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', deriveTokenKey(secret), iv);
  const encrypted = Buffer.concat([cipher.update(uploadUrl, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
}

function decryptUploadUrl(token: string, secret: string): string {
  const raw = Buffer.from(token, 'base64url');
  if (raw.length < 29) {
    throw new Error('Token sesi unggahan produk hukum tidak valid.');
  }
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const data = raw.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', deriveTokenKey(secret), iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  if (!decrypted.startsWith('https://generativelanguage.googleapis.com/upload/')) {
    throw new Error('URL sesi unggahan tidak valid.');
  }
  return decrypted;
}

function isTransientAiError(err: any): boolean {
  const status = Number(err?.status || err?.code || err?.response?.status || 0);
  if (status === 429 || status === 502 || status === 503 || status === 504) return true;
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('429') ||
    msg.includes('unavailable') ||
    msg.includes('resource_exhausted') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('try again later') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('fetch failed')
  );
}

function parseReadableAiError(err: any): { status: number; message: string } {
  const rawMsg = String(err?.message || err || '').trim();
  if (isTransientAiError(err)) {
    return {
      status: 503,
      message:
        'Layanan konversi AI sedang mengalami lonjakan trafik sementara (503). Silakan klik Proses Konversi kembali dalam beberapa detik.',
    };
  }
  const low = rawMsg.toLowerCase();
  if (low.includes('api key') || low.includes('permission_denied') || low.includes('403')) {
    return {
      status: 503,
      message: 'Kunci akses layanan AI belum dikonfigurasi atau tidak valid pada server.',
    };
  }
  if (low.includes('token sesi unggahan')) {
    return { status: 400, message: rawMsg };
  }
  if (low.includes('waktu konversi ai habis') || low.includes('timeout')) {
    return { status: 504, message: rawMsg };
  }
  return {
    status: 500,
    message: rawMsg || 'Gagal memproses dan mengonversi dokumen produk hukum menjadi teks.',
  };
}

async function fetchWithRetry(
  url: string,
  init: RequestInit,
  maxRetries = 1
): Promise<Response> {
  let lastErr: any;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, init);
      if (res.status >= 500 && attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 800));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 800));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function sanitizeMalformedJsonString(slice: string): string {
  // 1. Escape invalid backslash escapes inside JSON strings (e.g. \s, \., \-, etc.)
  let repaired = slice.replace(/\\(?!["\\/bfnrtu])/g, '\\\\');
  // 2. Remove raw ASCII control chars that break JSON.parse
  repaired = repaired.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
  // 3. Remove trailing commas before closing object/array braces
  repaired = repaired.replace(/,\s*([}\]])/g, '$1');
  return repaired;
}

function extractJsonFromModelText(rawText: string): Record<string, any> {
  const cleaned = (rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  const slice =
    firstBrace >= 0 && lastBrace > firstBrace
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : cleaned;
  try {
    return JSON.parse(slice);
  } catch {
    return JSON.parse(sanitizeMalformedJsonString(slice));
  }
}

const VALID_LEGAL_CATEGORIES = new Set([
  'UNDANG_UNDANG',
  'PERATURAN_PEMERINTAH',
  'PERATURAN_PRESIDEN',
  'PERATURAN_MENTERI',
  'PERATURAN_DAERAH',
  'PERATURAN_KEPALA_DAERAH',
  'PERDIR',
  'SK_DIREKTUR',
  'EDARAN_INSTRUKSI',
  'LAINNYA',
]);

const LEGAL_PARSE_SYSTEM_INSTRUCTION = `Anda adalah Ahli Tata Naskah Dinas, Peraturan Perundang-undangan Indonesia, dan Transkripsi Dokumen Presisi Tinggi.

Tugas Anda membaca SELURUH halaman dokumen yang diunggah (PDF, scan gambar, DOCX, atau teks mentah), mengklasifikasikan hierarki hukumnya, dan mengonversinya menjadi teks yang akurat.

KLASIFIKASI HIRARKI PRODUK HUKUM:
1. "UNDANG_UNDANG" (Undang-Undang)
2. "PERATURAN_PEMERINTAH" (Peraturan Pemerintah)
3. "PERATURAN_PRESIDEN" (Peraturan Presiden)
4. "PERATURAN_MENTERI" (Peraturan Menteri / Permendagri / PermenPUPR / PermenPAN-RB / PMK)
5. "PERATURAN_DAERAH" (Peraturan Daerah / Perda)
6. "PERATURAN_KEPALA_DAERAH" (Peraturan Kepala Daerah / Perbub / Perbup / Perwako / Pergub)
7. "PERDIR" (Peraturan Direktur)
8. "SK_DIREKTUR" (Keputusan Direktur)
9. "EDARAN_INSTRUKSI" (Instruksi / SOP / Pedoman Kerja / Buku Pedoman / Surat Edaran)
10. "LAINNYA" (Produk Hukum / Dokumen Lainnya)

ATURAN PENENTUAN MODE STRUKTUR (SANGAT KRUSIAL!):
- Gunakan "structureMode": "TEKS_ASLI" apabila dokumen BUKAN peraturan berpasal dan BUKAN SK berdiktum (contoh: Buku Pedoman, Pedoman Kerja, SOP, Panduan, Surat Edaran narasi, Maklumat, Dokumen Teknis, atau dokumen apa pun yang TIDAK memuat kata eksplisit "Pasal 1", "Pasal 2", dst. dan TIDAK memuat "MEMUTUSKAN: ... KESATU, KEDUA").
- Pada mode "TEKS_ASLI":
  * DILARANG KERAS menambahkan "Pasal 1", "Pasal 2", "BAB", "Menimbang", "Mengingat", "Memperhatikan", "MEMUTUSKAN", "Ditetapkan di", kop surat buatan, ringkasan, atau kata apa pun yang TIDAK ADA di dalam dokumen asli!
  * Kosongkan array: "menimbang": [], "mengingat": [], "memperhatikan": [], "chapters": [], "dictums": [], "attachments": [], dan kosongkan "menetapkanText": "".
  * Isi "rawConvertedText" dengan transkripsi PERSIS kata demi kata sesuai teks asli dokumen yang diunggah, PERTAHANKAN spasi margin kiri / indentasi / baris kosong / penomoran / tabel apa adanya tanpa mengubah, menambah, atau menghapus apa pun.
- Gunakan "structureMode": "BAB_PASAL" HANYA jika di dalam dokumen sumber benar-benar tertulis pasal-pasal eksplisit (Pasal 1, Pasal 2, ...).
- Gunakan "structureMode": "DIKTUM" HANYA jika di dalam dokumen sumber benar-benar tertulis diktum keputusan (MEMUTUSKAN, KESATU, KEDUA, ...).
- Kembalikan HANYA JSON valid tanpa markdown fences.`;

const VERBATIM_TEXT_SYSTEM_INSTRUCTION = `Anda adalah Mesin Konversi Dokumen ke Teks Presisi Tinggi (Verbatim Document-to-Text Converter).

ATURAN MUTLAK:
1. Konversikan seluruh isi dokumen yang diunggah MENJADI TEKS SAJA secara PERSIS apa adanya (kata demi kata, baris demi baris, halaman demi halaman) dari awal hingga akhir.
2. PERTAHANKAN margin, indentasi spasi di awal baris, perataan teks (rata tengah dengan spasi proporsional, daftar bernomor/berhuruf, sub-poin menjorok, baris kosong antar paragraf, dan kolom tabel).
3. DILARANG KERAS menambahkan "Pasal", "Ayat", "BAB", "Menimbang", "Mengingat", "MEMUTUSKAN", kop surat tambahan, penutup tambahan, kesimpulan, komentar, atau kata apa pun yang tidak tertulis di dokumen sumber.
4. Set "structureMode": "TEKS_ASLI" dan kosongkan "chapters", "dictums", "menimbang", "mengingat", "memperhatikan", "attachments", serta "menetapkanText".
5. Perkirakan margin halaman fisik dokumen (jika terlihat pada halaman) ke dalam "pageMargins": { "topMm", "rightMm", "bottomMm", "leftMm" } (angka milimeter wajar 10–40).
6. Kembalikan HANYA JSON valid tanpa markdown fences.`;

const VERBATIM_BATCH_SYSTEM_INSTRUCTION = `Anda adalah Mesin OCR & Transkripsi Dokumen Hukum Indonesia Presisi Tinggi (Verbatim Plain-Text Converter).

ATURAN MUTLAK:
1. Transkripsikan SELURUH teks dari seluruh halaman pada potongan dokumen ini menjadi TEKS BIASA (plain text) secara LENGKAP dan PERSIS apa adanya dari kata pertama sampai kata terakhir.
2. PERTAHANKAN struktur baris, baris kosong antar paragraf/pasal/bab, indentasi spasi di awal baris sesuai margin dokumen sumber, penomoran huruf/angka, dan tata letak kolom secara rapi.
3. DILARANG KERAS meringkas, memotong, melompati kalimat, memberi "..." atau menambahkan kata "Pasal", "BAB", header buatan, catatan penutup, atau pembungkus markdown (\`\`\`).
4. Kembalikan HANYA isi teks murni dari halaman dokumen tersebut.`;

function buildLegalParsePrompt(params: {
  fileName: string;
  categoryHint?: string;
  conversionMode?: string;
  plainText?: string;
}): string {
  const { fileName, categoryHint, conversionMode = 'AUTO', plainText } = params;
  const hintLine =
    categoryHint && categoryHint !== 'AUTO'
      ? `Petunjuk hirarki kategori dari pengguna: "${categoryHint}".`
      : 'Deteksi hirarki kategori secara otomatis: "UNDANG_UNDANG", "PERATURAN_PEMERINTAH", "PERATURAN_PRESIDEN", "PERATURAN_MENTERI", "PERATURAN_DAERAH", "PERATURAN_KEPALA_DAERAH", "PERDIR", "SK_DIREKTUR", "EDARAN_INSTRUKSI", atau "LAINNYA".';

  if (conversionMode === 'RAW_TEXT_EXACT') {
    return `Konversi dokumen "${fileName}" menjadi TEKS ASLI SAJA (mode: TEKS_ASLI) sesuai margin dan susunan dokumen yang diunggah tanpa menambahkan Pasal atau kata apa pun.
${hintLine}

Kembalikan objek JSON valid dengan struktur:
{
  "category": "UNDANG_UNDANG" | "PERATURAN_PEMERINTAH" | "PERATURAN_PRESIDEN" | "PERATURAN_MENTERI" | "PERATURAN_DAERAH" | "PERATURAN_KEPALA_DAERAH" | "PERDIR" | "SK_DIREKTUR" | "EDARAN_INSTRUKSI" | "LAINNYA",
  "structureMode": "TEKS_ASLI",
  "documentHeading": string,
  "docNumber": string,
  "year": number,
  "numberLineDisplay": string,
  "titleSubject": string,
  "summaryNote": string,
  "pageMargins": { "topMm": number, "rightMm": number, "bottomMm": number, "leftMm": number },
  "rawConvertedText": string,
  "conversionNotes": [string]
}

Catatan penting:
- Jika dokumen tidak memiliki nomor resmi (misalnya Buku Pedoman), isi "docNumber": "-" dan "numberLineDisplay": "".
- Isi "rawConvertedText" dengan SELURUH isi dokumen apa adanya dengan mempertahankan spasi margin kiri, indentasi, dan baris kosong. Jangan menambah "Pasal", "Menimbang", "Mengingat", atau teks apa pun yang tidak ada di dokumen.
${plainText ? `\nTeks dokumen sumber:\n${plainText}` : ''}`;
  }

  const modeInstruction =
    conversionMode === 'BAB_PASAL'
      ? 'Pengguna memilih penataan ke struktur BAB & Pasal ("BAB_PASAL"). Ekstrak seluruh Bab & Pasal yang ada di dokumen.'
      : conversionMode === 'DIKTUM'
      ? 'Pengguna memilih penataan ke struktur Diktum Keputusan ("DIKTUM"). Ekstrak seluruh konsiderans & diktum KESATU..dst.'
      : 'Deteksi otomatis: Gunakan "TEKS_ASLI" apabila dokumen berupa Buku Pedoman, SOP, Panduan Kerja, atau tidak memuat Pasal/Diktum eksplisit. JANGAN pernah menambah Pasal jika dokumen aslinya tidak memiliki Pasal.';

  return `Konversi dokumen "${fileName}" menjadi data teks lengkap.
${hintLine}
${modeInstruction}

Kembalikan objek JSON valid dengan struktur key berikut:
{
  "category": "UNDANG_UNDANG" | "PERATURAN_PEMERINTAH" | "PERATURAN_PRESIDEN" | "PERATURAN_MENTERI" | "PERATURAN_DAERAH" | "PERATURAN_KEPALA_DAERAH" | "PERDIR" | "SK_DIREKTUR" | "EDARAN_INSTRUKSI" | "LAINNYA",
  "structureMode": "BAB_PASAL" | "DIKTUM" | "TEKS_ASLI",
  "kopLine1": string,
  "kopLine2": string,
  "kopAddress": string,
  "kopCity": string,
  "documentHeading": string,
  "institutionTitleLine": string,
  "docNumber": string,
  "year": number,
  "numberLineDisplay": string,
  "titleSubject": string,
  "summaryNote": string,
  "enactingOfficerHeading": string,
  "menimbang": [string],
  "mengingat": [string],
  "memperhatikan": [string],
  "menetapkanText": string,
  "chapters": [
    {
      "babNumber": string,
      "babTitle": string,
      "bagianLabel": string,
      "pasals": [
        {
          "pasalNumber": string,
          "pasalTitle": string,
          "bodyText": string
        }
      ]
    }
  ],
  "dictums": [
    {
      "label": string,
      "title": string,
      "bodyText": string
    }
  ],
  "closingLocation": string,
  "closingDateText": string,
  "signerPositionLabel": string,
  "signerName": string,
  "signerNip": string,
  "effectiveDate": string,
  "pageMargins": { "topMm": number, "rightMm": number, "bottomMm": number, "leftMm": number },
  "attachments": [
    {
      "headingTitle": string,
      "introNote": string,
      "rows": [{ "label": string, "value": string }],
      "freeBodyText": string
    }
  ],
  "rawConvertedText": string,
  "conversionNotes": [string]
}

Catatan ketat:
- Apabila "structureMode" adalah "TEKS_ASLI" (misalnya Buku Pedoman, SOP, Panduan Kerja, atau naskah tanpa pasal): JANGAN mengisi kopLine1/kopLine2/menimbang/mengingat/chapters/dictums dengan teks buatan; kosongkan semuanya dan isi "rawConvertedText" secara utuh persis margin/spasi/baris dokumen asli tanpa menambah apa pun.
- Apabila "structureMode" adalah "BAB_PASAL" atau "DIKTUM", isi struktur persis sesuai dokumen asli tanpa menambah atau mengurangi pasal/ayat/diktum.
${plainText ? `\nTeks dokumen sumber:\n${plainText}` : ''}`;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec) || 32));
}

function convertMammothHtmlToPreservedText(html: string): string {
  if (!html) return '';
  let out = html
    .replace(/\r\n/g, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/h[1-6]>/gi, '\n\n')
    .replace(/<h[1-6][^>]*>/gi, '')
    .replace(/<\/p>/gi, '\n')
    .replace(/<p[^>]*>/gi, '')
    .replace(/<\/tr>/gi, ' |\n')
    .replace(/<tr[^>]*>/gi, '| ')
    .replace(/<\/t[dh]>\s*<t[dh][^>]*>/gi, ' | ')
    .replace(/<t[dh][^>]*>/gi, '')
    .replace(/<\/t[dh]>/gi, '')
    .replace(/<\/table>/gi, '\n')
    .replace(/<table[^>]*>/gi, '\n');

  // Preserve ordered and unordered lists with clean indentation
  out = out.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (_, inner) => {
    let idx = 0;
    return (
      inner.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m: string, liBody: string) => {
        idx += 1;
        const cleanLi = liBody.replace(/<[^>]+>/g, '').replace(/\n+/g, '\n    ');
        return `  ${idx}. ${cleanLi}\n`;
      }) + '\n'
    );
  });

  out = out.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, (_, inner) => {
    return (
      inner.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m: string, liBody: string) => {
        const cleanLi = liBody.replace(/<[^>]+>/g, '').replace(/\n+/g, '\n    ');
        return `  • ${cleanLi}\n`;
      }) + '\n'
    );
  });

  out = out.replace(/<[^>]+>/g, '');
  out = decodeHtmlEntities(out);
  return out.replace(/\n{4,}/g, '\n\n\n').replace(/\s+$/, '');
}

function stripLeadingListMarker(text: string, mode: 'letter' | 'number'): string {
  const trimmed = String(text || '').trim();
  if (mode === 'letter') {
    return trimmed.replace(/^[a-z]\.\s+/i, '').trim();
  }
  return trimmed.replace(/^\d+[.)]\s+/, '').trim();
}

function buildReadablePlainTextFromDoc(docData: Record<string, any>): string {
  if (docData.structureMode === 'TEKS_ASLI') {
    return String(docData.convertedPlainText || docData.summaryNote || '').replace(/\s+$/, '');
  }

  const lines: string[] = [];
  if (docData.kopLine1) lines.push(String(docData.kopLine1).toUpperCase());
  if (docData.kopLine2) lines.push(String(docData.kopLine2).toUpperCase());
  if (docData.kopAddress) lines.push(String(docData.kopAddress));
  if (docData.kopCity) lines.push(String(docData.kopCity).toUpperCase());
  lines.push('='.repeat(64));
  lines.push('');
  lines.push(String(docData.documentHeading || 'PERATURAN DIREKTUR').toUpperCase());
  if (docData.institutionTitleLine) lines.push(String(docData.institutionTitleLine).toUpperCase());
  if (docData.numberLineDisplay) lines.push(String(docData.numberLineDisplay).toUpperCase());
  lines.push('');
  lines.push('TENTANG');
  lines.push(String(docData.titleSubject || '').toUpperCase());
  lines.push('');
  if (docData.enactingOfficerHeading) {
    lines.push(String(docData.enactingOfficerHeading).toUpperCase());
    lines.push('');
  }

  if (Array.isArray(docData.menimbang) && docData.menimbang.length > 0) {
    lines.push('Menimbang :');
    docData.menimbang.forEach((m: string, idx: number) => {
      lines.push(`  ${String.fromCharCode(97 + idx)}. ${m}`);
    });
    lines.push('');
  }

  if (Array.isArray(docData.mengingat) && docData.mengingat.length > 0) {
    lines.push('Mengingat :');
    docData.mengingat.forEach((m: string, idx: number) => {
      lines.push(`  ${idx + 1}. ${m}`);
    });
    lines.push('');
  }

  if (Array.isArray(docData.memperhatikan) && docData.memperhatikan.length > 0) {
    lines.push('Memperhatikan :');
    docData.memperhatikan.forEach((m: string, idx: number) => {
      lines.push(`  ${idx + 1}. ${m}`);
    });
    lines.push('');
  }

  lines.push('MEMUTUSKAN:');
  lines.push(`Menetapkan : ${String(docData.menetapkanText || '').toUpperCase()}`);
  lines.push('');

  if (docData.structureMode === 'BAB_PASAL' && Array.isArray(docData.chapters)) {
    docData.chapters.forEach((bab: any) => {
      lines.push(`BAB ${bab.babNumber}`);
      lines.push(String(bab.babTitle || '').toUpperCase());
      if (bab.bagianLabel) lines.push(String(bab.bagianLabel));
      lines.push('');
      (bab.pasals || []).forEach((p: any) => {
        lines.push(`Pasal ${p.pasalNumber}${p.pasalTitle ? ` — ${p.pasalTitle}` : ''}`);
        lines.push(String(p.bodyText || ''));
        lines.push('');
      });
    });
  } else if (Array.isArray(docData.dictums)) {
    docData.dictums.forEach((d: any) => {
      lines.push(`${String(d.label || '').toUpperCase()} : ${d.title ? `${d.title}\n` : ''}${d.bodyText || ''}`);
      lines.push('');
    });
  }

  if (docData.closingLocation) lines.push(`Ditetapkan di ${docData.closingLocation}`);
  if (docData.closingDateText) lines.push(`pada tanggal ${docData.closingDateText}`);
  if (docData.signerPositionLabel) lines.push(String(docData.signerPositionLabel).toUpperCase());
  if (docData.signerName) lines.push(String(docData.signerName).toUpperCase());
  if (docData.signerNip) lines.push(`NIP. ${docData.signerNip}`);

  if (Array.isArray(docData.attachments) && docData.attachments.length > 0) {
    docData.attachments.forEach((att: any, idx: number) => {
      lines.push('');
      lines.push('-'.repeat(64));
      lines.push(
        `LAMPIRAN${docData.attachments.length > 1 ? ` ${idx + 1}` : ''} ${docData.documentHeading || ''} ${docData.institutionTitleLine || ''}`
      );
      lines.push(String(att.headingTitle || '').toUpperCase());
      if (att.introNote) lines.push(String(att.introNote));
      if (Array.isArray(att.rows)) {
        att.rows.forEach((r: any) => {
          lines.push(`  ${r.label || ''} : ${r.value || ''}`);
        });
      }
      if (att.freeBodyText) lines.push(String(att.freeBodyText));
    });
  }

  return lines.join('\n').trim();
}

function getDefaultHeadingForCategory(category: string): string {
  switch (category) {
    case 'UNDANG_UNDANG':
      return 'UNDANG-UNDANG REPUBLIK INDONESIA';
    case 'PERATURAN_PEMERINTAH':
      return 'PERATURAN PEMERINTAH REPUBLIK INDONESIA';
    case 'PERATURAN_PRESIDEN':
      return 'PERATURAN PRESIDEN REPUBLIK INDONESIA';
    case 'PERATURAN_MENTERI':
      return 'PERATURAN MENTERI';
    case 'PERATURAN_DAERAH':
      return 'PERATURAN DAERAH';
    case 'PERATURAN_KEPALA_DAERAH':
      return 'PERATURAN BUPATI';
    case 'SK_DIREKTUR':
      return 'KEPUTUSAN DIREKTUR';
    case 'EDARAN_INSTRUKSI':
      return 'PEDOMAN KERJA / INSTRUKSI';
    case 'LAINNYA':
      return 'DOKUMEN HUKUM';
    case 'PERDIR':
    default:
      return 'PERATURAN DIREKTUR';
  }
}

function sanitizePageMargins(rawMargins: any): Record<string, number> | undefined {
  if (!rawMargins || typeof rawMargins !== 'object') return undefined;
  const clampMm = (v: any) => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 5 || n > 60) return undefined;
    return Math.round(n);
  };
  const topMm = clampMm(rawMargins.topMm);
  const rightMm = clampMm(rawMargins.rightMm);
  const bottomMm = clampMm(rawMargins.bottomMm);
  const leftMm = clampMm(rawMargins.leftMm);
  if (!topMm && !rightMm && !bottomMm && !leftMm) return undefined;
  return {
    ...(topMm ? { topMm } : {}),
    ...(rightMm ? { rightMm } : {}),
    ...(bottomMm ? { bottomMm } : {}),
    ...(leftMm ? { leftMm } : {}),
  };
}

function normalizeParsedLegalProduct(params: {
  raw: Record<string, any>;
  categoryHint?: string;
  conversionMode?: string;
  exactSourceText?: string;
  actorName: string;
  actorRole: string;
  fileName: string;
  mimeType: string;
  modelUsed: string;
}) {
  const {
    raw,
    categoryHint,
    conversionMode = 'AUTO',
    exactSourceText,
    actorName,
    actorRole,
    fileName,
    mimeType,
    modelUsed,
  } = params;
  const nowIso = new Date().toISOString();
  const stamp = Date.now();

  const detectedCat = String(raw?.category || '').toUpperCase();
  const category =
    categoryHint && categoryHint !== 'AUTO' && VALID_LEGAL_CATEGORIES.has(categoryHint)
      ? categoryHint
      : VALID_LEGAL_CATEGORIES.has(detectedCat)
      ? detectedCat
      : 'EDARAN_INSTRUKSI';

  const rawChapters = Array.isArray(raw?.chapters) ? raw.chapters : [];
  const rawDictums = Array.isArray(raw?.dictums) ? raw.dictums : [];
  const modelRawText = String(raw?.rawConvertedText || '').replace(/\s+$/, '');
  const verificationText = (exactSourceText || modelRawText).toLowerCase();

  let structureMode: 'BAB_PASAL' | 'DIKTUM' | 'TEKS_ASLI' = 'TEKS_ASLI';
  if (conversionMode === 'RAW_TEXT_EXACT') {
    structureMode = 'TEKS_ASLI';
  } else if (conversionMode === 'BAB_PASAL') {
    structureMode = 'BAB_PASAL';
  } else if (conversionMode === 'DIKTUM') {
    structureMode = 'DIKTUM';
  } else {
    const modelStruct = String(raw?.structureMode || '').toUpperCase();
    const hasExplicitPasalInText = /\bpasal\s+\d+\b/i.test(verificationText);
    const hasExplicitDiktumInText =
      /\bmemutuskan\b/i.test(verificationText) && /\bkesatu\b/i.test(verificationText);

    if (modelStruct === 'TEKS_ASLI') {
      structureMode = 'TEKS_ASLI';
    } else if (modelStruct === 'DIKTUM' && (rawDictums.length > 0 || hasExplicitDiktumInText)) {
      structureMode = 'DIKTUM';
    } else if (modelStruct === 'BAB_PASAL' && rawChapters.length > 0) {
      // Guard: if the user uploaded a manual/pedoman/SOP without any Pasal, do NOT invent Pasals
      if (
        (category === 'EDARAN_INSTRUKSI' || category === 'LAINNYA') &&
        verificationText.length > 0 &&
        !hasExplicitPasalInText
      ) {
        structureMode = 'TEKS_ASLI';
      } else {
        structureMode = 'BAB_PASAL';
      }
    } else if (rawChapters.length > 0 && hasExplicitPasalInText) {
      structureMode = 'BAB_PASAL';
    } else if (rawDictums.length > 0 && hasExplicitDiktumInText) {
      structureMode = 'DIKTUM';
    } else {
      structureMode = 'TEKS_ASLI';
    }
  }

  const parsedYear = Number(raw?.year);
  const year =
    Number.isInteger(parsedYear) && parsedYear >= 1945 && parsedYear <= 2100
      ? parsedYear
      : new Date().getFullYear();

  const defaultHeading = getDefaultHeadingForCategory(category);
  const documentHeading = String(raw?.documentHeading || defaultHeading).trim().toUpperCase();
  const titleSubject = String(
    raw?.titleSubject || fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')
  )
    .trim()
    .toUpperCase();
  const pageMargins = sanitizePageMargins(raw?.pageMargins);

  if (structureMode === 'TEKS_ASLI') {
    const docNumber = String(raw?.docNumber || '-').trim() || '-';
    const numberLineDisplay = String(raw?.numberLineDisplay || '').trim().toUpperCase();
    const verbatimText = (exactSourceText && exactSourceText.trim().length > 0
      ? exactSourceText
      : modelRawText || String(raw?.summaryNote || '')
    )
      .replace(/\s+$/, '')
      .slice(0, 350_000);

    const baseDoc: Record<string, any> = {
      id: `legal-imp-${stamp}`,
      category,
      status: 'Draft',
      structureMode: 'TEKS_ASLI',
      kopLine1: '',
      kopLine2: '',
      kopAddress: '',
      kopCity: '',
      documentHeading,
      institutionTitleLine: '',
      docNumber,
      year,
      numberLineDisplay,
      titleSubject,
      summaryNote: String(
        raw?.summaryNote || `Konversi teks asli dokumen ${fileName} (sesuai format/margin unggahan).`
      ).trim(),
      enactingOfficerHeading: '',
      menimbang: [],
      mengingat: [],
      memperhatikan: [],
      menetapkanText: '',
      chapters: [],
      dictums: [],
      closingLocation: String(raw?.closingLocation || '').trim(),
      closingDateText: String(raw?.closingDateText || '').trim(),
      signerPositionLabel: String(raw?.signerPositionLabel || '').trim(),
      signerName: String(raw?.signerName || '').trim(),
      attachments: [],
      convertedPlainText: verbatimText,
      ...(pageMargins ? { pageMargins } : {}),
      sourceFileName: fileName,
      sourceMimeType: mimeType,
      importedAt: nowIso,
      createdBy: actorName,
      createdByRole: actorRole,
      createdAt: nowIso,
      updatedBy: actorName,
      updatedAt: nowIso,
    };

    const notes: string[] = Array.isArray(raw?.conversionNotes)
      ? raw.conversionNotes.map((n: any) => String(n))
      : [];
    notes.unshift(
      `[Konversi ${modelUsed}] Mode Teks Asli Sesuai Margin (tanpa penambahan Pasal/Konsiderans) · ${verbatimText.length.toLocaleString('id-ID')} karakter.`
    );

    return {
      document: baseDoc,
      stats: {
        menimbangCount: 0,
        mengingatCount: 0,
        babCount: 0,
        pasalCount: 0,
        dictumCount: 0,
        attachmentCount: 0,
        textLength: verbatimText.length,
        modelUsed,
      },
      conversionNotes: notes,
    };
  }

  const institutionTitleLine = String(
    raw?.institutionTitleLine || 'PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO'
  )
    .trim()
    .toUpperCase();
  const docNumber = String(raw?.docNumber || '01').trim();
  const numberLineDisplay = String(
    raw?.numberLineDisplay || `NOMOR  ${docNumber}  TAHUN  ${year}`
  )
    .trim()
    .toUpperCase();

  const menimbang = (Array.isArray(raw?.menimbang) ? raw.menimbang : [])
    .map((m: any) => unwrapLegalParagraphText(stripLeadingListMarker(String(m || ''), 'letter')))
    .filter(Boolean);

  const mengingat = (Array.isArray(raw?.mengingat) ? raw.mengingat : [])
    .map((m: any) => unwrapLegalParagraphText(stripLeadingListMarker(String(m || ''), 'number')))
    .filter(Boolean);

  const memperhatikan = (Array.isArray(raw?.memperhatikan) ? raw.memperhatikan : [])
    .map((m: any) => unwrapLegalParagraphText(stripLeadingListMarker(String(m || ''), 'number')))
    .filter(Boolean);

  const sanitizeTables = (rawTables: any, prefix: string) => {
    if (!Array.isArray(rawTables) || rawTables.length === 0) return undefined;
    const cleaned = rawTables
      .map((t: any, tIdx: number) => {
        const headers = Array.isArray(t?.headers)
          ? t.headers.map((h: any) => String(h || '').trim())
          : [];
        const rows = Array.isArray(t?.rows)
          ? t.rows.map((r: any) => ({
              cells: Array.isArray(r?.cells)
                ? r.cells.map((c: any) => String(c || '').trim())
                : Array.isArray(r)
                ? r.map((c: any) => String(c || '').trim())
                : [],
            }))
          : [];
        if (headers.length === 0) return null;
        return {
          id: `${prefix}-tbl-${tIdx + 1}`,
          ...(t?.caption ? { caption: String(t.caption).trim() } : {}),
          placement: t?.placement === 'before_text' ? 'before_text' : 'after_text',
          headers,
          rows,
        };
      })
      .filter(Boolean);
    return cleaned.length > 0 ? cleaned : undefined;
  };

  const chapters = rawChapters.map((bab: any, bIdx: number) => ({
    id: `bab-${stamp}-${bIdx + 1}`,
    babNumber: String(bab?.babNumber || bIdx + 1).trim(),
    babTitle: String(bab?.babTitle || `KETENTUAN BAB ${bIdx + 1}`).trim().toUpperCase(),
    ...(bab?.bagianLabel ? { bagianLabel: String(bab.bagianLabel).trim() } : {}),
    pasals: (Array.isArray(bab?.pasals) ? bab.pasals : []).map((p: any, pIdx: number) => {
      const sanitizedTables = sanitizeTables(p?.tables, `p-${stamp}-${bIdx + 1}-${pIdx + 1}`);
      return {
        id: `pasal-${stamp}-${bIdx + 1}-${pIdx + 1}`,
        pasalNumber: String(p?.pasalNumber || pIdx + 1).trim(),
        ...(p?.pasalTitle ? { pasalTitle: String(p.pasalTitle).trim() } : {}),
        bodyText: unwrapLegalParagraphText(String(p?.bodyText || '')),
        ...(sanitizedTables ? { tables: sanitizedTables } : {}),
      };
    }),
  }));

  const dictums = rawDictums.map((d: any, dIdx: number) => {
    const sanitizedTables = sanitizeTables(d?.tables, `d-${stamp}-${dIdx + 1}`);
    return {
      id: `dik-${stamp}-${dIdx + 1}`,
      label: String(d?.label || `DIKTUM ${dIdx + 1}`).trim().toUpperCase(),
      ...(d?.title ? { title: String(d.title).trim() } : {}),
      bodyText: unwrapLegalParagraphText(String(d?.bodyText || '')),
      ...(sanitizedTables ? { tables: sanitizedTables } : {}),
    };
  });

  const attachments = (Array.isArray(raw?.attachments) ? raw.attachments : []).map(
    (att: any, aIdx: number) => ({
      id: `att-${stamp}-${aIdx + 1}`,
      headingTitle: String(att?.headingTitle || `LAMPIRAN ${aIdx + 1}`).trim().toUpperCase(),
      ...(att?.introNote ? { introNote: unwrapLegalParagraphText(String(att.introNote)) } : {}),
      rows: (Array.isArray(att?.rows) ? att.rows : [])
        .map((r: any) => ({
          label: String(r?.label || '').trim(),
          value: String(r?.value || '').trim(),
        }))
        .filter((r: any) => r.label || r.value),
      ...(att?.freeBodyText
        ? { freeBodyText: unwrapLegalParagraphText(String(att.freeBodyText)) }
        : {}),
    })
  );

  const baseDoc: Record<string, any> = {
    id: `legal-imp-${stamp}`,
    category,
    status: 'Draft',
    structureMode,
    kopLine1: String(raw?.kopLine1 || 'PEMERINTAH KABUPATEN PASAMAN').trim(),
    kopLine2: String(
      raw?.kopLine2 || 'PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO'
    ).trim(),
    kopAddress: String(
      raw?.kopAddress ||
        'Jln. Pemandian Puti Sangka Bulan No. 12 Telp (0753) 20463 Fax (0753) 321899'
    ).trim(),
    kopCity: String(raw?.kopCity || 'LUBUK SIKAPING').trim(),
    documentHeading,
    institutionTitleLine,
    docNumber,
    year,
    numberLineDisplay,
    titleSubject,
    summaryNote: String(
      raw?.summaryNote || `Hasil konversi dokumen ${fileName} menjadi naskah teks produk hukum.`
    ).trim(),
    enactingOfficerHeading: String(
      raw?.enactingOfficerHeading ||
        'DIREKTUR PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO,'
    ).trim(),
    menimbang,
    mengingat,
    memperhatikan,
    menetapkanText: String(
      raw?.menetapkanText ||
        `${documentHeading} ${institutionTitleLine} TENTANG ${titleSubject}.`
    ).trim(),
    chapters,
    dictums,
    closingLocation: String(raw?.closingLocation || 'Lubuk Sikaping').trim(),
    closingDateText: String(
      raw?.closingDateText ||
        new Intl.DateTimeFormat('id-ID', {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        }).format(new Date())
    ).trim(),
    signerPositionLabel: String(raw?.signerPositionLabel || 'DIREKTUR,').trim(),
    signerName: String(raw?.signerName || 'DIREKTUR PERUMDA TIRTA SAIYO').trim(),
    ...(raw?.signerNip ? { signerNip: String(raw.signerNip).trim() } : {}),
    attachments,
    ...(pageMargins ? { pageMargins } : {}),
    ...(raw?.effectiveDate && /^\d{4}-\d{2}-\d{2}$/.test(String(raw.effectiveDate).trim())
      ? { effectiveDate: String(raw.effectiveDate).trim() }
      : {}),
    sourceFileName: fileName,
    sourceMimeType: mimeType,
    importedAt: nowIso,
    createdBy: actorName,
    createdByRole: actorRole,
    createdAt: nowIso,
    updatedBy: actorName,
    updatedAt: nowIso,
  };

  const synthesizedText = buildReadablePlainTextFromDoc(baseDoc);
  const cleanedExactSource =
    typeof exactSourceText === 'string' ? exactSourceText.replace(/\s+$/, '') : '';
  const convertedPlainText =
    cleanedExactSource.length >= Math.max(200, Math.floor(synthesizedText.length * 0.5))
      ? cleanedExactSource
      : modelRawText.length >= Math.max(200, Math.floor(synthesizedText.length * 0.7))
      ? modelRawText
      : synthesizedText;

  baseDoc.convertedPlainText = convertedPlainText.slice(0, 350_000);

  const totalPasalCount = chapters.reduce((acc: number, c: any) => acc + c.pasals.length, 0);
  const notes: string[] = Array.isArray(raw?.conversionNotes)
    ? raw.conversionNotes.map((n: any) => String(n))
    : [];

  notes.unshift(
    `[Konversi ${modelUsed}] Terdeteksi ${documentHeading} ${numberLineDisplay} (${
      structureMode === 'BAB_PASAL'
        ? `${chapters.length} Bab, ${totalPasalCount} Pasal`
        : `${dictums.length} Diktum`
    }, ${menimbang.length} Menimbang, ${mengingat.length} Mengingat, ${attachments.length} Lampiran).`
  );

  return {
    document: baseDoc,
    stats: {
      menimbangCount: menimbang.length,
      mengingatCount: mengingat.length,
      babCount: chapters.length,
      pasalCount: totalPasalCount,
      dictumCount: dictums.length,
      attachmentCount: attachments.length,
      textLength: baseDoc.convertedPlainText.length,
      modelUsed,
    },
    conversionNotes: notes,
  };
}

function stripPlainTextCodeFence(rawText: string): string {
  return String(rawText || '')
    .replace(/^```(?:text|txt|markdown|md)?\s*\n?/i, '')
    .replace(/\n?```\s*$/i, '')
    .replace(/\s+$/, '');
}

function buildFallbackMetadataFromSample(params: {
  textSample: string;
  fileName: string;
  categoryHint?: string;
}): Record<string, any> {
  const { textSample, fileName, categoryHint } = params;
  const sample = String(textSample || '');
  const upperSample = sample.toUpperCase();

  let detectedCat =
    categoryHint && categoryHint !== 'AUTO' && VALID_LEGAL_CATEGORIES.has(categoryHint)
      ? categoryHint
      : 'EDARAN_INSTRUKSI';

  if (categoryHint === 'AUTO' || !VALID_LEGAL_CATEGORIES.has(detectedCat)) {
    const combined = `${fileName.toUpperCase()} ${upperSample.slice(0, 2500)}`;
    if (combined.includes('UNDANG-UNDANG') || /\bUU\s*(NO|NOMOR)/.test(combined)) {
      detectedCat = 'UNDANG_UNDANG';
    } else if (combined.includes('PERATURAN PEMERINTAH')) {
      detectedCat = 'PERATURAN_PEMERINTAH';
    } else if (combined.includes('PERATURAN PRESIDEN') || combined.includes('PERPRES')) {
      detectedCat = 'PERATURAN_PRESIDEN';
    } else if (combined.includes('PERATURAN MENTERI') || combined.includes('PERMEN')) {
      detectedCat = 'PERATURAN_MENTERI';
    } else if (combined.includes('PERATURAN DAERAH') || /\bPERDA\b/.test(combined)) {
      detectedCat = 'PERATURAN_DAERAH';
    } else if (
      combined.includes('PERATURAN BUPATI') ||
      combined.includes('PERBUB') ||
      combined.includes('PERBUP') ||
      combined.includes('PERATURAN WALI KOTA')
    ) {
      detectedCat = 'PERATURAN_KEPALA_DAERAH';
    } else if (combined.includes('PERATURAN DIREKTUR') || /\bPERDIR\b/.test(combined)) {
      detectedCat = 'PERDIR';
    } else if (combined.includes('KEPUTUSAN DIREKTUR') || /\bSK\s*DIREKTUR\b/.test(combined)) {
      detectedCat = 'SK_DIREKTUR';
    }
  }

  const numMatch = sample.match(/NOMOR\s+([A-Z0-9./-]+)/i);
  const yearMatch = sample.match(/TAHUN\s+(\d{4})/i) || fileName.match(/\b(19\d{2}|20\d{2})\b/);
  const tentangMatch = sample.match(
    /TENTANG\s+([^\n]{4,180}(?:\n(?!(?:DENGAN\s+RAHMAT|PRESIDEN|DIREKTUR|GUBERNUR|BUPATI|MENIMBANG|MENGINGAT|BAB\s))[^\n]{2,120})?)/i
  );

  const docNumber = numMatch?.[1]?.trim() || '-';
  const year = yearMatch?.[1] ? Number(yearMatch[1]) : new Date().getFullYear();
  const numberLineDisplay =
    docNumber !== '-' ? `NOMOR ${docNumber} TAHUN ${year}` : '';
  const cleanTitle = tentangMatch?.[1]
    ? tentangMatch[1].replace(/\s+/g, ' ').trim().toUpperCase()
    : fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim().toUpperCase();

  return {
    category: detectedCat,
    structureMode: 'TEKS_ASLI',
    documentHeading: getDefaultHeadingForCategory(detectedCat),
    docNumber,
    year,
    numberLineDisplay,
    titleSubject: cleanTitle,
    summaryNote: `Hasil konversi teks dokumen ${fileName}.`,
  };
}

async function extractPdfTextLayerWithMargins(pdfBytes: Uint8Array): Promise<{
  totalPages: number;
  pageTexts: string[];
  scannedPageNumbers: number[];
  pageMargins?: Record<string, number>;
}> {
  const doc = await pdfjsLib.getDocument({
    data: pdfBytes,
    verbosity: 0,
    disableFontFace: true,
    useSystemFonts: true,
  }).promise;

  const totalPages = doc.numPages;
  const pageTexts: string[] = [];
  const scannedPageNumbers: number[] = [];

  let firstPageMargins: Record<string, number> | undefined;

  for (let p = 1; p <= totalPages; p++) {
    const page = await doc.getPage(p);
    const viewport = page.getViewport({ scale: 1 });
    const textContent = await page.getTextContent();

    interface PdfItem {
      str: string;
      x: number;
      y: number;
      width: number;
      height: number;
    }

    const items: PdfItem[] = [];
    for (const rawItem of textContent.items as any[]) {
      const str = String(rawItem?.str ?? '');
      if (!str || !Array.isArray(rawItem?.transform)) continue;
      const x = Number(rawItem.transform[4] || 0);
      const y = Number(rawItem.transform[5] || 0);
      const width = Math.max(0, Number(rawItem.width || 0));
      const height = Math.max(8, Math.abs(Number(rawItem.height || rawItem.transform[0] || 11)));
      // Skip tiny bottom page footer logo/micro-text under y=45 only if empty noise, keep regular footer text intact
      items.push({ str, x, y, width, height });
    }

    if (items.length === 0) {
      pageTexts.push('');
      scannedPageNumbers.push(p);
      continue;
    }

    // Group items into visual lines by Y coordinate (descending top-to-bottom)
    items.sort((a, b) => (Math.abs(b.y - a.y) > 2.8 ? b.y - a.y : a.x - b.x));

    const lines: { y: number; avgH: number; items: PdfItem[] }[] = [];
    for (const it of items) {
      const lastLine = lines[lines.length - 1];
      if (lastLine && Math.abs(lastLine.y - it.y) <= Math.max(2.8, lastLine.avgH * 0.35)) {
        lastLine.items.push(it);
        lastLine.y = (lastLine.y + it.y) / 2;
      } else {
        lines.push({ y: it.y, avgH: it.height, items: [it] });
      }
    }

    // Determine primary body left margin on this page
    const lineMinXs = lines
      .map((ln) => {
        ln.items.sort((a, b) => a.x - b.x);
        return ln.items[0]?.x ?? 0;
      })
      .filter((x) => x > 10 && x < viewport.width * 0.45)
      .sort((a, b) => a - b);

    const baseLeftX =
      lineMinXs.length > 0 ? lineMinXs[Math.min(lineMinXs.length - 1, Math.floor(lineMinXs.length * 0.12))] : 56;

    if (p === 1 && lineMinXs.length > 0) {
      const maxX = Math.max(...items.map((it) => it.x + it.width));
      const maxY = Math.max(...items.map((it) => it.y + it.height));
      const minY = Math.min(...items.map((it) => it.y));
      const ptToMm = 0.352778;
      firstPageMargins = sanitizePageMargins({
        leftMm: Math.round(baseLeftX * ptToMm),
        rightMm: Math.round(Math.max(10, viewport.width - maxX) * ptToMm),
        topMm: Math.round(Math.max(10, viewport.height - maxY) * ptToMm),
        bottomMm: Math.round(Math.max(10, minY) * ptToMm),
      });
    }

    const outLines: string[] = [];
    let prevY: number | null = null;

    for (const ln of lines) {
      let lineStr = '';
      let prevEnd = ln.items[0].x;

      for (let i = 0; i < ln.items.length; i++) {
        const cur = ln.items[i];
        if (i > 0) {
          const gap = cur.x - prevEnd;
          if (gap > 16) {
            lineStr += ' '.repeat(Math.min(10, Math.max(2, Math.round(gap / 5.5))));
          } else if (gap > 2.2 && !lineStr.endsWith(' ') && !cur.str.startsWith(' ')) {
            lineStr += ' ';
          }
        }
        lineStr += cur.str;
        prevEnd = Math.max(prevEnd, cur.x + cur.width);
      }

      const trimmedEnd = lineStr.replace(/\s+$/, '');
      if (!trimmedEnd.trim()) continue;

      const indentSpaces = Math.max(
        0,
        Math.min(28, Math.round((ln.items[0].x - baseLeftX) / 5.5))
      );
      const formattedLine = `${' '.repeat(indentSpaces)}${trimmedEnd.trimStart()}`;

      if (prevY !== null && prevY - ln.y > ln.avgH * 1.55) {
        outLines.push('');
      }
      outLines.push(formattedLine);
      prevY = ln.y;
    }

    const pageText = outLines.join('\n').replace(/\s+$/, '');
    const meaningfulCharCount = pageText.replace(/\s+/g, '').length;
    pageTexts.push(pageText);
    if (meaningfulCharCount < 60) {
      scannedPageNumbers.push(p);
    }
  }

  return {
    totalPages,
    pageTexts,
    scannedPageNumbers,
    pageMargins: firstPageMargins,
  };
}

function parseListItemsFromBlock(blockText: string, mode: 'letter' | 'number'): string[] {
  const cleaned = blockText.trim();
  if (!cleaned) return [];
  const lines = cleaned.split('\n');
  const items: string[] = [];
  let current = '';

  const itemStartRe =
    mode === 'letter'
      ? /^\s*(?:Menimbang\s*:?\s*)?([a-z])\.\s+(.*)$/i
      : /^\s*(?:Mengingat|Memperhatikan)\s*:?\s*(?:\d+\.|[a-z]\.)?\s*(.*)$/i;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (mode === 'letter') {
      const m = line.match(/^(?:Menimbang\s*:?\s*)?([a-z])\.\s+(.*)$/i);
      if (m) {
        if (current.trim()) items.push(current.trim());
        current = m[2].trim();
        continue;
      }
    } else {
      const m = line.match(/^(?:Mengingat|Memperhatikan\s*:?\s*)?(\d+)\.\s+(.*)$/i);
      if (m) {
        if (current.trim()) items.push(current.trim());
        current = m[2].trim();
        continue;
      }
    }

    const cleanFirst = line.replace(itemStartRe, '$1').replace(/[ \t]{2,}/g, ' ').trim();
    const piece = cleanFirst || line.replace(/[ \t]{2,}/g, ' ');
    if (!current) {
      current = piece;
    } else if (/[A-Za-z0-9]-$/.test(current)) {
      current = `${current}${piece}`;
    } else {
      current = `${current} ${piece}`;
    }
  }

  if (current.trim()) items.push(current.replace(/[ \t]{2,}/g, ' ').trim());
  return items.filter(Boolean);
}

function parseIndonesianLegalPlainText(params: {
  plainText: string;
  fileName: string;
  categoryHint?: string;
  conversionMode?: string;
  pageMargins?: Record<string, number>;
}): { raw: Record<string, any>; detectedPasalCount: number; detectedDictumCount: number } {
  const { plainText, fileName, categoryHint = 'AUTO', conversionMode = 'AUTO', pageMargins } = params;
  const fullText = String(plainText || '').replace(/\r\n/g, '\n').replace(/\s+$/, '');
  const meta = buildFallbackMetadataFromSample({
    textSample: fullText.slice(0, 12_000),
    fileName,
    categoryHint,
  });

  // Split optional PENJELASAN or standalone LAMPIRAN section from main body
  const explanationMatch = fullText.match(
    /\n\s*(PENJELASAN\s*\n+\s*ATAS\b|PENJELASAN\s+ATAS\b)/i
  );
  const mainBodyText =
    explanationMatch && typeof explanationMatch.index === 'number'
      ? fullText.slice(0, explanationMatch.index).trim()
      : fullText;
  const explanationText =
    explanationMatch && typeof explanationMatch.index === 'number'
      ? fullText.slice(explanationMatch.index).trim()
      : '';

  const lines = mainBodyText.split('\n');

  // Identify preamble sections (Menimbang / Mengingat / Memperhatikan / MEMUTUSKAN / Menetapkan)
  const menimbangLines: string[] = [];
  const mengingatLines: string[] = [];
  const memperhatikanLines: string[] = [];
  let menetapkanText = '';
  let bodyStartIdx = 0;

  let activePreamble: 'NONE' | 'MENIMBANG' | 'MENGINGAT' | 'MEMPERHATIKAN' | 'MENETAPKAN' = 'NONE';
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (
      /^\s*(BAB\s+[IVXLCDM0-9]+|Pasal\s+1\b|KESATU\b|PERTAMA\b)\s*$/i.test(trimmed) ||
      /^\s*Pasal\s+1\s*$/i.test(trimmed)
    ) {
      bodyStartIdx = i;
      break;
    }
    if (/^Menimbang\s*:/i.test(trimmed)) {
      activePreamble = 'MENIMBANG';
      menimbangLines.push(trimmed.replace(/^Menimbang\s*:\s*/i, ''));
      continue;
    }
    if (/^Mengingat\s*:/i.test(trimmed)) {
      activePreamble = 'MENGINGAT';
      mengingatLines.push(trimmed.replace(/^Mengingat\s*:\s*/i, ''));
      continue;
    }
    if (/^Memperhatikan\s*:/i.test(trimmed)) {
      activePreamble = 'MEMPERHATIKAN';
      memperhatikanLines.push(trimmed.replace(/^Memperhatikan\s*:\s*/i, ''));
      continue;
    }
    if (/^MEMUTUSKAN\s*:?$/i.test(trimmed) || /^Dengan persetujuan bersama/i.test(trimmed)) {
      activePreamble = 'NONE';
      continue;
    }
    if (/^Menetapkan\s*:/i.test(trimmed)) {
      activePreamble = 'MENETAPKAN';
      menetapkanText = trimmed.replace(/^Menetapkan\s*:\s*/i, '').trim();
      continue;
    }

    if (activePreamble === 'MENIMBANG') {
      menimbangLines.push(trimmed);
    } else if (activePreamble === 'MENGINGAT') {
      mengingatLines.push(trimmed);
    } else if (activePreamble === 'MEMPERHATIKAN') {
      memperhatikanLines.push(trimmed);
    } else if (activePreamble === 'MENETAPKAN' && trimmed) {
      menetapkanText = `${menetapkanText} ${trimmed}`.trim();
    }
  }

  // Parse closing / signature section near end of mainBodyText
  let bodyEndIdx = lines.length;
  let closingLocation = '';
  let closingDateText = '';
  let signerPositionLabel = '';
  let signerName = '';

  const searchFrom = Math.max(bodyStartIdx, lines.length - 35);
  for (let i = searchFrom; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    const mDisahkan = trimmed.match(/^(?:Disahkan|Ditetapkan)\s+di\s+(.+)$/i);
    if (mDisahkan) {
      bodyEndIdx = i;
      closingLocation = mDisahkan[1].trim();
      const tailSlice = lines.slice(i + 1).map((l) => l.trim()).filter(Boolean);
      for (const tLine of tailSlice) {
        const mDate = tLine.match(/^pada\s+tanggal\s+(.+)$/i);
        if (mDate) {
          closingDateText = mDate[1].trim();
        } else if (
          !signerPositionLabel &&
          /^(PRESIDEN|DIREKTUR|BUPATI|GUBERNUR|MENTERI|WALI\s+KOTA|KEPALA)/i.test(tLine)
        ) {
          signerPositionLabel = tLine;
        } else if (
          !/^ttd\.?$/i.test(tLine) &&
          !/^LEMBARAN\s+NEGARA/i.test(tLine) &&
          !/^BERITA\s+NEGARA/i.test(tLine) &&
          !/^Diundangkan\s+di/i.test(tLine) &&
          !/^SEKRETARIS\s+NEGARA/i.test(tLine) &&
          signerPositionLabel &&
          !signerName
        ) {
          signerName = tLine;
        }
      }
      break;
    }
  }

  // Parse BAB + Pasal blocks OR Diktums
  const bodySlice = lines.slice(bodyStartIdx, bodyEndIdx);
  const chapters: any[] = [];
  const dictums: any[] = [];

  let currentChapter: any = null;
  let currentPasal: any = null;
  let pendingBagian = '';

  const flushPasal = () => {
    if (currentPasal) {
      currentPasal.bodyText = unwrapLegalParagraphText(currentPasal.bodyLines.join('\n'));
      delete currentPasal.bodyLines;
      if (!currentChapter) {
        currentChapter = {
          babNumber: 'I',
          babTitle: 'KETENTUAN',
          pasals: [],
        };
        chapters.push(currentChapter);
      }
      currentChapter.pasals.push(currentPasal);
      currentPasal = null;
    }
  };

  for (let i = 0; i < bodySlice.length; i++) {
    const rawLine = bodySlice[i];
    const trimmed = rawLine.trim();

    // Skip isolated footer boilerplate lines when building structured Pasals
    if (
      /^BIRO HUKUM$/i.test(trimmed) ||
      /^Sekretariat Jenderal$/i.test(trimmed) ||
      /^KEMENTERIAN TENAGA KERJA DAN TRANSMIGRASI RI$/i.test(trimmed)
    ) {
      continue;
    }

    const babMatch = trimmed.match(/^BAB\s+([IVXLCDM0-9]+)(?:\s+(.+))?$/i);
    if (babMatch && trimmed.length <= 80 && !/[.;,]$/.test(trimmed)) {
      flushPasal();
      let babTitle = (babMatch[2] || '').trim();
      if (!babTitle) {
        const titleParts: string[] = [];
        let j = i + 1;
        while (j < bodySlice.length) {
          const nextTrim = bodySlice[j].trim();
          if (!nextTrim) {
            if (titleParts.length > 0) break;
            j++;
            continue;
          }
          if (
            /^Pasal\s+\d+/i.test(nextTrim) ||
            /^Bagian\s+/i.test(nextTrim) ||
            /^Paragraf\s+/i.test(nextTrim) ||
            /[.;]$/.test(nextTrim)
          ) {
            break;
          }
          titleParts.push(nextTrim);
          i = j;
          j++;
        }
        babTitle = titleParts.join(' ').trim();
      }
      currentChapter = {
        babNumber: babMatch[1].toUpperCase(),
        babTitle: (babTitle || `BAB ${babMatch[1].toUpperCase()}`).toUpperCase(),
        ...(pendingBagian ? { bagianLabel: pendingBagian } : {}),
        pasals: [],
      };
      pendingBagian = '';
      chapters.push(currentChapter);
      continue;
    }

    if (/^(?:Bagian|Paragraf)\s+/i.test(trimmed) && trimmed.length <= 70 && !/[.;]$/.test(trimmed)) {
      const nextTrim = (bodySlice[i + 1] || '').trim();
      const labelTitle =
        nextTrim && !/^Pasal\s+/i.test(nextTrim) && nextTrim.length <= 70
          ? `${trimmed} — ${nextTrim}`
          : trimmed;
      if (labelTitle !== trimmed) i += 1;
      pendingBagian = labelTitle;
      if (currentPasal) {
        currentPasal.bodyLines.push(`\n[${labelTitle}]`);
      }
      continue;
    }

    const pasalMatch = trimmed.match(/^Pasal\s+(\d+[A-Z]?)\s*$/i);
    if (pasalMatch) {
      flushPasal();
      currentPasal = {
        pasalNumber: pasalMatch[1],
        ...(pendingBagian ? { pasalTitle: pendingBagian } : {}),
        bodyLines: [] as string[],
      };
      pendingBagian = '';
      continue;
    }

    if (currentPasal) {
      currentPasal.bodyLines.push(rawLine.trimEnd());
    }
  }
  flushPasal();

  // Check Diktum mode if no Pasals found or DIKTUM requested
  if (chapters.length === 0 || conversionMode === 'DIKTUM') {
    let currentDiktum: any = null;
    for (const rawLine of bodySlice) {
      const trimmed = rawLine.trim();
      const dikMatch = trimmed.match(
        /^(MENETAPKAN|PERTAMA|KESATU|KEDUA|KETIGA|KEEMPAT|KELIMA|KEENAM|KETUJUH|KEDELAPAN|KESEMBILAN|KESEPULUH|KESEBELAS|KEDUABELAS|KETIGABELAS)\s*:?\s*(.*)$/
      );
      if (dikMatch) {
        if (currentDiktum) {
          currentDiktum.bodyText = unwrapLegalParagraphText(currentDiktum.bodyLines.join('\n'));
          delete currentDiktum.bodyLines;
          dictums.push(currentDiktum);
        }
        currentDiktum = {
          label: dikMatch[1].toUpperCase(),
          bodyLines: dikMatch[2] ? [dikMatch[2].trim()] : [],
        };
      } else if (currentDiktum) {
        currentDiktum.bodyLines.push(rawLine.trimEnd());
      }
    }
    if (currentDiktum) {
      currentDiktum.bodyText = unwrapLegalParagraphText(currentDiktum.bodyLines.join('\n'));
      delete currentDiktum.bodyLines;
      dictums.push(currentDiktum);
    }
  }

  const detectedPasalCount = chapters.reduce((acc, c) => acc + (c.pasals?.length || 0), 0);
  const detectedDictumCount = dictums.length;

  const attachments: any[] = [];
  if (explanationText) {
    const expLines = explanationText.split('\n');
    const expHeading = expLines.slice(0, 4).join(' ').replace(/\s+/g, ' ').trim().slice(0, 140);
    attachments.push({
      headingTitle: expHeading || 'PENJELASAN',
      rows: [],
      freeBodyText: unwrapLegalParagraphText(explanationText),
    });
  }

  const menimbang = parseListItemsFromBlock(menimbangLines.join('\n'), 'letter');
  const mengingat = parseListItemsFromBlock(mengingatLines.join('\n'), 'number');
  const memperhatikan = parseListItemsFromBlock(memperhatikanLines.join('\n'), 'number');

  const resolvedStructMode =
    conversionMode === 'RAW_TEXT_EXACT'
      ? 'TEKS_ASLI'
      : conversionMode === 'DIKTUM'
      ? 'DIKTUM'
      : conversionMode === 'BAB_PASAL'
      ? 'BAB_PASAL'
      : detectedPasalCount > 0
      ? 'BAB_PASAL'
      : detectedDictumCount > 0
      ? 'DIKTUM'
      : 'TEKS_ASLI';

  return {
    detectedPasalCount,
    detectedDictumCount,
    raw: {
      ...meta,
      structureMode: resolvedStructMode,
      ...(meta.category === 'UNDANG_UNDANG'
        ? {
            kopLine1: 'PRESIDEN REPUBLIK INDONESIA',
            kopLine2: 'UNDANG-UNDANG REPUBLIK INDONESIA',
            kopAddress: '',
            kopCity: closingLocation || 'Jakarta',
            institutionTitleLine: 'REPUBLIK INDONESIA',
            enactingOfficerHeading: 'PRESIDEN REPUBLIK INDONESIA,',
          }
        : {}),
      menimbang,
      mengingat,
      memperhatikan,
      menetapkanText,
      chapters: resolvedStructMode === 'BAB_PASAL' ? chapters : [],
      dictums: resolvedStructMode === 'DIKTUM' ? dictums : [],
      attachments,
      closingLocation,
      closingDateText,
      signerPositionLabel,
      signerName,
      ...(pageMargins ? { pageMargins } : {}),
    },
  };
}

async function callGeminiPlainText(params: {
  aiClient: GoogleGenAI;
  parts: any[];
  systemInstruction: string;
  timeoutMsPrimary?: number;
  timeoutMsFallback?: number;
}): Promise<{ text: string; modelUsed: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite' }> {
  const {
    aiClient,
    parts,
    systemInstruction,
    timeoutMsPrimary = 52_000,
    timeoutMsFallback = 38_000,
  } = params;

  const runWithTimeout = async (
    model: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite',
    timeoutMs: number,
    useThinking: boolean
  ) => {
    const config: any = {
      systemInstruction,
    };
    if (useThinking) {
      config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
    }
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(
        () =>
          reject(
            new Error(
              'Waktu pembacaan bagian halaman habis (>52 detik). Bagian ini akan dicoba ulang secara otomatis.'
            )
          ),
        timeoutMs
      )
    );
    const geminiPromise = aiClient.models.generateContent({
      model,
      contents: [{ role: 'user', parts }],
      config,
    });
    return Promise.race([geminiPromise, timeoutPromise]) as Promise<any>;
  };

  let lastErr: any;
  try {
    const response = await runWithTimeout('gemini-4-hydrogen', timeoutMsPrimary, true);
    const text = stripPlainTextCodeFence(response?.text || '');
    if (text.trim().length > 0) {
      return { text, modelUsed: 'gemini-4-hydrogen' };
    }
  } catch (err: any) {
    lastErr = err;
    if (!isTransientAiError(err) && !String(err?.message || '').toLowerCase().includes('waktu')) {
      throw err;
    }
  }

  try {
    const fallbackRes = await runWithTimeout('gemini-3.5-flash-lite', timeoutMsFallback, false);
    const text = stripPlainTextCodeFence(fallbackRes?.text || '');
    return { text, modelUsed: 'gemini-3.5-flash-lite' };
  } catch (fallbackErr: any) {
    throw fallbackErr || lastErr;
  }
}

async function callGeminiLegalParse(params: {
  aiClient: GoogleGenAI;
  parts: any[];
  systemInstruction: string;
  timeoutMsPrimary?: number;
  timeoutMsFallback?: number;
}): Promise<{ response: any; modelUsed: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite' }> {
  const {
    aiClient,
    parts,
    systemInstruction,
    timeoutMsPrimary = 52_000,
    timeoutMsFallback = 38_000,
  } = params;

  const runWithTimeout = async (
    model: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite',
    timeoutMs: number,
    useThinking: boolean
  ) => {
    const config: any = {
      systemInstruction,
      responseMimeType: 'application/json',
    };
    if (useThinking) {
      config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
    }
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(
        () =>
          reject(
            new Error(
              'Waktu konversi AI untuk bagian ini habis. Coba ulangi proses konversi atau unggah berkas per bagian lebih kecil.'
            )
          ),
        timeoutMs
      )
    );
    const geminiPromise = aiClient.models.generateContent({
      model,
      contents: [{ role: 'user', parts }],
      config,
    });
    return Promise.race([geminiPromise, timeoutPromise]);
  };

  let lastErr: any;
  try {
    const response = await runWithTimeout('gemini-4-hydrogen', timeoutMsPrimary, true);
    return { response, modelUsed: 'gemini-4-hydrogen' };
  } catch (err: any) {
    lastErr = err;
    const isTimeoutMsg = String(err?.message || '').toLowerCase().includes('waktu');
    if (!isTransientAiError(err) && !isTimeoutMsg) {
      throw err;
    }
  }

  try {
    const fallbackRes = await runWithTimeout('gemini-3.5-flash-lite', timeoutMsFallback, false);
    return { response: fallbackRes, modelUsed: 'gemini-3.5-flash-lite' };
  } catch (fallbackErr: any) {
    throw fallbackErr || lastErr;
  }
}

export interface LegalParseRouteResult {
  status: number;
  json: Record<string, any>;
}

export async function handleParseLegalProductAction(
  body: any,
  aiClient?: GoogleGenAI
): Promise<LegalParseRouteResult> {
  let uploadedGeminiFileNameToDelete: string | null = null;
  let activeAiClient: GoogleGenAI | null = aiClient || null;

  try {
    const {
      action = 'parse',
      actorRole,
      actorName = 'Super User',
      categoryHint = 'AUTO',
      conversionMode = 'AUTO',
      fileName = 'produk-hukum',
      mimeType = 'application/pdf',
      fileSize = 0,
      sessionToken,
      chunkBase64,
      offset = 0,
      isFinalChunk = false,
      geminiFileUri,
      geminiFileName,
      fileBase64,
      docxBase64,
      plainText,
      pageStart,
      pageEnd,
      totalPages,
      textSample,
      pageMargins: rawClientPageMargins,
    } = body || {};

    const clientPageMargins = sanitizePageMargins(rawClientPageMargins);

    if (!ALLOWED_LEGAL_MANAGER_ROLES.includes(String(actorRole || '') as any)) {
      return {
        status: 403,
        json: {
          error:
            'Akses ditolak. Unggah dan konversi produk hukum hanya dapat dilakukan oleh Superuser (Admin Sistem / Kepala SPI).',
        },
      };
    }

    // ACTION 0: FAST INSTANT PDF TEXT-LAYER EXTRACTION WITH MARGIN PRESERVATION (NO AI CALL NEEDED)
    if (action === 'extract_pdf_text_layer') {
      if (typeof fileBase64 !== 'string' || !fileBase64) {
        return {
          status: 400,
          json: { error: 'Data berkas PDF kosong saat membaca lapisan teks.' },
        };
      }
      const cleanBase64 = fileBase64.replace(/^data:[^;]+;base64,/, '');
      const buf = Buffer.from(cleanBase64, 'base64');
      if (buf.length > MAX_LEGAL_UPLOAD_BYTES) {
        return {
          status: 413,
          json: { error: 'Ukuran berkas PDF melebihi batas maksimum 50 MB.' },
        };
      }
      const extracted = await extractPdfTextLayerWithMargins(new Uint8Array(buf));
      return {
        status: 200,
        json: {
          totalPages: extracted.totalPages,
          pageTexts: extracted.pageTexts,
          scannedPageNumbers: extracted.scannedPageNumbers,
          ...(extracted.pageMargins ? { pageMargins: extracted.pageMargins } : {}),
        },
      };
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      return {
        status: 503,
        json: {
          error:
            'GEMINI_API_KEY belum tersedia pada konfigurasi server untuk memproses dokumen secara otomatis.',
        },
      };
    }

    if (!activeAiClient) {
      activeAiClient = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
    }

    const safeMime = String(mimeType || 'application/pdf').trim().toLowerCase() || 'application/pdf';

    // ACTION 1: START RESUMABLE UPLOAD SESSION
    if (action === 'upload_start') {
      if (!ALLOWED_LEGAL_UPLOAD_MIMES.has(safeMime)) {
        return {
          status: 400,
          json: { error: `Format file "${safeMime}" tidak didukung untuk produk hukum.` },
        };
      }
      const totalBytes = Number(fileSize);
      if (!Number.isFinite(totalBytes) || totalBytes <= 0) {
        return { status: 400, json: { error: 'Ukuran file tidak valid.' } };
      }
      if (totalBytes > MAX_LEGAL_UPLOAD_BYTES) {
        return {
          status: 413,
          json: { error: 'Ukuran berkas melebihi batas maksimum 50 MB.' },
        };
      }

      const startRes = await fetchWithRetry(
        'https://generativelanguage.googleapis.com/upload/v1beta/files',
        {
          method: 'POST',
          headers: {
            'x-goog-api-key': apiKey,
            'X-Goog-Upload-Protocol': 'resumable',
            'X-Goog-Upload-Command': 'start',
            'X-Goog-Upload-Header-Content-Length': String(Math.floor(totalBytes)),
            'X-Goog-Upload-Header-Content-Type': safeMime,
            'Content-Type': 'application/json',
            'User-Agent': 'aistudio-build',
          },
          body: JSON.stringify({
            file: {
              display_name: String(fileName || 'produk-hukum').slice(0, 120),
            },
          }),
        },
        1
      );

      if (!startRes.ok) {
        const errText = await startRes.text().catch(() => '');
        return {
          status: startRes.status >= 400 ? startRes.status : 502,
          json: {
            error: `Gagal memulai sesi unggahan berkas (${startRes.status}): ${errText.slice(0, 180)}`,
          },
        };
      }

      const uploadUrl = startRes.headers.get('x-goog-upload-url');
      if (!uploadUrl || !uploadUrl.startsWith('https://generativelanguage.googleapis.com/upload/')) {
        return {
          status: 502,
          json: { error: 'Server penyimpanan tidak mengembalikan URL sesi unggahan.' },
        };
      }

      return {
        status: 200,
        json: { sessionToken: encryptUploadUrl(uploadUrl, apiKey) },
      };
    }

    // ACTION 2: UPLOAD CHUNK
    if (action === 'upload_chunk') {
      if (typeof sessionToken !== 'string' || !sessionToken) {
        return { status: 400, json: { error: 'Token sesi unggahan tidak ditemukan.' } };
      }
      if (typeof chunkBase64 !== 'string' || !chunkBase64) {
        return { status: 400, json: { error: 'Data potongan berkas kosong.' } };
      }

      const uploadUrl = decryptUploadUrl(sessionToken, apiKey);
      const chunkBuf = Buffer.from(chunkBase64, 'base64');
      if (chunkBuf.length === 0) {
        return { status: 400, json: { error: 'Potongan berkas biner kosong.' } };
      }
      if (chunkBuf.length > 16 * 1024 * 1024) {
        return { status: 413, json: { error: 'Ukuran potongan melebihi 16 MB.' } };
      }

      const numericOffset = Number(offset);
      if (!Number.isInteger(numericOffset) || numericOffset < 0) {
        return { status: 400, json: { error: 'Offset unggahan tidak valid.' } };
      }

      const command = isFinalChunk ? 'upload, finalize' : 'upload';
      const chunkRes = await fetchWithRetry(
        uploadUrl,
        {
          method: 'PUT',
          headers: {
            'x-goog-api-key': apiKey,
            'Content-Length': String(chunkBuf.length),
            'X-Goog-Upload-Offset': String(numericOffset),
            'X-Goog-Upload-Command': command,
            'User-Agent': 'aistudio-build',
          },
          body: new Uint8Array(chunkBuf),
        },
        1
      );

      if (!chunkRes.ok) {
        const errText = await chunkRes.text().catch(() => '');
        return {
          status: chunkRes.status >= 400 ? chunkRes.status : 502,
          json: {
            error: `Gagal mengunggah potongan berkas (${chunkRes.status}): ${errText.slice(0, 180)}`,
          },
        };
      }

      if (!isFinalChunk) {
        return { status: 200, json: { ok: true, receivedBytes: chunkBuf.length } };
      }

      const finalizedJson: any = await chunkRes.json().catch(() => ({}));
      const fileMeta = finalizedJson?.file || finalizedJson;
      if (!fileMeta?.uri || !fileMeta?.name) {
        return {
          status: 502,
          json: { error: 'Unggahan selesai, tetapi metadata file tidak diterima.' },
        };
      }

      return {
        status: 200,
        json: {
          ok: true,
          finalized: true,
          geminiFileUri: fileMeta.uri,
          geminiFileName: fileMeta.name,
          geminiMimeType: fileMeta.mimeType || safeMime,
        },
      };
    }

    // ACTION 3A: TRANSCRIBE A SMALL PDF/IMAGE BATCH AS PLAIN TEXT (ANTI-TIMEOUT)
    if (action === 'transcribe_verbatim_batch') {
      if (!geminiFileUri && !fileBase64) {
        return {
          status: 400,
          json: { error: 'Potongan dokumen untuk konversi teks kosong.' },
        };
      }

      if (typeof geminiFileName === 'string' && geminiFileName.startsWith('files/')) {
        uploadedGeminiFileNameToDelete = geminiFileName;
      }

      const startLabel = Number.isInteger(Number(pageStart)) ? Number(pageStart) : 1;
      const endLabel = Number.isInteger(Number(pageEnd)) ? Number(pageEnd) : startLabel;
      const totalLabel = Number.isInteger(Number(totalPages)) ? Number(totalPages) : endLabel;

      const batchPrompt = `Transkripsikan seluruh isi halaman ${startLabel} s.d. ${endLabel} (dari total ${totalLabel} halaman dokumen "${String(
        fileName
      ).slice(0, 160)}") menjadi TEKS BIASA secara LENGKAP, kata demi kata, sesuai margin, indentasi spasi, penomoran, dan baris kosong aslinya.
Dilarang memotong kalimat, meringkas, memberi komentar, atau menambahkan kata apa pun yang tidak tertera pada halaman dokumen.`;

      const batchParts: any[] = [{ text: batchPrompt }];

      if (typeof geminiFileUri === 'string' && geminiFileUri.length > 0) {
        if (!geminiFileUri.startsWith('https://generativelanguage.googleapis.com/')) {
          return { status: 400, json: { error: 'URI berkas dokumen tidak valid.' } };
        }
        batchParts.push({
          fileData: {
            fileUri: geminiFileUri,
            mimeType: safeMime,
          },
        });
      } else if (typeof fileBase64 === 'string' && fileBase64.length > 0) {
        const cleanBase64 = fileBase64.replace(/^data:[^;]+;base64,/, '');
        const buf = Buffer.from(cleanBase64, 'base64');
        if (buf.length > MAX_LEGAL_UPLOAD_BYTES) {
          return {
            status: 413,
            json: { error: 'Ukuran potongan berkas melebihi batas maksimum.' },
          };
        }
        batchParts.push({
          inlineData: {
            mimeType: safeMime,
            data: cleanBase64,
          },
        });
      }

      const { text, modelUsed } = await callGeminiPlainText({
        aiClient: activeAiClient,
        parts: batchParts,
        systemInstruction: VERBATIM_BATCH_SYSTEM_INSTRUCTION,
      });

      return {
        status: 200,
        json: {
          text,
          modelUsed,
          pageStart: startLabel,
          pageEnd: endLabel,
        },
      };
    }

    // ACTION 3B: FINALIZE METADATA FOR COMBINED VERBATIM TEXT (FAST & FALLBACK-SAFE)
    if (action === 'finalize_verbatim_metadata') {
      const fullText = String(plainText || textSample || '').replace(/\s+$/, '');
      if (!fullText.trim()) {
        return {
          status: 400,
          json: { error: 'Teks hasil konversi kosong saat tahap finalisasi dokumen.' },
        };
      }

      const sampleForMeta = (typeof textSample === 'string' && textSample.trim()
        ? textSample
        : fullText
      ).slice(0, 12_000);

      let metaJson: Record<string, any> | null = null;
      let modelUsed = 'gemini-4-hydrogen';

      try {
        const metaPrompt = buildLegalParsePrompt({
          fileName: String(fileName).slice(0, 200),
          categoryHint: String(categoryHint || 'AUTO'),
          conversionMode: 'RAW_TEXT_EXACT',
          plainText: `[CUPLIKAN AWAL DOKUMEN UNTUK IDENTIFIKASI KATEGORI, NOMOR, TAHUN & JUDUL — KOSONGKAN rawConvertedText AGAR RINGKAS]\n${sampleForMeta}`,
        });
        const metaRes = await callGeminiLegalParse({
          aiClient: activeAiClient,
          parts: [{ text: metaPrompt }],
          systemInstruction: VERBATIM_TEXT_SYSTEM_INSTRUCTION,
          timeoutMsPrimary: 22_000,
          timeoutMsFallback: 18_000,
        });
        modelUsed = metaRes.modelUsed;
        if (metaRes.response?.text) {
          metaJson = extractJsonFromModelText(metaRes.response.text);
        }
      } catch {
        metaJson = null;
      }

      const safeMeta =
        metaJson ||
        buildFallbackMetadataFromSample({
          textSample: sampleForMeta,
          fileName: String(fileName),
          categoryHint: String(categoryHint || 'AUTO'),
        });

      const normalized = normalizeParsedLegalProduct({
        raw: clientPageMargins && !safeMeta?.pageMargins ? { ...safeMeta, pageMargins: clientPageMargins } : safeMeta,
        categoryHint: String(categoryHint || 'AUTO'),
        conversionMode: 'RAW_TEXT_EXACT',
        exactSourceText: fullText,
        actorName: String(actorName),
        actorRole: String(actorRole),
        fileName: String(fileName),
        mimeType: safeMime,
        modelUsed,
      });

      return {
        status: 200,
        json: {
          document: normalized.document,
          stats: normalized.stats,
          conversionNotes: normalized.conversionNotes,
        },
      };
    }

    // ACTION 3: CONVERT & STRUCTURE LEGAL DOCUMENT TO TEXT
    if (!geminiFileUri && !fileBase64 && !docxBase64 && !plainText) {
      return {
        status: 400,
        json: { error: 'Konten dokumen atau teks naskah produk hukum masih kosong.' },
      };
    }

    if (typeof geminiFileName === 'string' && geminiFileName.startsWith('files/')) {
      uploadedGeminiFileNameToDelete = geminiFileName;
    }

    const safeConversionMode = ['AUTO', 'RAW_TEXT_EXACT', 'BAB_PASAL', 'DIKTUM'].includes(
      String(conversionMode || '').toUpperCase()
    )
      ? String(conversionMode).toUpperCase()
      : 'AUTO';

    let extractedTextInput =
      typeof plainText === 'string' && plainText.trim().length > 0
        ? plainText.replace(/\s+$/, '').slice(0, 400_000)
        : '';

    if (!extractedTextInput && typeof docxBase64 === 'string' && docxBase64.length > 0) {
      const cleanDocxB64 = docxBase64.replace(/^data:[^;]+;base64,/, '');
      const docxBuf = Buffer.from(cleanDocxB64, 'base64');
      if (docxBuf.length > MAX_LEGAL_UPLOAD_BYTES) {
        return {
          status: 413,
          json: { error: 'Ukuran berkas DOCX melebihi batas maksimum 50 MB.' },
        };
      }
      const [htmlRes, rawRes] = await Promise.all([
        mammoth.convertToHtml({ buffer: docxBuf }, { ignoreEmptyParagraphs: false }).catch(() => ({
          value: '',
        })),
        mammoth.extractRawText({ buffer: docxBuf }).catch(() => ({ value: '' })),
      ]);
      const formattedFromHtml = convertMammothHtmlToPreservedText(htmlRes.value || '');
      const rawFallback = String(rawRes.value || '').replace(/\s+$/, '');
      extractedTextInput = (
        formattedFromHtml.trim().length > 0 ? formattedFromHtml : rawFallback
      ).slice(0, 400_000);
      if (!extractedTextInput.trim()) {
        return {
          status: 400,
          json: { error: 'Tidak ada teks yang dapat dibaca dari file Word (.docx) tersebut.' },
        };
      }
    }

    // Fast deterministic structuring when rich Indonesian plainText is already provided
    if (extractedTextInput.trim().length > 0 && safeConversionMode !== 'RAW_TEXT_EXACT') {
      const detParsed = parseIndonesianLegalPlainText({
        plainText: extractedTextInput,
        fileName: String(fileName),
        categoryHint: String(categoryHint || 'AUTO'),
        conversionMode: safeConversionMode,
      });

      const isThickOrExplicitlyStructured =
        extractedTextInput.length > 16_000 ||
        detParsed.detectedPasalCount >= 2 ||
        detParsed.detectedDictumCount >= 2;

      if (isThickOrExplicitlyStructured) {
        let modelUsed = 'deterministic-legal-parser';
        let aiHeaderMeta: Record<string, any> | null = null;
        try {
          const headerSample = extractedTextInput.slice(0, 6_000);
          const metaPrompt = buildLegalParsePrompt({
            fileName: String(fileName).slice(0, 200),
            categoryHint: String(categoryHint || 'AUTO'),
            conversionMode: safeConversionMode,
            plainText: `[CUPLIKAN KOP & PEMBUKAAN SAJA — ISI HANYA category, documentHeading, kopLine1, kopLine2, docNumber, year, numberLineDisplay, titleSubject, summaryNote, closingLocation, signerName, DAN KOSONGKAN chapters/dictums/attachments/rawConvertedText AGAR CEPAT]\n${headerSample}`,
          });
          const metaRes = await callGeminiLegalParse({
            aiClient: activeAiClient,
            parts: [{ text: metaPrompt }],
            systemInstruction: LEGAL_PARSE_SYSTEM_INSTRUCTION,
            timeoutMsPrimary: 20_000,
            timeoutMsFallback: 15_000,
          });
          modelUsed = metaRes.modelUsed;
          if (metaRes.response?.text) {
            aiHeaderMeta = extractJsonFromModelText(metaRes.response.text);
          }
        } catch {
          aiHeaderMeta = null;
        }

        const mergedRaw: Record<string, any> = {
          ...detParsed.raw,
          ...(aiHeaderMeta
            ? {
                category:
                  categoryHint !== 'AUTO' ? detParsed.raw.category : aiHeaderMeta.category || detParsed.raw.category,
                documentHeading: aiHeaderMeta.documentHeading || detParsed.raw.documentHeading,
                docNumber: aiHeaderMeta.docNumber || detParsed.raw.docNumber,
                year: aiHeaderMeta.year || detParsed.raw.year,
                numberLineDisplay: aiHeaderMeta.numberLineDisplay || detParsed.raw.numberLineDisplay,
                titleSubject: aiHeaderMeta.titleSubject || detParsed.raw.titleSubject,
                summaryNote: aiHeaderMeta.summaryNote || detParsed.raw.summaryNote,
                kopLine1: aiHeaderMeta.kopLine1 || detParsed.raw.kopLine1,
                kopLine2: aiHeaderMeta.kopLine2 || detParsed.raw.kopLine2,
                kopAddress: aiHeaderMeta.kopAddress ?? detParsed.raw.kopAddress,
                kopCity: aiHeaderMeta.kopCity || detParsed.raw.kopCity,
                institutionTitleLine:
                  aiHeaderMeta.institutionTitleLine || detParsed.raw.institutionTitleLine,
                enactingOfficerHeading:
                  aiHeaderMeta.enactingOfficerHeading || detParsed.raw.enactingOfficerHeading,
                closingLocation: aiHeaderMeta.closingLocation || detParsed.raw.closingLocation,
                closingDateText: aiHeaderMeta.closingDateText || detParsed.raw.closingDateText,
                signerPositionLabel:
                  aiHeaderMeta.signerPositionLabel || detParsed.raw.signerPositionLabel,
                signerName: aiHeaderMeta.signerName || detParsed.raw.signerName,
              }
            : {}),
        };

        const normalized = normalizeParsedLegalProduct({
          raw:
            clientPageMargins && !mergedRaw?.pageMargins
              ? { ...mergedRaw, pageMargins: clientPageMargins }
              : mergedRaw,
          categoryHint: String(categoryHint || 'AUTO'),
          conversionMode: safeConversionMode,
          exactSourceText: extractedTextInput,
          actorName: String(actorName),
          actorRole: String(actorRole),
          fileName: String(fileName),
          mimeType: safeMime,
          modelUsed: `${modelUsed}+structural-parser`,
        });

        return {
          status: 200,
          json: {
            document: normalized.document,
            stats: normalized.stats,
            conversionNotes: normalized.conversionNotes,
          },
        };
      }
    }

    const mediaParts: any[] = [];
    if (typeof geminiFileUri === 'string' && geminiFileUri.length > 0) {
      if (!geminiFileUri.startsWith('https://generativelanguage.googleapis.com/')) {
        return { status: 400, json: { error: 'URI berkas dokumen tidak valid.' } };
      }

      if (uploadedGeminiFileNameToDelete) {
        let fileInfo = await activeAiClient.files.get({ name: uploadedGeminiFileNameToDelete });
        let attempts = 0;
        while (fileInfo.state === 'PROCESSING' && attempts < 20) {
          await new Promise((r) => setTimeout(r, 1500));
          fileInfo = await activeAiClient.files.get({ name: uploadedGeminiFileNameToDelete });
          attempts++;
        }
        if (fileInfo.state === 'FAILED') {
          throw new Error('Berkas gagal diproses pada server pembacaan dokumen.');
        }
      }

      mediaParts.push({
        fileData: {
          fileUri: geminiFileUri,
          mimeType: safeMime,
        },
      });
    } else if (
      typeof fileBase64 === 'string' &&
      fileBase64.length > 0 &&
      (safeMime === 'application/pdf' || safeMime.startsWith('image/'))
    ) {
      const cleanBase64 = fileBase64.replace(/^data:[^;]+;base64,/, '');
      const buf = Buffer.from(cleanBase64, 'base64');
      if (buf.length > MAX_LEGAL_UPLOAD_BYTES) {
        return {
          status: 413,
          json: { error: 'Ukuran berkas melebihi batas maksimum 50 MB.' },
        };
      }
      mediaParts.push({
        inlineData: {
          mimeType: safeMime,
          data: cleanBase64,
        },
      });
    }

    // Fast two-phase verbatim path for single PDF/image in RAW_TEXT_EXACT mode
    if (safeConversionMode === 'RAW_TEXT_EXACT' && !extractedTextInput && mediaParts.length > 0) {
      const transcribePrompt = `Transkripsikan seluruh isi dokumen "${String(fileName).slice(
        0,
        160
      )}" menjadi TEKS BIASA secara LENGKAP, kata demi kata, sesuai margin, indentasi spasi, dan baris kosong aslinya tanpa menambahkan Pasal atau kata apa pun.`;

      const { text: transcribedPlainText, modelUsed } = await callGeminiPlainText({
        aiClient: activeAiClient,
        parts: [{ text: transcribePrompt }, ...mediaParts],
        systemInstruction: VERBATIM_BATCH_SYSTEM_INSTRUCTION,
      });

      if (!transcribedPlainText.trim()) {
        return {
          status: 502,
          json: {
            error:
              'Model konversi tidak mengembalikan hasil teks. Pastikan berkas tidak terenkripsi password dan terbaca jelas.',
          },
        };
      }

      const sampleForMeta = transcribedPlainText.slice(0, 12_000);
      let metaJson: Record<string, any> | null = null;
      try {
        const metaPrompt = buildLegalParsePrompt({
          fileName: String(fileName).slice(0, 200),
          categoryHint: String(categoryHint || 'AUTO'),
          conversionMode: 'RAW_TEXT_EXACT',
          plainText: `[CUPLIKAN AWAL DOKUMEN UNTUK IDENTIFIKASI KATEGORI, NOMOR, TAHUN & JUDUL — KOSONGKAN rawConvertedText]\n${sampleForMeta}`,
        });
        const metaRes = await callGeminiLegalParse({
          aiClient: activeAiClient,
          parts: [{ text: metaPrompt }],
          systemInstruction: VERBATIM_TEXT_SYSTEM_INSTRUCTION,
          timeoutMsPrimary: 22_000,
          timeoutMsFallback: 18_000,
        });
        if (metaRes.response?.text) {
          metaJson = extractJsonFromModelText(metaRes.response.text);
        }
      } catch {
        metaJson = null;
      }

      const safeMeta =
        metaJson ||
        buildFallbackMetadataFromSample({
          textSample: sampleForMeta,
          fileName: String(fileName),
          categoryHint: String(categoryHint || 'AUTO'),
        });

      const normalized = normalizeParsedLegalProduct({
        raw: safeMeta,
        categoryHint: String(categoryHint || 'AUTO'),
        conversionMode: 'RAW_TEXT_EXACT',
        exactSourceText: transcribedPlainText,
        actorName: String(actorName),
        actorRole: String(actorRole),
        fileName: String(fileName),
        mimeType: safeMime,
        modelUsed,
      });

      return {
        status: 200,
        json: {
          document: normalized.document,
          stats: normalized.stats,
          conversionNotes: normalized.conversionNotes,
        },
      };
    }

    const isExactTextSourceAvailable =
      safeConversionMode === 'RAW_TEXT_EXACT' && extractedTextInput.trim().length > 0;

    const promptText = buildLegalParsePrompt({
      fileName: String(fileName).slice(0, 200),
      categoryHint: String(categoryHint || 'AUTO'),
      conversionMode: safeConversionMode,
      plainText: isExactTextSourceAvailable
        ? `[CUPLIKAN AWAL DOKUMEN UNTUK DETEKSI JUDUL & KATEGORI — JANGAN MENULIS ULANG SELURUH ISI KE rawConvertedText]\n${extractedTextInput.slice(
            0,
            12_000
          )}`
        : extractedTextInput
        ? `[DOKUMEN TEKS SUMBER — KOSONGKAN rawConvertedText KARENA SUDAH DIMILIKI SISTEM]\n${extractedTextInput}`
        : undefined,
    });

    const parts: any[] = [{ text: promptText }, ...mediaParts];

    const { response, modelUsed } = await callGeminiLegalParse({
      aiClient: activeAiClient,
      parts,
      systemInstruction:
        safeConversionMode === 'RAW_TEXT_EXACT'
          ? VERBATIM_TEXT_SYSTEM_INSTRUCTION
          : LEGAL_PARSE_SYSTEM_INSTRUCTION,
    });

    const rawText = response?.text || '';
    if (!rawText.trim()) {
      return {
        status: 502,
        json: {
          error:
            'Model konversi tidak mengembalikan hasil teks. Pastikan berkas tidak terenkripsi password dan terbaca jelas.',
        },
      };
    }

    let rawJson: Record<string, any>;
    try {
      rawJson = extractJsonFromModelText(rawText);
    } catch {
      rawJson = extractedTextInput
        ? parseIndonesianLegalPlainText({
            plainText: extractedTextInput,
            fileName: String(fileName),
            categoryHint: String(categoryHint || 'AUTO'),
            conversionMode: safeConversionMode,
          }).raw
        : buildFallbackMetadataFromSample({
            textSample: rawText,
            fileName: String(fileName),
            categoryHint: String(categoryHint || 'AUTO'),
          });
    }

    const normalized = normalizeParsedLegalProduct({
      raw: rawJson,
      categoryHint: String(categoryHint || 'AUTO'),
      conversionMode: safeConversionMode,
      exactSourceText: extractedTextInput || undefined,
      actorName: String(actorName),
      actorRole: String(actorRole),
      fileName: String(fileName),
      mimeType: safeMime,
      modelUsed,
    });

    return {
      status: 200,
      json: {
        document: normalized.document,
        stats: normalized.stats,
        conversionNotes: normalized.conversionNotes,
      },
    };
  } catch (err: any) {
    console.error('Error in handleParseLegalProductAction:', err);
    const parsedErr = parseReadableAiError(err);
    return {
      status: parsedErr.status,
      json: { error: parsedErr.message },
    };
  } finally {
    if (uploadedGeminiFileNameToDelete && activeAiClient) {
      activeAiClient.files
        .delete({ name: uploadedGeminiFileNameToDelete })
        .catch(() => undefined);
    }
  }
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        body = {};
      }
    }
    const result = await handleParseLegalProductAction(body);
    return res.status(result.status).json(result.json);
  } catch (err: any) {
    console.error('Unhandled parse-legal-product handler error:', err);
    return res.status(500).json({
      error: err?.message || 'Terjadi kesalahan server saat mengonversi produk hukum.',
    });
  }
}
