import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  Eye,
  FileText,
  Loader2,
  Save,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  LegalProductCategory,
  LegalProductDocument,
  LegalProductStatus,
} from '../../types/legalProduct';
import {
  getLegalCategoryMeta,
  LEGAL_PRODUCT_CATEGORIES,
} from '../../lib/legalProductEngine';
import { LegalProductDocumentView } from './LegalProductDocumentView';

interface LegalProductUploadModalProps {
  actorName: string;
  actorRole: string;
  onClose: () => void;
  onSaveConverted: (docData: LegalProductDocument) => Promise<void>;
  onOpenInBuilder: (docData: LegalProductDocument) => void;
}

type InputMode = 'FILE' | 'PASTE';
type ConversionMode = 'AUTO' | 'RAW_TEXT_EXACT' | 'BAB_PASAL' | 'DIKTUM';
type WorkStageId = 'IDLE' | 'VALIDATING' | 'UPLOADING' | 'UPLOADED' | 'PARSING' | 'DONE' | 'ERROR';
type ResultTabId = 'TEXT' | 'STRUCTURE' | 'PREVIEW';

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const DIRECT_INLINE_THRESHOLD_BYTES = 2 * 1024 * 1024;
const UPLOAD_CHUNK_BYTES = 8 * 1024 * 1024;

const CONVERSION_SUBSTEPS = [
  'Membaca seluruh halaman dokumen & mengonversi konten menjadi teks...',
  'Mengidentifikasi kop surat, nomor, tahun, dan pokok materi (Tentang)...',
  'Mengekstrak konsiderans Menimbang, Mengingat & Memperhatikan...',
  'Menyusun batang tubuh (Bab, Pasal, Ayat atau Diktum KESATU..dst.)...',
  'Menata lampiran, penetapan, dan memfinalisasi teks bersih...',
];

interface ProgressState {
  phase: WorkStageId;
  overallPct: number;
  uploadPct: number;
  uploadedBytes: number;
  totalBytes: number;
  chunkDone: number;
  chunkTotal: number;
  uploadComplete: boolean;
  elapsedSeconds: number;
  statusLabel: string;
  detailLabel: string;
}

const INITIAL_PROGRESS: ProgressState = {
  phase: 'IDLE',
  overallPct: 0,
  uploadPct: 0,
  uploadedBytes: 0,
  totalBytes: 0,
  chunkDone: 0,
  chunkTotal: 0,
  uploadComplete: false,
  elapsedSeconds: 0,
  statusLabel: '',
  detailLabel: '',
};

interface ExtractionStats {
  menimbangCount: number;
  mengingatCount: number;
  babCount: number;
  pasalCount: number;
  dictumCount: number;
  attachmentCount: number;
  textLength: number;
  modelUsed: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const sliceLen = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += sliceLen) {
    const sub = bytes.subarray(i, Math.min(i + sliceLen, bytes.length));
    parts.push(String.fromCharCode(...sub));
  }
  return btoa(parts.join(''));
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file dari perangkat.'));
    reader.readAsDataURL(file);
  });
}

function sanitizeGatewayHtmlError(rawText: string, httpStatus?: number): {
  error: string;
  isGatewayHtml: boolean;
} {
  const withoutStyleOrScript = rawText
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<head[\s\S]*?<\/head>/gi, ' ');
  const plain = withoutStyleOrScript.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const low = plain.toLowerCase();
  const isGatewayHtml =
    /<html|<!doctype|<style/i.test(rawText) ||
    low.includes('starting server') ||
    low.includes('bad gateway') ||
    low.includes('service unavailable') ||
    low.includes('gateway timeout');

  if (isGatewayHtml || (httpStatus && [502, 503, 504].includes(httpStatus))) {
    return {
      isGatewayHtml: true,
      error:
        'Server konversi sempat memulihkan koneksi atau kehabisan waktu tunggu untuk berkas tebal. Sistem akan mencoba ulang atau memproses per bagian halaman.',
    };
  }
  return {
    isGatewayHtml: false,
    error: plain
      ? plain.slice(0, 220)
      : `Respons server tidak valid (HTTP ${httpStatus || 500}).`,
  };
}

async function safeReadApiJson(res: Response): Promise<Record<string, any>> {
  const text = await res.text().catch(() => '');
  if (!text.trim()) return {};
  try {
    return JSON.parse(text);
  } catch {
    const sanitized = sanitizeGatewayHtmlError(text, res.status);
    return { error: sanitized.error, __isGatewayHtml: sanitized.isGatewayHtml };
  }
}

async function fetchLegalApiWithRetry(
  payload: Record<string, unknown>,
  options: { timeoutMs?: number; maxRetries?: number } = {}
): Promise<{ status: number; ok: boolean; body: Record<string, any> }> {
  const { timeoutMs = 95_000, maxRetries = 2 } = options;
  let lastErr: any;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch('/api/gemini/parse-legal-product', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify(payload),
      });
      window.clearTimeout(timer);
      const body = await safeReadApiJson(res);
      const isTransientStatus = [502, 503, 504].includes(res.status) || Boolean(body?.__isGatewayHtml);
      if (!res.ok && isTransientStatus && attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        continue;
      }
      return { status: res.status, ok: res.ok, body };
    } catch (err: any) {
      window.clearTimeout(timer);
      lastErr = err;
      const isAbort = err?.name === 'AbortError';
      if (attempt < maxRetries && !isAbort) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        continue;
      }
      if (isAbort && attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      throw err;
    }
  }

  throw lastErr || new Error('Gagal terhubung ke layanan konversi server.');
}

interface PdfPageBatch {
  index: number;
  pageStart: number;
  pageEnd: number;
  pageNumbers: number[];
  base64: string;
}

const PDF_PAGES_PER_BATCH = 6;
const MAX_TEXT_LAYER_INLINE_BYTES = 10 * 1024 * 1024;

async function splitPdfIntoPageBatches(
  file: File,
  pagesPerBatch = PDF_PAGES_PER_BATCH
): Promise<{ totalPages: number; batches: PdfPageBatch[] | null }> {
  try {
    const { PDFDocument } = await import('pdf-lib');
    const arrayBuf = await file.arrayBuffer();
    const srcPdf = await PDFDocument.load(arrayBuf, { ignoreEncryption: true });
    const totalPages = srcPdf.getPageCount();
    if (totalPages <= pagesPerBatch) {
      return { totalPages, batches: null };
    }

    const batches: PdfPageBatch[] = [];
    for (let startIdx = 0; startIdx < totalPages; startIdx += pagesPerBatch) {
      const endIdx = Math.min(totalPages - 1, startIdx + pagesPerBatch - 1);
      const pageIndices: number[] = [];
      const pageNumbers: number[] = [];
      for (let p = startIdx; p <= endIdx; p++) {
        pageIndices.push(p);
        pageNumbers.push(p + 1);
      }

      const subPdf = await PDFDocument.create();
      const copied = await subPdf.copyPages(srcPdf, pageIndices);
      copied.forEach((page) => subPdf.addPage(page));
      const subBytes = await subPdf.save();
      const subBuf = subBytes.buffer.slice(
        subBytes.byteOffset,
        subBytes.byteOffset + subBytes.byteLength
      ) as ArrayBuffer;

      batches.push({
        index: batches.length,
        pageStart: startIdx + 1,
        pageEnd: endIdx + 1,
        pageNumbers,
        base64: arrayBufferToBase64(subBuf),
      });
    }

    return { totalPages, batches };
  } catch {
    // Fallback cleanly to single-file pipeline if PDF structure resists client splitting
    return { totalPages: 0, batches: null };
  }
}

async function splitSpecificPdfPagesIntoBatches(
  file: File,
  pageNumbers1Based: number[],
  pagesPerBatch = PDF_PAGES_PER_BATCH
): Promise<PdfPageBatch[]> {
  if (!pageNumbers1Based.length) return [];
  const { PDFDocument } = await import('pdf-lib');
  const arrayBuf = await file.arrayBuffer();
  const srcPdf = await PDFDocument.load(arrayBuf, { ignoreEncryption: true });
  const totalPages = srcPdf.getPageCount();
  const sortedValidPages = Array.from(
    new Set(pageNumbers1Based.filter((n) => Number.isInteger(n) && n >= 1 && n <= totalPages))
  ).sort((a, b) => a - b);

  const batches: PdfPageBatch[] = [];
  for (let i = 0; i < sortedValidPages.length; i += pagesPerBatch) {
    const chunkPages = sortedValidPages.slice(i, i + pagesPerBatch);
    const pageIndices = chunkPages.map((n) => n - 1);
    const subPdf = await PDFDocument.create();
    const copied = await subPdf.copyPages(srcPdf, pageIndices);
    copied.forEach((page) => subPdf.addPage(page));
    const subBytes = await subPdf.save();
    const subBuf = subBytes.buffer.slice(
      subBytes.byteOffset,
      subBytes.byteOffset + subBytes.byteLength
    ) as ArrayBuffer;

    batches.push({
      index: batches.length,
      pageStart: chunkPages[0],
      pageEnd: chunkPages[chunkPages.length - 1],
      pageNumbers: chunkPages,
      base64: arrayBufferToBase64(subBuf),
    });
  }
  return batches;
}

function postJsonWithUploadProgress(
  url: string,
  payloadObj: Record<string, unknown>,
  onByteProgress: (loadedFraction: number) => void
): Promise<{ status: number; ok: boolean; body: Record<string, any> }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.timeout = 120_000;

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        onByteProgress(Math.min(1, Math.max(0, evt.loaded / evt.total)));
      }
    };

    xhr.onload = () => {
      let body: Record<string, any> = {};
      const text = xhr.responseText || '';
      if (text.trim()) {
        try {
          body = JSON.parse(text);
        } catch {
          const sanitized = sanitizeGatewayHtmlError(text, xhr.status);
          body = { error: sanitized.error };
        }
      }
      resolve({
        status: xhr.status,
        ok: xhr.status >= 200 && xhr.status < 300,
        body,
      });
    };

    xhr.onerror = () => reject(new Error('Koneksi terputus saat mengunggah berkas ke server.'));
    xhr.ontimeout = () => reject(new Error('Waktu unggahan bagian berkas habis (>120 detik).'));
    xhr.send(JSON.stringify(payloadObj));
  });
}

function detectMimeType(file: File): string {
  if (file.type && file.type !== 'application/octet-stream') return file.type;
  const low = file.name.toLowerCase();
  if (low.endsWith('.pdf')) return 'application/pdf';
  if (low.endsWith('.docx')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (low.endsWith('.png')) return 'image/png';
  if (low.endsWith('.jpg') || low.endsWith('.jpeg')) return 'image/jpeg';
  if (low.endsWith('.webp')) return 'image/webp';
  if (low.endsWith('.txt')) return 'text/plain';
  return 'application/pdf';
}

export const LegalProductUploadModal: React.FC<LegalProductUploadModalProps> = ({
  actorName,
  actorRole,
  onClose,
  onSaveConverted,
  onOpenInBuilder,
}) => {
  const [inputMode, setInputMode] = useState<InputMode>('FILE');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [pastedText, setPastedText] = useState('');
  const [categoryHint, setCategoryHint] = useState<'AUTO' | LegalProductCategory>('AUTO');
  const [conversionMode, setConversionMode] = useState<ConversionMode>('AUTO');
  const [initialSaveStatus, setInitialSaveStatus] = useState<LegalProductStatus>('Berlaku / Disahkan');
  const [isDragging, setIsDragging] = useState(false);

  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<ProgressState>(INITIAL_PROGRESS);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [convertedDoc, setConvertedDoc] = useState<LegalProductDocument | null>(null);
  const [stats, setStats] = useState<ExtractionStats | null>(null);
  const [conversionNotes, setConversionNotes] = useState<string[]>([]);
  const [resultTab, setResultTab] = useState<ResultTabId>('TEXT');
  const [copiedText, setCopiedText] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const timerRef = useRef<number | null>(null);

  const stopTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopTimer();
  }, []);

  const handleSelectFile = (file: File | undefined | null) => {
    if (!file) return;
    setErrorMsg(null);
    const low = file.name.toLowerCase();
    const isSupported =
      low.endsWith('.pdf') ||
      low.endsWith('.docx') ||
      low.endsWith('.png') ||
      low.endsWith('.jpg') ||
      low.endsWith('.jpeg') ||
      low.endsWith('.webp') ||
      low.endsWith('.txt');

    if (!isSupported) {
      setErrorMsg(
        'Format berkas tidak didukung. Gunakan PDF, Word (.docx), Gambar Scan (PNG/JPG/WEBP), atau Teks (.txt).'
      );
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setErrorMsg('Ukuran berkas melebihi batas maksimum 50 MB.');
      return;
    }
    setSelectedFile(file);
    setConvertedDoc(null);
    setStats(null);
    setProgress(INITIAL_PROGRESS);
  };

  const handleStartConversion = async () => {
    setErrorMsg(null);

    if (inputMode === 'FILE' && !selectedFile) {
      setErrorMsg('Silakan pilih berkas produk hukum (PDF / DOCX / Gambar / TXT) terlebih dahulu.');
      return;
    }
    if (inputMode === 'PASTE' && pastedText.trim().length < 30) {
      setErrorMsg('Teks naskah yang ditempel terlalu singkat (minimal 30 karakter).');
      return;
    }

    stopTimer();
    setIsProcessing(true);
    setConvertedDoc(null);
    setStats(null);

    const startedAt = Date.now();
    const totalBytes =
      inputMode === 'FILE' && selectedFile
        ? selectedFile.size
        : new Blob([pastedText]).size;
    const sourceName =
      inputMode === 'FILE' && selectedFile ? selectedFile.name : 'naskah-teks-tempelan.txt';

    let hasCompletedUpload = false;

    setProgress({
      phase: 'VALIDATING',
      overallPct: 5,
      uploadPct: 0,
      uploadedBytes: 0,
      totalBytes,
      chunkDone: 0,
      chunkTotal: 1,
      uploadComplete: false,
      elapsedSeconds: 0,
      statusLabel: 'Tahap 1/4 · Memeriksa Berkas Produk Hukum...',
      detailLabel: `${sourceName} (${formatBytes(totalBytes)})`,
    });

    try {
      let mimeType = 'text/plain';
      let fileBase64 = '';
      let docxBase64 = '';
      let plainText = '';
      let geminiFileUri = '';
      let geminiFileName = '';
      let pdfBatches: PdfPageBatch[] | null = null;
      let pdfTotalPages = 0;
      let pdfPreExtractedText = '';
      let pdfDetectedMargins: LegalProductDocument['pageMargins'] | undefined;

      if (inputMode === 'PASTE') {
        plainText = pastedText.replace(/\s+$/, '');
        hasCompletedUpload = true;
        setProgress({
          phase: 'UPLOADED',
          overallPct: 45,
          uploadPct: 100,
          uploadedBytes: totalBytes,
          totalBytes,
          chunkDone: 1,
          chunkTotal: 1,
          uploadComplete: true,
          elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
          statusLabel: 'Tahap 2/4 Selesai · Teks Naskah Siap Diproses',
          detailLabel: `${formatBytes(totalBytes)} teks siap dikonversi ke struktur hukum`,
        });
      } else if (selectedFile) {
        mimeType = detectMimeType(selectedFile);
        const low = selectedFile.name.toLowerCase();

        if (low.endsWith('.pdf') && selectedFile.size <= MAX_TEXT_LAYER_INLINE_BYTES) {
          setProgress((prev) => ({
            ...prev,
            phase: 'UPLOADING',
            overallPct: 24,
            uploadPct: 60,
            uploadedBytes: Math.round(totalBytes * 0.6),
            statusLabel: 'Tahap 2/4 · Membaca Lapisan Teks PDF Secara Instan...',
            detailLabel: `${selectedFile.name} (${formatBytes(totalBytes)})`,
          }));

          const pdfDataUrl = await readFileAsDataUrl(selectedFile);
          hasCompletedUpload = true;

          setProgress((prev) => ({
            ...prev,
            phase: 'UPLOADED',
            overallPct: 45,
            uploadPct: 100,
            uploadedBytes: totalBytes,
            chunkDone: 1,
            chunkTotal: 1,
            uploadComplete: true,
            elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
            statusLabel: 'Tahap 2/4 Selesai · Mengekstrak Halaman & Margin PDF...',
            detailLabel: `${formatBytes(totalBytes)} siap dianalisis lapisan teksnya`,
          }));

          const layerRes = await fetchLegalApiWithRetry(
            {
              action: 'extract_pdf_text_layer',
              actorRole,
              fileName: sourceName,
              mimeType: 'application/pdf',
              fileBase64: pdfDataUrl,
            },
            { timeoutMs: 45_000, maxRetries: 1 }
          );

          if (layerRes.ok && Array.isArray(layerRes.body?.pageTexts)) {
            const pageTexts: string[] = [...layerRes.body.pageTexts];
            const scannedPages: number[] = Array.isArray(layerRes.body.scannedPageNumbers)
              ? layerRes.body.scannedPageNumbers
              : [];
            pdfTotalPages = Number(layerRes.body.totalPages || pageTexts.length || 1);
            if (layerRes.body.pageMargins) {
              pdfDetectedMargins = layerRes.body.pageMargins;
            }

            if (scannedPages.length === 0) {
              pdfPreExtractedText = pageTexts
                .map((t) => String(t || '').trimEnd())
                .filter((t) => t.trim().length > 0)
                .join('\n\n')
                .slice(0, 350_000);
            } else {
              // Hybrid PDF: OCR only scanned pages (6 pages/batch), keep digital pages intact
              const scanBatches = await splitSpecificPdfPagesIntoBatches(
                selectedFile,
                scannedPages,
                PDF_PAGES_PER_BATCH
              );

              if (scanBatches.length > 0) {
                const totalScanBatches = scanBatches.length;
                let doneScanBatches = 0;
                const ocrChunksByStartPage = new Map<number, string>();

                setProgress((prev) => ({
                  ...prev,
                  phase: 'PARSING',
                  overallPct: 50,
                  chunkDone: 0,
                  chunkTotal: totalScanBatches,
                  elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
                  statusLabel: `Tahap 3/4 · Membaca ${scannedPages.length} Halaman Scan (${pdfTotalPages - scannedPages.length} Halaman Teks Instan)...`,
                  detailLabel: `Hanya memproses bagian scan ${scanBatches[0].pageStart}–${scanBatches[0].pageEnd}...`,
                }));

                timerRef.current = window.setInterval(() => {
                  const elapsed = Math.floor((Date.now() - startedAt) / 1000);
                  setProgress((prev) =>
                    prev.phase === 'PARSING' ? { ...prev, elapsedSeconds: elapsed } : prev
                  );
                }, 1000);

                const CONCURRENCY = 2;
                let cursor = 0;
                const runScanWorker = async () => {
                  while (cursor < totalScanBatches) {
                    const bIdx = cursor++;
                    const batch = scanBatches[bIdx];
                    const res = await fetchLegalApiWithRetry(
                      {
                        action: 'transcribe_verbatim_batch',
                        actorRole,
                        actorName,
                        fileName: sourceName,
                        mimeType: 'application/pdf',
                        fileBase64: batch.base64,
                        pageStart: batch.pageStart,
                        pageEnd: batch.pageEnd,
                        totalPages: pdfTotalPages,
                      },
                      { timeoutMs: 80_000, maxRetries: 2 }
                    );
                    if (!res.ok || typeof res.body?.text !== 'string') {
                      throw new Error(
                        res.body?.error ||
                          `Gagal membaca halaman scan ${batch.pageStart}–${batch.pageEnd} (HTTP ${res.status}).`
                      );
                    }
                    ocrChunksByStartPage.set(batch.pageNumbers[0], String(res.body.text || '').trim());
                    doneScanBatches += 1;
                    const batchPct = Math.round(50 + (doneScanBatches / totalScanBatches) * 40);
                    setProgress((prev) => ({
                      ...prev,
                      overallPct: batchPct,
                      chunkDone: doneScanBatches,
                      chunkTotal: totalScanBatches,
                      elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
                      statusLabel: `Tahap 3/4 · Membaca Halaman Scan (${doneScanBatches}/${totalScanBatches} Bagian)...`,
                      detailLabel: `Halaman scan ${batch.pageStart}–${batch.pageEnd} selesai dibaca.`,
                    }));
                  }
                };

                await Promise.all(
                  Array.from({ length: Math.min(CONCURRENCY, totalScanBatches) }, () => runScanWorker())
                );
                stopTimer();

                const scannedSet = new Set(scannedPages);
                const mergedPages: string[] = [];
                for (let pNum = 1; pNum <= pdfTotalPages; pNum++) {
                  if (ocrChunksByStartPage.has(pNum)) {
                    const ocrBlock = ocrChunksByStartPage.get(pNum);
                    if (ocrBlock) mergedPages.push(ocrBlock);
                  } else if (!scannedSet.has(pNum)) {
                    const digitalBlock = String(pageTexts[pNum - 1] || '').trimEnd();
                    if (digitalBlock.trim()) mergedPages.push(digitalBlock);
                  }
                }
                pdfPreExtractedText = mergedPages.join('\n\n').slice(0, 350_000);
              }
            }
          } else {
            // Fallback to full-page batch splitting if text-layer endpoint failed
            fileBase64 = pdfDataUrl;
            const splitRes = await splitPdfIntoPageBatches(selectedFile, PDF_PAGES_PER_BATCH);
            pdfBatches = splitRes.batches;
            pdfTotalPages = splitRes.totalPages;
          }
        } else if (low.endsWith('.pdf')) {
          setProgress((prev) => ({
            ...prev,
            phase: 'VALIDATING',
            overallPct: 12,
            statusLabel: 'Tahap 1/4 · Memeriksa Jumlah Halaman PDF Besar...',
            detailLabel: `${selectedFile.name} (${formatBytes(totalBytes)})`,
          }));
          const splitRes = await splitPdfIntoPageBatches(selectedFile, PDF_PAGES_PER_BATCH);
          pdfBatches = splitRes.batches;
          pdfTotalPages = splitRes.totalPages;
        }

        if (pdfPreExtractedText.trim().length > 0) {
          plainText = pdfPreExtractedText;
        } else if (pdfBatches && pdfBatches.length > 1) {
          hasCompletedUpload = true;
          setProgress({
            phase: 'UPLOADED',
            overallPct: 45,
            uploadPct: 100,
            uploadedBytes: totalBytes,
            totalBytes,
            chunkDone: pdfBatches.length,
            chunkTotal: pdfBatches.length,
            uploadComplete: true,
            elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
            statusLabel: `Tahap 2/4 Selesai · PDF ${pdfTotalPages} Halaman Dibagi Menjadi ${pdfBatches.length} Bagian Anti-Timeout`,
            detailLabel: `Memproses maksimal ${PDF_PAGES_PER_BATCH} halaman per bagian agar konversi cepat & stabil.`,
          });
        } else if (low.endsWith('.txt')) {
          plainText = await selectedFile.text();
          hasCompletedUpload = true;
          setProgress({
            phase: 'UPLOADED',
            overallPct: 45,
            uploadPct: 100,
            uploadedBytes: totalBytes,
            totalBytes,
            chunkDone: 1,
            chunkTotal: 1,
            uploadComplete: true,
            elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
            statusLabel: 'Tahap 2/4 Selesai · 100% Terunggah Sempurna',
            detailLabel: `${formatBytes(totalBytes)} file teks terbaca`,
          });
        } else if (low.endsWith('.docx')) {
          setProgress((prev) => ({
            ...prev,
            phase: 'UPLOADING',
            overallPct: 24,
            uploadPct: 50,
            uploadedBytes: Math.round(totalBytes * 0.5),
            statusLabel: 'Tahap 2/4 · Mengunggah & Membaca Dokumen Word (.docx)...',
            detailLabel: `${formatBytes(totalBytes)}`,
          }));
          docxBase64 = await readFileAsDataUrl(selectedFile);
          hasCompletedUpload = true;
          setProgress((prev) => ({
            ...prev,
            phase: 'UPLOADED',
            overallPct: 45,
            uploadPct: 100,
            uploadedBytes: totalBytes,
            chunkDone: 1,
            chunkTotal: 1,
            uploadComplete: true,
            elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
            statusLabel: 'Tahap 2/4 Selesai · 100% Terunggah Sempurna',
            detailLabel: `${formatBytes(totalBytes)} dokumen Word siap diekstrak ke teks`,
          }));
        } else if (selectedFile.size <= DIRECT_INLINE_THRESHOLD_BYTES) {
          if (!fileBase64) {
            setProgress((prev) => ({
              ...prev,
              phase: 'UPLOADING',
              overallPct: 24,
              uploadPct: 55,
              uploadedBytes: Math.round(totalBytes * 0.55),
              statusLabel: 'Tahap 2/4 · Mengunggah Berkas ke Server...',
              detailLabel: `${formatBytes(totalBytes)}`,
            }));
            fileBase64 = await readFileAsDataUrl(selectedFile);
          }
          hasCompletedUpload = true;
          setProgress((prev) => ({
            ...prev,
            phase: 'UPLOADED',
            overallPct: 45,
            uploadPct: 100,
            uploadedBytes: totalBytes,
            chunkDone: 1,
            chunkTotal: 1,
            uploadComplete: true,
            elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
            statusLabel: 'Tahap 2/4 Selesai · 100% Terunggah Sempurna',
            detailLabel: `${formatBytes(totalBytes)} / ${formatBytes(totalBytes)} siap dikonversi`,
          }));
        } else {
          // Resumable chunked upload (8 MB chunks) for large PDFs / scans up to 50 MB
          const totalChunks = Math.ceil(selectedFile.size / UPLOAD_CHUNK_BYTES);
          setProgress({
            phase: 'UPLOADING',
            overallPct: 10,
            uploadPct: 2,
            uploadedBytes: 0,
            totalBytes,
            chunkDone: 0,
            chunkTotal: totalChunks,
            uploadComplete: false,
            elapsedSeconds: 0,
            statusLabel: 'Tahap 2/4 · Memulai Sesi Unggahan Berkas Besar...',
            detailLabel: `0 B / ${formatBytes(totalBytes)} · 0/${totalChunks} bagian`,
          });

          const startRes = await fetch('/api/gemini/parse-legal-product', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              action: 'upload_start',
              actorRole,
              fileName: selectedFile.name,
              mimeType,
              fileSize: selectedFile.size,
            }),
          });
          const startBody = await safeReadApiJson(startRes);
          if (!startRes.ok || !startBody?.sessionToken) {
            throw new Error(
              startBody?.error ||
                `Gagal memulai sesi unggahan berkas (HTTP ${startRes.status}).`
            );
          }

          const sessionToken = String(startBody.sessionToken);

          for (let idx = 0; idx < totalChunks; idx++) {
            const startOffset = idx * UPLOAD_CHUNK_BYTES;
            const endOffset = Math.min(selectedFile.size, startOffset + UPLOAD_CHUNK_BYTES);
            const chunkBuf = await selectedFile.slice(startOffset, endOffset).arrayBuffer();
            const chunkBase64 = arrayBufferToBase64(chunkBuf);
            const isFinalChunk = idx === totalChunks - 1;

            const chunkRes = await postJsonWithUploadProgress(
              '/api/gemini/parse-legal-product',
              {
                action: 'upload_chunk',
                actorRole,
                mimeType,
                sessionToken,
                chunkBase64,
                offset: startOffset,
                isFinalChunk,
              },
              (frac) => {
                const liveBytes = Math.min(
                  totalBytes,
                  Math.round(startOffset + frac * (endOffset - startOffset))
                );
                const livePct = Math.min(99, Math.round((liveBytes / totalBytes) * 100));
                const liveOverall = 10 + Math.round((livePct / 100) * 34);
                setProgress((prev) =>
                  prev.phase === 'UPLOADING'
                    ? {
                        ...prev,
                        overallPct: liveOverall,
                        uploadPct: Math.max(prev.uploadPct, livePct),
                        uploadedBytes: Math.max(prev.uploadedBytes, liveBytes),
                        elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
                        statusLabel: `Tahap 2/4 · Mengunggah Dokumen (${livePct}%)...`,
                        detailLabel: `${formatBytes(liveBytes)} / ${formatBytes(
                          totalBytes
                        )} · Bagian ${idx + 1}/${totalChunks}`,
                      }
                    : prev
                );
              }
            );

            if (!chunkRes.ok) {
              throw new Error(
                chunkRes.body?.error ||
                  `Gagal mengunggah bagian ke-${idx + 1} (HTTP ${chunkRes.status}).`
              );
            }

            const pct = Math.round((endOffset / totalBytes) * 100);
            setProgress({
              phase: isFinalChunk ? 'UPLOADED' : 'UPLOADING',
              overallPct: 10 + Math.round((pct / 100) * 35),
              uploadPct: pct,
              uploadedBytes: endOffset,
              totalBytes,
              chunkDone: idx + 1,
              chunkTotal: totalChunks,
              uploadComplete: isFinalChunk,
              elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
              statusLabel: isFinalChunk
                ? 'Tahap 2/4 Selesai · Upload 100% Sempurna'
                : `Tahap 2/4 · Mengunggah Dokumen (${pct}%)...`,
              detailLabel: `${formatBytes(endOffset)} / ${formatBytes(totalBytes)} · Bagian ${
                idx + 1
              }/${totalChunks}`,
            });

            if (isFinalChunk) {
              if (!chunkRes.body?.geminiFileUri || !chunkRes.body?.geminiFileName) {
                throw new Error('Server gagal memfinalisasi berkas yang diunggah.');
              }
              geminiFileUri = String(chunkRes.body.geminiFileUri);
              geminiFileName = String(chunkRes.body.geminiFileName);
              hasCompletedUpload = true;
            }
          }
        }
      }

      let finalDocBody: Record<string, any> | null = null;

      // LARGE MULTI-PAGE PDF BATCH PIPELINE (> 10 MB PDFs)
      if (!plainText.trim() && pdfBatches && pdfBatches.length > 1) {
        const totalBatches = pdfBatches.length;
        const batchTexts: string[] = new Array(totalBatches).fill('');
        let completedBatches = 0;

        setProgress((prev) => ({
          ...prev,
          phase: 'PARSING',
          overallPct: 48,
          uploadPct: 100,
          uploadComplete: true,
          chunkDone: 0,
          chunkTotal: totalBatches,
          elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
          statusLabel: `Tahap 3/4 · Mengonversi ${pdfTotalPages} Halaman (${totalBatches} Bagian)...`,
          detailLabel: `Memulai konversi teks bagian halaman 1–${pdfBatches[0].pageEnd} dari ${pdfTotalPages}...`,
        }));

        timerRef.current = window.setInterval(() => {
          const elapsed = Math.floor((Date.now() - startedAt) / 1000);
          setProgress((prev) =>
            prev.phase === 'PARSING' ? { ...prev, elapsedSeconds: elapsed } : prev
          );
        }, 1000);

        const CONCURRENCY = 2;
        let cursor = 0;

        const runWorker = async () => {
          while (cursor < totalBatches) {
            const batchIdx = cursor++;
            const batch = pdfBatches![batchIdx];

            // Try fast text-layer extraction per 6-page batch first before calling Vision OCR
            let extractedBatchText = '';
            const layerBatchRes = await fetchLegalApiWithRetry(
              {
                action: 'extract_pdf_text_layer',
                actorRole,
                fileName: sourceName,
                mimeType: 'application/pdf',
                fileBase64: batch.base64,
              },
              { timeoutMs: 30_000, maxRetries: 1 }
            ).catch(() => null);

            if (
              layerBatchRes?.ok &&
              Array.isArray(layerBatchRes.body?.pageTexts) &&
              Array.isArray(layerBatchRes.body?.scannedPageNumbers) &&
              layerBatchRes.body.scannedPageNumbers.length === 0
            ) {
              extractedBatchText = layerBatchRes.body.pageTexts
                .map((t: any) => String(t || '').trimEnd())
                .filter((t: string) => t.trim().length > 0)
                .join('\n\n');
              if (!pdfDetectedMargins && layerBatchRes.body?.pageMargins) {
                pdfDetectedMargins = layerBatchRes.body.pageMargins;
              }
            } else {
              const res = await fetchLegalApiWithRetry(
                {
                  action: 'transcribe_verbatim_batch',
                  actorRole,
                  actorName,
                  fileName: sourceName,
                  mimeType: 'application/pdf',
                  fileBase64: batch.base64,
                  pageStart: batch.pageStart,
                  pageEnd: batch.pageEnd,
                  totalPages: pdfTotalPages,
                },
                { timeoutMs: 80_000, maxRetries: 2 }
              );

              if (!res.ok || typeof res.body?.text !== 'string') {
                throw new Error(
                  res.body?.error ||
                    `Gagal mengonversi halaman ${batch.pageStart}–${batch.pageEnd} (HTTP ${res.status}).`
                );
              }
              extractedBatchText = String(res.body.text || '').trim();
            }

            batchTexts[batchIdx] = extractedBatchText;
            completedBatches += 1;
            const batchPct = Math.round(48 + (completedBatches / totalBatches) * 44);
            setProgress((prev) => ({
              ...prev,
              overallPct: batchPct,
              chunkDone: completedBatches,
              chunkTotal: totalBatches,
              elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
              statusLabel: `Tahap 3/4 · Mengonversi Halaman PDF (${completedBatches}/${totalBatches} Bagian)...`,
              detailLabel: `Halaman ${batch.pageStart}–${batch.pageEnd} dari ${pdfTotalPages} selesai dikonversi ke teks.`,
            }));
          }
        };

        await Promise.all(
          Array.from({ length: Math.min(CONCURRENCY, totalBatches) }, () => runWorker())
        );

        plainText = batchTexts.filter(Boolean).join('\n\n').slice(0, 350_000);
        if (!plainText.trim()) {
          throw new Error(
            'Hasil konversi teks dari seluruh halaman PDF kosong. Pastikan PDF terbaca atau tidak terkunci.'
          );
        }
        stopTimer();
      }

      // FINALIZATION WHEN PLAIN TEXT IS ALREADY ASSEMBLED (INSTANT PDF / LARGE PDF / TXT / PASTE)
      if (plainText.trim().length > 0 && !docxBase64 && !geminiFileUri && !fileBase64) {
        const hasExplicitPasal = /\bpasal\s+\d+\b/i.test(plainText);
        const hasExplicitDiktum =
          /\bmemutuskan\b/i.test(plainText) && /\bkesatu\b/i.test(plainText);
        const needsStructuredPass =
          conversionMode === 'BAB_PASAL' ||
          conversionMode === 'DIKTUM' ||
          (conversionMode === 'AUTO' && (hasExplicitPasal || hasExplicitDiktum));

        setProgress((prev) => ({
          ...prev,
          phase: 'PARSING',
          overallPct: 92,
          uploadPct: 100,
          uploadComplete: true,
          elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
          statusLabel: 'Tahap 3/4 · Menyusun Identitas & Struktur Naskah Hukum...',
          detailLabel: needsStructuredPass
            ? `Menata Bab/Pasal & Diktum dari ${plainText.length.toLocaleString('id-ID')} karakter teks (${pdfTotalPages || 'naskah'} halaman)...`
            : `Menyusun ${plainText.length.toLocaleString('id-ID')} karakter teks asli sesuai margin...`,
        }));

        if (!needsStructuredPass) {
          const finRes = await fetchLegalApiWithRetry(
            {
              action: 'finalize_verbatim_metadata',
              actorRole,
              actorName,
              categoryHint,
              fileName: sourceName,
              mimeType,
              textSample: plainText.slice(0, 12_000),
              plainText,
              ...(pdfDetectedMargins ? { pageMargins: pdfDetectedMargins } : {}),
            },
            { timeoutMs: 65_000, maxRetries: 2 }
          );

          if (!finRes.ok || !finRes.body?.document) {
            throw new Error(
              finRes.body?.error ||
                `Gagal memfinalisasi dokumen teks (HTTP ${finRes.status}).`
            );
          }
          finalDocBody = finRes.body;
        } else {
          // Single-request deterministic+AI structural parsing (never splits into brittle 18K JSON chunks)
          const structRes = await fetchLegalApiWithRetry(
            {
              action: 'parse',
              actorRole,
              actorName,
              categoryHint,
              conversionMode,
              fileName: sourceName,
              mimeType,
              plainText,
              ...(pdfDetectedMargins ? { pageMargins: pdfDetectedMargins } : {}),
            },
            { timeoutMs: 95_000, maxRetries: 2 }
          );

          if (!structRes.ok || !structRes.body?.document) {
            throw new Error(
              structRes.body?.error ||
                `Gagal menyusun struktur produk hukum (HTTP ${structRes.status}).`
            );
          }
          finalDocBody = structRes.body;
        }
        stopTimer();
      } else {
        // SINGLE-REQUEST PIPELINE (DOCX, TXT, Paste, Image, or PDF <= 6 pages)
        setProgress((prev) => ({
          ...prev,
          phase: 'PARSING',
          overallPct: 48,
          uploadPct: 100,
          uploadComplete: true,
          elapsedSeconds: Math.floor((Date.now() - startedAt) / 1000),
          statusLabel: 'Tahap 3/4 · Mengonversi Dokumen Jadi Teks & Struktur Hukum...',
          detailLabel: CONVERSION_SUBSTEPS[0],
        }));

        let tick = 0;
        timerRef.current = window.setInterval(() => {
          tick += 1;
          const elapsed = Math.floor((Date.now() - startedAt) / 1000);
          const smoothPct = Math.min(92, Math.round(48 + 44 * (1 - Math.exp(-tick / 14))));
          const subIdx = Math.min(CONVERSION_SUBSTEPS.length - 1, Math.floor(tick / 4));
          setProgress((prev) =>
            prev.phase === 'PARSING'
              ? {
                  ...prev,
                  overallPct: smoothPct,
                  elapsedSeconds: elapsed,
                  detailLabel: CONVERSION_SUBSTEPS[subIdx],
                }
              : prev
          );
        }, 1000);

        const parseRes = await fetchLegalApiWithRetry(
          {
            action: 'parse',
            actorRole,
            actorName,
            categoryHint,
            conversionMode,
            fileName: sourceName,
            mimeType,
            geminiFileUri: geminiFileUri || undefined,
            geminiFileName: geminiFileName || undefined,
            fileBase64: fileBase64 || undefined,
            docxBase64: docxBase64 || undefined,
            plainText: plainText || undefined,
          },
          { timeoutMs: 110_000, maxRetries: 2 }
        );

        stopTimer();

        if (!parseRes.ok || !parseRes.body?.document) {
          throw new Error(
            parseRes.body?.error ||
              `Gagal mengonversi dokumen produk hukum (HTTP ${parseRes.status}).`
          );
        }
        finalDocBody = parseRes.body;
      }

      if (!finalDocBody?.document) {
        throw new Error('Dokumen hasil konversi tidak diterima dari server.');
      }

      const parsedDoc: LegalProductDocument = {
        ...(finalDocBody.document as LegalProductDocument),
        status: initialSaveStatus,
        ...(initialSaveStatus === 'Berlaku / Disahkan'
          ? { approvedAt: new Date().toISOString() }
          : {}),
      };

      const totalElapsed = Math.floor((Date.now() - startedAt) / 1000);
      setConvertedDoc(parsedDoc);
      setStats(finalDocBody.stats || null);
      setConversionNotes(
        Array.isArray(finalDocBody.conversionNotes) ? finalDocBody.conversionNotes : []
      );
      setResultTab('TEXT');
      setProgress({
        phase: 'DONE',
        overallPct: 100,
        uploadPct: 100,
        uploadedBytes: totalBytes,
        totalBytes,
        chunkDone: pdfBatches ? pdfBatches.length : 1,
        chunkTotal: pdfBatches ? pdfBatches.length : 1,
        uploadComplete: true,
        elapsedSeconds: totalElapsed,
        statusLabel: `Tahap 4/4 Selesai · Konversi Teks 100% Berhasil (${formatElapsed(
          totalElapsed
        )})`,
        detailLabel: `${parsedDoc.documentHeading} ${parsedDoc.numberLineDisplay} siap disimpan.`,
      });
    } catch (err: any) {
      stopTimer();
      const rawErrMsg =
        err?.name === 'AbortError'
          ? 'Waktu konversi bagian dokumen habis. Silakan klik Proses & Konversi kembali untuk mencoba ulang.'
          : err?.message || 'Gagal memproses dokumen produk hukum.';
      const msg =
        /<style|<html|<!doctype/i.test(rawErrMsg)
          ? sanitizeGatewayHtmlError(rawErrMsg).error
          : rawErrMsg;
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setErrorMsg(msg);
      setProgress((prev) => ({
        ...prev,
        phase: 'ERROR',
        uploadComplete: hasCompletedUpload,
        elapsedSeconds: elapsed,
        statusLabel: hasCompletedUpload
          ? 'Berkas 100% Terunggah, namun Konversi Teks Gagal'
          : `Proses Terhenti di ${prev.overallPct}%`,
        detailLabel: msg,
      }));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCopyPlainText = async () => {
    if (!convertedDoc?.convertedPlainText) return;
    try {
      await navigator.clipboard.writeText(convertedDoc.convertedPlainText);
      setCopiedText(true);
      window.setTimeout(() => setCopiedText(false), 2500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveDirectly = async () => {
    if (!convertedDoc || isSaving) return;
    setIsSaving(true);
    setErrorMsg(null);
    try {
      const finalDoc: LegalProductDocument = {
        ...convertedDoc,
        updatedBy: actorName,
        updatedAt: new Date().toISOString(),
        ...(convertedDoc.status === 'Berlaku / Disahkan' && !convertedDoc.approvedAt
          ? { approvedAt: new Date().toISOString() }
          : {}),
      };
      await onSaveConverted(finalDoc);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan produk hukum ke database.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCategoryOverride = (cat: LegalProductCategory) => {
    if (!convertedDoc) return;
    const meta = getLegalCategoryMeta(cat);
    if (convertedDoc.structureMode === 'TEKS_ASLI') {
      setConvertedDoc({
        ...convertedDoc,
        category: cat,
        documentHeading: meta.defaultHeading,
      });
      return;
    }
    setConvertedDoc({
      ...convertedDoc,
      category: cat,
      documentHeading: meta.defaultHeading,
      structureMode:
        cat === 'SK_DIREKTUR'
          ? convertedDoc.dictums?.length
            ? 'DIKTUM'
            : convertedDoc.structureMode
          : convertedDoc.chapters?.length
          ? 'BAB_PASAL'
          : meta.defaultStructure,
    });
  };

  const plainTextStats = React.useMemo(() => {
    const txt = convertedDoc?.convertedPlainText || '';
    const chars = txt.length;
    const words = txt.trim() ? txt.trim().split(/\s+/).length : 0;
    const lines = txt ? txt.split('\n').length : 0;
    return { chars, words, lines };
  }, [convertedDoc?.convertedPlainText]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-700 flex items-center gap-1.5">
              <UploadCloud className="w-3.5 h-3.5" />
              Upload &amp; Konversi Dokumen Produk Hukum ke Teks
            </div>
            <h3 className="text-base font-bold text-slate-900 truncate">
              Konversi PDF / Word / Scan Menjadi Naskah Teks Produk Hukum Resmi
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* Input Config Card */}
          <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/40 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setInputMode('FILE')}
                  disabled={isProcessing}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    inputMode === 'FILE'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Unggah Berkas (PDF / DOCX / Gambar / TXT)
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('PASTE')}
                  disabled={isProcessing}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                    inputMode === 'PASTE'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Tempel Teks Naskah
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-600">Hirarki:</span>
                  <select
                    value={categoryHint}
                    onChange={(e) => {
                      const val = e.target.value as 'AUTO' | LegalProductCategory;
                      setCategoryHint(val);
                      if (val === 'EDARAN_INSTRUKSI' || val === 'LAINNYA') {
                        setConversionMode('RAW_TEXT_EXACT');
                      }
                    }}
                    disabled={isProcessing}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs font-semibold"
                  >
                    <option value="AUTO">Otomatis Deteksi AI</option>
                    {LEGAL_PRODUCT_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.order}. {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-600">Mode Konversi:</span>
                  <select
                    value={conversionMode}
                    onChange={(e) => setConversionMode(e.target.value as ConversionMode)}
                    disabled={isProcessing}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs font-semibold"
                  >
                    <option value="AUTO">
                      Otomatis (Teks Asli jika Pedoman / Non-Pasal)
                    </option>
                    <option value="RAW_TEXT_EXACT">
                      Teks Asli Sesuai Margin (Tanpa Tambah Pasal)
                    </option>
                    <option value="BAB_PASAL">Tata ke BAB &amp; Pasal</option>
                    <option value="DIKTUM">Tata ke Diktum Keputusan</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-slate-600">Status Simpan:</span>
                  <select
                    value={initialSaveStatus}
                    onChange={(e) => {
                      const val = e.target.value as LegalProductStatus;
                      setInitialSaveStatus(val);
                      if (convertedDoc) {
                        setConvertedDoc({ ...convertedDoc, status: val });
                      }
                    }}
                    disabled={isProcessing}
                    className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs font-semibold"
                  >
                    <option value="Berlaku / Disahkan">
                      Berlaku / Disahkan (Langsung Terlihat Semua Pegawai)
                    </option>
                    <option value="Draft">Draft (Review Internal Superuser)</option>
                  </select>
                </div>
              </div>
            </div>

            {inputMode === 'FILE' ? (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  if (!isProcessing) setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  if (!isProcessing) handleSelectFile(e.dataTransfer.files?.[0]);
                }}
                onClick={() => !isProcessing && fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors cursor-pointer ${
                  isDragging
                    ? 'border-teal-600 bg-teal-50/70'
                    : selectedFile
                    ? 'border-emerald-300 bg-emerald-50/40'
                    : 'border-slate-300 bg-white hover:border-teal-500 hover:bg-slate-50'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.png,.jpg,.jpeg,.webp,.txt"
                  className="hidden"
                  onChange={(e) => handleSelectFile(e.target.files?.[0])}
                />
                <UploadCloud
                  className={`w-9 h-9 mx-auto mb-2 ${
                    selectedFile ? 'text-emerald-700' : 'text-teal-700'
                  }`}
                />
                {selectedFile ? (
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-slate-900">{selectedFile.name}</div>
                    <div className="text-xs text-slate-600 tabular-nums">
                      Ukuran: {formatBytes(selectedFile.size)} · Klik untuk mengganti berkas
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-slate-900">
                      Tarik &amp; Lepas atau Klik untuk Memilih Dokumen Produk Hukum
                    </div>
                    <div className="text-xs text-slate-500">
                      Mendukung PDF (maks. 50 MB, teks maupun hasil scan), Microsoft Word (.docx),
                      Gambar (PNG/JPG/WEBP), dan Teks (.txt).
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="block font-semibold text-slate-700">
                  Tempel Teks Produk Hukum (Perdir / SK Direktur / Surat Edaran)
                </label>
                <textarea
                  rows={7}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  disabled={isProcessing}
                  placeholder="Tempelkan isi lengkap naskah peraturan/keputusan (Kop, Nomor, Menimbang, Mengingat, Bab/Pasal atau Diktum, hingga Lampiran)..."
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl bg-white text-xs font-mono leading-relaxed"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-[11px] text-slate-500">
                {conversionMode === 'RAW_TEXT_EXACT'
                  ? 'Mode Teks Asli aktif: dokumen (mis. Buku Pedoman / SOP) dikonversi langsung menjadi teks sesuai margin & spasi aslinya tanpa menambahkan Pasal apa pun.'
                  : 'Otomatis mendeteksi apakah naskah berbentuk Bab/Pasal, Diktum SK, atau Teks Asli (Buku Pedoman/Panduan tanpa Pasal).'}
              </div>
              <button
                type="button"
                onClick={handleStartConversion}
                disabled={isProcessing}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Memproses &amp; Mengonversi ke Teks...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Proses &amp; Konversi Jadi Teks
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Dual Progress Tracker (Upload Bar + Conversion Progress Bar) */}
          {progress.phase !== 'IDLE' && (
            <div className="border border-slate-200 rounded-xl p-4 bg-white space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {progress.phase === 'DONE' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : progress.phase === 'ERROR' ? (
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  ) : (
                    <Loader2 className="w-4 h-4 text-teal-700 animate-spin shrink-0" />
                  )}
                  <span className="font-bold text-slate-900">{progress.statusLabel}</span>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-mono text-slate-600 tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {formatElapsed(progress.elapsedSeconds)}
                  </span>
                  <span className="font-bold text-slate-900">{progress.overallPct}%</span>
                </div>
              </div>

              {/* Bar 1: Upload Berkas */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-700">
                    1. Status Upload Berkas
                    {progress.uploadComplete ? ' — 100% Terunggah Sempurna' : ''}
                  </span>
                  <span className="font-mono text-slate-600 tabular-nums">
                    {formatBytes(progress.uploadedBytes)} / {formatBytes(progress.totalBytes)} (
                    {progress.uploadPct}%)
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                  <div
                    className={`h-full transition-all duration-300 ${
                      progress.uploadComplete ? 'bg-emerald-600' : 'bg-teal-600'
                    }`}
                    style={{ width: `${progress.uploadPct}%` }}
                  />
                </div>
              </div>

              {/* Bar 2: Konversi & Penataan Teks */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-700">
                    2. Progres Konversi ke Teks &amp; Penataan Struktur
                  </span>
                  <span className="font-mono text-slate-600 tabular-nums">
                    {progress.overallPct}%
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                  <div
                    className={`h-full transition-all duration-300 ${
                      progress.phase === 'ERROR'
                        ? 'bg-rose-600'
                        : progress.phase === 'DONE'
                        ? 'bg-emerald-600'
                        : 'bg-slate-900'
                    }`}
                    style={{ width: `${progress.overallPct}%` }}
                  />
                </div>
              </div>

              <div className="text-[11px] text-slate-600">{progress.detailLabel}</div>
            </div>
          )}

          {errorMsg && (
            <div className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
              <div className="flex-1">{errorMsg}</div>
            </div>
          )}

          {/* Post-Conversion Review Workspace */}
          {convertedDoc && (
            <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
              {/* Summary Strip */}
              <div className="px-4 py-3 border-b border-slate-200 bg-emerald-50/50 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-[11px] font-semibold text-emerald-800">
                    Konversi Selesai · Siap Diverifikasi &amp; Disimpan sebagai Produk Hukum
                  </div>
                  <div className="text-sm font-bold text-slate-900">
                    {convertedDoc.structureMode === 'TEKS_ASLI'
                      ? convertedDoc.titleSubject
                      : `${convertedDoc.documentHeading} ${convertedDoc.numberLineDisplay} TENTANG ${convertedDoc.titleSubject}`}
                  </div>
                </div>

                {stats && (
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-700 tabular-nums">
                    {convertedDoc.structureMode === 'TEKS_ASLI' ? (
                      <span>Teks Asli Sesuai Margin (Tanpa Pasal)</span>
                    ) : (
                      <>
                        <span>Menimbang: {stats.menimbangCount}</span>
                        <span>Mengingat: {stats.mengingatCount}</span>
                        <span>
                          {convertedDoc.structureMode === 'BAB_PASAL'
                            ? `${stats.babCount} Bab · ${stats.pasalCount} Pasal`
                            : `${stats.dictumCount} Diktum`}
                        </span>
                        <span>Lampiran: {stats.attachmentCount}</span>
                      </>
                    )}
                    <span>{plainTextStats.words.toLocaleString('id-ID')} Kata</span>
                  </div>
                )}
              </div>

              {/* Result Tabs */}
              <div className="px-4 py-2 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    {
                      id: 'TEXT' as const,
                      label: '1. Teks Hasil Konversi (Dapat Diedit)',
                      icon: FileText,
                    },
                    {
                      id: 'STRUCTURE' as const,
                      label: '2. Identitas & Ringkasan Struktur',
                      icon: BookOpen,
                    },
                    {
                      id: 'PREVIEW' as const,
                      label: '3. Pratinjau Naskah Resmi',
                      icon: Eye,
                    },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const active = resultTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setResultTab(tab.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
                          active
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {resultTab === 'TEXT' && (
                  <button
                    type="button"
                    onClick={handleCopyPlainText}
                    className="px-2.5 py-1 border border-slate-300 rounded-lg text-[11px] font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedText ? 'Tersalin!' : 'Salin Semua Teks'}
                  </button>
                )}
              </div>

              <div className="p-4">
                {resultTab === 'TEXT' && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span>
                        Teks di bawah ini hasil konversi utuh dari dokumen yang Anda unggah dan akan ikut tersimpan.
                      </span>
                      <span className="font-mono tabular-nums">
                        {plainTextStats.lines.toLocaleString('id-ID')} baris ·{' '}
                        {plainTextStats.words.toLocaleString('id-ID')} kata ·{' '}
                        {plainTextStats.chars.toLocaleString('id-ID')} karakter
                      </span>
                    </div>
                    <textarea
                      rows={16}
                      value={convertedDoc.convertedPlainText || ''}
                      onChange={(e) =>
                        setConvertedDoc({
                          ...convertedDoc,
                          convertedPlainText: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-3 border border-slate-300 rounded-xl bg-slate-50/40 font-mono text-xs leading-relaxed text-slate-900"
                    />
                    {conversionNotes.length > 0 && (
                      <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2.5 space-y-0.5">
                        {conversionNotes.map((n, i) => (
                          <div key={i}>{n}</div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {resultTab === 'STRUCTURE' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Hirarki Produk Hukum
                        </label>
                        <select
                          value={convertedDoc.category}
                          onChange={(e) =>
                            handleCategoryOverride(e.target.value as LegalProductCategory)
                          }
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                        >
                          {LEGAL_PRODUCT_CATEGORIES.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.order}. {c.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Baris Penomoran (Opsional jika Pedoman)
                        </label>
                        <input
                          type="text"
                          value={convertedDoc.numberLineDisplay}
                          onChange={(e) =>
                            setConvertedDoc({
                              ...convertedDoc,
                              numberLineDisplay: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Status Publikasi Saat Disimpan
                        </label>
                        <select
                          value={convertedDoc.status}
                          onChange={(e) =>
                            setConvertedDoc({
                              ...convertedDoc,
                              status: e.target.value as LegalProductStatus,
                            })
                          }
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                        >
                          <option value="Berlaku / Disahkan">Berlaku / Disahkan</option>
                          <option value="Review">Review</option>
                          <option value="Draft">Draft</option>
                        </select>
                      </div>

                      <div className="md:col-span-2">
                        <label className="block font-semibold text-slate-700 mb-1">
                          Judul / Pokok Materi
                        </label>
                        <input
                          type="text"
                          value={convertedDoc.titleSubject}
                          onChange={(e) =>
                            setConvertedDoc({
                              ...convertedDoc,
                              titleSubject: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold uppercase"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Pejabat Penandatangan
                        </label>
                        <input
                          type="text"
                          value={convertedDoc.signerName}
                          onChange={(e) =>
                            setConvertedDoc({
                              ...convertedDoc,
                              signerName: e.target.value,
                            })
                          }
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold uppercase"
                        />
                      </div>
                    </div>

                    <div className="border border-slate-200 rounded-xl p-3 bg-slate-50/50 space-y-2">
                      <div className="font-bold text-slate-900">
                        {convertedDoc.structureMode === 'TEKS_ASLI'
                          ? 'Mode Teks Asli Sesuai Margin (Tidak Menambahkan Pasal)'
                          : convertedDoc.structureMode === 'BAB_PASAL'
                          ? `Ringkasan Isi Terstruktur (${convertedDoc.chapters.length} Bab)`
                          : `Ringkasan Isi Terstruktur (${convertedDoc.dictums.length} Diktum)`}
                      </div>
                      {convertedDoc.structureMode === 'TEKS_ASLI' ? (
                        <div className="p-3 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 space-y-1">
                          <div>
                            Seluruh isi dokumen dipertahankan apa adanya dalam teks pada Tab 1 tanpa penambahan Pasal, Bab, maupun konsiderans buatan.
                          </div>
                          {convertedDoc.pageMargins && (
                            <div className="text-[11px] font-mono text-slate-500">
                              Margin cetak A4: Atas {convertedDoc.pageMargins.topMm || 20}mm · Kanan{' '}
                              {convertedDoc.pageMargins.rightMm || 20}mm · Bawah{' '}
                              {convertedDoc.pageMargins.bottomMm || 20}mm · Kiri{' '}
                              {convertedDoc.pageMargins.leftMm || 22}mm
                            </div>
                          )}
                        </div>
                      ) : convertedDoc.structureMode === 'BAB_PASAL' ? (
                        <div className="max-h-60 overflow-y-auto divide-y divide-slate-200 bg-white border border-slate-200 rounded-lg">
                          {convertedDoc.chapters.map((bab) => (
                            <div key={bab.id} className="p-2.5 flex items-center justify-between gap-2">
                              <div>
                                <div className="font-bold text-slate-900">
                                  BAB {bab.babNumber} — {bab.babTitle}
                                </div>
                                {bab.bagianLabel && (
                                  <div className="text-[11px] text-slate-500">{bab.bagianLabel}</div>
                                )}
                              </div>
                              <span className="text-[11px] font-mono font-semibold text-teal-700 shrink-0">
                                {bab.pasals.length} Pasal
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="max-h-60 overflow-y-auto divide-y divide-slate-200 bg-white border border-slate-200 rounded-lg">
                          {convertedDoc.dictums.map((d) => (
                            <div key={d.id} className="p-2.5">
                              <div className="font-bold text-slate-900">{d.label}</div>
                              <div className="text-[11px] text-slate-600 line-clamp-2">{d.bodyText}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {resultTab === 'PREVIEW' && (
                  <div className="bg-slate-100/70 p-4 rounded-xl overflow-x-auto max-h-[520px] overflow-y-auto">
                    <LegalProductDocumentView docItem={convertedDoc} />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] text-slate-500">
            {convertedDoc
              ? 'Anda dapat langsung menyimpan hasil konversi atau menyunting tiap Pasal/Diktum terlebih dahulu.'
              : 'Pilih berkas atau tempel teks, lalu klik Proses & Konversi Jadi Teks.'}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isProcessing || isSaving}
              className="px-3.5 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
            >
              Tutup
            </button>
            {convertedDoc && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenInBuilder(convertedDoc)}
                  disabled={isSaving}
                  className="px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Buka di Editor Lengkap
                </button>
                <button
                  type="button"
                  onClick={handleSaveDirectly}
                  disabled={isSaving}
                  className="px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Save className="w-4 h-4" />
                  {isSaving ? 'Menyimpan...' : 'Simpan Sebagai Produk Hukum'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
