import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  FileText,
  GitBranch,
  ListFilter,
  Lock,
  Plus,
  Printer,
  Scale,
  Search,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import {
  LegalProductCategory,
  LegalProductDocument,
  LegalProductStatus,
} from '../../types/legalProduct';
import { SOPDocument } from '../../types/sop';
import {
  convertSopDocumentToLegalProduct,
  createBlankLegalProductDraft,
  deleteLegalProduct,
  duplicateLegalProduct,
  formatLegalProductAsPlainText,
  getLegalCategoryMeta,
  LEGAL_PRODUCT_CATEGORIES,
  saveLegalProduct,
  seedOfficialLegalProductPresets,
  updateLegalProductStatus,
} from '../../lib/legalProductEngine';
import {
  deleteSopDocument,
  duplicateSopDocument,
  saveSopDocument,
  updateSopStatus,
} from '../../lib/sopEngine';
import { LegalProductDocumentView } from './LegalProductDocumentView';
import { LegalProductBuilderModal } from './LegalProductBuilderModal';
import { LegalProductUploadModal } from './LegalProductUploadModal';
import { SOPPermenpanView } from '../sop/SOPPermenpanView';
import { SOPBuilderModal } from '../sop/SOPBuilderModal';
import { DocumentPrintPreviewModal } from '../common/DocumentPrintPreviewModal';
import { collectTableSearchText } from '../../lib/legalTableParser';
import { collectInDocumentSearchMatches } from '../../lib/legalAiContext';
import { highlightQueryInText } from '../../lib/textHighlight';
import { useRolePermissions } from '../../context/RolePermissionsContext';

export const LegalProductsModule: React.FC = () => {
  const { userProfile } = useAuth();
  const { canEditFeature } = useRolePermissions();
  const canManageLegal = canEditFeature('legal_products');
  const actorName = userProfile?.displayName || 'Pengguna';
  const actorRole = userProfile?.role || 'VIEWER';

  const [docsList, setDocsList] = useState<LegalProductDocument[]>([]);
  const [sopDocs, setSopDocs] = useState<SOPDocument[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | LegalProductCategory>('ALL');
  const [sopOnlyFilter, setSopOnlyFilter] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<'ALL' | LegalProductStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [kopMode, setKopMode] = useState<'digital' | 'manual'>('digital');
  const [viewMode, setViewMode] = useState<'official' | 'plain_text'>('official');
  const [copiedPlainText, setCopiedPlainText] = useState(false);

  const [builderState, setBuilderState] = useState<{
    isOpen: boolean;
    isNew: boolean;
    docItem: LegalProductDocument | null;
  }>({ isOpen: false, isNew: false, docItem: null });

  const [sopBuilderState, setSopBuilderState] = useState<{
    isOpen: boolean;
    isNew: boolean;
    sop: SOPDocument | null;
  }>({ isOpen: false, isNew: false, sop: null });

  const [printSop, setPrintSop] = useState<SOPDocument | null>(null);

  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [confirmDeleteDoc, setConfirmDeleteDoc] = useState<LegalProductDocument | null>(null);
  const [isSeeding, setIsSeeding] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [inDocSearchQuery, setInDocSearchQuery] = useState('');
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const [showMatchList, setShowMatchList] = useState(false);
  const [domMatchCount, setDomMatchCount] = useState(0);

  const printableRef = useRef<HTMLDivElement | null>(null);
  const docViewerContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const unsubLegal = onSnapshot(
      collection(db, 'legal_products'),
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LegalProductDocument, 'id'>),
        })) as LegalProductDocument[];
        setDocsList(items);
        setIsLoading(false);
      },
      (err) => {
        console.error('Failed to subscribe legal_products:', err);
        setIsLoading(false);
      }
    );

    const unsubSop = onSnapshot(
      collection(db, 'sop_documents'),
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SOPDocument, 'id'>),
        })) as SOPDocument[];
        items.sort(
          (a, b) =>
            (a.group || '').localeCompare(b.group || '') ||
            (a.sopNumber || '').localeCompare(b.sopNumber || '')
        );
        setSopDocs(items);
      },
      (err) => {
        console.error('Failed to subscribe sop_documents in LegalProductsModule:', err);
      }
    );

    return () => {
      unsubLegal();
      unsubSop();
    };
  }, []);

  const mergedDocs = useMemo(() => {
    const mappedSops = sopDocs.map(convertSopDocumentToLegalProduct);
    const combined = [...docsList, ...mappedSops];
    combined.sort(
      (a, b) =>
        getLegalCategoryMeta(a.category).order -
          getLegalCategoryMeta(b.category).order ||
        (b.year || 0) - (a.year || 0) ||
        (a.docNumber || '').localeCompare(b.docNumber || '')
    );
    return combined;
  }, [docsList, sopDocs]);

  const roleVisibleDocs = useMemo(() => {
    if (canManageLegal) return mergedDocs;
    return mergedDocs.filter((d) => d.status === 'Berlaku / Disahkan');
  }, [mergedDocs, canManageLegal]);

  const visibleSopCount = useMemo(
    () => roleVisibleDocs.filter((d) => Boolean(d.linkedSop)).length,
    [roleVisibleDocs]
  );

  const countsByCategory = useMemo(() => {
    const map = new Map<LegalProductCategory, number>();
    LEGAL_PRODUCT_CATEGORIES.forEach((c) => map.set(c.id, 0));
    roleVisibleDocs.forEach((d) => {
      map.set(d.category, (map.get(d.category) || 0) + 1);
    });
    return map;
  }, [roleVisibleDocs]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return roleVisibleDocs.filter((d) => {
      if (selectedCategory !== 'ALL' && d.category !== selectedCategory) return false;
      if (sopOnlyFilter && !d.linkedSop) return false;
      if (canManageLegal && selectedStatus !== 'ALL' && d.status !== selectedStatus) {
        return false;
      }
      if (!q) return true;
      const bodyHaystack = [
        d.numberLineDisplay,
        d.docNumber,
        d.titleSubject,
        d.summaryNote,
        d.menetapkanText,
        ...(d.menimbang || []),
        collectTableSearchText(d.menimbangTables),
        ...(d.mengingat || []),
        collectTableSearchText(d.mengingatTables),
        ...(d.memperhatikan || []),
        collectTableSearchText(d.memperhatikanTables),
        collectTableSearchText(d.menetapkanTables),
        ...(d.chapters || []).flatMap((c) => [
          c.babTitle,
          ...c.pasals.flatMap((p) => [p.bodyText, collectTableSearchText(p.tables)]),
        ]),
        ...(d.dictums || []).map(
          (k) => `${k.label} ${k.bodyText} ${collectTableSearchText(k.tables)}`
        ),
        ...(d.attachments || []).flatMap((a) => [
          a.headingTitle,
          a.introNote || '',
          a.freeBodyText || '',
          ...(a.rows || []).map((r) => `${r.label} ${r.value}`),
          collectTableSearchText(a.tables),
        ]),
        d.convertedPlainText || '',
        collectTableSearchText(d.plainTextTables),
        d.sourceFileName || '',
        d.linkedSop?.group || '',
        d.linkedSop?.ownerUnit || '',
        ...(d.linkedSop?.steps || []).map((s) => s.activity),
      ]
        .join(' ')
        .toLowerCase();
      return bodyHaystack.includes(q);
    });
  }, [roleVisibleDocs, selectedCategory, sopOnlyFilter, selectedStatus, searchQuery, canManageLegal]);

  const activeDoc = useMemo(() => {
    if (selectedDocId) {
      const found = filteredDocs.find((d) => d.id === selectedDocId);
      if (found) return found;
    }
    return filteredDocs[0] || null;
  }, [filteredDocs, selectedDocId]);

  const inDocMatches = useMemo(() => {
    if (!activeDoc || !inDocSearchQuery.trim()) return [];
    return collectInDocumentSearchMatches(activeDoc, inDocSearchQuery);
  }, [activeDoc, inDocSearchQuery]);

  // Reset active match index when document or query changes
  useEffect(() => {
    setActiveMatchIndex(0);
  }, [activeDoc?.id, inDocSearchQuery, viewMode]);

  // Sync actual rendered <mark> count & scroll active match smoothly into view
  useEffect(() => {
    const q = inDocSearchQuery.trim();
    if (!q || !docViewerContainerRef.current) {
      setDomMatchCount(0);
      return;
    }
    const timer = window.setTimeout(() => {
      const container = docViewerContainerRef.current;
      if (!container) return;
      const marks = container.querySelectorAll('mark[data-doc-match-idx]');
      setDomMatchCount(marks.length);
      if (marks.length > 0) {
        const clamped = Math.min(activeMatchIndex, marks.length - 1);
        const targetEl = marks[clamped] as HTMLElement | undefined;
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [activeDoc?.id, inDocSearchQuery, activeMatchIndex, viewMode]);

  const effectiveMatchTotal = domMatchCount > 0 ? domMatchCount : inDocMatches.length;

  const jumpToNextMatch = () => {
    if (effectiveMatchTotal <= 0) return;
    setActiveMatchIndex((curr) => (curr + 1) % effectiveMatchTotal);
  };

  const jumpToPrevMatch = () => {
    if (effectiveMatchTotal <= 0) return;
    setActiveMatchIndex((curr) => (curr - 1 + effectiveMatchTotal) % effectiveMatchTotal);
  };

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  };

  const handleCreateNew = (catOverride?: LegalProductCategory) => {
    if (!canManageLegal) return;
    const cat: LegalProductCategory =
      catOverride || (selectedCategory !== 'ALL' ? selectedCategory : 'PERDIR');
    const count = docsList.filter((d) => d.category === cat).length;
    const draft = createBlankLegalProductDraft(cat, actorName, actorRole, count);
    setBuilderState({ isOpen: true, isNew: true, docItem: draft });
  };

  const handleSaveDoc = async (docData: LegalProductDocument) => {
    await saveLegalProduct(docData);
    setSelectedDocId(docData.id);
    setBuilderState({ isOpen: false, isNew: false, docItem: null });
    setIsUploadModalOpen(false);
    const label =
      docData.structureMode === 'TEKS_ASLI'
        ? docData.titleSubject
        : `${docData.documentHeading} ${docData.numberLineDisplay}`.trim();
    showToast('success', `${label} berhasil disimpan.`);
  };

  const handleCopyActivePlainText = async () => {
    if (!activeDoc) return;
    try {
      const text = formatLegalProductAsPlainText(activeDoc);
      await navigator.clipboard.writeText(text);
      setCopiedPlainText(true);
      window.setTimeout(() => setCopiedPlainText(false), 2500);
    } catch {
      // ignore clipboard error
    }
  };

  const handleSeedPresets = async () => {
    if (!canManageLegal || isSeeding) return;
    setIsSeeding(true);
    try {
      const res = await seedOfficialLegalProductPresets(actorName);
      if (res.created > 0) {
        showToast(
          'success',
          `${res.created} contoh resmi (Perdir No. 01 Th 2023 Kepegawaian & SK Direktur) berhasil dimuat.`
        );
      } else {
        showToast('success', 'Contoh resmi Perdir & SK Direktur sudah tersedia.');
      }
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal memuat contoh resmi.');
    } finally {
      setIsSeeding(false);
    }
  };

  const handleSaveSop = async (sop: SOPDocument) => {
    await saveSopDocument(sop);
    setSelectedDocId(`sop-legal-${sop.id}`);
    setSopBuilderState({ isOpen: false, isNew: false, sop: null });
    showToast('success', `SOP ${sop.sopNumber} berhasil disimpan dan tersinkron di Produk Hukum & Modul SOP.`);
  };

  const handleEditItem = (item: LegalProductDocument) => {
    if (!canManageLegal) return;
    if (item.linkedSop) {
      setSopBuilderState({ isOpen: true, isNew: false, sop: item.linkedSop });
      return;
    }
    setBuilderState({ isOpen: true, isNew: false, docItem: item });
  };

  const handleTogglePublish = async (item: LegalProductDocument) => {
    if (!canManageLegal) return;
    try {
      if (item.linkedSop) {
        await updateSopStatus(item.linkedSop, 'Berlaku / Disahkan', actorName);
        showToast(
          'success',
          `SOP ${item.linkedSop.sopNumber} disahkan dan dapat dilihat semua akun.`
        );
        return;
      }
      await updateLegalProductStatus(item, 'Berlaku / Disahkan', actorName);
      const label = item.numberLineDisplay || item.titleSubject;
      showToast('success', `${label} disahkan dan dapat dilihat semua akun.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal mengesahkan produk hukum.');
    }
  };

  const handleDuplicate = async (item: LegalProductDocument) => {
    if (!canManageLegal) return;
    try {
      if (item.linkedSop) {
        const count = sopDocs.filter((s) => s.group === item.linkedSop!.group).length;
        const clonedSop = await duplicateSopDocument(
          item.linkedSop,
          actorName,
          actorRole,
          count
        );
        setSelectedDocId(`sop-legal-${clonedSop.id}`);
        showToast('success', `Salinan SOP dibuat: ${clonedSop.sopNumber}.`);
        return;
      }
      const count = docsList.filter((d) => d.category === item.category).length;
      const cloned = await duplicateLegalProduct(item, actorName, actorRole, count);
      setSelectedDocId(cloned.id);
      showToast('success', `Salinan dokumen dibuat: ${cloned.docNumber}.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal menduplikasi dokumen.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!canManageLegal || !confirmDeleteDoc) return;
    try {
      if (confirmDeleteDoc.linkedSop) {
        const num = confirmDeleteDoc.linkedSop.sopNumber;
        await deleteSopDocument(confirmDeleteDoc.linkedSop.id);
        if (selectedDocId === confirmDeleteDoc.id) setSelectedDocId(null);
        setConfirmDeleteDoc(null);
        showToast('success', `SOP ${num} berhasil dihapus dari Produk Hukum & Modul SOP.`);
        return;
      }
      const num = confirmDeleteDoc.numberLineDisplay;
      await deleteLegalProduct(confirmDeleteDoc.id);
      if (selectedDocId === confirmDeleteDoc.id) setSelectedDocId(null);
      setConfirmDeleteDoc(null);
      showToast('success', `Produk hukum ${num} berhasil dihapus.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal menghapus produk hukum.');
    }
  };

  // Cetak / Simpan PDF via hidden iframe isolation (tanpa window.open)
  const handlePrintPdf = () => {
    const el = printableRef.current;
    if (!el || !activeDoc) return;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentWindow?.document;
    if (!frameDoc) {
      document.body.removeChild(iframe);
      return;
    }

    const styles = Array.from(
      document.querySelectorAll('link[rel="stylesheet"], style')
    )
      .map((node) => node.outerHTML)
      .join('\n');

    const margins = activeDoc.pageMargins || {};
    const pageMarginCss =
      activeDoc.structureMode === 'TEKS_ASLI'
        ? `${margins.topMm || 20}mm ${margins.rightMm || 20}mm ${margins.bottomMm || 20}mm ${
            margins.leftMm || 22
          }mm`
        : '16mm 18mm';

    frameDoc.open();
    frameDoc.write(`<!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="utf-8" />
        <title>${activeDoc.structureMode === 'TEKS_ASLI' ? activeDoc.titleSubject : `${activeDoc.documentHeading} ${activeDoc.numberLineDisplay}`}</title>
        ${styles}
        <style>
          @page { size: A4 portrait; margin: ${pageMarginCss}; }
          body { background: #ffffff !important; color: #000000 !important; margin: 0; padding: 0; }
          .break-before-page { page-break-before: always; break-before: page; }
          mark { background: transparent !important; color: inherit !important; box-shadow: none !important; padding: 0 !important; font-weight: inherit !important; }
        </style>
      </head>
      <body>${el.innerHTML}</body>
      </html>`);
    frameDoc.close();

    window.setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      window.setTimeout(() => {
        if (iframe.parentNode) document.body.removeChild(iframe);
      }, 1500);
    }, 350);
  };

  const getStatusClass = (status: LegalProductStatus) => {
    switch (status) {
      case 'Berlaku / Disahkan':
        return 'text-emerald-700';
      case 'Review':
        return 'text-amber-700';
      case 'Draft':
        return 'text-slate-600';
      case 'Dicabut / Diarsipkan':
        return 'text-rose-700';
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-teal-700 uppercase tracking-wider">
            <Scale className="w-4 h-4" />
            Tata Naskah Produk Hukum Internal BUMD
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            {canManageLegal
              ? 'Penyusunan & Repositori Perdir, SK Direktur & Produk Hukum'
              : 'Direktori Resmi Peraturan Direktur (Perdir) & SK Direktur'}
          </h2>
          <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
            {canManageLegal
              ? 'Susun Peraturan Direktur (format Bab & Pasal lengkap dengan Kop Surat dan Lampiran resmi), Keputusan Direktur (SK), Surat Edaran, dan aturan internal perusahaan. Dokumen yang disahkan otomatis dapat dibaca dan dicetak oleh seluruh pegawai/pengguna.'
              : 'Pusat dokumen Peraturan Direktur (Perdir), Keputusan Direktur (SK Direktur), dan ketentuan resmi perusahaan yang berlaku untuk seluruh unit kerja dan karyawan.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canManageLegal ? (
            <>
              <button
                type="button"
                onClick={handleSeedPresets}
                disabled={isSeeding}
                className="px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-teal-700" />
                {isSeeding ? 'Memuat...' : 'Muat Contoh Perdir 01/2023 & SK Resmi'}
              </button>
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(true)}
                className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <UploadCloud className="w-4 h-4" />
                Upload &amp; Konversi Teks
              </button>
              <button
                type="button"
                onClick={() => handleCreateNew('PERDIR')}
                className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Buat Perdir
              </button>
              <button
                type="button"
                onClick={() => handleCreateNew('SK_DIREKTUR')}
                className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Buat SK Direktur
              </button>
            </>
          ) : (
            <div className="px-3 py-2 border border-slate-200 bg-slate-50 rounded-lg text-xs text-slate-600 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <Lock className="w-3.5 h-3.5 text-slate-500" />
              Akses Baca & Cetak Resmi (Penyusunan khusus Superuser)
            </div>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold underline ml-4"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Penggolongan Berdasarkan Hirarki Produk Hukum */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
          <span>Penggolongan Berdasarkan Hirarki Peraturan &amp; Produk Hukum</span>
          <span className="text-slate-500">
            Tingkat 1–4 Nasional · Tingkat 5–6 Daerah · Tingkat 7–10 Internal BUMD
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {LEGAL_PRODUCT_CATEGORIES.map((cat) => {
            const isSelected = selectedCategory === cat.id;
            const count = countsByCategory.get(cat.id) || 0;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSopOnlyFilter(false);
                  setSelectedCategory((curr) => (curr === cat.id ? 'ALL' : cat.id));
                }}
                className={`text-left border rounded-xl p-3 transition-colors flex flex-col justify-between gap-1.5 ${
                  isSelected
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-200 hover:border-slate-300 text-slate-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[10px] font-mono font-bold ${
                      isSelected ? 'text-teal-300' : 'text-teal-700'
                    }`}
                  >
                    {cat.order}. {cat.tierLabel}
                  </span>
                  <span
                    className={`text-sm font-bold tabular-nums ${
                      isSelected ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    {count}
                  </span>
                </div>
                <div>
                  <div className="text-xs font-bold leading-snug">{cat.label}</div>
                  <div
                    className={`mt-0.5 text-[10px] leading-snug line-clamp-2 ${
                      isSelected ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {cat.description}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 max-w-md min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari UU/PP/Perda/Perdir/SK, SOP PermenPAN-RB, atau isi teks..."
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setSelectedCategory('ALL');
              setSopOnlyFilter(false);
            }}
            className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border ${
              selectedCategory === 'ALL' && !sopOnlyFilter
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            Semua Jenis ({roleVisibleDocs.length})
          </button>

          <button
            type="button"
            onClick={() => {
              if (sopOnlyFilter) {
                setSopOnlyFilter(false);
              } else {
                setSelectedCategory('EDARAN_INSTRUKSI');
                setSopOnlyFilter(true);
              }
            }}
            className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border inline-flex items-center gap-1.5 ${
              sopOnlyFilter
                ? 'bg-teal-700 text-white border-teal-700'
                : 'bg-white text-teal-800 border-teal-300 hover:bg-teal-50'
            }`}
          >
            <GitBranch className="w-3.5 h-3.5" />
            Bagian SOP PermenPAN-RB ({visibleSopCount})
          </button>
        </div>

        {canManageLegal && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-500">Status:</span>
            <select
              value={selectedStatus}
              onChange={(e) =>
                setSelectedStatus(e.target.value as 'ALL' | LegalProductStatus)
              }
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-medium bg-white"
            >
              <option value="ALL">Semua Status</option>
              <option value="Berlaku / Disahkan">Berlaku / Disahkan</option>
              <option value="Review">Review</option>
              <option value="Draft">Draft</option>
              <option value="Dicabut / Diarsipkan">Dicabut / Diarsipkan</option>
            </select>
          </div>
        )}
      </div>

      {/* Main Content */}
      {isLoading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
          Memuat arsip produk hukum...
        </div>
      ) : filteredDocs.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <FileText className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="text-sm font-bold text-slate-800">
            {roleVisibleDocs.length === 0
              ? 'Belum ada produk hukum (Perdir / SK Direktur) yang diterbitkan'
              : 'Tidak ada dokumen yang cocok dengan pencarian'}
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {canManageLegal
              ? 'Klik "Muat Contoh Perdir 01/2023 & SK Resmi" untuk langsung mengisi Peraturan Direktur tentang Kepegawaian beserta format SK Direktur resmi, atau buat baru.'
              : 'Produk hukum yang telah disahkan oleh Direktur / Superuser akan tampil pada halaman ini untuk dibaca dan dicetak seluruh karyawan.'}
          </p>
          {canManageLegal && roleVisibleDocs.length === 0 && (
            <div className="pt-2 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(true)}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                Upload &amp; Konversi Dokumen ke Teks
              </button>
              <button
                type="button"
                onClick={handleSeedPresets}
                disabled={isSeeding}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Muat Contoh Perdir 01/2023 & SK Resmi
              </button>
              <button
                type="button"
                onClick={() => handleCreateNew('PERDIR')}
                className="px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Buat Perdir Kosong
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Rail */}
          <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <div className="text-xs font-bold text-slate-900">
                Daftar Produk Hukum ({filteredDocs.length})
              </div>
              {selectedCategory !== 'ALL' && (
                <span className="text-[11px] font-medium text-teal-700">
                  {getLegalCategoryMeta(selectedCategory).shortLabel}
                </span>
              )}
            </div>

            <div className="divide-y divide-slate-200 max-h-[780px] overflow-y-auto">
              {filteredDocs.map((item) => {
                const isActive = activeDoc?.id === item.id;
                const catMeta = getLegalCategoryMeta(item.category);
                return (
                  <div
                    key={item.id}
                    onClick={() => setSelectedDocId(item.id)}
                    className={`p-3.5 cursor-pointer transition-colors ${
                      isActive ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono font-bold text-slate-900">
                        {item.numberLineDisplay || `Tingkat ${catMeta.order} · ${catMeta.shortLabel}`}
                      </span>
                      <span className={`font-semibold ${getStatusClass(item.status)}`}>
                        {item.status}
                      </span>
                    </div>

                    <div className="mt-1 text-xs font-bold text-slate-900 leading-snug">
                      {item.structureMode === 'TEKS_ASLI'
                        ? item.titleSubject
                        : `${item.documentHeading} TENTANG ${item.titleSubject}`}
                    </div>

                    <div className="mt-1.5 text-[11px] text-slate-600">
                      {item.linkedSop ? (
                        <>
                          {catMeta.order}. SOP PermenPAN-RB · {item.linkedSop.group} ·{' '}
                          {item.linkedSop.steps?.length || 0} Langkah
                        </>
                      ) : (
                        <>
                          {catMeta.order}. {catMeta.shortLabel} ·{' '}
                          {item.structureMode === 'TEKS_ASLI'
                            ? `Teks Asli (${(item.convertedPlainText || '').length.toLocaleString(
                                'id-ID'
                              )} karakter)`
                            : item.structureMode === 'BAB_PASAL'
                            ? `${item.chapters?.length || 0} Bab`
                            : `${item.dictums?.length || 0} Diktum`}
                          {item.attachments?.length ? ` · ${item.attachments.length} Lampiran` : ''}
                        </>
                      )}
                    </div>

                    {canManageLegal && (
                      <div
                        className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleEditItem(item)}
                          className="px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 border border-slate-200 rounded inline-flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" /> Sunting
                        </button>
                        {item.status !== 'Berlaku / Disahkan' && (
                          <button
                            type="button"
                            onClick={() => handleTogglePublish(item)}
                            className="px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 border border-emerald-200 rounded inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Sahkan
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDuplicate(item)}
                          className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200 rounded inline-flex items-center gap-1"
                        >
                          <Copy className="w-3 h-3" /> Salin
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteDoc(item)}
                          className="px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 rounded inline-flex items-center gap-1 ml-auto"
                        >
                          <Trash2 className="w-3 h-3" /> Hapus
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Pane: Naskah Resmi / Teks Asli */}
          <div className="xl:col-span-8 space-y-3">
            {activeDoc && (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500 font-medium">
                      {activeDoc.linkedSop ? (
                        <>
                          Tingkat {getLegalCategoryMeta(activeDoc.category).order} · Bagian SOP
                          (PermenPAN-RB 35/2012) · {activeDoc.linkedSop.group} · Unit:{' '}
                          {activeDoc.linkedSop.ownerUnit}
                        </>
                      ) : (
                        <>
                          Tingkat {getLegalCategoryMeta(activeDoc.category).order} ·{' '}
                          {getLegalCategoryMeta(activeDoc.category).label}
                          {activeDoc.closingLocation && activeDoc.closingDateText
                            ? ` · Ditetapkan ${activeDoc.closingLocation}, ${activeDoc.closingDateText}`
                            : ''}
                          {activeDoc.sourceFileName ? ` · Sumber: ${activeDoc.sourceFileName}` : ''}
                        </>
                      )}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 truncate">
                      {activeDoc.linkedSop
                        ? `${activeDoc.linkedSop.sopNumber} — ${activeDoc.linkedSop.title}`
                        : activeDoc.structureMode === 'TEKS_ASLI'
                        ? activeDoc.titleSubject
                        : `${activeDoc.documentHeading} ${activeDoc.numberLineDisplay}`}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <div className="inline-flex rounded-lg border border-slate-300 bg-white p-0.5">
                      <button
                        type="button"
                        onClick={() => setViewMode('official')}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                          viewMode === 'official'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {activeDoc.linkedSop
                          ? 'Tampilan SOP Resmi'
                          : activeDoc.structureMode === 'TEKS_ASLI'
                          ? 'Dokumen Sesuai Margin'
                          : 'Naskah Resmi'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode('plain_text')}
                        className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                          viewMode === 'plain_text'
                            ? 'bg-slate-900 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Teks Polos
                      </button>
                    </div>

                    {viewMode === 'official' &&
                    !activeDoc.linkedSop &&
                    activeDoc.structureMode !== 'TEKS_ASLI' ? (
                      <select
                        value={kopMode}
                        onChange={(e) =>
                          setKopMode(e.target.value as 'digital' | 'manual')
                        }
                        className="px-2.5 py-1.5 border border-slate-300 bg-white rounded-lg text-xs font-medium"
                        title="Pilih tampilan Kop Surat untuk layar/cetak"
                      >
                        <option value="digital">Kop Surat Digital (Lengkap Logo)</option>
                        <option value="manual">Kop Kosong (Kertas Berkop Fisik)</option>
                      </select>
                    ) : (
                      <button
                        type="button"
                        onClick={handleCopyActivePlainText}
                        className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        {copiedPlainText ? 'Tersalin!' : 'Salin Teks'}
                      </button>
                    )}

                    {canManageLegal && (
                      <button
                        type="button"
                        onClick={() => handleEditItem(activeDoc)}
                        className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Sunting
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        if (activeDoc.linkedSop) {
                          setPrintSop(activeDoc.linkedSop);
                          return;
                        }
                        if (viewMode !== 'official') setViewMode('official');
                        window.setTimeout(handlePrintPdf, 80);
                      }}
                      className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Printer className="w-3.5 h-3.5" /> Cetak / Simpan PDF
                    </button>
                  </div>
                </div>

                {/* Cari Kata di Dalam Produk Hukum Ini */}
                <div className="px-4 sm:px-5 py-2.5 border-b border-slate-200 bg-amber-50/40 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="w-3.5 h-3.5 text-teal-700 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={inDocSearchQuery}
                        onChange={(e) => setInDocSearchQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (e.shiftKey) jumpToPrevMatch();
                            else jumpToNextMatch();
                          } else if (e.key === 'Escape') {
                            setInDocSearchQuery('');
                          }
                        }}
                        placeholder="Cari kata / frasa di dalam produk hukum ini (tekan Enter untuk lompat)..."
                        className="w-full pl-8 pr-8 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                      />
                      {inDocSearchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setInDocSearchQuery('');
                            setShowMatchList(false);
                          }}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                          title="Bersihkan pencarian kata"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {inDocSearchQuery.trim() && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold tabular-nums border ${
                            effectiveMatchTotal > 0
                              ? 'bg-amber-100 text-amber-950 border-amber-300'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {effectiveMatchTotal > 0
                            ? `${Math.min(activeMatchIndex + 1, effectiveMatchTotal)} / ${effectiveMatchTotal} cocok`
                            : '0 ditemukan'}
                        </span>

                        <button
                          type="button"
                          onClick={jumpToPrevMatch}
                          disabled={effectiveMatchTotal <= 0}
                          className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40"
                          title="Kata sebelumnya (Shift+Enter)"
                        >
                          <ChevronUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={jumpToNextMatch}
                          disabled={effectiveMatchTotal <= 0}
                          className="p-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40"
                          title="Kata berikutnya (Enter)"
                        >
                          <ChevronDown className="w-3.5 h-3.5" />
                        </button>

                        {inDocMatches.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setShowMatchList((v) => !v)}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 ${
                              showMatchList
                                ? 'bg-slate-900 text-white border-slate-900'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            <ListFilter className="w-3.5 h-3.5" />
                            <span>Daftar Lokasi ({inDocMatches.length})</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {showMatchList && inDocSearchQuery.trim() && inDocMatches.length > 0 && (
                    <div className="bg-white border border-amber-200 rounded-lg max-h-44 overflow-y-auto divide-y divide-slate-100">
                      {inDocMatches.slice(0, 80).map((m, idx) => (
                        <button
                          key={`${m.sectionLabel}-${idx}`}
                          type="button"
                          onClick={() => {
                            const targetIdx =
                              effectiveMatchTotal > 0
                                ? Math.min(idx, effectiveMatchTotal - 1)
                                : idx;
                            setActiveMatchIndex(targetIdx);
                          }}
                          className={`w-full text-left px-3 py-1.5 text-[11px] hover:bg-amber-50/70 transition-colors flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2.5 ${
                            activeMatchIndex === idx ? 'bg-amber-100/70' : ''
                          }`}
                        >
                          <span className="font-bold text-teal-800 shrink-0 sm:w-48 truncate">
                            #{idx + 1} · {m.sectionLabel}
                          </span>
                          <span className="text-slate-700 truncate flex-1">{m.snippet}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div ref={docViewerContainerRef}>
                  {viewMode === 'plain_text' && (
                    <div className="p-4 sm:p-6 bg-slate-50 space-y-2">
                      <div className="text-[11px] text-slate-600 flex items-center justify-between">
                        <span>Tampilan Teks Polos Produk Hukum (Siap Salin)</span>
                        {activeDoc.importedAt && (
                          <span>
                            Dikonversi dari dokumen unggahan pada{' '}
                            {new Date(activeDoc.importedAt).toLocaleDateString('id-ID')}
                          </span>
                        )}
                      </div>
                      <pre className="w-full p-4 bg-white border border-slate-200 rounded-xl text-xs font-mono text-slate-900 whitespace-pre-wrap leading-relaxed max-h-[720px] overflow-y-auto">
                        {inDocSearchQuery.trim()
                          ? highlightQueryInText(
                              formatLegalProductAsPlainText(activeDoc),
                              inDocSearchQuery,
                              { current: 0 },
                              activeMatchIndex
                            )
                          : formatLegalProductAsPlainText(activeDoc)}
                      </pre>
                    </div>
                  )}

                  <div
                    className={`p-4 sm:p-6 bg-slate-100/70 overflow-x-auto ${
                      viewMode === 'plain_text' ? 'hidden' : ''
                    }`}
                  >
                    {activeDoc.linkedSop ? (
                      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 shadow-sm">
                        <SOPPermenpanView
                          sop={activeDoc.linkedSop}
                          highlightQuery={inDocSearchQuery}
                          activeMatchIndex={activeMatchIndex}
                        />
                      </div>
                    ) : (
                      <div ref={printableRef}>
                        <LegalProductDocumentView
                          docItem={activeDoc}
                          kopMode={kopMode}
                          highlightQuery={inDocSearchQuery}
                          activeMatchIndex={activeMatchIndex}
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Builder Modal (Superuser Only) */}
      {canManageLegal && builderState.isOpen && builderState.docItem && (
        <LegalProductBuilderModal
          initialDoc={builderState.docItem}
          isNew={builderState.isNew}
          onClose={() => setBuilderState({ isOpen: false, isNew: false, docItem: null })}
          onSave={handleSaveDoc}
        />
      )}

      {/* SOP Builder Modal untuk SOP PermenPAN-RB yang tersinkron */}
      {canManageLegal && sopBuilderState.isOpen && sopBuilderState.sop && (
        <SOPBuilderModal
          initialSop={sopBuilderState.sop}
          isNew={sopBuilderState.isNew}
          existingCountInGroup={
            sopDocs.filter((s) => s.group === sopBuilderState.sop?.group).length
          }
          actorName={actorName}
          onClose={() => setSopBuilderState({ isOpen: false, isNew: false, sop: null })}
          onSave={handleSaveSop}
        />
      )}

      {/* Official Print / PDF Modal untuk SOP PermenPAN-RB (Flowchart otomatis Landscape) */}
      {printSop && (
        <DocumentPrintPreviewModal
          isOpen={true}
          onClose={() => setPrintSop(null)}
          documentTitle={`STANDAR OPERASIONAL PROSEDUR (${printSop.group})`}
          documentSubtitle={printSop.title}
          documentNumber={printSop.sopNumber}
          initialSignatory1Role="Kepala Satuan Pengawasan Intern"
          initialSignatory2Role="Direktur Perumda Air Minum Tirta Saiyo"
          defaultShowSignatory2={true}
          maxSheetWidthClass="max-w-6xl"
        >
          {() => (
            <div className="space-y-6">
              <SOPPermenpanView sop={printSop} compactForPrint={true} />
            </div>
          )}
        </DocumentPrintPreviewModal>
      )}

      {/* Upload & Convert to Text Modal (Superuser Only) */}
      {canManageLegal && isUploadModalOpen && (
        <LegalProductUploadModal
          actorName={actorName}
          actorRole={actorRole}
          onClose={() => setIsUploadModalOpen(false)}
          onSaveConverted={handleSaveDoc}
          onOpenInBuilder={(convertedDoc) => {
            setIsUploadModalOpen(false);
            setBuilderState({
              isOpen: true,
              isNew: true,
              docItem: convertedDoc,
            });
          }}
        />
      )}

      {/* Inline Confirm Delete Modal */}
      {canManageLegal && confirmDeleteDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-rose-50 text-rose-700 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  {confirmDeleteDoc.linkedSop ? 'Hapus Dokumen SOP?' : 'Hapus Produk Hukum?'}
                </h4>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Anda akan menghapus{' '}
                  <span className="font-bold text-slate-900">
                    {confirmDeleteDoc.documentHeading} {confirmDeleteDoc.numberLineDisplay}
                  </span>{' '}
                  tentang {confirmDeleteDoc.titleSubject}.
                  {confirmDeleteDoc.linkedSop &&
                    ' Dokumen ini tersinkron dengan fitur SOP PermenPAN-RB dan akan terhapus di kedua modul.'}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteDoc(null)}
                className="px-3.5 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-lg text-xs font-semibold"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
