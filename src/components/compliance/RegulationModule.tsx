import React, { useState, useEffect, useMemo } from 'react';
import {
  collection,
  onSnapshot,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
} from 'firebase/firestore';
import {
  Plus,
  Edit2,
  Trash2,
  Download,
  Search,
  Scale,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Printer,
  Sparkles,
  Link2,
  ChevronDown,
  ChevronUp,
  Loader2,
  ShieldCheck,
  BookOpenCheck,
  RefreshCw,
  X,
  ClipboardCheck,
  AlertCircle,
  SlidersHorizontal,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { db } from '../../lib/firebase';
import {
  Regulation,
  RegulationRiskClause,
  RegulationCrossReference,
} from '../../types/audit';
import { LegalProductDocument } from '../../types/legalProduct';
import { SOPDocument } from '../../types/sop';
import { useAuth } from '../../context/AuthContext';
import { useRolePermissions } from '../../context/RolePermissionsContext';
import { DocumentPrintPreviewModal } from '../common/DocumentPrintPreviewModal';
import {
  buildLegalCorpus,
  selectRelevantLegalCorpus,
  requestAiLegalReview,
  LegalCorpusItem,
} from '../../lib/legalAiContext';

function mapCorpusCategoryToRegulationCategory(
  item: LegalCorpusItem
): Regulation['category'] {
  if (item.sourceType === 'SOP' || item.category === 'SOP') return 'SOP';
  if (item.category === 'PERDIR') return 'Perdir';
  if (item.category === 'SK_DIREKTUR') return 'SK Direksi';
  if (item.category === 'PEDOMAN') return 'Standar Audit';
  if (
    item.category === 'UU' ||
    item.category === 'PP' ||
    item.category === 'PERPRES' ||
    item.category === 'PERMENDAGRI' ||
    item.category === 'PERDA' ||
    item.category === 'PERBUP'
  ) {
    return 'UU/PP/Permen';
  }
  return 'Perdir';
}

function getVerdictStyle(verdict?: Regulation['complianceVerdict']): string {
  switch (verdict) {
    case 'Selaras & Memadai':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    case 'Perlu Penyesuaian Minor':
      return 'bg-sky-100 text-sky-800 border-sky-200';
    case 'Perlu Revisi Substansial':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'Berpotensi Bertentangan':
      return 'bg-rose-100 text-rose-800 border-rose-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

function getRelationBadgeStyle(
  relation: RegulationCrossReference['relationType']
): string {
  switch (relation) {
    case 'Dasar Hukum / Selaras':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'Rujukan SOP Terkait':
      return 'bg-sky-50 text-sky-800 border-sky-200';
    case 'Perlu Diselaraskan / Turunan':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    case 'Tumpang Tindih / Duplikasi':
      return 'bg-orange-50 text-orange-800 border-orange-200';
    case 'Potensi Bertentangan':
      return 'bg-rose-50 text-rose-800 border-rose-200';
    default:
      return 'bg-slate-50 text-slate-700 border-slate-200';
  }
}

function getRiskLevelStyle(level: RegulationRiskClause['riskLevel']): string {
  if (level === 'Tinggi') return 'bg-rose-100 text-rose-800 border-rose-200';
  if (level === 'Sedang') return 'bg-amber-100 text-amber-800 border-amber-200';
  return 'bg-emerald-100 text-emerald-800 border-emerald-200';
}

function stripUndefined<T extends Record<string, any>>(obj: T): Partial<T> {
  const clean: Record<string, any> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) {
      clean[k] = v;
    }
  });
  return clean as Partial<T>;
}

export const RegulationModule: React.FC = () => {
  const { userProfile } = useAuth();
  const { canEditFeature } = useRolePermissions();

  const [regulations, setRegulations] = useState<Regulation[]>([]);
  const [legalProducts, setLegalProducts] = useState<LegalProductDocument[]>([]);
  const [sopDocs, setSopDocs] = useState<SOPDocument[]>([]);

  const [activeTab, setActiveTab] = useState<'REVIEWS' | 'CATALOG'>('REVIEWS');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedModeFilter, setSelectedModeFilter] = useState<string>('ALL');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogStatusFilter, setCatalogStatusFilter] = useState<
    'ALL' | 'UNREVIEWED' | 'REVIEWED'
  >('ALL');
  const [catalogTypeFilter, setCatalogTypeFilter] = useState<
    'ALL' | 'LEGAL_PRODUCT' | 'SOP'
  >('ALL');

  const [expandedReviewIds, setExpandedReviewIds] = useState<Record<string, boolean>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [editingReg, setEditingReg] = useState<Regulation | null>(null);

  // Modal Form states
  const [sourceMode, setSourceMode] = useState<'APP_DOC' | 'MANUAL'>('APP_DOC');
  const [selectedSourceDocId, setSelectedSourceDocId] = useState<string>('');
  const [manualDraftFullText, setManualDraftFullText] = useState<string>('');
  const [aiFocusNotes, setAiFocusNotes] = useState<string>('');
  const [pinnedRefIds, setPinnedRefIds] = useState<string[]>([]);
  const [showPinSelector, setShowPinSelector] = useState(false);

  const [formTitle, setFormTitle] = useState('');
  const [formRegNumber, setFormRegNumber] = useState('');
  const [formYear, setFormYear] = useState<number>(new Date().getFullYear());
  const [formCategory, setFormCategory] = useState<Regulation['category']>('Perdir');
  const [formAbout, setFormAbout] = useState('');
  const [formRiskArticles, setFormRiskArticles] = useState('');
  const [formRecommendation, setFormRecommendation] = useState('');
  const [formStatus, setFormStatus] = useState<Regulation['status']>('Berlaku');

  // Enhanced Review Fields
  const [formReviewMode, setFormReviewMode] = useState<'AI' | 'MANUAL' | 'HYBRID'>('MANUAL');
  const [aiHasRunInSession, setAiHasRunInSession] = useState(false);
  const [formComplianceScore, setFormComplianceScore] = useState<string>('');
  const [formComplianceVerdict, setFormComplianceVerdict] = useState<
    Regulation['complianceVerdict'] | ''
  >('');
  const [formExecutiveSummary, setFormExecutiveSummary] = useState('');
  const [formHierarchyAnalysis, setFormHierarchyAnalysis] = useState('');
  const [formSpipNotes, setFormSpipNotes] = useState('');
  const [formRiskClauseItems, setFormRiskClauseItems] = useState<RegulationRiskClause[]>([]);
  const [formCrossReferences, setFormCrossReferences] = useState<RegulationCrossReference[]>([]);
  const [formAiModel, setFormAiModel] = useState<string | undefined>(undefined);

  // Quick add cross-ref helper state
  const [newCrossRefDocId, setNewCrossRefDocId] = useState('');
  const [newCrossRefRelation, setNewCrossRefRelation] = useState<
    RegulationCrossReference['relationType']
  >('Dasar Hukum / Selaras');
  const [newCrossRefNote, setNewCrossRefNote] = useState('');

  // AI & Save states
  const [isRunningAi, setIsRunningAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiSuccessBanner, setAiSuccessBanner] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const canManage = canEditFeature('regulations');

  useEffect(() => {
    const unsubReg = onSnapshot(collection(db, 'regulations'), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Regulation));
      list.sort((a, b) => {
        const dateA = a.reviewedAt || '';
        const dateB = b.reviewedAt || '';
        if (dateA && dateB && dateA !== dateB) return dateB.localeCompare(dateA);
        return (b.year || 0) - (a.year || 0);
      });
      setRegulations(list);
    });

    const unsubLp = onSnapshot(collection(db, 'legal_products'), (snap) => {
      setLegalProducts(
        snap.docs.map((d) => ({ id: d.id, ...d.data() } as LegalProductDocument))
      );
    });

    const unsubSop = onSnapshot(collection(db, 'sop_documents'), (snap) => {
      setSopDocs(snap.docs.map((d) => ({ id: d.id, ...d.data() } as SOPDocument)));
    });

    return () => {
      unsubReg();
      unsubLp();
      unsubSop();
    };
  }, []);

  const fullCorpus = useMemo(
    () => buildLegalCorpus(legalProducts, sopDocs, regulations),
    [legalProducts, sopDocs, regulations]
  );

  // Only actual inputted Produk Hukum & SOPs (excluding legacy standalone regulations)
  const appSourceDocuments = useMemo(
    () =>
      fullCorpus.filter(
        (item) => item.sourceType === 'LEGAL_PRODUCT' || item.sourceType === 'SOP'
      ),
    [fullCorpus]
  );

  const reviewByLinkedDocId = useMemo(() => {
    const map = new Map<string, Regulation>();
    for (const r of regulations) {
      if (r.linkedLegalProductId) {
        const existing = map.get(r.linkedLegalProductId);
        if (
          !existing ||
          (r.reviewedAt || '').localeCompare(existing.reviewedAt || '') > 0
        ) {
          map.set(r.linkedLegalProductId, r);
        }
      }
    }
    return map;
  }, [regulations]);

  const kpiStats = useMemo(() => {
    const totalReviews = regulations.length;
    const aiOrHybridCount = regulations.filter(
      (r) => r.reviewMode === 'AI' || r.reviewMode === 'HYBRID'
    ).length;
    const manualCount = totalReviews - aiOrHybridCount;
    const scored = regulations.filter(
      (r) => typeof r.complianceScore === 'number' && !Number.isNaN(r.complianceScore)
    );
    const avgScore =
      scored.length > 0
        ? Math.round(
            scored.reduce((acc, r) => acc + (r.complianceScore || 0), 0) / scored.length
          )
        : null;
    const reviewedAppDocs = appSourceDocuments.filter((d) =>
      reviewByLinkedDocId.has(d.id)
    ).length;

    return {
      totalReviews,
      aiOrHybridCount,
      manualCount,
      avgScore,
      totalAppDocs: appSourceDocuments.length,
      reviewedAppDocs,
    };
  }, [regulations, appSourceDocuments, reviewByLinkedDocId]);

  const resetModalState = () => {
    setEditingReg(null);
    setSourceMode('APP_DOC');
    setSelectedSourceDocId('');
    setManualDraftFullText('');
    setAiFocusNotes('');
    setPinnedRefIds([]);
    setShowPinSelector(false);
    setFormTitle('');
    setFormRegNumber('');
    setFormYear(new Date().getFullYear());
    setFormCategory('Perdir');
    setFormAbout('');
    setFormRiskArticles('');
    setFormRecommendation('');
    setFormStatus('Dalam Review');
    setFormReviewMode('MANUAL');
    setAiHasRunInSession(false);
    setFormComplianceScore('');
    setFormComplianceVerdict('');
    setFormExecutiveSummary('');
    setFormHierarchyAnalysis('');
    setFormSpipNotes('');
    setFormRiskClauseItems([]);
    setFormCrossReferences([]);
    setFormAiModel(undefined);
    setNewCrossRefDocId('');
    setNewCrossRefRelation('Dasar Hukum / Selaras');
    setNewCrossRefNote('');
    setAiError(null);
    setAiSuccessBanner(null);
    setSaveError(null);
  };

  const applyAppSourceDocToForm = (docItem: LegalCorpusItem) => {
    setSelectedSourceDocId(docItem.id);
    setFormTitle(docItem.title);
    setFormRegNumber(docItem.docNumber);
    setFormYear(docItem.year || new Date().getFullYear());
    setFormCategory(mapCorpusCategoryToRegulationCategory(docItem));
    setFormAbout(docItem.summary || docItem.title);
    const st =
      docItem.status === 'Dicabut' || docItem.status === 'Tidak Berlaku / Dicabut'
        ? 'Dicabut'
        : docItem.status === 'Draft' || docItem.status === 'Dalam Review'
        ? 'Dalam Review'
        : 'Berlaku';
    setFormStatus(st);
  };

  const openAddManualModal = () => {
    resetModalState();
    setSourceMode('MANUAL');
    setFormReviewMode('MANUAL');
    setFormStatus('Dalam Review');
    setIsModalOpen(true);
  };

  const openAddFromAppDocModal = (
    preselectedDoc?: LegalCorpusItem,
    autoRunAi = false
  ) => {
    resetModalState();
    setSourceMode('APP_DOC');
    const targetDoc = preselectedDoc || appSourceDocuments[0];
    if (targetDoc) {
      applyAppSourceDocToForm(targetDoc);
      // If there is an existing review for this doc, edit it seamlessly
      const existing = reviewByLinkedDocId.get(targetDoc.id);
      if (existing) {
        populateFormFromExistingRegulation(existing);
      }
    } else {
      setSourceMode('MANUAL');
    }
    setIsModalOpen(true);
    if (autoRunAi && targetDoc) {
      setTimeout(() => {
        runAiReviewForTarget({
          docItem: targetDoc,
          focusNotes: '',
          pinnedIds: [],
        });
      }, 120);
    }
  };

  const populateFormFromExistingRegulation = (r: Regulation) => {
    setEditingReg(r);
    if (r.linkedLegalProductId) {
      setSourceMode('APP_DOC');
      setSelectedSourceDocId(r.linkedLegalProductId);
    } else {
      setSourceMode('MANUAL');
      setSelectedSourceDocId('');
    }
    setFormTitle(r.title);
    setFormRegNumber(r.regNumber);
    setFormYear(r.year);
    setFormCategory(r.category);
    setFormAbout(r.about);
    setFormRiskArticles(r.riskArticles || '');
    setFormRecommendation(r.recommendation || '');
    setFormStatus(r.status);
    setFormReviewMode(r.reviewMode || 'MANUAL');
    setAiHasRunInSession(r.reviewMode === 'AI' || r.reviewMode === 'HYBRID');
    setFormComplianceScore(
      typeof r.complianceScore === 'number' ? String(r.complianceScore) : ''
    );
    setFormComplianceVerdict(r.complianceVerdict || '');
    setFormExecutiveSummary(r.executiveSummary || '');
    setFormHierarchyAnalysis(r.hierarchyAnalysis || '');
    setFormSpipNotes(r.spipNotes || '');
    setFormRiskClauseItems(r.riskClauseItems ? [...r.riskClauseItems] : []);
    setFormCrossReferences(r.crossReferences ? [...r.crossReferences] : []);
    setFormAiModel(r.aiModel);
  };

  const openEditModal = (r: Regulation, autoRunAi = false) => {
    resetModalState();
    populateFormFromExistingRegulation(r);
    setIsModalOpen(true);
    if (autoRunAi) {
      const linkedDoc = r.linkedLegalProductId
        ? appSourceDocuments.find((d) => d.id === r.linkedLegalProductId)
        : undefined;
      setTimeout(() => {
        runAiReviewForTarget({
          docItem: linkedDoc,
          fallbackDoc: {
            id: r.linkedLegalProductId || r.id,
            docNumber: r.regNumber,
            title: r.title,
            category: r.category,
            year: r.year,
            status: r.status,
            fullText: [
              `${r.regNumber} (${r.year}) - ${r.title}`,
              `Tentang: ${r.about}`,
              r.riskArticles ? `Catatan Pasal Berisiko Sebelumnya: ${r.riskArticles}` : '',
              r.recommendation ? `Catatan SPI Sebelumnya: ${r.recommendation}` : '',
            ]
              .filter(Boolean)
              .join('\n'),
          },
          focusNotes: '',
          pinnedIds: [],
        });
      }, 120);
    }
  };

  const markManualModification = () => {
    if (aiHasRunInSession && formReviewMode === 'AI') {
      setFormReviewMode('HYBRID');
    }
  };

  const runAiReviewForTarget = async (opts?: {
    docItem?: LegalCorpusItem;
    fallbackDoc?: {
      id?: string;
      docNumber: string;
      title: string;
      category: string;
      year: number;
      status: string;
      fullText: string;
    };
    focusNotes?: string;
    pinnedIds?: string[];
  }) => {
    setAiError(null);
    setAiSuccessBanner(null);

    const activeLinkedDoc =
      opts?.docItem ||
      (sourceMode === 'APP_DOC'
        ? appSourceDocuments.find((d) => d.id === selectedSourceDocId)
        : undefined);

    const targetDocument = activeLinkedDoc
      ? {
          id: activeLinkedDoc.id,
          docNumber: formRegNumber || activeLinkedDoc.docNumber,
          title: formTitle || activeLinkedDoc.title,
          category: activeLinkedDoc.categoryLabel,
          year: formYear || activeLinkedDoc.year,
          status: formStatus || activeLinkedDoc.status,
          fullText: activeLinkedDoc.fullText,
        }
      : opts?.fallbackDoc || {
          id: editingReg?.id,
          docNumber: formRegNumber.trim() || 'Draf Peraturan',
          title: formTitle.trim(),
          category: formCategory,
          year: formYear || new Date().getFullYear(),
          status: formStatus,
          fullText: [
            `${formRegNumber} (${formYear}) - ${formTitle}`,
            `Kategori: ${formCategory} | Status: ${formStatus}`,
            `Substansi/Tentang: ${formAbout}`,
            manualDraftFullText.trim()
              ? `Naskah / Pasal Peraturan:\n${manualDraftFullText.trim()}`
              : '',
            formRiskArticles.trim()
              ? `Catatan Awal Pasal Berisiko: ${formRiskArticles.trim()}`
              : '',
          ]
            .filter(Boolean)
            .join('\n\n'),
        };

    if (!targetDocument.title || targetDocument.title.trim().length < 3) {
      setAiError(
        'Pilih dokumen Produk Hukum/SOP aplikasi atau isi minimal Judul & Substansi Peraturan terlebih dahulu.'
      );
      return;
    }

    setIsRunningAi(true);
    try {
      const effectiveFocus = opts?.focusNotes ?? aiFocusNotes;
      const effectivePinned = opts?.pinnedIds ?? pinnedRefIds;
      const queryText = `${targetDocument.title} ${targetDocument.docNumber} ${targetDocument.category} ${targetDocument.fullText.slice(
        0,
        2000
      )} ${effectiveFocus}`;

      const corpusPayload = selectRelevantLegalCorpus(fullCorpus, queryText, {
        excludeId: activeLinkedDoc?.id,
        pinnedIds: effectivePinned,
        maxDetailed: 14,
      });

      const result = await requestAiLegalReview({
        targetDocument,
        focusNotes: effectiveFocus.trim() || undefined,
        corpus: corpusPayload,
      });

      setFormComplianceScore(String(result.overallComplianceScore));
      setFormComplianceVerdict(result.complianceVerdict);
      setFormExecutiveSummary(result.executiveSummary || '');
      setFormHierarchyAnalysis(result.hierarchyAndConsistencyAnalysis || '');
      setFormSpipNotes(result.spipAndGovernanceNotes || '');
      setFormRiskClauseItems(result.riskArticles || []);
      setFormCrossReferences(result.crossReferences || []);
      setFormAiModel(result.aiModel);

      // Build clean readable strings for legacy/print summary fields
      if (result.riskArticles?.length) {
        const summarizedRisks = result.riskArticles
          .map(
            (rc, idx) =>
              `${idx + 1}. [${rc.riskLevel}] ${rc.clauseRef}: ${rc.issue} -> Usulan: ${rc.suggestedRevision}`
          )
          .join('\n');
        setFormRiskArticles(summarizedRisks);
      }

      if (result.recommendations?.length) {
        setFormRecommendation(
          result.recommendations.map((rec, idx) => `${idx + 1}. ${rec}`).join('\n')
        );
      }

      setFormReviewMode('AI');
      setAiHasRunInSession(true);
      setAiSuccessBanner(
        `Reviu Otomatis AI selesai! Skor Kepatuhan ${result.overallComplianceScore}/100 (${result.complianceVerdict}) dengan ${
          result.crossReferences?.length || 0
        } tautan Produk Hukum/SOP terkait dan ${
          result.riskArticles?.length || 0
        } poin pasal risiko. Anda dapat mengedit hasil secara manual sebelum menyimpan.`
      );
    } catch (err: any) {
      console.error('AI Legal Review error:', err);
      setAiError(
        err?.message ||
          'Gagal menjalankan Reviu Produk Hukum AI. Pastikan server aktif dan coba lagi.'
      );
    } finally {
      setIsRunningAi(false);
    }
  };

  const handleAddManualRiskClause = () => {
    markManualModification();
    setFormRiskClauseItems((prev) => [
      ...prev,
      {
        clauseRef: '',
        riskLevel: 'Sedang',
        issue: '',
        legalImpact: '',
        suggestedRevision: '',
      },
    ]);
  };

  const handleUpdateRiskClause = (
    index: number,
    field: keyof RegulationRiskClause,
    value: string
  ) => {
    markManualModification();
    setFormRiskClauseItems((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const handleRemoveRiskClause = (index: number) => {
    markManualModification();
    setFormRiskClauseItems((prev) => prev.filter((_, i) => i !== index));
  };

  const handleAddCrossRefFromApp = () => {
    if (!newCrossRefDocId) return;
    const found = fullCorpus.find((c) => c.id === newCrossRefDocId);
    if (!found) return;
    markManualModification();
    setFormCrossReferences((prev) => [
      ...prev,
      {
        refDocId: found.id,
        refDocNumber: found.docNumber,
        refDocTitle: found.title,
        refCategory: found.categoryLabel,
        relationType: newCrossRefRelation,
        analysisNote:
          newCrossRefNote.trim() ||
          `Dokumen terkait langsung dengan substansi pengaturan ${formRegNumber || formTitle}.`,
      },
    ]);
    setNewCrossRefDocId('');
    setNewCrossRefNote('');
  };

  const handleUpdateCrossRef = (
    index: number,
    field: keyof RegulationCrossReference,
    value: string
  ) => {
    markManualModification();
    setFormCrossReferences((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    );
  };

  const handleRemoveCrossRef = (index: number) => {
    markManualModification();
    setFormCrossReferences((prev) => prev.filter((_, i) => i !== index));
  };

  const togglePinRefDoc = (id: string) => {
    setPinnedRefIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveError(null);
    setIsSaving(true);

    const linkedDoc =
      sourceMode === 'APP_DOC'
        ? appSourceDocuments.find((d) => d.id === selectedSourceDocId)
        : undefined;

    const parsedScore =
      formComplianceScore.trim() !== ''
        ? Math.max(0, Math.min(100, Math.round(Number(formComplianceScore))))
        : undefined;

    const cleanedRiskItems = formRiskClauseItems.filter(
      (item) => item.clauseRef.trim() || item.issue.trim()
    );
    const cleanedCrossRefs = formCrossReferences.filter(
      (item) => item.refDocTitle.trim() || item.refDocNumber.trim()
    );

    const computedRiskSummary =
      formRiskArticles.trim() ||
      cleanedRiskItems
        .map(
          (rc, i) =>
            `${i + 1}. [${rc.riskLevel}] ${rc.clauseRef}: ${rc.issue}${
              rc.suggestedRevision ? ` (Saran: ${rc.suggestedRevision})` : ''
            }`
        )
        .join('\n');

    const payload = stripUndefined<Omit<Regulation, 'id'>>({
      title: formTitle.trim(),
      regNumber: formRegNumber.trim(),
      year: Number(formYear) || new Date().getFullYear(),
      category: formCategory,
      about: formAbout.trim(),
      riskArticles: computedRiskSummary,
      recommendation: formRecommendation.trim(),
      status: formStatus,
      reviewMode: formReviewMode,
      linkedLegalProductId: linkedDoc ? linkedDoc.id : undefined,
      linkedLegalProductCategory: linkedDoc ? linkedDoc.categoryLabel : undefined,
      linkedSourceType: linkedDoc
        ? linkedDoc.sourceType === 'SOP'
          ? 'SOP'
          : 'LEGAL_PRODUCT'
        : 'MANUAL',
      complianceScore:
        typeof parsedScore === 'number' && !Number.isNaN(parsedScore)
          ? parsedScore
          : undefined,
      complianceVerdict: formComplianceVerdict || undefined,
      executiveSummary: formExecutiveSummary.trim() || undefined,
      hierarchyAnalysis: formHierarchyAnalysis.trim() || undefined,
      spipNotes: formSpipNotes.trim() || undefined,
      riskClauseItems: cleanedRiskItems,
      crossReferences: cleanedCrossRefs,
      reviewedBy: userProfile?.displayName || 'Auditor SPI',
      reviewedAt: new Date().toISOString(),
      aiModel: formAiModel || undefined,
    });

    try {
      if (editingReg) {
        await updateDoc(doc(db, 'regulations', editingReg.id), payload);
      } else {
        const id = 'reg-' + Date.now();
        await setDoc(doc(db, 'regulations', id), { id, ...payload });
      }
      setIsModalOpen(false);
    } catch (err: any) {
      console.error('Error saving regulation review:', err);
      setSaveError(err?.message || 'Gagal menyimpan hasil reviu ke database.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'regulations', id));
      setConfirmDeleteId(null);
    } catch (err) {
      console.error('Error deleting regulation:', err);
    }
  };

  const exportToExcel = () => {
    const dataToExport = filteredRegs.map((r, idx) => ({
      No: idx + 1,
      'Mode Reviu':
        r.reviewMode === 'AI'
          ? 'AI Otomatis'
          : r.reviewMode === 'HYBRID'
          ? 'Hybrid (AI + Manual)'
          : 'Manual',
      'Sumber Dokumen':
        r.linkedSourceType === 'SOP'
          ? 'SOP Aplikasi'
          : r.linkedSourceType === 'LEGAL_PRODUCT'
          ? 'Produk Hukum Aplikasi'
          : 'Input Manual',
      'Nomor Dokumen': r.regNumber,
      'Judul Peraturan': r.title,
      Tahun: r.year,
      Kategori: r.category,
      Status: r.status,
      'Skor Kepatuhan': typeof r.complianceScore === 'number' ? r.complianceScore : '-',
      'Simpulan Kepatuhan': r.complianceVerdict || '-',
      Tentang: r.about,
      'Ringkasan Eksekutif': r.executiveSummary || '-',
      'Analisis Hierarki': r.hierarchyAnalysis || '-',
      'Jumlah Produk Hukum/SOP Terkait': r.crossReferences?.length || 0,
      'Daftar Dokumen Terkait': (r.crossReferences || [])
        .map((c) => `[${c.relationType}] ${c.refDocNumber} - ${c.refDocTitle}`)
        .join('; '),
      'Pasal Berisiko': r.riskArticles || '-',
      'Rekomendasi SPI': r.recommendation || '-',
      'Direviu Oleh': r.reviewedBy || '-',
    }));

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Reviu Produk Hukum');
    XLSX.writeFile(wb, `Reviu_Produk_Hukum_SPI_Tirta_Saiyo.xlsx`);
  };

  const filteredRegs = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return regulations.filter((r) => {
      const mode = r.reviewMode || 'MANUAL';
      if (selectedModeFilter !== 'ALL' && mode !== selectedModeFilter) return false;
      if (selectedCategory !== 'ALL' && r.category !== selectedCategory) return false;
      if (!q) return true;
      const haystack = [
        r.title,
        r.regNumber,
        r.about,
        r.riskArticles,
        r.recommendation,
        r.executiveSummary,
        r.hierarchyAnalysis,
        r.spipNotes,
        ...(r.crossReferences || []).map(
          (c) => `${c.refDocNumber} ${c.refDocTitle} ${c.analysisNote}`
        ),
        ...(r.riskClauseItems || []).map(
          (rc) => `${rc.clauseRef} ${rc.issue} ${rc.suggestedRevision}`
        ),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [regulations, searchTerm, selectedCategory, selectedModeFilter]);

  const filteredCatalogDocs = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return appSourceDocuments.filter((docItem) => {
      if (catalogTypeFilter !== 'ALL' && docItem.sourceType !== catalogTypeFilter) {
        return false;
      }
      const hasReview = reviewByLinkedDocId.has(docItem.id);
      if (catalogStatusFilter === 'REVIEWED' && !hasReview) return false;
      if (catalogStatusFilter === 'UNREVIEWED' && hasReview) return false;
      if (!q) return true;
      const hay = `${docItem.docNumber} ${docItem.title} ${docItem.categoryLabel} ${docItem.summary}`.toLowerCase();
      return hay.includes(q);
    });
  }, [
    appSourceDocuments,
    catalogSearch,
    catalogTypeFilter,
    catalogStatusFilter,
    reviewByLinkedDocId,
  ]);

  const toggleExpandReview = (id: string) => {
    setExpandedReviewIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const selectedAppDoc = useMemo(
    () => appSourceDocuments.find((d) => d.id === selectedSourceDocId),
    [appSourceDocuments, selectedSourceDocId]
  );

  const availableCrossRefOptions = useMemo(
    () => fullCorpus.filter((c) => c.id !== selectedSourceDocId),
    [fullCorpus, selectedSourceDocId]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Scale className="w-5 h-5 text-emerald-700" />
            Review & Telaah Kepatuhan Produk Hukum (AI & Manual)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Telaah kepatuhan otomatis berbasis AI maupun manual yang terhubung langsung ke seluruh Produk Hukum, Pedoman & SOP yang telah diinput pada aplikasi
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsPrintModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors shadow-2xs"
          >
            <Printer className="w-3.5 h-3.5 text-emerald-700" />
            <span>Cetak Telaah</span>
          </button>

          <button
            onClick={exportToExcel}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-emerald-700" />
            <span>Ekspor Excel</span>
          </button>

          {canManage && (
            <>
              <button
                onClick={openAddManualModal}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Reviu Manual</span>
              </button>
              <button
                onClick={() => openAddFromAppDocModal(undefined, false)}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0d3824] to-[#12623e] hover:from-[#0a2b1c] hover:to-[#0f5133] rounded-lg shadow-sm transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                <span>Reviu Produk Hukum AI</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          <p className="text-[11px] font-semibold text-slate-500">Total Hasil Reviu</p>
          <p className="text-xl font-extrabold text-slate-900 mt-1">
            {kpiStats.totalReviews}
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5">Dokumen tercatat di SPI</p>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-emerald-200/80 shadow-2xs">
          <p className="text-[11px] font-semibold text-emerald-700">
            Produk Hukum & SOP Aplikasi
          </p>
          <p className="text-xl font-extrabold text-emerald-900 mt-1">
            {kpiStats.totalAppDocs}
          </p>
          <p className="text-[10px] text-emerald-700/80 mt-0.5">
            {kpiStats.reviewedAppDocs} sudah direviu ·{' '}
            {Math.max(0, kpiStats.totalAppDocs - kpiStats.reviewedAppDocs)} belum
          </p>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-indigo-200/80 shadow-2xs">
          <p className="text-[11px] font-semibold text-indigo-700">Reviu AI & Hybrid</p>
          <p className="text-xl font-extrabold text-indigo-900 mt-1">
            {kpiStats.aiOrHybridCount}
          </p>
          <p className="text-[10px] text-slate-500 mt-0.5">Otomatis lintas dokumen</p>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
          <p className="text-[11px] font-semibold text-slate-600">Reviu Manual</p>
          <p className="text-xl font-extrabold text-slate-900 mt-1">
            {kpiStats.manualCount}
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5">Input & telaah auditor</p>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-amber-200/80 shadow-2xs col-span-2 lg:col-span-1">
          <p className="text-[11px] font-semibold text-amber-800">
            Rata-rata Skor Kepatuhan
          </p>
          <p className="text-xl font-extrabold text-slate-900 mt-1">
            {kpiStats.avgScore !== null ? `${kpiStats.avgScore}/100` : '—'}
          </p>
          <p className="text-[10px] text-slate-500 mt-0.5">Skala selaras GCG & SPIP</p>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab('REVIEWS')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'REVIEWS'
              ? 'bg-[#0d3824] text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <ClipboardCheck className="w-4 h-4" />
          <span>Daftar Hasil Reviu ({regulations.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('CATALOG')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'CATALOG'
              ? 'bg-[#0d3824] text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          <BookOpenCheck className="w-4 h-4" />
          <span>
            Produk Hukum & SOP Aplikasi Siap Direviu ({appSourceDocuments.length})
          </span>
        </button>
      </div>

      {/* TAB 1: HASIL REVIU */}
      {activeTab === 'REVIEWS' && (
        <div className="space-y-4">
          {/* Filter & Search Bar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari nomor, judul, pasal risiko, rekomendasi, atau dokumen terkait..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedModeFilter}
                onChange={(e) => setSelectedModeFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
              >
                <option value="ALL">Semua Metode Reviu</option>
                <option value="AI">AI Otomatis</option>
                <option value="HYBRID">Hybrid (AI + Manual)</option>
                <option value="MANUAL">Manual</option>
              </select>

              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
              >
                <option value="ALL">Semua Kategori</option>
                <option value="UU/PP/Permen">UU / PP / Permendagri</option>
                <option value="Perdir">Peraturan Direktur (Perdir)</option>
                <option value="SOP">Standar Operasional Prosedur (SOP)</option>
                <option value="SK Direksi">Surat Keputusan Direksi</option>
                <option value="Standar Audit">Standar Audit / Pedoman</option>
                <option value="Perjanjian/Kontrak">Perjanjian / Kontrak</option>
              </select>
            </div>
          </div>

          {/* Review Cards */}
          <div className="space-y-3">
            {filteredRegs.length === 0 ? (
              <div className="py-12 px-4 text-center text-slate-500 bg-white rounded-xl border border-slate-200 text-xs space-y-2">
                <p className="font-semibold text-slate-700">
                  Belum ada hasil reviu produk hukum yang sesuai filter.
                </p>
                <p className="text-slate-400">
                  Klik tab &ldquo;Produk Hukum & SOP Aplikasi Siap Direviu&rdquo; untuk langsung
                  menjalankan Reviu Otomatis AI atau Reviu Manual pada dokumen yang sudah diinput.
                </p>
              </div>
            ) : (
              filteredRegs.map((r) => {
                const isExpanded = !!expandedReviewIds[r.id];
                const hasRichDetails =
                  !!r.executiveSummary ||
                  !!r.hierarchyAnalysis ||
                  !!r.spipNotes ||
                  (r.riskClauseItems && r.riskClauseItems.length > 0) ||
                  (r.crossReferences && r.crossReferences.length > 0);

                return (
                  <div
                    key={r.id}
                    className="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs hover:border-emerald-500/80 transition-all space-y-3.5"
                  >
                    {/* Card Header */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-emerald-900 bg-emerald-50 px-2.5 py-0.5 rounded-md border border-emerald-300">
                          {r.regNumber}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">
                          Tahun {r.year}
                        </span>
                        <span className="px-2 py-0.5 text-[10px] font-semibold text-slate-700 bg-slate-100 rounded-md">
                          {r.category}
                        </span>

                        {r.reviewMode === 'AI' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-md">
                            <Sparkles className="w-3 h-3" />
                            AI Otomatis
                          </span>
                        ) : r.reviewMode === 'HYBRID' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold text-violet-800 bg-violet-50 border border-violet-200 rounded-md">
                            <Sparkles className="w-3 h-3" />
                            Hybrid AI + Manual
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 text-[10px] font-bold text-slate-700 bg-slate-100 border border-slate-200 rounded-md">
                            Manual
                          </span>
                        )}

                        {r.linkedLegalProductId && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-md">
                            <Link2 className="w-3 h-3" />
                            {r.linkedSourceType === 'SOP'
                              ? 'Terhubung SOP Aplikasi'
                              : 'Terhubung Produk Hukum'}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {typeof r.complianceScore === 'number' && (
                          <span className="px-2.5 py-0.5 text-[11px] font-extrabold text-slate-900 bg-amber-50 border border-amber-300 rounded-md">
                            Skor {r.complianceScore}/100
                          </span>
                        )}
                        {r.complianceVerdict && (
                          <span
                            className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getVerdictStyle(
                              r.complianceVerdict
                            )}`}
                          >
                            {r.complianceVerdict}
                          </span>
                        )}
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold rounded-md ${
                            r.status === 'Berlaku'
                              ? 'bg-emerald-100 text-emerald-800'
                              : r.status === 'Dalam Review'
                              ? 'bg-yellow-100 text-yellow-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {r.status}
                        </span>
                      </div>
                    </div>

                    {/* Title & Summary */}
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 leading-snug">
                        {r.title}
                      </h3>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{r.about}</p>
                      {r.executiveSummary && (
                        <div className="mt-2.5 p-3 bg-emerald-50/60 border border-emerald-200/80 rounded-lg text-xs text-slate-800 leading-relaxed">
                          <span className="font-bold text-emerald-900 mr-1.5">
                            Ringkasan Telaah SPI:
                          </span>
                          {r.executiveSummary}
                        </div>
                      )}
                    </div>

                    {/* Core 2-col risk & recommendation */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs bg-slate-50 p-3.5 rounded-lg border border-slate-200/80">
                      <div>
                        <span className="font-bold text-amber-900 flex items-center gap-1 mb-1">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          Pasal / Poin Kritis Berisiko:
                        </span>
                        <p className="text-slate-700 whitespace-pre-line leading-relaxed">
                          {r.riskArticles || '-'}
                        </p>
                      </div>
                      <div>
                        <span className="font-bold text-emerald-900 flex items-center gap-1 mb-1">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                          Catatan & Rekomendasi SPI:
                        </span>
                        <p className="text-slate-700 whitespace-pre-line leading-relaxed">
                          {r.recommendation || '-'}
                        </p>
                      </div>
                    </div>

                    {/* Compact Cross-ref badges preview */}
                    {r.crossReferences && r.crossReferences.length > 0 && !isExpanded && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="font-bold text-slate-600 flex items-center gap-1">
                          <Link2 className="w-3.5 h-3.5 text-emerald-700" />
                          Terkait {r.crossReferences.length} Produk Hukum / SOP:
                        </span>
                        {r.crossReferences.slice(0, 4).map((cr, idx) => (
                          <span
                            key={idx}
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold ${getRelationBadgeStyle(
                              cr.relationType
                            )}`}
                          >
                            {cr.refDocNumber} · {cr.relationType}
                          </span>
                        ))}
                        {r.crossReferences.length > 4 && (
                          <span className="text-[10px] font-semibold text-slate-500">
                            +{r.crossReferences.length - 4} lainnya
                          </span>
                        )}
                      </div>
                    )}

                    {/* Expanded Detail Drawer */}
                    {hasRichDetails && isExpanded && (
                      <div className="space-y-4 pt-2 border-t border-slate-100 text-xs">
                        {r.hierarchyAnalysis && (
                          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
                            <h4 className="font-bold text-slate-900 mb-1">
                              Analisis Hierarki & Konsistensi Regulasi
                            </h4>
                            <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                              {r.hierarchyAnalysis}
                            </p>
                          </div>
                        )}

                        {r.riskClauseItems && r.riskClauseItems.length > 0 && (
                          <div className="space-y-2">
                            <h4 className="font-bold text-slate-900">
                              Rincian Klausul / Pasal Berisiko ({r.riskClauseItems.length})
                            </h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                              {r.riskClauseItems.map((rc, idx) => (
                                <div
                                  key={idx}
                                  className="p-3 rounded-lg border border-slate-200 bg-white space-y-1.5"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-bold text-slate-900">
                                      {rc.clauseRef || `Poin #${idx + 1}`}
                                    </span>
                                    <span
                                      className={`px-2 py-0.5 text-[10px] font-bold rounded border ${getRiskLevelStyle(
                                        rc.riskLevel
                                      )}`}
                                    >
                                      Risiko {rc.riskLevel}
                                    </span>
                                  </div>
                                  <p className="text-slate-700">
                                    <strong className="text-slate-900">Isu:</strong> {rc.issue}
                                  </p>
                                  {rc.legalImpact && (
                                    <p className="text-rose-800/90">
                                      <strong>Dampak Hukum/Audit:</strong> {rc.legalImpact}
                                    </p>
                                  )}
                                  {rc.suggestedRevision && (
                                    <p className="text-emerald-900 bg-emerald-50/70 p-2 rounded border border-emerald-200/70">
                                      <strong>Usulan Perbaikan:</strong> {rc.suggestedRevision}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {r.crossReferences && r.crossReferences.length > 0 && (
                          <div className="space-y-2">
                            <h4 className="font-bold text-slate-900">
                              Matriks Keterkaitan dengan Produk Hukum, Pedoman & SOP Aplikasi (
                              {r.crossReferences.length})
                            </h4>
                            <div className="overflow-x-auto border border-slate-200 rounded-lg">
                              <table className="w-full text-left border-collapse text-[11px]">
                                <thead>
                                  <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                                    <th className="p-2.5">Nomor & Judul Dokumen</th>
                                    <th className="p-2.5 w-32">Kategori</th>
                                    <th className="p-2.5 w-44">Sifat Keterkaitan</th>
                                    <th className="p-2.5">Catatan Analisis Keselarasan</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200 bg-white">
                                  {r.crossReferences.map((cr, idx) => (
                                    <tr key={idx}>
                                      <td className="p-2.5">
                                        <p className="font-mono font-bold text-slate-900 text-[10px]">
                                          {cr.refDocNumber}
                                        </p>
                                        <p className="text-slate-800 font-semibold mt-0.5">
                                          {cr.refDocTitle}
                                        </p>
                                      </td>
                                      <td className="p-2.5 text-slate-600">{cr.refCategory}</td>
                                      <td className="p-2.5">
                                        <span
                                          className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold ${getRelationBadgeStyle(
                                            cr.relationType
                                          )}`}
                                        >
                                          {cr.relationType}
                                        </span>
                                      </td>
                                      <td className="p-2.5 text-slate-700 leading-relaxed">
                                        {cr.analysisNote}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </div>
                        )}

                        {r.spipNotes && (
                          <div className="p-3 rounded-lg bg-sky-50/70 border border-sky-200 text-slate-800">
                            <span className="font-bold text-sky-900 block mb-0.5">
                              Catatan Pengendalian Intern (SPIP) & Tata Kelola (GCG):
                            </span>
                            <p className="leading-relaxed whitespace-pre-line">{r.spipNotes}</p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Footer Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px]">
                      <div className="flex items-center gap-3 text-slate-500">
                        {hasRichDetails && (
                          <button
                            onClick={() => toggleExpandReview(r.id)}
                            className="inline-flex items-center gap-1 font-bold text-emerald-800 hover:text-emerald-950"
                          >
                            {isExpanded ? (
                              <>
                                <ChevronUp className="w-3.5 h-3.5" />
                                Sembunyikan Detail Analisis
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-3.5 h-3.5" />
                                Lihat Analisis Lengkap & Matriks Keterkaitan
                              </>
                            )}
                          </button>
                        )}
                        {r.reviewedBy && (
                          <span className="text-[10px] text-slate-400">
                            Direviu oleh {r.reviewedBy}
                            {r.reviewedAt
                              ? ` · ${new Date(r.reviewedAt).toLocaleDateString('id-ID')}`
                              : ''}
                          </span>
                        )}
                      </div>

                      {canManage && (
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => openEditModal(r, true)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 font-bold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-md transition-colors"
                            title="Jalankan ulang Reviu Otomatis AI"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Reviu Ulang AI</span>
                          </button>

                          <button
                            onClick={() => openEditModal(r, false)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold text-slate-700 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 rounded-md transition-colors"
                            title="Edit Manual / Hybrid"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>

                          {confirmDeleteId === r.id ? (
                            <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-md px-2 py-0.5">
                              <span className="text-[10px] font-bold text-rose-800">Hapus?</span>
                              <button
                                onClick={() => handleDelete(r.id)}
                                className="px-1.5 py-0.5 text-[10px] font-bold text-white bg-rose-600 hover:bg-rose-700 rounded"
                              >
                                Ya
                              </button>
                              <button
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:text-slate-900"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => setConfirmDeleteId(r.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
                              title="Hapus Reviu"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: KATALOG PRODUK HUKUM & SOP APLIKASI SIAP DIREVIU */}
      {activeTab === 'CATALOG' && (
        <div className="space-y-4">
          <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-emerald-950">
              <p className="font-bold flex items-center gap-1.5">
                <Link2 className="w-4 h-4 text-emerald-700" />
                Terhubung Otomatis dengan Fitur Produk Hukum & SOP PermenPAN-RB
              </p>
              <p className="text-emerald-900/80 mt-0.5">
                Pilih dokumen Produk Hukum, Pedoman, atau SOP yang sudah diinput di aplikasi untuk
                langsung direviu secara otomatis oleh AI (mengkaitkan seluruh dokumen lainnya) atau
                direviu secara manual.
              </p>
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Cari Produk Hukum, Pedoman, atau SOP di aplikasi..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={catalogTypeFilter}
                onChange={(e) => setCatalogTypeFilter(e.target.value as any)}
                className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
              >
                <option value="ALL">Semua Jenis Dokumen</option>
                <option value="LEGAL_PRODUCT">Produk Hukum & Pedoman</option>
                <option value="SOP">SOP PermenPAN-RB</option>
              </select>

              <select
                value={catalogStatusFilter}
                onChange={(e) => setCatalogStatusFilter(e.target.value as any)}
                className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
              >
                <option value="ALL">Semua Status Reviu</option>
                <option value="UNREVIEWED">Belum Direviu</option>
                <option value="REVIEWED">Sudah Direviu</option>
              </select>
            </div>
          </div>

          {filteredCatalogDocs.length === 0 ? (
            <div className="py-12 text-center text-slate-400 bg-white rounded-xl border border-slate-200 text-xs">
              Belum ada Produk Hukum atau SOP di aplikasi yang cocok dengan pencarian Anda.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {filteredCatalogDocs.map((docItem) => {
                const existingRev = reviewByLinkedDocId.get(docItem.id);
                return (
                  <div
                    key={docItem.id}
                    className="bg-white p-4 rounded-xl border border-slate-200 hover:border-emerald-500/80 transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] font-bold text-emerald-900 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                          {docItem.docNumber}
                        </span>
                        <span className="px-2 py-0.5 text-[10px] font-semibold bg-slate-100 text-slate-700 rounded">
                          {docItem.categoryLabel}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          Tahun {docItem.year}
                        </span>
                        {existingRev ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 rounded">
                            <CheckCircle2 className="w-3 h-3" />
                            Sudah Direviu
                            {typeof existingRev.complianceScore === 'number'
                              ? ` · Skor ${existingRev.complianceScore}/100`
                              : ''}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 rounded">
                            Belum Direviu
                          </span>
                        )}
                      </div>
                      <h4 className="text-xs sm:text-sm font-bold text-slate-900 leading-snug">
                        {docItem.title}
                      </h4>
                      <p className="text-[11px] text-slate-500 line-clamp-2">
                        {docItem.summary}
                      </p>
                    </div>

                    {canManage && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {existingRev && (
                          <button
                            onClick={() => openEditModal(existingRev, false)}
                            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Buka Reviu</span>
                          </button>
                        )}
                        <button
                          onClick={() => openAddFromAppDocModal(docItem, false)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>Reviu Manual</span>
                        </button>
                        <button
                          onClick={() => openAddFromAppDocModal(docItem, true)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-gradient-to-r from-[#0d3824] to-[#12623e] hover:from-[#09291a] hover:to-[#0f5133] rounded-lg shadow-xs transition-colors"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                          <span>Reviu Otomatis AI</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL REVIU PRODUK HUKUM (AI OTOMATIS / MANUAL / HYBRID) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/65 backdrop-blur-xs">
          <div className="w-full max-w-4xl max-h-[94vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-gradient-to-r from-[#0d3824] to-[#105234] text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-extrabold flex items-center gap-2">
                  <Scale className="w-4 h-4 text-amber-300" />
                  {editingReg
                    ? 'Edit & Mutakhirkan Reviu Produk Hukum'
                    : 'Buat Reviu Produk Hukum (AI Otomatis / Manual)'}
                </h3>
                <p className="text-[11px] text-emerald-100/90 mt-0.5">
                  Terhubung dengan {appSourceDocuments.length} Produk Hukum, Pedoman & SOP yang
                  telah diinput di aplikasi
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 text-emerald-200 hover:text-white hover:bg-white/10 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 sm:p-6 space-y-5 text-xs overflow-y-auto flex-1">
              {/* Source Switcher */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-800">
                    1. Sumber Dokumen yang Direviu
                  </span>
                  <div className="inline-flex rounded-lg bg-white p-0.5 border border-slate-300">
                    <button
                      type="button"
                      onClick={() => setSourceMode('APP_DOC')}
                      className={`px-3 py-1.5 rounded-md text-[11px] font-bold transition-colors ${
                        sourceMode === 'APP_DOC'
                          ? 'bg-emerald-700 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Pilih Produk Hukum / SOP Aplikasi
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSourceMode('MANUAL');
                        setSelectedSourceDocId('');
                      }}
                      className={`px-3 py-1.5 rounded-md text-[11px] font-bold transition-colors ${
                        sourceMode === 'MANUAL'
                          ? 'bg-emerald-700 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Input Peraturan / Draf Manual
                    </button>
                  </div>
                </div>

                {sourceMode === 'APP_DOC' ? (
                  <div className="space-y-2">
                    <select
                      value={selectedSourceDocId}
                      onChange={(e) => {
                        const found = appSourceDocuments.find((d) => d.id === e.target.value);
                        if (found) {
                          applyAppSourceDocToForm(found);
                        } else {
                          setSelectedSourceDocId('');
                        }
                      }}
                      className="w-full px-3 py-2.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-800"
                    >
                      <option value="">
                        -- Pilih Produk Hukum, Pedoman, atau SOP dari Aplikasi ({appSourceDocuments.length} dokumen) --
                      </option>
                      {appSourceDocuments.map((d) => (
                        <option key={d.id} value={d.id}>
                          [{d.categoryLabel}] {d.docNumber} ({d.year}) — {d.title}
                        </option>
                      ))}
                    </select>
                    {selectedAppDoc && (
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-900 bg-emerald-50 border border-emerald-200 px-3 py-2 rounded-lg">
                        <span>
                          Naskah utuh terhubung ({selectedAppDoc.fullText.length.toLocaleString('id-ID')}{' '}
                          karakter) siap ditelaah AI terhadap{' '}
                          <strong>{Math.max(0, fullCorpus.length - 1)}</strong> dokumen pembanding
                          lainnya.
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="block font-semibold text-slate-700">
                      Naskah / Isi Pasal Peraturan (Opsional — untuk dianalisis AI secara mendalam)
                    </label>
                    <textarea
                      rows={3}
                      value={manualDraftFullText}
                      onChange={(e) => setManualDraftFullText(e.target.value)}
                      placeholder="Tempelkan sebagian atau seluruh naskah draf peraturan / pasal-pasal yang ingin direviu oleh AI terhadap Produk Hukum & SOP aplikasi..."
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                )}
              </div>

              {/* AI Auto-Review Control Panel */}
              <div className="p-4 rounded-xl bg-gradient-to-br from-emerald-50 via-white to-indigo-50/60 border border-emerald-300/80 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-extrabold text-slate-900 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-indigo-600" />
                      2. Reviu Otomatis AI Lintas Produk Hukum, Pedoman & SOP
                    </h4>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      AI membaca isi dokumen target lalu membandingkannya dengan seluruh peraturan,
                      pedoman, dan SOP yang ada di aplikasi untuk mendeteksi pasal berisiko,
                      tumpang tindih, pertentangan hierarki, dan menyusun rekomendasi SPI.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isRunningAi}
                    onClick={() => runAiReviewForTarget()}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-extrabold text-white bg-gradient-to-r from-[#0d3824] to-[#1d4ed8] hover:from-[#09291a] hover:to-[#1e40af] disabled:opacity-60 rounded-xl shadow-sm shrink-0 transition-all"
                  >
                    {isRunningAi ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>AI Sedang Menelaah...</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-4 h-4 text-amber-300" />
                        <span>Jalankan Reviu Otomatis AI</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      Fokus Telaah Khusus AI (Opsional)
                    </label>
                    <input
                      type="text"
                      value={aiFocusNotes}
                      onChange={(e) => setAiFocusNotes(e.target.value)}
                      placeholder="Contoh: Cek kesesuaian dengan PP 54/2017, Perdir Pengadaan, dan SOP Pembayaran"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs"
                    />
                  </div>
                  <div className="flex flex-col justify-end">
                    <button
                      type="button"
                      onClick={() => setShowPinSelector((v) => !v)}
                      className="inline-flex items-center justify-between px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <span className="flex items-center gap-1.5">
                        <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-700" />
                        Pin Dokumen Pembanding Prioritas ({pinnedRefIds.length} dipilih)
                      </span>
                      {showPinSelector ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {showPinSelector && (
                  <div className="p-3 bg-white border border-slate-200 rounded-lg max-h-40 overflow-y-auto space-y-1.5">
                    <p className="text-[10px] font-semibold text-slate-500">
                      Centang Produk Hukum/SOP tertentu agar diprioritaskan AI sebagai pembanding utama:
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {availableCrossRefOptions.map((c) => {
                        const checked = pinnedRefIds.includes(c.id);
                        return (
                          <label
                            key={c.id}
                            className={`flex items-start gap-2 p-1.5 rounded border text-[11px] cursor-pointer ${
                              checked
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                                : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => togglePinRefDoc(c.id)}
                              className="mt-0.5 accent-emerald-700"
                            />
                            <span className="leading-tight">
                              <strong className="font-mono text-[10px]">{c.docNumber}</strong> —{' '}
                              {c.title}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {aiError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{aiError}</span>
                  </div>
                )}

                {aiSuccessBanner && (
                  <div className="p-3 rounded-lg bg-emerald-100/80 border border-emerald-300 text-emerald-950 text-xs flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
                    <span>{aiSuccessBanner}</span>
                  </div>
                )}
              </div>

              {/* Section 3: Identitas & Penilaian Kepatuhan */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800">
                    3. Identitas Dokumen & Penilaian Kepatuhan (Bisa Diedit Manual)
                  </span>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700">
                    Mode:{' '}
                    {formReviewMode === 'AI'
                      ? 'AI Otomatis'
                      : formReviewMode === 'HYBRID'
                      ? 'Hybrid (AI + Suntingan Manual)'
                      : 'Manual'}
                  </span>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Judul Peraturan / Dokumen
                  </label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => {
                      setFormTitle(e.target.value);
                    }}
                    placeholder="Contoh: Peraturan Direktur tentang Prosedur Pengadaan Barang dan Jasa"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-bold"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nomor Dokumen
                    </label>
                    <input
                      type="text"
                      required
                      value={formRegNumber}
                      onChange={(e) => setFormRegNumber(e.target.value)}
                      placeholder="Contoh: Perdir No. 04 Tahun 2025"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Tahun</label>
                    <input
                      type="number"
                      required
                      value={formYear}
                      onChange={(e) =>
                        setFormYear(parseInt(e.target.value, 10) || new Date().getFullYear())
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Status Berlaku
                    </label>
                    <select
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value as any)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                    >
                      <option value="Berlaku">Berlaku Penuh</option>
                      <option value="Dalam Review">Dalam Reviu / Perubahan</option>
                      <option value="Dicabut">Sudah Dicabut / Diganti</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Kategori Produk Hukum
                    </label>
                    <select
                      value={formCategory}
                      onChange={(e) => setFormCategory(e.target.value as any)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    >
                      <option value="UU/PP/Permen">UU / PP / Permendagri</option>
                      <option value="Perdir">Peraturan Direktur (Perdir)</option>
                      <option value="SOP">Standar Operasional Prosedur (SOP)</option>
                      <option value="SK Direksi">Surat Keputusan Direksi</option>
                      <option value="Standar Audit">Standar Audit / Pedoman</option>
                      <option value="Perjanjian/Kontrak">Perjanjian / Kontrak</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Skor Kepatuhan (0–100)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={formComplianceScore}
                      onChange={(e) => {
                        markManualModification();
                        setFormComplianceScore(e.target.value);
                      }}
                      placeholder="Contoh: 85"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-bold"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Simpulan Kepatuhan
                    </label>
                    <select
                      value={formComplianceVerdict}
                      onChange={(e) => {
                        markManualModification();
                        setFormComplianceVerdict(e.target.value as any);
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                    >
                      <option value="">-- Pilih Simpulan --</option>
                      <option value="Selaras & Memadai">Selaras & Memadai</option>
                      <option value="Perlu Penyesuaian Minor">Perlu Penyesuaian Minor</option>
                      <option value="Perlu Revisi Substansial">Perlu Revisi Substansial</option>
                      <option value="Berpotensi Bertentangan">Berpotensi Bertentangan</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tentang / Substansi Pengaturan
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={formAbout}
                    onChange={(e) => setFormAbout(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Ringkasan Eksekutif Hasil Reviu
                    </label>
                    <textarea
                      rows={3}
                      value={formExecutiveSummary}
                      onChange={(e) => {
                        markManualModification();
                        setFormExecutiveSummary(e.target.value);
                      }}
                      placeholder="Ringkasan kesesuaian produk hukum secara menyeluruh..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Analisis Hierarki & Konsistensi Regulasi
                    </label>
                    <textarea
                      rows={3}
                      value={formHierarchyAnalysis}
                      onChange={(e) => {
                        markManualModification();
                        setFormHierarchyAnalysis(e.target.value);
                      }}
                      placeholder="Kesesuaian dengan UU/PP/Perda/Perbup/Perdir/SOP terkait..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {/* Section 4: Pasal / Klausul Berisiko Terstruktur */}
              <div className="space-y-2.5 p-4 rounded-xl bg-amber-50/40 border border-amber-200/80">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-950">
                    4. Rincian Pasal / Klausul Kritis Berisiko ({formRiskClauseItems.length})
                  </span>
                  <button
                    type="button"
                    onClick={handleAddManualRiskClause}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-amber-900 bg-white hover:bg-amber-100 border border-amber-300 rounded-lg"
                  >
                    <Plus className="w-3 h-3" />
                    Tambah Pasal Risiko
                  </button>
                </div>

                {formRiskClauseItems.length === 0 ? (
                  <p className="text-[11px] text-slate-500">
                    Belum ada poin pasal risiko terstruktur. Jalankan Reviu Otomatis AI atau klik
                    &ldquo;Tambah Pasal Risiko&rdquo; untuk menambahkan secara manual.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {formRiskClauseItems.map((rc, idx) => (
                      <div
                        key={idx}
                        className="p-3 bg-white rounded-lg border border-amber-200 space-y-2"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={rc.clauseRef}
                            onChange={(e) =>
                              handleUpdateRiskClause(idx, 'clauseRef', e.target.value)
                            }
                            placeholder="Pasal / Ayat / Langkah SOP..."
                            className="flex-1 min-w-[180px] px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded font-bold"
                          />
                          <select
                            value={rc.riskLevel}
                            onChange={(e) =>
                              handleUpdateRiskClause(idx, 'riskLevel', e.target.value)
                            }
                            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded font-bold"
                          >
                            <option value="Tinggi">Risiko Tinggi</option>
                            <option value="Sedang">Risiko Sedang</option>
                            <option value="Rendah">Risiko Rendah</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleRemoveRiskClause(idx)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                            title="Hapus poin risiko"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={rc.issue}
                            onChange={(e) =>
                              handleUpdateRiskClause(idx, 'issue', e.target.value)
                            }
                            placeholder="Isu / celah risiko hukum..."
                            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded"
                          />
                          <input
                            type="text"
                            value={rc.legalImpact}
                            onChange={(e) =>
                              handleUpdateRiskClause(idx, 'legalImpact', e.target.value)
                            }
                            placeholder="Dampak hukum / potensi temuan..."
                            className="px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded"
                          />
                          <input
                            type="text"
                            value={rc.suggestedRevision}
                            onChange={(e) =>
                              handleUpdateRiskClause(idx, 'suggestedRevision', e.target.value)
                            }
                            placeholder="Usulan redaksi perbaikan..."
                            className="px-2.5 py-1.5 bg-emerald-50/50 border border-emerald-300 rounded"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Section 5: Matriks Keterkaitan dengan Produk Hukum & SOP Aplikasi */}
              <div className="space-y-3 p-4 rounded-xl bg-teal-50/40 border border-teal-200/80">
                <span className="font-bold text-teal-950 block">
                  5. Keterkaitan dengan Produk Hukum, Pedoman & SOP Aplikasi (
                  {formCrossReferences.length})
                </span>

                {/* Manual Add Cross-Reference Picker */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2 bg-white p-3 rounded-lg border border-teal-200">
                  <div className="md:col-span-5">
                    <select
                      value={newCrossRefDocId}
                      onChange={(e) => setNewCrossRefDocId(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded text-xs"
                    >
                      <option value="">-- Pilih Produk Hukum / SOP Terkait --</option>
                      {availableCrossRefOptions.map((c) => (
                        <option key={c.id} value={c.id}>
                          [{c.categoryLabel}] {c.docNumber} — {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-3">
                    <select
                      value={newCrossRefRelation}
                      onChange={(e) => setNewCrossRefRelation(e.target.value as any)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded text-xs font-semibold"
                    >
                      <option value="Dasar Hukum / Selaras">Dasar Hukum / Selaras</option>
                      <option value="Rujukan SOP Terkait">Rujukan SOP Terkait</option>
                      <option value="Perlu Diselaraskan / Turunan">
                        Perlu Diselaraskan / Turunan
                      </option>
                      <option value="Tumpang Tindih / Duplikasi">
                        Tumpang Tindih / Duplikasi
                      </option>
                      <option value="Potensi Bertentangan">Potensi Bertentangan</option>
                    </select>
                  </div>
                  <div className="md:col-span-3">
                    <input
                      type="text"
                      value={newCrossRefNote}
                      onChange={(e) => setNewCrossRefNote(e.target.value)}
                      placeholder="Catatan keterkaitan..."
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded text-xs"
                    />
                  </div>
                  <div className="md:col-span-1 flex">
                    <button
                      type="button"
                      disabled={!newCrossRefDocId}
                      onClick={handleAddCrossRefFromApp}
                      className="w-full px-2 py-1.5 bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white font-bold rounded text-xs"
                    >
                      + Kait
                    </button>
                  </div>
                </div>

                {formCrossReferences.length > 0 && (
                  <div className="space-y-2">
                    {formCrossReferences.map((cr, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 bg-white rounded-lg border border-slate-200 flex flex-col md:flex-row md:items-center gap-2"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-bold text-[10px] text-emerald-900 bg-emerald-50 px-1.5 py-0.5 rounded">
                              {cr.refDocNumber}
                            </span>
                            <span className="font-bold text-slate-900 truncate">
                              {cr.refDocTitle}
                            </span>
                          </div>
                          <input
                            type="text"
                            value={cr.analysisNote}
                            onChange={(e) =>
                              handleUpdateCrossRef(idx, 'analysisNote', e.target.value)
                            }
                            className="w-full mt-1.5 px-2 py-1 bg-slate-50 border border-slate-200 rounded text-[11px]"
                          />
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <select
                            value={cr.relationType}
                            onChange={(e) =>
                              handleUpdateCrossRef(idx, 'relationType', e.target.value)
                            }
                            className="px-2 py-1 bg-slate-50 border border-slate-300 rounded text-[11px] font-semibold"
                          >
                            <option value="Dasar Hukum / Selaras">Dasar Hukum / Selaras</option>
                            <option value="Rujukan SOP Terkait">Rujukan SOP Terkait</option>
                            <option value="Perlu Diselaraskan / Turunan">
                              Perlu Diselaraskan / Turunan
                            </option>
                            <option value="Tumpang Tindih / Duplikasi">
                              Tumpang Tindih / Duplikasi
                            </option>
                            <option value="Potensi Bertentangan">Potensi Bertentangan</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => handleRemoveCrossRef(idx)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Section 6: Ringkasan Cetak & Rekomendasi SPI */}
              <div className="space-y-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Catatan Pengendalian Intern (SPIP) & Tata Kelola (GCG)
                  </label>
                  <textarea
                    rows={2}
                    value={formSpipNotes}
                    onChange={(e) => {
                      markManualModification();
                      setFormSpipNotes(e.target.value);
                    }}
                    placeholder="Kaitannya dengan pemisahan fungsi, otorisasi, dan pengendalian risiko BUMD..."
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Ringkasan Pasal / Poin Kritis Berisiko (Untuk Laporan Cetak)
                    </label>
                    <textarea
                      rows={3}
                      value={formRiskArticles}
                      onChange={(e) => {
                        markManualModification();
                        setFormRiskArticles(e.target.value);
                      }}
                      placeholder="Pasal-pasal yang berpotensi menjadi temuan kepatuhan..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Rekomendasi / Telaah Kepatuhan SPI
                    </label>
                    <textarea
                      rows={3}
                      value={formRecommendation}
                      onChange={(e) => {
                        markManualModification();
                        setFormRecommendation(e.target.value);
                      }}
                      placeholder="Arahan mitigasi kepatuhan untuk Direksi & Unit Kerja..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              {saveError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                  {saveError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-5 py-2 font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg shadow-sm"
                >
                  {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Simpan Hasil Reviu Produk Hukum</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Official Print Modal */}
      {isPrintModalOpen && (
        <DocumentPrintPreviewModal
          isOpen={isPrintModalOpen}
          onClose={() => setIsPrintModalOpen(false)}
          documentTitle="LAPORAN TELAAH & REVIU KEPATUHAN PRODUK HUKUM BUMD"
          documentSubtitle="Perumda Air Minum Tirta Saiyo Kabupaten Pasaman"
          documentNumber={`REV-HKM/SPI-PTS/${new Date().getFullYear()}`}
          initialSignatory1Role="Kepala Satuan Pengawasan Intern"
          initialSignatory2Role="Direktur Perumda Air Minum Tirta Saiyo"
          defaultShowSignatory2={true}
        >
          {() => (
            <div className="space-y-5 text-xs font-serif leading-relaxed">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 grid grid-cols-4 gap-3 font-sans text-xs">
                <div>
                  <p className="text-slate-500">Total Hasil Reviu:</p>
                  <p className="font-bold text-slate-900">{filteredRegs.length} Dokumen</p>
                </div>
                <div>
                  <p className="text-slate-500">Produk Hukum & SOP Aplikasi:</p>
                  <p className="font-bold text-emerald-800">
                    {kpiStats.totalAppDocs} Dokumen Aktif
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Reviu AI / Hybrid:</p>
                  <p className="font-bold text-indigo-800">
                    {kpiStats.aiOrHybridCount} Dokumen
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Rata-rata Skor Kepatuhan:</p>
                  <p className="font-bold text-slate-900">
                    {kpiStats.avgScore !== null ? `${kpiStats.avgScore} / 100` : '-'}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="font-bold text-slate-900 font-sans uppercase tracking-wider text-xs border-b border-slate-300 pb-1">
                  Matriks Hasil Reviu Kepatuhan Produk Hukum, Pasal Berisiko & Keterkaitan Regulasi:
                </h4>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[10px] border-collapse border border-slate-300 font-sans">
                    <thead>
                      <tr className="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
                        <th className="p-2 border border-slate-300 w-7 text-center">No</th>
                        <th className="p-2 border border-slate-300 w-28">Nomor & Mode</th>
                        <th className="p-2 border border-slate-300">Judul & Simpulan</th>
                        <th className="p-2 border border-slate-300">Produk Hukum / SOP Terkait</th>
                        <th className="p-2 border border-slate-300">Pasal Berisiko</th>
                        <th className="p-2 border border-slate-300">Rekomendasi SPI</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredRegs.map((r, idx) => (
                        <tr key={r.id}>
                          <td className="p-2 border border-slate-300 text-center font-bold align-top">
                            {idx + 1}
                          </td>
                          <td className="p-2 border border-slate-300 align-top">
                            <p className="font-bold font-mono text-slate-900">{r.regNumber}</p>
                            <p className="text-[9px] text-emerald-800 font-semibold mt-0.5">
                              {r.category} · {r.year}
                            </p>
                            <p className="text-[9px] text-slate-600 mt-0.5">
                              Mode: {r.reviewMode || 'MANUAL'}
                            </p>
                            {typeof r.complianceScore === 'number' && (
                              <p className="text-[9px] font-bold text-slate-900 mt-0.5">
                                Skor: {r.complianceScore}/100
                              </p>
                            )}
                          </td>
                          <td className="p-2 border border-slate-300 align-top">
                            <p className="font-bold text-slate-900">{r.title}</p>
                            {r.complianceVerdict && (
                              <p className="text-[9px] font-bold text-emerald-800 mt-0.5">
                                Simpulan: {r.complianceVerdict}
                              </p>
                            )}
                            <p className="text-slate-600 mt-0.5">
                              {r.executiveSummary || r.about}
                            </p>
                          </td>
                          <td className="p-2 border border-slate-300 align-top">
                            {r.crossReferences && r.crossReferences.length > 0 ? (
                              <ul className="list-disc pl-3 space-y-0.5">
                                {r.crossReferences.map((cr, ci) => (
                                  <li key={ci}>
                                    <span className="font-semibold">{cr.refDocNumber}</span> (
                                    {cr.relationType})
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="p-2 border border-slate-300 text-rose-900 whitespace-pre-line align-top">
                            {r.riskArticles || '-'}
                          </td>
                          <td className="p-2 border border-slate-300 text-slate-800 whitespace-pre-line align-top">
                            {r.recommendation || '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </DocumentPrintPreviewModal>
      )}
    </div>
  );
};
