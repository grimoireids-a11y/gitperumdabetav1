import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const MODEL_NAME = 'gemini-4-hydrogen';

function isTransientError(err: any): boolean {
  const status = Number(err?.status || err?.code || err?.response?.status || 0);
  if (status === 429 || status === 502 || status === 503 || status === 504) return true;
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('429') ||
    msg.includes('unavailable') ||
    msg.includes('overloaded') ||
    msg.includes('high demand') ||
    msg.includes('timeout') ||
    msg.includes('fetch failed')
  );
}

function formatReadableError(err: any): { status: number; error: string } {
  const raw = String(err?.message || err || '').trim();
  const low = raw.toLowerCase();
  if (low.includes('api_key_invalid') || low.includes('permission_denied') || low.includes('403') || low.includes('api key')) {
    return {
      status: 503,
      error:
        'Layanan AI belum dapat diakses karena kunci API belum aktif atau tidak valid. Silakan periksa pengaturan API key pada panel Settings > Secrets.',
    };
  }
  if (low.includes('resource_exhausted') || low.includes('429')) {
    return {
      status: 429,
      error:
        'Kuota sementara layanan AI sedang penuh (429). Silakan coba beberapa saat lagi.',
    };
  }
  if (isTransientError(err)) {
    return {
      status: 503,
      error:
        'Layanan AI sedang mengalami antrean trafik sementara. Silakan klik jalankan ulang dalam beberapa detik.',
    };
  }
  return {
    status: 500,
    error: raw || 'Terjadi kendala saat menjalankan analisis AI.',
  };
}

async function generateJsonWithRetry<T>(
  ai: GoogleGenAI,
  params: {
    systemInstruction: string;
    prompt: string;
    responseSchema: any;
  },
  maxRetries = 2
): Promise<T> {
  let lastErr: any;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: MODEL_NAME,
        contents: params.prompt,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: params.responseSchema,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        },
      });
      const text = (response.text || '').trim();
      if (!text) {
        throw new Error('Respons AI kosong.');
      }
      return JSON.parse(text) as T;
    } catch (err) {
      lastErr = err;
      if (attempt < maxRetries && isTransientError(err)) {
        await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function buildCorpusPromptBlock(corpus: any): string {
  const catalogIndex = Array.isArray(corpus?.catalogIndex) ? corpus.catalogIndex : [];
  const detailedRefs = Array.isArray(corpus?.detailedRefs) ? corpus.detailedRefs : [];

  if (catalogIndex.length === 0 && detailedRefs.length === 0) {
    return 'CATATAN: Belum ada Produk Hukum / SOP lain yang tersimpan di repositori aplikasi saat ini. Gunakan standar regulasi BUMD Air Minum (UU 23/2014, PP 54/2017, PP 60/2008 SPIP, Permendagri 118/2018, PermenPAN-RB 35/2012, GIAS 2024) dan nyatakan dengan jujur apabila referensi internal belum diinput.';
  }

  const indexText = catalogIndex
    .map(
      (c: any, idx: number) =>
        `${idx + 1}. [ID:${c.id}] (${c.categoryLabel} | Hirarki ${c.hierarchyOrder}) Nomor: ${c.docNumber} (${c.year}) — ${c.title} [Status: ${c.status}] | Ringkasan: ${c.summary || '-'}`
    )
    .join('\n');

  const detailText = detailedRefs
    .map(
      (d: any, idx: number) =>
        `--- REFERENSI DETAIL #${idx + 1} ---\nID: ${d.id}\nKategori: ${d.categoryLabel} (Hirarki ${d.hierarchyOrder})\nNomor: ${d.docNumber} (${d.year})\nJudul: ${d.title}\nStatus: ${d.status}\nCuplikan Isi / Pasal / Langkah SOP:\n${d.excerpt}\n`
    )
    .join('\n');

  return `=== KATALOG LENGKAP PRODUK HUKUM, PEDOMAN & SOP YANG TERSEDIA DI APLIKASI (${catalogIndex.length} DOKUMEN) ===\n${indexText}\n\n=== ISI DETAIL DOKUMEN PALING RELEVAN (${detailedRefs.length} DOKUMEN) ===\n${detailText}`;
}

export async function handleLegalReviewAction(
  body: any,
  ai: GoogleGenAI
): Promise<{ status: number; json: any }> {
  const hasApiKey = Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
  );
  if (!hasApiKey) {
    return {
      status: 503,
      json: {
        error:
          'API Key Gemini belum dikonfigurasi pada server. Silakan periksa Settings > Secrets.',
      },
    };
  }

  const target = body?.targetDocument;
  if (!target || !target.title) {
    return {
      status: 400,
      json: { error: 'Dokumen produk hukum yang akan direviu tidak lengkap.' },
    };
  }

  const focusNotes = String(body?.focusNotes || '').trim();
  const corpusBlock = buildCorpusPromptBlock(body?.corpus);
  const docBodyText = String(target.fullText || '').slice(0, 26000);

  const systemInstruction = `Anda adalah Ahli Legal Drafting, Tata Kelola BUMD Air Minum, dan Kepala Satuan Pengawasan Intern (SPI) profesional Indonesia.
Tugas Anda adalah melakukan Reviu Hukum (Legal Review & Harmonisasi Peraturan) yang mendalam, objektif, dan terstruktur atas suatu Produk Hukum atau SOP internal perusahaan.
Aturan wajib:
1. Selalu periksa kesesuaian hierarki peraturan perundang-undangan (UU -> PP -> Perpres -> Permen/Permendagri -> Perda -> Perbup -> Perdir -> SK Direktur -> Edaran/SOP).
2. WAJIB mengaitkan dan membandingkan isi dokumen target dengan Produk Hukum, Pedoman, dan SOP lain yang SUDAH DIINPUT di aplikasi (daftar diberikan pada prompt).
3. Saat mengisi crossReferences, gunakan persis refDocId, refDocNumber, dan refDocTitle dari katalog dokumen yang tersedia di aplikasi bila relevan (jangan mengarang ID palsu). Jika ada peraturan nasional eksternal yang belum ada di katalog, tetap boleh dibahas pada hierarchyAndConsistencyAnalysis, sedangkan crossReferences prioritaskan dokumen yang benar-benar ada di katalog aplikasi.
4. Identifikasi pasal/ayat/diktum/langkah SOP yang berisiko menimbulkan celah kepatuhan, tumpang tindih kewenangan, potensi fraud, atau bertentangan dengan aturan lebih tinggi, lalu berikan usulan redaksi perbaikan konkret.
5. Gunakan Bahasa Indonesia hukum dan pengawasan yang baku, lugas, dan sistematis.`;

  const prompt = `Lakukan Reviu Kepatuhan & Harmonisasi Produk Hukum secara komprehensif untuk dokumen berikut:

=== DOKUMEN TARGET REVIU ===
ID: ${target.id || 'MANUAL'}
Kategori: ${target.category || '-'}
Nomor: ${target.docNumber || '-'}
Tahun: ${target.year || new Date().getFullYear()}
Status: ${target.status || '-'}
Judul: ${target.title}
${focusNotes ? `Fokus Khusus Reviewer: ${focusNotes}\n` : ''}
Naskah / Substansi Dokumen Target:
${docBodyText || '(Substansi terbatas pada judul dan ringkasan)'}

${corpusBlock}

Berikan hasil telaah dalam format JSON terstruktur sesuai skema.`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      overallComplianceScore: {
        type: Type.INTEGER,
        description: 'Skor keselarasan & mutu kepatuhan hukum dari 0 sampai 100.',
      },
      complianceVerdict: {
        type: Type.STRING,
        description:
          'Pilih persis satu: "Selaras & Memadai", "Perlu Penyesuaian Minor", "Perlu Revisi Substansial", atau "Berpotensi Bertentangan".',
      },
      executiveSummary: {
        type: Type.STRING,
        description: 'Ringkasan eksekutif hasil reviu hukum 2-3 paragraf ringkas dan tegas.',
      },
      hierarchyAndConsistencyAnalysis: {
        type: Type.STRING,
        description:
          'Analisis kesesuaian hierarki peraturan, konsiderans, kejelasan norma, dan konsistensi dengan regulasi lebih tinggi maupun internal BUMD.',
      },
      riskArticles: {
        type: Type.ARRAY,
        description: 'Daftar 3-8 pasal, ayat, diktum, atau klausul kritis berisiko beserta usulan redaksi perbaikan.',
        items: {
          type: Type.OBJECT,
          properties: {
            clauseRef: { type: Type.STRING, description: 'Misal: Pasal 12 ayat (3) / Diktum KEDUA / Langkah SOP #4' },
            riskLevel: { type: Type.STRING, description: 'Tinggi, Sedang, atau Rendah' },
            issue: { type: Type.STRING, description: 'Permasalahan / celah hukum / ketidakjelasan norma' },
            legalImpact: { type: Type.STRING, description: 'Dampak kepatuhan, keuangan, atau operasional' },
            suggestedRevision: { type: Type.STRING, description: 'Usulan rumusan / redaksi perbaikan konkret' },
          },
          required: ['clauseRef', 'riskLevel', 'issue', 'legalImpact', 'suggestedRevision'],
        },
      },
      crossReferences: {
        type: Type.ARRAY,
        description:
          'Pemetaan keterkaitan langsung dengan Produk Hukum / Pedoman / SOP yang ada di katalog aplikasi.',
        items: {
          type: Type.OBJECT,
          properties: {
            refDocId: { type: Type.STRING, description: 'ID dokumen dari katalog aplikasi (atau "EKSTERNAL" jika katalog kosong)' },
            refDocNumber: { type: Type.STRING, description: 'Nomor dokumen rujukan' },
            refDocTitle: { type: Type.STRING, description: 'Judul dokumen rujukan' },
            refCategory: { type: Type.STRING, description: 'Kategori / jenis dokumen rujukan' },
            relationType: {
              type: Type.STRING,
              description:
                'Pilih persis satu: "Dasar Hukum / Selaras", "Tumpang Tindih / Duplikasi", "Potensi Bertentangan", "Perlu Diselaraskan / Turunan", atau "Rujukan SOP Terkait".',
            },
            analysisNote: { type: Type.STRING, description: 'Penjelasan keterkaitan pasal/prosedur antara dokumen target dan dokumen rujukan ini.' },
          },
          required: ['refDocId', 'refDocNumber', 'refDocTitle', 'refCategory', 'relationType', 'analysisNote'],
        },
      },
      spipAndGovernanceNotes: {
        type: Type.STRING,
        description: 'Catatan keselarasan dengan unsur SPIP (PP 60/2008), tata kelola BUMD (PP 54/2017), dan pengendalian anti-fraud.',
      },
      recommendations: {
        type: Type.ARRAY,
        description: 'Daftar 4-7 rekomendasi perbaikan hukum & tindak lanjut SPI yang konkret dan terukur.',
        items: { type: Type.STRING },
      },
    },
    required: [
      'overallComplianceScore',
      'complianceVerdict',
      'executiveSummary',
      'hierarchyAndConsistencyAnalysis',
      'riskArticles',
      'crossReferences',
      'spipAndGovernanceNotes',
      'recommendations',
    ],
  };

  try {
    const parsed = await generateJsonWithRetry<any>(ai, {
      systemInstruction,
      prompt,
      responseSchema,
    });

    const allowedVerdicts = new Set([
      'Selaras & Memadai',
      'Perlu Penyesuaian Minor',
      'Perlu Revisi Substansial',
      'Berpotensi Bertentangan',
    ]);
    const allowedRel = new Set([
      'Dasar Hukum / Selaras',
      'Tumpang Tindih / Duplikasi',
      'Potensi Bertentangan',
      'Perlu Diselaraskan / Turunan',
      'Rujukan SOP Terkait',
    ]);

    const normalized = {
      overallComplianceScore: Math.max(
        0,
        Math.min(100, Number(parsed.overallComplianceScore) || 75)
      ),
      complianceVerdict: allowedVerdicts.has(parsed.complianceVerdict)
        ? parsed.complianceVerdict
        : 'Perlu Penyesuaian Minor',
      executiveSummary: String(parsed.executiveSummary || ''),
      hierarchyAndConsistencyAnalysis: String(parsed.hierarchyAndConsistencyAnalysis || ''),
      riskArticles: Array.isArray(parsed.riskArticles)
        ? parsed.riskArticles.map((r: any) => ({
            clauseRef: String(r?.clauseRef || 'Umum'),
            riskLevel:
              r?.riskLevel === 'Tinggi' || r?.riskLevel === 'Rendah' ? r.riskLevel : 'Sedang',
            issue: String(r?.issue || ''),
            legalImpact: String(r?.legalImpact || ''),
            suggestedRevision: String(r?.suggestedRevision || ''),
          }))
        : [],
      crossReferences: Array.isArray(parsed.crossReferences)
        ? parsed.crossReferences.map((c: any) => ({
            refDocId: String(c?.refDocId || ''),
            refDocNumber: String(c?.refDocNumber || '-'),
            refDocTitle: String(c?.refDocTitle || '-'),
            refCategory: String(c?.refCategory || 'Produk Hukum'),
            relationType: allowedRel.has(c?.relationType)
              ? c.relationType
              : 'Dasar Hukum / Selaras',
            analysisNote: String(c?.analysisNote || ''),
          }))
        : [],
      spipAndGovernanceNotes: String(parsed.spipAndGovernanceNotes || ''),
      recommendations: Array.isArray(parsed.recommendations)
        ? parsed.recommendations.map((x: any) => String(x || '')).filter(Boolean)
        : [],
      aiModel: MODEL_NAME,
    };

    return { status: 200, json: normalized };
  } catch (err) {
    console.error('Error in handleLegalReviewAction:', err);
    const readable = formatReadableError(err);
    return { status: readable.status, json: { error: readable.error } };
  }
}

export async function handleAuditLegalAssistAction(
  body: any,
  ai: GoogleGenAI
): Promise<{ status: number; json: any }> {
  const hasApiKey = Boolean(
    process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
  );
  if (!hasApiKey) {
    return {
      status: 503,
      json: {
        error:
          'API Key Gemini belum dikonfigurasi pada server. Silakan periksa Settings > Secrets.',
      },
    };
  }

  const reportType = String(body?.reportType || 'LHA');
  const reportTitle = String(body?.reportTitle || 'Laporan Audit SPI');
  const reportNumber = String(body?.reportNumber || '-');
  const unitName = String(body?.unitName || 'Seluruh Unit Kerja');
  const periodLabel = String(body?.periodLabel || '-');
  const contextSummary = String(body?.contextSummary || '').slice(0, 14000);
  const findingsSummary = String(body?.findingsSummary || '').slice(0, 10000);
  const customFocus = String(body?.customFocus || '').trim();
  const corpusBlock = buildCorpusPromptBlock(body?.corpus);

  const reportTypeDescMap: Record<string, string> = {
    LHA: 'Laporan Hasil Audit (LHA) Operasional / Kepatuhan SPI',
    SPI_PERIODIC: 'Laporan Pengawasan Berkala SPI (Bulanan / Tahunan)',
    FINANCIAL_PERFORMANCE: 'Laporan Audit Kinerja Keuangan Terpadu (3E, BPKP & SPIP)',
    WBS_RESULT: 'Laporan Hasil Pemeriksaan Khusus Whistleblowing System (WBS)',
    INVESTIGATION: 'Laporan Audit Investigatif & Penanganan Indikasi Fraud',
    EVKIN_SPI: 'Laporan Hasil Evaluasi Kinerja (LHP EVKIN SPI) Penyelenggaraan SPAM Perpipaan Perkotaan BUMD Air Minum',
  };

  const systemInstruction = `Anda adalah Asisten Ahli Audit Intern & Kepatuhan Hukum BUMD Air Minum (Standar AAIPI, GIAS 2024, PP 54/2017, PP 60/2008 SPIP, dan PermenPAN-RB 35/2012).
Tugas Anda adalah menganalisis konteks Laporan Audit dan SECARA SPESIFIK mengaitkannya dengan Peraturan, Pedoman, Produk Hukum (UU/PP/Perda/Perdir/SK/Edaran), dan SOP yang SUDAH DIINPUT di dalam aplikasi ini.
Aturan wajib:
1. WAJIB memprioritaskan dan mengutip secara eksplisit Nomor, Judul, serta Pasal/Ayat/Diktum/Langkah SOP dari dokumen-dokumen yang ada pada katalog aplikasi.
2. Pada complianceMapping, masukkan dokumen yang paling relevan dari katalog aplikasi (gunakan docId, docNumber, dan docTitle yang sama persis dengan katalog). Sertakan pula pedoman/SOP yang relevan.
3. Rumuskan narasi Dasar Hukum, Analisis Kepatuhan/Pengendalian, Ringkasan Eksekutif, dan Rekomendasi Strategis dalam bahasa Indonesia dinas/audit formal yang siap langsung ditempel ke dalam naskah Laporan Audit resmi.
4. Bedakan dengan jelas antara dokumen internal yang sudah ada di aplikasi versus standar umum/nasional bila ada ketentuan yang belum tersedia di repositori internal.`;

  const prompt = `Analisis dan kaitkan Laporan Audit berikut dengan seluruh Produk Hukum, Peraturan, Pedoman, dan SOP yang tersedia di aplikasi:

=== IDENTITAS LAPORAN AUDIT ===
Jenis Laporan: ${reportTypeDescMap[reportType] || reportType}
Nomor Laporan: ${reportNumber}
Judul / Objek: ${reportTitle}
Unit / Entitas: ${unitName}
Periode: ${periodLabel}
${customFocus ? `Arahan / Fokus Khusus Auditor: ${customFocus}\n` : ''}
=== RINGKASAN DATA & KONTEKS LAPORAN ===
${contextSummary || '(Data konteks umum pemeriksaan)'}

${findingsSummary ? `=== TEMUAN / PERMASALAHAN / FAKTA PEMERIKSAAN ===\n${findingsSummary}\n` : ''}
${corpusBlock}

Hasilkan output JSON terstruktur sesuai skema agar auditor dapat langsung menerapkan hasil pemetaan hukum & SOP ini ke dalam bagian-bagian laporan audit.`;

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      legalBasisNarrative: {
        type: Type.STRING,
        description:
          'Narasi formal Dasar Hukum, Peraturan, Pedoman & SOP Pemeriksaan yang mengutip secara spesifik dokumen dari katalog aplikasi (2-3 paragraf + daftar bernomor).',
      },
      complianceMapping: {
        type: Type.ARRAY,
        description:
          'Matriks pemetaan 3-8 peraturan, pedoman, dan SOP yang paling relevan dengan laporan audit ini.',
        items: {
          type: Type.OBJECT,
          properties: {
            docId: { type: Type.STRING, description: 'ID dokumen dari katalog aplikasi' },
            docNumber: { type: Type.STRING, description: 'Nomor dokumen' },
            docTitle: { type: Type.STRING, description: 'Judul peraturan / pedoman / SOP' },
            docType: { type: Type.STRING, description: 'Jenis (Perdir / SK Direktur / SOP / UU / PP / Pedoman)' },
            relevantClause: { type: Type.STRING, description: 'Pasal, ayat, diktum, atau langkah SOP yang terkait' },
            auditRelevance: { type: Type.STRING, description: 'Penjelasan keterkaitan dengan objek/fakta/temuan audit' },
            complianceStatus: {
              type: Type.STRING,
              description: 'Pilih persis satu: "Patuh", "Perlu Perhatian", "Indikasi Penyimpangan", atau "Acuan Kriteria".',
            },
            recommendation: { type: Type.STRING, description: 'Aksi perbaikan atau penegakan aturan spesifik' },
          },
          required: [
            'docId',
            'docNumber',
            'docTitle',
            'docType',
            'relevantClause',
            'auditRelevance',
            'complianceStatus',
            'recommendation',
          ],
        },
      },
      enrichedAnalysis: {
        type: Type.STRING,
        description:
          'Narasi analisis kepatuhan, evaluasi pengendalian internal (SPIP), dan telaah kriteria temuan yang mengaitkan fakta audit dengan pasal peraturan dan langkah SOP yang diinput.',
      },
      strategicRecommendations: {
        type: Type.STRING,
        description:
          'Daftar bernomor rekomendasi strategis SPI yang secara konkret merujuk penerapan, evaluasi, atau revisi Produk Hukum, Pedoman, dan SOP terkait.',
      },
      executiveSummaryAddition: {
        type: Type.STRING,
        description:
          '1-2 paragraf ringkasan eksekutif aspek kepatuhan terhadap peraturan, pedoman, dan SOP siap ditambahkan ke Ringkasan Eksekutif laporan.',
      },
    },
    required: [
      'legalBasisNarrative',
      'complianceMapping',
      'enrichedAnalysis',
      'strategicRecommendations',
      'executiveSummaryAddition',
    ],
  };

  try {
    const parsed = await generateJsonWithRetry<any>(ai, {
      systemInstruction,
      prompt,
      responseSchema,
    });

    const allowedStatuses = new Set([
      'Patuh',
      'Perlu Perhatian',
      'Indikasi Penyimpangan',
      'Acuan Kriteria',
    ]);

    const complianceMapping = Array.isArray(parsed.complianceMapping)
      ? parsed.complianceMapping.map((m: any) => ({
          docId: String(m?.docId || ''),
          docNumber: String(m?.docNumber || '-'),
          docTitle: String(m?.docTitle || '-'),
          docType: String(m?.docType || 'Produk Hukum'),
          relevantClause: String(m?.relevantClause || '-'),
          auditRelevance: String(m?.auditRelevance || ''),
          complianceStatus: allowedStatuses.has(m?.complianceStatus)
            ? m.complianceStatus
            : 'Acuan Kriteria',
          recommendation: String(m?.recommendation || ''),
        }))
      : [];

    return {
      status: 200,
      json: {
        legalBasisNarrative: String(parsed.legalBasisNarrative || ''),
        complianceMapping,
        enrichedAnalysis: String(parsed.enrichedAnalysis || ''),
        strategicRecommendations: String(parsed.strategicRecommendations || ''),
        executiveSummaryAddition: String(parsed.executiveSummaryAddition || ''),
        citedDocCount: complianceMapping.length,
        aiModel: MODEL_NAME,
      },
    };
  } catch (err) {
    console.error('Error in handleAuditLegalAssistAction:', err);
    const readable = formatReadableError(err);
    return { status: readable.status, json: { error: readable.error } };
  }
}
