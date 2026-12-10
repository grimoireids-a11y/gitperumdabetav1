import crypto from 'crypto';
import mammoth from 'mammoth';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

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
  return JSON.parse(slice);
}

const LEGAL_PARSE_SYSTEM_INSTRUCTION = `Anda adalah Ahli Perancangan Peraturan Perundang-undangan & Tata Naskah Dinas BUMD Indonesia (khususnya Perumda Air Minum Tirta Saiyo Kabupaten Pasaman).

Tugas utama Anda: membaca SELURUH halaman dokumen produk hukum yang diunggah (PDF, scan gambar, DOCX, atau teks mentah) — baik berupa Peraturan Direktur (Perdir), Keputusan Direktur (SK Direktur), Instruksi Direktur, Surat Edaran, maupun Peraturan Perusahaan — lalu MENGONVERSINYA MENJADI TEKS TERSTRUKTUR YANG LENGKAP DAN AKURAT sesuai format resmi naskah hukum di aplikasi.

Aturan ketelitian wajib:
1. JANGAN meringkas atau menghilangkan pasal/ayat/diktum/konsiderans. Konversikan seluruh isi Menimbang, Mengingat, Memperhatikan, Bab & Pasal (atau Diktum KESATU, KEDUA, dst.), Penetapan, dan Lampiran secara utuh ke dalam teks.
2. Pada "menimbang": hapus awalan huruf "a.", "b.", "c." di depan item karena tampilan naskah otomatis memberi huruf berurutan. Pastikan kata pertama tetap sesuai naskah (misal "bahwa ...").
3. Pada "mengingat": hapus awalan angka "1.", "2.", "3." di depan item karena tampilan naskah otomatis memberi nomor berurutan.
4. Pada setiap Pasal ("bodyText"): pisahkan setiap ayat "(1)", "(2)" atau butir huruf "a.", "b." atau angka "1.", "2." pada baris baru ("\n") agar tata letak rata gantung (hanging indent) tercetak rapi seperti dokumen asli.
5. Jika dokumen berbentuk Peraturan (memiliki BAB dan Pasal), set "structureMode": "BAB_PASAL". Jika berbentuk Keputusan / Instruksi / Surat Edaran (memiliki KESATU, KEDUA, KETIGA, atau poin ketetapan), set "structureMode": "DIKTUM".
6. Jika terdapat Lampiran (tabel daftar nama, pangkat/golongan, tarif, atau susunan tim), ekstrak ke dalam array "attachments" (gunakan pasangan label & value untuk daftar titik dua ":", atau "freeBodyText" untuk narasi/tabel).
7. Sertakan "rawConvertedText" berisi transkrip teks polos utuh dokumen dari awal sampai akhir yang rapi dan mudah disalin.
8. Kembalikan HANYA JSON valid tanpa markdown fences.`;

function buildLegalParsePrompt(params: {
  fileName: string;
  categoryHint?: string;
  plainText?: string;
}): string {
  const { fileName, categoryHint, plainText } = params;
  const hintLine =
    categoryHint && categoryHint !== 'AUTO'
      ? `Petunjuk jenis dokumen dari pengguna: "${categoryHint}".`
      : 'Deteksi jenis dokumen secara otomatis: "PERDIR", "SK_DIREKTUR", "EDARAN_INSTRUKSI", atau "LAINNYA".';

  return `Konversi dokumen produk hukum "${fileName}" menjadi data teks terstruktur lengkap.
${hintLine}

Kembalikan objek JSON valid dengan struktur key persis berikut:
{
  "category": "PERDIR" | "SK_DIREKTUR" | "EDARAN_INSTRUKSI" | "LAINNYA",
  "structureMode": "BAB_PASAL" | "DIKTUM",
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

Catatan pengisian default jika kop/identitas pada scan kurang terbaca:
- kopLine1 default: "PEMERINTAH KABUPATEN PASAMAN"
- kopLine2 default: "PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO"
- kopAddress default: "Jln. Pemandian Puti Sangka Bulan No. 12 Telp (0753) 20463 Fax (0753) 321899"
- kopCity default: "LUBUK SIKAPING"
- enactingOfficerHeading default: "DIREKTUR PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO,"
${plainText ? `\nTeks dokumen sumber:\n${plainText}` : ''}`;
}

function stripLeadingListMarker(text: string, mode: 'letter' | 'number'): string {
  const trimmed = String(text || '').trim();
  if (mode === 'letter') {
    return trimmed.replace(/^[a-z]\.\s+/i, '').trim();
  }
  return trimmed.replace(/^\d+[.)]\s+/, '').trim();
}

function buildReadablePlainTextFromDoc(docData: Record<string, any>): string {
  const lines: string[] = [];
  if (docData.kopLine1) lines.push(String(docData.kopLine1).toUpperCase());
  if (docData.kopLine2) lines.push(String(docData.kopLine2).toUpperCase());
  if (docData.kopAddress) lines.push(String(docData.kopAddress));
  if (docData.kopCity) lines.push(String(docData.kopCity).toUpperCase());
  lines.push('='.repeat(64));
  lines.push('');
  lines.push(String(docData.documentHeading || 'PERATURAN DIREKTUR').toUpperCase());
  lines.push(String(docData.institutionTitleLine || '').toUpperCase());
  lines.push(String(docData.numberLineDisplay || '').toUpperCase());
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

  lines.push(`Ditetapkan di ${docData.closingLocation || 'Lubuk Sikaping'}`);
  lines.push(`pada tanggal ${docData.closingDateText || ''}`);
  lines.push(String(docData.signerPositionLabel || 'DIREKTUR,').toUpperCase());
  lines.push(String(docData.signerName || '').toUpperCase());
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

function normalizeParsedLegalProduct(params: {
  raw: Record<string, any>;
  categoryHint?: string;
  actorName: string;
  actorRole: string;
  fileName: string;
  mimeType: string;
  modelUsed: string;
}) {
  const { raw, categoryHint, actorName, actorRole, fileName, mimeType, modelUsed } = params;
  const nowIso = new Date().toISOString();
  const stamp = Date.now();

  const validCats = new Set(['PERDIR', 'SK_DIREKTUR', 'EDARAN_INSTRUKSI', 'LAINNYA']);
  const detectedCat = String(raw?.category || '').toUpperCase();
  const category =
    categoryHint && categoryHint !== 'AUTO' && validCats.has(categoryHint)
      ? categoryHint
      : validCats.has(detectedCat)
      ? detectedCat
      : 'PERDIR';

  const rawChapters = Array.isArray(raw?.chapters) ? raw.chapters : [];
  const rawDictums = Array.isArray(raw?.dictums) ? raw.dictums : [];

  let structureMode: 'BAB_PASAL' | 'DIKTUM' =
    raw?.structureMode === 'DIKTUM' ? 'DIKTUM' : 'BAB_PASAL';
  if (rawChapters.length === 0 && rawDictums.length > 0) {
    structureMode = 'DIKTUM';
  } else if (rawChapters.length > 0 && rawDictums.length === 0) {
    structureMode = 'BAB_PASAL';
  } else if (category === 'SK_DIREKTUR' || category === 'EDARAN_INSTRUKSI') {
    if (rawChapters.length === 0) structureMode = 'DIKTUM';
  }

  const parsedYear = Number(raw?.year);
  const year =
    Number.isInteger(parsedYear) && parsedYear >= 1950 && parsedYear <= 2100
      ? parsedYear
      : new Date().getFullYear();

  const defaultHeading =
    category === 'SK_DIREKTUR'
      ? 'KEPUTUSAN DIREKTUR'
      : category === 'EDARAN_INSTRUKSI'
      ? 'INSTRUKSI DIREKTUR'
      : category === 'LAINNYA'
      ? 'PERATURAN PERUSAHAAN'
      : 'PERATURAN DIREKTUR';

  const documentHeading = String(raw?.documentHeading || defaultHeading).trim().toUpperCase();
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
  const titleSubject = String(
    raw?.titleSubject || fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ')
  )
    .trim()
    .toUpperCase();

  const menimbang = (Array.isArray(raw?.menimbang) ? raw.menimbang : [])
    .map((m: any) => stripLeadingListMarker(String(m || ''), 'letter'))
    .filter(Boolean);

  const mengingat = (Array.isArray(raw?.mengingat) ? raw.mengingat : [])
    .map((m: any) => stripLeadingListMarker(String(m || ''), 'number'))
    .filter(Boolean);

  const memperhatikan = (Array.isArray(raw?.memperhatikan) ? raw.memperhatikan : [])
    .map((m: any) => stripLeadingListMarker(String(m || ''), 'number'))
    .filter(Boolean);

  const chapters = rawChapters.map((bab: any, bIdx: number) => ({
    id: `bab-${stamp}-${bIdx + 1}`,
    babNumber: String(bab?.babNumber || bIdx + 1).trim(),
    babTitle: String(bab?.babTitle || `KETENTUAN BAB ${bIdx + 1}`).trim().toUpperCase(),
    ...(bab?.bagianLabel ? { bagianLabel: String(bab.bagianLabel).trim() } : {}),
    pasals: (Array.isArray(bab?.pasals) ? bab.pasals : []).map((p: any, pIdx: number) => ({
      id: `pasal-${stamp}-${bIdx + 1}-${pIdx + 1}`,
      pasalNumber: String(p?.pasalNumber || pIdx + 1).trim(),
      ...(p?.pasalTitle ? { pasalTitle: String(p.pasalTitle).trim() } : {}),
      bodyText: String(p?.bodyText || '').trim(),
    })),
  }));

  const dictums = rawDictums.map((d: any, dIdx: number) => ({
    id: `dik-${stamp}-${dIdx + 1}`,
    label: String(d?.label || `DIKTUM ${dIdx + 1}`).trim().toUpperCase(),
    ...(d?.title ? { title: String(d.title).trim() } : {}),
    bodyText: String(d?.bodyText || '').trim(),
  }));

  const attachments = (Array.isArray(raw?.attachments) ? raw.attachments : []).map(
    (att: any, aIdx: number) => ({
      id: `att-${stamp}-${aIdx + 1}`,
      headingTitle: String(att?.headingTitle || `LAMPIRAN ${aIdx + 1}`).trim().toUpperCase(),
      ...(att?.introNote ? { introNote: String(att.introNote).trim() } : {}),
      rows: (Array.isArray(att?.rows) ? att.rows : [])
        .map((r: any) => ({
          label: String(r?.label || '').trim(),
          value: String(r?.value || '').trim(),
        }))
        .filter((r: any) => r.label || r.value),
      ...(att?.freeBodyText ? { freeBodyText: String(att.freeBodyText).trim() } : {}),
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
  const modelPlainText = String(raw?.rawConvertedText || '').trim();
  const convertedPlainText =
    modelPlainText.length >= Math.max(200, Math.floor(synthesizedText.length * 0.7))
      ? modelPlainText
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

async function callGeminiLegalParse(params: {
  aiClient: GoogleGenAI;
  parts: any[];
}): Promise<{ response: any; modelUsed: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite' }> {
  const { aiClient, parts } = params;

  const runWithTimeout = async (
    model: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite',
    timeoutMs: number,
    useThinking: boolean
  ) => {
    const config: any = {
      systemInstruction: LEGAL_PARSE_SYSTEM_INSTRUCTION,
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
              'Waktu konversi AI habis (>115 detik). Jika berkas sangat tebal, coba pecah atau unggah per bagian.'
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
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await runWithTimeout('gemini-4-hydrogen', 115_000, true);
      return { response, modelUsed: 'gemini-4-hydrogen' };
    } catch (err: any) {
      lastErr = err;
      if (isTransientAiError(err) && attempt < 2) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      if (isTransientAiError(err)) break;
      throw err;
    }
  }

  try {
    const fallbackRes = await runWithTimeout('gemini-3.5-flash-lite', 90_000, false);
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
    } = body || {};

    if (!ALLOWED_LEGAL_MANAGER_ROLES.includes(String(actorRole || '') as any)) {
      return {
        status: 403,
        json: {
          error:
            'Akses ditolak. Unggah dan konversi produk hukum hanya dapat dilakukan oleh Superuser (Admin Sistem / Kepala SPI).',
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

    let extractedTextInput =
      typeof plainText === 'string' && plainText.trim().length > 0
        ? plainText.trim().slice(0, 400_000)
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
      const docxRes = await mammoth.extractRawText({ buffer: docxBuf });
      extractedTextInput = (docxRes.value || '').trim().slice(0, 400_000);
      if (!extractedTextInput) {
        return {
          status: 400,
          json: { error: 'Tidak ada teks yang dapat dibaca dari file Word (.docx) tersebut.' },
        };
      }
    }

    const promptText = buildLegalParsePrompt({
      fileName: String(fileName).slice(0, 200),
      categoryHint: String(categoryHint || 'AUTO'),
      plainText: extractedTextInput || undefined,
    });

    const parts: any[] = [{ text: promptText }];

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

      parts.push({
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
      parts.push({
        inlineData: {
          mimeType: safeMime,
          data: cleanBase64,
        },
      });
    }

    const { response, modelUsed } = await callGeminiLegalParse({
      aiClient: activeAiClient,
      parts,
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

    const rawJson = extractJsonFromModelText(rawText);
    const normalized = normalizeParsedLegalProduct({
      raw: rawJson,
      categoryHint: String(categoryHint || 'AUTO'),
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
