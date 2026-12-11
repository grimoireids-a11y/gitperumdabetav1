import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  collection,
  onSnapshot,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  deleteField,
  writeBatch,
} from 'firebase/firestore';
import {
  Wallet,
  Plus,
  Edit2,
  Trash2,
  Download,
  Search,
  Printer,
  CalendarCheck,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
  Tags,
  Check,
  X,
  RotateCcw,
  BarChart3,
  Filter,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  ShieldCheck,
  GitBranch,
  Calendar,
  Clock,
  AlertCircle,
  MapPin,
  Eye,
  EyeOff,
  FolderKanban,
  FileClock,
  Calculator,
  ThumbsUp,
  ThumbsDown,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { INITIAL_UNITS } from '../../data/initialData';
import {
  RKAItem,
  RKASubEntryType,
  RKASubItem,
  RKARevisionRecord,
  RKAEntryType,
  RKABudgetStage,
  RKAAccountingScope,
  RKABalanceSheetGroup,
  RKACashFlowCategory,
  RKAVerificationStatus,
  RKACategory,
  RKACategoryItem,
  RKAGroupCategoryItem,
  RKAStatus,
  Unit,
  PKPT,
  DEFAULT_RKA_CATEGORIES,
} from '../../types/audit';
import { useAuth } from '../../context/AuthContext';
import { useAppBranding } from '../../context/AppBrandingContext';
import { useFiscalYear } from '../../context/FiscalYearContext';
import { useRolePermissions } from '../../context/RolePermissionsContext';
import {
  FISCAL_MONTHS,
  formatRkaExecutionSchedule,
  resolveExecutionMonth,
} from '../../lib/featureCatalog';
import {
  resolveRkaEntryType,
  resolveSubEntryType,
  resolveRkaAccountingClassification,
  inferDefaultNonPlGroups,
  RKA_BALANCE_SHEET_GROUP_LABELS,
  RKA_BALANCE_SHEET_SHORT_LABELS,
  RKA_CASH_FLOW_LABELS,
  RKA_ENTRY_TYPE_LABELS,
  RKA_ENTRY_TYPE_SHORT_LABELS,
  getRkaBudgetBreakdown,
  getSubBudgetBreakdown,
  sanitizeFirestoreObj,
  computeRkaCrossModuleSummary,
} from '../../lib/rkaAnalytics';
import { DocumentPrintPreviewModal } from '../common/DocumentPrintPreviewModal';

interface RKAModuleProps {
  onNavigateToPkptWithRkaSub?: (payload: { subItem: RKASubItem; parentItem: RKAItem }) => void;
}

const getTodayIsoDate = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const formatDateId = (dateStr?: string): string => {
  if (!dateStr || !dateStr.trim()) return '-';
  const trimmed = dateStr.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(parsed);
  }
  return trimmed;
};

export const calculateRkaWeightScore = (
  budgetAmount: number,
  strategicPriority: 'Tinggi' | 'Sedang' | 'Rendah'
): number => {
  const priorityBase =
    strategicPriority === 'Tinggi' ? 55 : strategicPriority === 'Sedang' ? 35 : 20;
  let budgetBonus = 0;
  if (budgetAmount >= 1_000_000_000) budgetBonus = 45;
  else if (budgetAmount >= 500_000_000) budgetBonus = 35;
  else if (budgetAmount >= 100_000_000) budgetBonus = 25;
  else if (budgetAmount >= 25_000_000) budgetBonus = 15;
  else if (budgetAmount > 0) budgetBonus = 8;
  return Math.min(100, priorityBase + budgetBonus);
};

export const RKAModule: React.FC<RKAModuleProps> = ({ onNavigateToPkptWithRkaSub }) => {
  const { userProfile, hasRole } = useAuth();
  const { getFeatureLabel } = useAppBranding();
  const { activeYear, availableYears, addCustomYear } = useFiscalYear();

  const [rkaList, setRkaList] = useState<RKAItem[]>([]);
  const [subItems, setSubItems] = useState<RKASubItem[]>([]);
  const [rkaRevisions, setRkaRevisions] = useState<RKARevisionRecord[]>([]);
  const [pkptList, setPkptList] = useState<PKPT[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [masterCategories, setMasterCategories] = useState<RKACategoryItem[]>([]);
  const [masterGroupCategories, setMasterGroupCategories] = useState<RKAGroupCategoryItem[]>([]);
  const [hasLoadedCategories, setHasLoadedCategories] = useState(false);
  const [categoriesMetaInitialized, setCategoriesMetaInitialized] = useState<boolean | null>(null);

  const [selectedYear, setSelectedYear] = useState<number>(activeYear);
  const [selectedEntryType, setSelectedEntryType] = useState<'ALL' | RKAEntryType>('ALL');
  const [selectedAccountingScope, setSelectedAccountingScope] = useState<'ALL' | RKAAccountingScope>('ALL');
  const [selectedBudgetStage, setSelectedBudgetStage] = useState<'ALL' | RKABudgetStage>('ALL');
  const [selectedGroupCategory, setSelectedGroupCategory] = useState<string>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [selectedUnitId, setSelectedUnitId] = useState<string>('ALL');
  const [selectedPriority, setSelectedPriority] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedPkptStatus, setSelectedPkptStatus] = useState<'ALL' | 'LINKED' | 'UNLINKED'>('ALL');
  const [selectedVerificationFilter, setSelectedVerificationFilter] = useState<string>('ALL');
  const [showMonthlyDashboard, setShowMonthlyDashboard] = useState<boolean>(true);
  const [showInvestasiDashboard, setShowInvestasiDashboard] = useState<boolean>(true);
  const [selectedInvestasiMonth, setSelectedInvestasiMonth] = useState<string>('ALL');
  const [investasiViewMode, setInvestasiViewMode] = useState<'REKAP' | 'RINCIAN'>('REKAP');
  const investasiDashboardRef = useRef<HTMLDivElement | null>(null);
  const [showRevisionsPanel, setShowRevisionsPanel] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedParentIds, setExpandedParentIds] = useState<Record<string, boolean>>({});
  const [hiddenGroupCategories, setHiddenGroupCategories] = useState<Record<string, boolean>>({});

  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isGroupCategoryModalOpen, setIsGroupCategoryModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<RKAItem | null>(null);

  // Sync module filter with navbar activeYear change
  useEffect(() => {
    setSelectedYear(activeYear);
  }, [activeYear]);

  // Form states (Parent Pos Induk — Mendukung Program Kerja Belanja & Program Penghasil Uang Pendapatan + Usulan Unit)
  const [formYear, setFormYear] = useState<number>(activeYear);
  const [formEntryType, setFormEntryType] = useState<RKAEntryType>('BELANJA');
  const [formCode, setFormCode] = useState('');
  const [formParentCategory, setFormParentCategory] = useState('');
  const [isManualGroupCategoryMode, setIsManualGroupCategoryMode] = useState(false);
  const [formManualGroupCategory, setFormManualGroupCategory] = useState('');
  const [saveNewGroupCategoryToMaster, setSaveNewGroupCategoryToMaster] = useState(true);
  const [formAccountingScope, setFormAccountingScope] = useState<RKAAccountingScope>('LABA_RUGI');
  const [formBalanceSheetGroup, setFormBalanceSheetGroup] = useState<RKABalanceSheetGroup>('ASET_TETAP');
  const [formCashFlowGroup, setFormCashFlowGroup] = useState<RKACashFlowCategory>('Operasional');
  const [formUnitId, setFormUnitId] = useState('');
  const [formProposingUnitId, setFormProposingUnitId] = useState('');
  const [formProgramName, setFormProgramName] = useState('');
  const [formCategory, setFormCategory] = useState<RKACategory>('Operasional & Produksi');
  const [isManualCategoryMode, setIsManualCategoryMode] = useState(false);
  const [formManualCategory, setFormManualCategory] = useState('');
  const [saveNewCategoryToMaster, setSaveNewCategoryToMaster] = useState(true);
  const [formBudgetAmount, setFormBudgetAmount] = useState<number>(100000000);
  const [formVolume, setFormVolume] = useState<number>(0);
  const [formUnitMeasure, setFormUnitMeasure] = useState('');
  const [formUnitPrice, setFormUnitPrice] = useState<number>(0);
  const [formTargetOutput, setFormTargetOutput] = useState('');
  const [formFundingSource, setFormFundingSource] = useState('');
  const [formStrategicPriority, setFormStrategicPriority] = useState<'Tinggi' | 'Sedang' | 'Rendah'>('Tinggi');
  const [formPic, setFormPic] = useState('');
  const [formStatus, setFormStatus] = useState<RKAStatus>('Disetujui RKAP');
  const [formNotes, setFormNotes] = useState('');

  // Sub-Program Kerja & Realisasi modal states (Berjenjang)
  const [isSubModalOpen, setIsSubModalOpen] = useState(false);
  const [subParentItem, setSubParentItem] = useState<RKAItem | null>(null);
  const [editingSubItem, setEditingSubItem] = useState<RKASubItem | null>(null);
  const [subFormCode, setSubFormCode] = useState('');
  const [subFormEntryType, setSubFormEntryType] = useState<RKASubEntryType>('BELANJA');
  const [subFormProgramName, setSubFormProgramName] = useState('');
  const [subFormExecutionMonth, setSubFormExecutionMonth] = useState<string>('Januari');
  const [subFormLocationUnitId, setSubFormLocationUnitId] = useState<string>('');
  const [subFormAllocatedBudget, setSubFormAllocatedBudget] = useState<number>(0);
  const [subFormVolume, setSubFormVolume] = useState<number>(0);
  const [subFormUnitMeasure, setSubFormUnitMeasure] = useState('');
  const [subFormUnitPrice, setSubFormUnitPrice] = useState<number>(0);
  const [subFormTargetOutput, setSubFormTargetOutput] = useState('');
  const [subFormRealizationAmount, setSubFormRealizationAmount] = useState<number>(0);
  const [subFormRealizationDate, setSubFormRealizationDate] = useState<string>('');
  const [subFormStatus, setSubFormStatus] = useState<RKAStatus>('Berjalan');
  const [subFormPic, setSubFormPic] = useState('');
  const [subFormNotes, setSubFormNotes] = useState('');
  const [subFormError, setSubFormError] = useState('');
  const [syncParentBudgetWithSubs, setSyncParentBudgetWithSubs] = useState(false);
  const [subSaving, setSubSaving] = useState(false);

  // RKA Perubahan (Adendum RKAP) Modal states
  const [revisionTarget, setRevisionTarget] = useState<
    | { mode: 'parent'; item: RKAItem }
    | { mode: 'sub'; parent: RKAItem; sub: RKASubItem }
    | null
  >(null);
  const [revNewBudget, setRevNewBudget] = useState<number>(0);
  const [revDate, setRevDate] = useState<string>(getTodayIsoDate());
  const [revReason, setRevReason] = useState<string>('');
  const [revSaving, setRevSaving] = useState(false);

  // Approval Usulan Unit Modal states
  const [approvalTarget, setApprovalTarget] = useState<{
    item: RKAItem;
    decision: 'DISETUJUI' | 'DITOLAK';
  } | null>(null);
  const [approvalNotesInput, setApprovalNotesInput] = useState('');
  const [approvalSaving, setApprovalSaving] = useState(false);

  // Verifikasi Bidang Keuangan modal states
  const [isVerifyModalOpen, setIsVerifyModalOpen] = useState(false);
  const [verifyTarget, setVerifyTarget] = useState<
    | { mode: 'sub'; sub: RKASubItem; parent: RKAItem }
    | { mode: 'parent'; parent: RKAItem }
    | null
  >(null);
  const [verifyRealizationAmount, setVerifyRealizationAmount] = useState<number>(0);
  const [verifyRealizationDate, setVerifyRealizationDate] = useState<string>('');
  const [verifyStatus, setVerifyStatus] = useState<RKAVerificationStatus>('Terverifikasi Keuangan');
  const [verifyDate, setVerifyDate] = useState<string>(getTodayIsoDate());
  const [verifyBy, setVerifyBy] = useState<string>('');
  const [verifyNotes, setVerifyNotes] = useState<string>('');
  const [verifySaving, setVerifySaving] = useState(false);

  // Category CRUD modal states (Super User)
  const [newMasterCategoryName, setNewMasterCategoryName] = useState('');
  const [newMasterCatScope, setNewMasterCatScope] = useState<RKAAccountingScope>('LABA_RUGI');
  const [newMasterCatBsGroup, setNewMasterCatBsGroup] = useState<RKABalanceSheetGroup>('ASET_TETAP');
  const [newMasterCatCfGroup, setNewMasterCatCfGroup] = useState<RKACashFlowCategory>('Investasi');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [editingCatScope, setEditingCatScope] = useState<RKAAccountingScope>('LABA_RUGI');
  const [editingCatBsGroup, setEditingCatBsGroup] = useState<RKABalanceSheetGroup>('ASET_TETAP');
  const [editingCatCfGroup, setEditingCatCfGroup] = useState<RKACashFlowCategory>('Investasi');
  const [syncEditedCategoryToRka, setSyncEditedCategoryToRka] = useState(true);
  const [catSaving, setCatSaving] = useState(false);

  // Top-level Parent Kategori CRUD modal states
  const [newGroupCategoryName, setNewGroupCategoryName] = useState('');
  const [newGroupCatScope, setNewGroupCatScope] = useState<RKAAccountingScope>('LABA_RUGI');
  const [newGroupCatBsGroup, setNewGroupCatBsGroup] = useState<RKABalanceSheetGroup>('ASET_TETAP');
  const [newGroupCatCfGroup, setNewGroupCatCfGroup] = useState<RKACashFlowCategory>('Investasi');
  const [editingGroupCatId, setEditingGroupCatId] = useState<string | null>(null);
  const [editingGroupCatName, setEditingGroupCatName] = useState('');
  const [editingGroupCatScope, setEditingGroupCatScope] = useState<RKAAccountingScope>('LABA_RUGI');
  const [editingGroupCatBsGroup, setEditingGroupCatBsGroup] = useState<RKABalanceSheetGroup>('ASET_TETAP');
  const [editingGroupCatCfGroup, setEditingGroupCatCfGroup] = useState<RKACashFlowCategory>('Investasi');
  const [syncEditedGroupCatToRka, setSyncEditedGroupCatToRka] = useState(true);
  const [groupCatSaving, setGroupCatSaving] = useState(false);

  const { canEditFeature, canUseRkaSpecial } = useRolePermissions();
  const isSuperUser = hasRole(['KEPALA_SPI', 'ADMIN_SISTEM']);
  const isAuditeeRole = hasRole(['AUDITEE']);
  const canEditRkaFeature = canEditFeature('rka');
  const canAddPendapatan = isSuperUser || canUseRkaSpecial('allowAddPendapatan');
  const canAjukanUsulan = isSuperUser || canUseRkaSpecial('allowAjukanUsulan');
  const canManage =
    isSuperUser || (hasRole(['AUDITOR']) && canEditRkaFeature);
  const canPropose = canAddPendapatan || canAjukanUsulan;
  const canApproveRka =
    isSuperUser || (hasRole(['BIDANG_KEUANGAN', 'DIREKTUR']) && canEditRkaFeature);
  const isBidangKeuangan = hasRole(['BIDANG_KEUANGAN']);
  const canManageSub =
    isSuperUser ||
    (hasRole(['BIDANG_KEUANGAN', 'AUDITOR']) && canEditRkaFeature) ||
    (canEditRkaFeature && !isAuditeeRole && !hasRole(['DIREKTUR', 'DEWAN_PENGAWAS']));
  const canVerifyFinance =
    isSuperUser || (hasRole(['BIDANG_KEUANGAN']) && canEditRkaFeature);

  const canManageSubForItem = (item: RKAItem): boolean => {
    if (canManageSub) return true;
    if ((!canPropose && !canEditRkaFeature) || item.status === 'Ditolak') return false;
    return (
      (Boolean(userProfile?.unitId) &&
        (item.unitId === userProfile?.unitId || item.proposingUnitId === userProfile?.unitId)) ||
      (Boolean(userProfile?.displayName) && item.proposedBy === userProfile?.displayName)
    );
  };

  const canEditOrDeleteParent = (item: RKAItem): boolean => {
    if (canManage) return true;
    if ((!canPropose && !canEditRkaFeature) || item.status !== 'Usulan') return false;
    return (
      (Boolean(userProfile?.unitId) &&
        (item.unitId === userProfile?.unitId || item.proposingUnitId === userProfile?.unitId)) ||
      (Boolean(userProfile?.displayName) && item.proposedBy === userProfile?.displayName)
    );
  };

  useEffect(() => {
    const unsubRka = onSnapshot(collection(db, 'rka_items'), (snap) => {
      setRkaList(snap.docs.map((d) => ({ id: d.id, ...d.data() } as RKAItem)));
    });
    const unsubSubRka = onSnapshot(collection(db, 'rka_sub_items'), (snap) => {
      setSubItems(snap.docs.map((d) => ({ id: d.id, ...d.data() } as RKASubItem)));
    });
    const unsubRevs = onSnapshot(collection(db, 'rka_revisions'), (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as RKARevisionRecord))
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
      setRkaRevisions(list);
    });
    const unsubPkpt = onSnapshot(collection(db, 'pkpt'), (snap) => {
      setPkptList(snap.docs.map((d) => ({ id: d.id, ...d.data() } as PKPT)));
    });
    const unsubUnits = onSnapshot(collection(db, 'units'), (snap) => {
      setUnits(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Unit)));
    });
    const unsubCats = onSnapshot(collection(db, 'rka_categories'), (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as RKACategoryItem))
        .sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name));
      setMasterCategories(list);
      setHasLoadedCategories(true);
    });
    const unsubGroupCats = onSnapshot(collection(db, 'rka_group_categories'), (snap) => {
      const list = snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as RKAGroupCategoryItem))
        .sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name));
      setMasterGroupCategories(list);
    });
    const unsubMeta = onSnapshot(doc(db, 'app_settings', 'rka_categories_meta'), (snap) => {
      if (snap.exists()) {
        setCategoriesMetaInitialized(Boolean(snap.data()?.initialized));
      } else {
        setCategoriesMetaInitialized(false);
      }
    });

    return () => {
      unsubRka();
      unsubSubRka();
      unsubRevs();
      unsubPkpt();
      unsubUnits();
      unsubCats();
      unsubGroupCats();
      unsubMeta();
    };
  }, []);

  // Auto-seed default RKA categories into Firestore once so Super User can freely Edit / Delete / Add all items
  useEffect(() => {
    if (!hasLoadedCategories || categoriesMetaInitialized !== false || !canManage) return;

    let cancelled = false;
    const seedDefaultsOnce = async () => {
      try {
        const batch = writeBatch(db);
        const existingLower = new Set(masterCategories.map((c) => c.name.trim().toLowerCase()));
        let addedAny = false;

        DEFAULT_RKA_CATEGORIES.forEach((defName, idx) => {
          if (!existingLower.has(defName.toLowerCase())) {
            const catId = `rka-cat-def-${idx + 1}`;
            batch.set(doc(db, 'rka_categories', catId), {
              id: catId,
              name: defName,
              order: idx + 1,
              isDefaultSeed: true,
              createdBy: 'Sistem (Standar RKA)',
              createdAt: new Date().toISOString(),
            });
            addedAny = true;
          }
        });

        batch.set(
          doc(db, 'app_settings', 'rka_categories_meta'),
          {
            initialized: true,
            seededDefaultsCount: addedAny ? DEFAULT_RKA_CATEGORIES.length : 0,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );

        if (!cancelled) {
          await batch.commit();
        }
      } catch (err) {
        console.error('Error seeding default RKA categories:', err);
      }
    };

    seedDefaultsOnce();
    return () => {
      cancelled = true;
    };
  }, [hasLoadedCategories, categoriesMetaInitialized, canManage, masterCategories]);

  const categoryOptions = useMemo(() => {
    if (masterCategories.length > 0 || categoriesMetaInitialized) {
      return Array.from(
        new Set(masterCategories.map((c) => (c.name || '').trim()).filter(Boolean))
      );
    }
    return [...DEFAULT_RKA_CATEGORIES];
  }, [masterCategories, categoriesMetaInitialized]);

  // Usage count per category name for display in Category Manager
  const categoryUsageCounts = useMemo(() => {
    const counts = new Map<string, number>();
    rkaList.forEach((item) => {
      const key = (item.category || '').trim().toLowerCase();
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    });
    return counts;
  }, [rkaList]);

  // Top-level Parent Kategori options & usage counts
  const groupCategoryOptions = useMemo(() => {
    const seen = new Set<string>();
    const ordered: string[] = [];
    masterGroupCategories.forEach((g) => {
      const name = (g.name || '').trim();
      if (name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        ordered.push(name);
      }
    });
    rkaList.forEach((item) => {
      const name = (item.parentCategory || '').trim();
      if (name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        ordered.push(name);
      }
    });
    return ordered;
  }, [masterGroupCategories, rkaList]);

  const groupCategoryUsageCounts = useMemo(() => {
    const counts = new Map<string, number>();
    rkaList.forEach((item) => {
      const key = (item.parentCategory || '').trim().toLowerCase();
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    });
    return counts;
  }, [rkaList]);

  const yearOptions = useMemo(() => {
    const docYears = rkaList.map((r) => r.year).filter((y) => typeof y === 'number' && y > 0);
    return Array.from(new Set([...availableYears, ...docYears])).sort((a, b) => b - a);
  }, [availableYears, rkaList]);

  // Master Data Unit Pelayanan & Unit Kerja untuk pilihan Unit Lokasi Sub-Program
  const effectiveUnits = useMemo(() => {
    if (units.length > 0) return units;
    return INITIAL_UNITS.map((u) => ({
      id: u.code.toLowerCase().replace(/[^a-z0-9]/g, '-'),
      ...u,
    }));
  }, [units]);

  const serviceLocationUnits = useMemo(
    () =>
      effectiveUnits
        .filter((u) => u.isActive !== false && u.category === 'UNIT_PELAYANAN')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [effectiveUnits]
  );

  const otherLocationUnits = useMemo(
    () =>
      effectiveUnits
        .filter((u) => u.isActive !== false && u.category !== 'UNIT_PELAYANAN')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [effectiveUnits]
  );

  const applyScopeFromCategories = (
    parentCatName: string,
    catName: string,
    entryType: RKAEntryType
  ) => {
    const resolved = resolveRkaAccountingClassification(
      { parentCategory: parentCatName, category: catName, entryType },
      masterCategories,
      masterGroupCategories
    );
    setFormAccountingScope(resolved.accountingScope);
    if (resolved.accountingScope === 'NERACA_ARUS_KAS') {
      const inferred = inferDefaultNonPlGroups(parentCatName || catName, entryType);
      setFormBalanceSheetGroup(resolved.balanceSheetGroup || inferred.balanceSheetGroup);
      setFormCashFlowGroup(resolved.cashFlowGroup || inferred.cashFlowGroup);
    } else {
      const inferred = inferDefaultNonPlGroups(parentCatName || catName, entryType);
      setFormBalanceSheetGroup(inferred.balanceSheetGroup);
      setFormCashFlowGroup('Operasional');
    }
  };

  const openAddModal = (initialEntryType: RKAEntryType = 'BELANJA') => {
    if (initialEntryType === 'PENDAPATAN' && !canAddPendapatan) {
      setFeedbackBanner({
        type: 'info',
        message:
          'Penambahan Program Pendapatan pada RKA saat ini dinonaktifkan sementara oleh Super User.',
      });
      return;
    }
    if (initialEntryType === 'BELANJA' && !canManage && !canAjukanUsulan) {
      setFeedbackBanner({
        type: 'info',
        message:
          'Pengajuan Usulan Unit pada RKA saat ini dinonaktifkan sementara oleh Super User.',
      });
      return;
    }
    const targetYr = selectedYear === 0 ? activeYear : selectedYear;
    const seq = rkaList.filter((r) => r.year === targetYr).length + 1;
    const myUnit =
      effectiveUnits.find((u) => u.id === userProfile?.unitId) || effectiveUnits[0];
    const initialParentCat =
      initialEntryType === 'PENDAPATAN'
        ? groupCategoryOptions.find((g) => g.toLowerCase().includes('pendapatan')) ||
            'Pendapatan Usaha'
        : groupCategoryOptions[0] || '';
    const initialCat =
      initialEntryType === 'PENDAPATAN'
        ? categoryOptions.find((c) => c.toLowerCase().includes('keuangan')) ||
            categoryOptions[0] ||
            'Keuangan & Penagihan'
        : categoryOptions[0] || '';
    const codePrefix =
      initialEntryType === 'PENDAPATAN'
        ? 'RKA-PDPT'
        : initialEntryType === 'NON_PENDAPATAN_BELANJA'
        ? 'RKA-NON'
        : 'RKA';
    setEditingItem(null);
    setFormYear(targetYr);
    setFormEntryType(initialEntryType);
    setFormCode(`${codePrefix}-${targetYr}-${String(seq).padStart(3, '0')}`);
    setFormParentCategory(initialParentCat);
    setIsManualGroupCategoryMode(false);
    setFormManualGroupCategory('');
    setSaveNewGroupCategoryToMaster(true);
    setFormUnitId(myUnit?.id || '');
    setFormProposingUnitId(myUnit?.id || '');
    setFormProgramName('');
    setFormCategory(initialCat);
    setIsManualCategoryMode(categoryOptions.length === 0);
    setFormManualCategory('');
    setSaveNewCategoryToMaster(true);
    applyScopeFromCategories(initialParentCat, initialCat, initialEntryType);
    setFormBudgetAmount(150000000);
    setFormVolume(0);
    setFormUnitMeasure(initialEntryType === 'PENDAPATAN' ? 'SR / m3' : 'Paket');
    setFormUnitPrice(0);
    setFormTargetOutput('');
    setFormFundingSource(
      initialEntryType === 'PENDAPATAN'
        ? 'Pendapatan Usaha Air'
        : initialEntryType === 'NON_PENDAPATAN_BELANJA'
        ? 'Pembiayaan / Kas Neraca'
        : 'Kas Operasional PDAM'
    );
    setFormStrategicPriority('Tinggi');
    setFormPic(myUnit?.headName || myUnit?.name || userProfile?.displayName || 'Kepala Unit Kerja');
    setFormStatus(canManage ? 'Disetujui RKAP' : 'Usulan');
    setFormNotes('');
    setIsModalOpen(true);
  };

  const openEditModal = (item: RKAItem) => {
    const entryType = resolveRkaEntryType(item);
    const resolvedScope = resolveRkaAccountingClassification(
      item,
      masterCategories,
      masterGroupCategories
    );
    const inferred = inferDefaultNonPlGroups(
      item.parentCategory || item.category || item.programName,
      entryType
    );
    setEditingItem(item);
    setFormYear(item.year);
    setFormEntryType(entryType);
    setFormCode(item.code);
    setFormParentCategory((item.parentCategory || '').trim());
    setIsManualGroupCategoryMode(false);
    setFormManualGroupCategory('');
    setSaveNewGroupCategoryToMaster(true);
    setFormAccountingScope(resolvedScope.accountingScope);
    setFormBalanceSheetGroup(resolvedScope.balanceSheetGroup || inferred.balanceSheetGroup);
    setFormCashFlowGroup(
      resolvedScope.accountingScope === 'NERACA_ARUS_KAS'
        ? resolvedScope.cashFlowGroup
        : 'Operasional'
    );
    setFormUnitId(item.unitId);
    setFormProposingUnitId(item.proposingUnitId || item.unitId);
    setFormProgramName(item.programName);
    setFormCategory(item.category);
    setIsManualCategoryMode(false);
    setFormManualCategory('');
    setSaveNewCategoryToMaster(true);
    setFormBudgetAmount(item.budgetAmount || 0);
    setFormVolume(item.volume || 0);
    setFormUnitMeasure(item.unitMeasure || '');
    setFormUnitPrice(item.unitPrice || 0);
    setFormTargetOutput(item.targetOutput || '');
    setFormFundingSource(item.fundingSource || '');
    setFormStrategicPriority(item.strategicPriority || 'Sedang');
    setFormPic(item.pic || '');
    setFormStatus(item.status || 'Disetujui RKAP');
    setFormNotes(item.notes || '');
    setIsModalOpen(true);
  };

  const handleAddMasterCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperUser) return;
    const cleanName = newMasterCategoryName.trim();
    if (!cleanName) return;
    const alreadyExists = masterCategories.some(
      (c) => c.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (alreadyExists) {
      setFeedbackBanner({
        type: 'error',
        message: 'Bidang / kategori program ini sudah tersedia dalam daftar.',
      });
      return;
    }

    setCatSaving(true);
    try {
      const catId = 'rka-cat-' + Date.now();
      const nextOrder =
        masterCategories.reduce((max, c) => Math.max(max, c.order ?? 0), 0) + 1;
      await setDoc(
        doc(db, 'rka_categories', catId),
        sanitizeFirestoreObj({
          id: catId,
          name: cleanName,
          order: nextOrder,
          isDefaultSeed: false,
          accountingScope: newMasterCatScope,
          defaultBalanceSheetGroup:
            newMasterCatScope === 'NERACA_ARUS_KAS' ? newMasterCatBsGroup : undefined,
          defaultCashFlowGroup:
            newMasterCatScope === 'NERACA_ARUS_KAS' ? newMasterCatCfGroup : 'Operasional',
          createdBy: userProfile?.displayName || 'Super User',
          createdAt: new Date().toISOString(),
        })
      );
      await setDoc(
        doc(db, 'app_settings', 'rka_categories_meta'),
        { initialized: true, updatedAt: new Date().toISOString() },
        { merge: true }
      );
      setNewMasterCategoryName('');
      setNewMasterCatScope('LABA_RUGI');
    } catch (err) {
      console.error('Error adding RKA category:', err);
      setFeedbackBanner({
        type: 'error',
        message: 'Gagal menambahkan bidang / kategori baru.',
      });
    } finally {
      setCatSaving(false);
    }
  };

  const startEditCategory = (cat: RKACategoryItem) => {
    const inferred = inferDefaultNonPlGroups(cat.name);
    setEditingCatId(cat.id);
    setEditingCatName(cat.name);
    setEditingCatScope(cat.accountingScope || 'LABA_RUGI');
    setEditingCatBsGroup(cat.defaultBalanceSheetGroup || inferred.balanceSheetGroup);
    setEditingCatCfGroup(cat.defaultCashFlowGroup || inferred.cashFlowGroup);
  };

  const handleSaveEditCategory = async (cat: RKACategoryItem) => {
    if (!isSuperUser) return;
    const newName = editingCatName.trim();
    if (!newName) {
      setFeedbackBanner({
        type: 'error',
        message: 'Nama Bidang / Kategori Program tidak boleh kosong.',
      });
      return;
    }
    const duplicate = masterCategories.some(
      (c) => c.id !== cat.id && c.name.trim().toLowerCase() === newName.toLowerCase()
    );
    if (duplicate) {
      setFeedbackBanner({
        type: 'error',
        message: `Bidang / kategori "${newName}" sudah terdaftar.`,
      });
      return;
    }

    setCatSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const batch = writeBatch(db);
      const nextBsGroup: RKABalanceSheetGroup | undefined =
        editingCatScope === 'NERACA_ARUS_KAS' ? editingCatBsGroup : undefined;
      const nextCfGroup: RKACashFlowCategory =
        editingCatScope === 'NERACA_ARUS_KAS' ? editingCatCfGroup : 'Operasional';

      batch.update(
        doc(db, 'rka_categories', cat.id),
        sanitizeFirestoreObj({
          name: newName,
          accountingScope: editingCatScope,
          defaultBalanceSheetGroup: nextBsGroup ?? deleteField(),
          defaultCashFlowGroup: nextCfGroup,
          updatedBy: userProfile?.displayName || 'Super User',
          updatedAt: nowIso,
        })
      );

      if (syncEditedCategoryToRka) {
        rkaList.forEach((item) => {
          if ((item.category || '').trim().toLowerCase() === cat.name.trim().toLowerCase()) {
            batch.update(
              doc(db, 'rka_items', item.id),
              sanitizeFirestoreObj({
                category: newName,
                accountingScope: editingCatScope,
                balanceSheetGroup: nextBsGroup ?? deleteField(),
                cashFlowGroup: nextCfGroup,
                updatedAt: nowIso,
              })
            );
            subItems
              .filter((s) => s.parentRkaId === item.id)
              .forEach((s) => {
                batch.update(
                  doc(db, 'rka_sub_items', s.id),
                  sanitizeFirestoreObj({
                    accountingScope: editingCatScope,
                    balanceSheetGroup: nextBsGroup ?? deleteField(),
                    cashFlowGroup: nextCfGroup,
                    updatedAt: nowIso,
                  })
                );
              });
          }
        });
      }

      await batch.commit();
      if (selectedCategory === cat.name) {
        setSelectedCategory(newName);
      }
      if (formCategory === cat.name) {
        setFormCategory(newName);
      }
      setEditingCatId(null);
      setEditingCatName('');
      setFeedbackBanner({
        type: 'success',
        message: `Bidang "${newName}" (${editingCatScope === 'NERACA_ARUS_KAS' ? 'Non-Laba Rugi → Neraca & Arus Kas' : 'Masuk Laba Rugi'}) berhasil disimpan.`,
      });
    } catch (err) {
      console.error('Error updating RKA category:', err);
      setFeedbackBanner({
        type: 'error',
        message: 'Gagal memperbarui bidang / kategori.',
      });
    } finally {
      setCatSaving(false);
    }
  };

  const handleDeleteMasterCategory = async (cat: RKACategoryItem) => {
    if (!isSuperUser) return;
    const usedCount = categoryUsageCounts.get(cat.name.trim().toLowerCase()) || 0;
    const confirmMsg =
      usedCount > 0
        ? `Hapus bidang / kategori "${cat.name}" dari daftar pilihan?\n(${usedCount} program RKA yang sudah ada tetap menyimpan label lamanya hingga Anda mengubahnya.)`
        : `Hapus bidang / kategori "${cat.name}" dari daftar pilihan?`;
    if (!window.confirm(confirmMsg)) {
      return;
    }

    setCatSaving(true);
    try {
      await deleteDoc(doc(db, 'rka_categories', cat.id));
      await setDoc(
        doc(db, 'app_settings', 'rka_categories_meta'),
        { initialized: true, updatedAt: new Date().toISOString() },
        { merge: true }
      );
      if (selectedCategory === cat.name) {
        setSelectedCategory('ALL');
      }
      if (formCategory === cat.name) {
        const remaining = masterCategories.filter((c) => c.id !== cat.id);
        setFormCategory(remaining[0]?.name || '');
      }
    } catch (err) {
      console.error('Error deleting RKA category:', err);
      setFeedbackBanner({
        type: 'error',
        message: 'Gagal menghapus bidang / kategori.',
      });
    } finally {
      setCatSaving(false);
    }
  };

  const handleRestoreDefaultCategories = async () => {
    if (!isSuperUser) return;
    const existingLower = new Set(masterCategories.map((c) => c.name.trim().toLowerCase()));
    const missing = DEFAULT_RKA_CATEGORIES.filter((d) => !existingLower.has(d.toLowerCase()));
    if (missing.length === 0) {
      setFeedbackBanner({
        type: 'info',
        message: 'Seluruh 6 Bidang / Kategori Program standar sudah tersedia dalam daftar.',
      });
      return;
    }

    setCatSaving(true);
    try {
      const batch = writeBatch(db);
      let maxOrder = masterCategories.reduce((max, c) => Math.max(max, c.order ?? 0), 0);
      missing.forEach((name) => {
        maxOrder += 1;
        const catId = `rka-cat-restore-${Date.now()}-${maxOrder}`;
        batch.set(doc(db, 'rka_categories', catId), {
          id: catId,
          name,
          order: maxOrder,
          isDefaultSeed: true,
          createdBy: userProfile?.displayName || 'Super User',
          createdAt: new Date().toISOString(),
        });
      });
      await batch.commit();
    } catch (err) {
      console.error('Error restoring default RKA categories:', err);
      setFeedbackBanner({
        type: 'error',
        message: 'Gagal memulihkan daftar bidang standar.',
      });
    } finally {
      setCatSaving(false);
    }
  };

  const handleAddGroupCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) return;
    const cleanName = newGroupCategoryName.trim().slice(0, 128);
    if (!cleanName) return;
    const alreadyExists = masterGroupCategories.some(
      (c) => c.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (alreadyExists) {
      setFeedbackBanner({
        type: 'error',
        message: 'Kategori ini sudah tersedia dalam daftar.',
      });
      return;
    }

    setGroupCatSaving(true);
    try {
      const groupId = 'rka-grp-' + Date.now();
      const nextOrder =
        masterGroupCategories.reduce((max, c) => Math.max(max, c.order ?? 0), 0) + 1;
      await setDoc(
        doc(db, 'rka_group_categories', groupId),
        sanitizeFirestoreObj({
          id: groupId,
          name: cleanName,
          order: nextOrder,
          accountingScope: newGroupCatScope,
          defaultBalanceSheetGroup:
            newGroupCatScope === 'NERACA_ARUS_KAS' ? newGroupCatBsGroup : undefined,
          defaultCashFlowGroup:
            newGroupCatScope === 'NERACA_ARUS_KAS' ? newGroupCatCfGroup : 'Operasional',
          createdBy: userProfile?.displayName || 'SPI',
          createdAt: new Date().toISOString(),
        })
      );
      setNewGroupCategoryName('');
      setNewGroupCatScope('LABA_RUGI');
    } catch (err) {
      console.error('Error adding RKA group category:', err);
      setFeedbackBanner({
        type: 'error',
        message: 'Gagal menambahkan kategori baru.',
      });
    } finally {
      setGroupCatSaving(false);
    }
  };

  const handleSaveEditGroupCategory = async (cat: RKAGroupCategoryItem) => {
    if (!canManage) return;
    const newName = editingGroupCatName.trim().slice(0, 128);
    if (!newName) {
      setFeedbackBanner({
        type: 'error',
        message: 'Nama Kategori tidak boleh kosong.',
      });
      return;
    }
    const duplicate = masterGroupCategories.some(
      (c) => c.id !== cat.id && c.name.trim().toLowerCase() === newName.toLowerCase()
    );
    if (duplicate) {
      setFeedbackBanner({
        type: 'error',
        message: `Kategori "${newName}" sudah terdaftar.`,
      });
      return;
    }

    setGroupCatSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const batch = writeBatch(db);
      const nextBsGroup: RKABalanceSheetGroup | undefined =
        editingGroupCatScope === 'NERACA_ARUS_KAS' ? editingGroupCatBsGroup : undefined;
      const nextCfGroup: RKACashFlowCategory =
        editingGroupCatScope === 'NERACA_ARUS_KAS' ? editingGroupCatCfGroup : 'Operasional';

      batch.update(
        doc(db, 'rka_group_categories', cat.id),
        sanitizeFirestoreObj({
          name: newName,
          accountingScope: editingGroupCatScope,
          defaultBalanceSheetGroup: nextBsGroup ?? deleteField(),
          defaultCashFlowGroup: nextCfGroup,
          updatedBy: userProfile?.displayName || 'SPI',
          updatedAt: nowIso,
        })
      );

      if (syncEditedGroupCatToRka) {
        rkaList.forEach((item) => {
          if ((item.parentCategory || '').trim().toLowerCase() === cat.name.trim().toLowerCase()) {
            batch.update(
              doc(db, 'rka_items', item.id),
              sanitizeFirestoreObj({
                parentCategory: newName,
                accountingScope: editingGroupCatScope,
                balanceSheetGroup: nextBsGroup ?? deleteField(),
                cashFlowGroup: nextCfGroup,
                updatedAt: nowIso,
              })
            );
            subItems
              .filter((s) => s.parentRkaId === item.id)
              .forEach((s) => {
                batch.update(
                  doc(db, 'rka_sub_items', s.id),
                  sanitizeFirestoreObj({
                    accountingScope: editingGroupCatScope,
                    balanceSheetGroup: nextBsGroup ?? deleteField(),
                    cashFlowGroup: nextCfGroup,
                    updatedAt: nowIso,
                  })
                );
              });
          }
        });
      }

      await batch.commit();
      if (selectedGroupCategory === cat.name) {
        setSelectedGroupCategory(newName);
      }
      if (formParentCategory === cat.name) {
        setFormParentCategory(newName);
      }
      setEditingGroupCatId(null);
      setEditingGroupCatName('');
      setFeedbackBanner({
        type: 'success',
        message: `Kategori "${newName}" (${editingGroupCatScope === 'NERACA_ARUS_KAS' ? 'Non-Laba Rugi → Neraca & Arus Kas' : 'Masuk Laba Rugi'}) berhasil diperbarui.`,
      });
    } catch (err) {
      console.error('Error updating RKA group category:', err);
      setFeedbackBanner({
        type: 'error',
        message: 'Gagal memperbarui kategori.',
      });
    } finally {
      setGroupCatSaving(false);
    }
  };

  const handleDeleteGroupCategory = async (cat: RKAGroupCategoryItem) => {
    if (!canManage) return;
    const usedCount = groupCategoryUsageCounts.get(cat.name.trim().toLowerCase()) || 0;
    const confirmMsg =
      usedCount > 0
        ? `Hapus kategori "${cat.name}" dari daftar pilihan?\n(${usedCount} pos induk RKA tetap menyimpan label kategori lamanya hingga Anda mengubahnya.)`
        : `Hapus kategori "${cat.name}" dari daftar pilihan?`;
    if (!window.confirm(confirmMsg)) return;

    setGroupCatSaving(true);
    try {
      await deleteDoc(doc(db, 'rka_group_categories', cat.id));
      if (selectedGroupCategory === cat.name) {
        setSelectedGroupCategory('ALL');
      }
      if (formParentCategory === cat.name) {
        setFormParentCategory('');
      }
    } catch (err) {
      console.error('Error deleting RKA group category:', err);
      setFeedbackBanner({
        type: 'error',
        message: 'Gagal menghapus kategori.',
      });
    } finally {
      setGroupCatSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formProgramName.trim() || !formCode.trim()) return;

    const chosenCategory = (
      isSuperUser && isManualCategoryMode ? formManualCategory : formCategory
    ).trim();

    if (!chosenCategory) {
      setFeedbackBanner({
        type: 'error',
        message: 'Silakan pilih atau ketik Bidang / Kategori Program terlebih dahulu.',
      });
      return;
    }

    const chosenGroupCategory = (
      isManualGroupCategoryMode ? formManualGroupCategory : formParentCategory
    )
      .trim()
      .slice(0, 128);

    const selUnit = effectiveUnits.find((u) => u.id === formUnitId);
    const propUnit = effectiveUnits.find((u) => u.id === (formProposingUnitId || formUnitId));
    const unitName = selUnit ? selUnit.name : 'Unit Kerja Tirta Saiyo';
    const validYear = isNaN(formYear) ? activeYear : formYear;
    addCustomYear(validYear);

    const existingChildren = editingItem
      ? subItems.filter((s) => s.parentRkaId === editingItem.id)
      : [];
    const totalExistingSubAlloc = existingChildren.reduce(
      (sum, c) => sum + (c.allocatedBudget || 0),
      0
    );
    const aggregatedChildRealization = existingChildren.reduce(
      (sum, c) => sum + (c.realizationAmount || 0),
      0
    );
    const aggregatedChildPosted = existingChildren.reduce(
      (sum, c) => sum + (c.financePostedRealization || 0),
      0
    );
    const aggregatedChildBaseline = existingChildren.reduce((sum, c) => {
      const base =
        typeof c.financeBaselineRealization === 'number'
          ? Math.max(0, c.financeBaselineRealization)
          : Math.max(0, (c.realizationAmount || 0) - (c.financePostedRealization || 0));
      return sum + base;
    }, 0);

    const numericBudget = Number(formBudgetAmount) || 0;
    if (existingChildren.length > 0 && numericBudget > 0 && numericBudget < totalExistingSubAlloc) {
      setFeedbackBanner({
        type: 'error',
        message: `Pagu/Target Pos Induk (Rp ${numericBudget.toLocaleString('id-ID')}) tidak boleh lebih kecil dari total alokasi ${existingChildren.length} sub-program yang sudah ada (Rp ${totalExistingSubAlloc.toLocaleString('id-ID')}). Sesuaikan sub-program terlebih dahulu.`,
      });
      return;
    }

    const prevBreakdown = editingItem ? getRkaBudgetBreakdown(editingItem) : null;
    const isPerubahanStage = prevBreakdown?.stage === 'PERUBAHAN';
    const originalBudgetAmount = isPerubahanStage
      ? prevBreakdown.murniBudget
      : numericBudget;
    const changeAmount = isPerubahanStage
      ? numericBudget - originalBudgetAmount
      : 0;
    const budgetStage: RKABudgetStage = isPerubahanStage ? 'PERUBAHAN' : 'MURNI';

    const resolvedStatus: RKAStatus = canApproveRka
      ? formStatus
      : editingItem?.status || 'Usulan';
    const resolvedApprovalDecision =
      resolvedStatus === 'Ditolak'
        ? 'DITOLAK'
        : resolvedStatus === 'Usulan'
        ? 'MENUNGGU'
        : 'DISETUJUI';

    const effectiveAccountingScope: RKAAccountingScope =
      formEntryType === 'NON_PENDAPATAN_BELANJA' ? 'NERACA_ARUS_KAS' : formAccountingScope;

    const payload = sanitizeFirestoreObj<Record<string, unknown>>({
      year: validYear,
      code: formCode.trim().toUpperCase(),
      entryType: formEntryType,
      parentCategory: chosenGroupCategory,
      accountingScope: effectiveAccountingScope,
      balanceSheetGroup:
        effectiveAccountingScope === 'NERACA_ARUS_KAS' ? formBalanceSheetGroup : undefined,
      cashFlowGroup:
        effectiveAccountingScope === 'NERACA_ARUS_KAS' ? formCashFlowGroup : 'Operasional',
      unitId: formUnitId,
      unitName,
      programName: formProgramName.trim(),
      category: chosenCategory,
      budgetStage,
      originalBudgetAmount,
      changeAmount,
      budgetAmount: numericBudget,
      revisionNumber: editingItem?.revisionNumber ?? 0,
      revisionDate: editingItem?.revisionDate,
      revisionReason: editingItem?.revisionReason,
      revisedBy: editingItem?.revisedBy,
      volume: Number(formVolume) > 0 ? Number(formVolume) : undefined,
      unitMeasure: formUnitMeasure.trim() || undefined,
      unitPrice: Number(formUnitPrice) > 0 ? Number(formUnitPrice) : undefined,
      targetOutput: formTargetOutput.trim() || undefined,
      fundingSource: formFundingSource.trim() || undefined,
      realizationAmount:
        existingChildren.length > 0
          ? aggregatedChildRealization
          : editingItem?.realizationAmount ?? 0,
      financePostedRealization:
        existingChildren.length > 0
          ? aggregatedChildPosted
          : editingItem?.financePostedRealization ?? 0,
      financeBaselineRealization:
        existingChildren.length > 0
          ? aggregatedChildBaseline
          : typeof editingItem?.financeBaselineRealization === 'number'
          ? Math.max(0, editingItem.financeBaselineRealization)
          : Math.max(
              0,
              (editingItem?.realizationAmount ?? 0) - (editingItem?.financePostedRealization ?? 0)
            ),
      realizationDate: editingItem?.realizationDate || '',
      strategicPriority: formStrategicPriority,
      executionMonth: editingItem?.executionMonth || '',
      targetQuarter: editingItem?.targetQuarter,
      pic: formPic.trim() || unitName,
      notes: formNotes.trim(),
      status: resolvedStatus,
      proposingUnitId: propUnit?.id || formUnitId,
      proposingUnitName: propUnit?.name || unitName,
      proposedBy: editingItem?.proposedBy || userProfile?.displayName || unitName,
      proposedByRole: editingItem?.proposedByRole || userProfile?.role,
      approvalDecision: resolvedApprovalDecision,
      approvedBy:
        resolvedApprovalDecision === 'DISETUJUI'
          ? editingItem?.approvedBy || userProfile?.displayName || 'SPI / Keuangan'
          : editingItem?.approvedBy,
      approvedAt:
        resolvedApprovalDecision === 'DISETUJUI'
          ? editingItem?.approvedAt || getTodayIsoDate()
          : editingItem?.approvedAt,
      approvalNotes: editingItem?.approvalNotes,
      verificationStatus: editingItem?.verificationStatus || 'Menunggu Verifikasi',
      verifiedBy: editingItem?.verifiedBy || '',
      verifiedAt: editingItem?.verifiedAt || '',
      verificationNotes: editingItem?.verificationNotes || '',
      createdBy: editingItem?.createdBy || userProfile?.displayName || 'SPI',
      createdAt: editingItem?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    try {
      // Save custom parent Kategori to master list if user typed a new one
      if (
        isManualGroupCategoryMode &&
        saveNewGroupCategoryToMaster &&
        chosenGroupCategory &&
        !masterGroupCategories.some(
          (c) => c.name.trim().toLowerCase() === chosenGroupCategory.toLowerCase()
        )
      ) {
        const groupId = 'rka-grp-' + Date.now();
        const nextOrder =
          masterGroupCategories.reduce((max, c) => Math.max(max, c.order ?? 0), 0) + 1;
        await setDoc(
          doc(db, 'rka_group_categories', groupId),
          sanitizeFirestoreObj({
            id: groupId,
            name: chosenGroupCategory,
            order: nextOrder,
            accountingScope: formAccountingScope,
            defaultBalanceSheetGroup:
              formAccountingScope === 'NERACA_ARUS_KAS' ? formBalanceSheetGroup : undefined,
            defaultCashFlowGroup:
              formAccountingScope === 'NERACA_ARUS_KAS' ? formCashFlowGroup : 'Operasional',
            createdBy: userProfile?.displayName || 'SPI',
            createdAt: new Date().toISOString(),
          })
        );
      }

      // Save custom category to master list if Super User typed a new one
      if (
        isSuperUser &&
        isManualCategoryMode &&
        saveNewCategoryToMaster &&
        !masterCategories.some((c) => c.name.trim().toLowerCase() === chosenCategory.toLowerCase())
      ) {
        const catId = 'rka-cat-' + Date.now();
        const nextOrder =
          masterCategories.reduce((max, c) => Math.max(max, c.order ?? 0), 0) + 1;
        await setDoc(
          doc(db, 'rka_categories', catId),
          sanitizeFirestoreObj({
            id: catId,
            name: chosenCategory,
            order: nextOrder,
            isDefaultSeed: false,
            accountingScope: formAccountingScope,
            defaultBalanceSheetGroup:
              formAccountingScope === 'NERACA_ARUS_KAS' ? formBalanceSheetGroup : undefined,
            defaultCashFlowGroup:
              formAccountingScope === 'NERACA_ARUS_KAS' ? formCashFlowGroup : 'Operasional',
            createdBy: userProfile?.displayName || 'Super User',
            createdAt: new Date().toISOString(),
          })
        );
      }

      if (editingItem) {
        const batch = writeBatch(db);
        const updatePayload: Record<string, unknown> = {
          ...payload,
          balanceSheetGroup:
            effectiveAccountingScope === 'NERACA_ARUS_KAS' ? formBalanceSheetGroup : deleteField(),
        };
        batch.update(doc(db, 'rka_items', editingItem.id), updatePayload);
        if (existingChildren.length > 0) {
          existingChildren.forEach((child) => {
            const nextChildEntryType: RKASubEntryType =
              formEntryType === 'PENDAPATAN' || formEntryType === 'BELANJA'
                ? formEntryType
                : resolveSubEntryType(child, editingItem);
            batch.update(
              doc(db, 'rka_sub_items', child.id),
              sanitizeFirestoreObj({
                parentRkaCode: formCode.trim().toUpperCase(),
                entryType: nextChildEntryType,
                accountingScope: effectiveAccountingScope,
                balanceSheetGroup:
                  effectiveAccountingScope === 'NERACA_ARUS_KAS'
                    ? formBalanceSheetGroup
                    : deleteField(),
                cashFlowGroup:
                  effectiveAccountingScope === 'NERACA_ARUS_KAS'
                    ? formCashFlowGroup
                    : 'Operasional',
                year: validYear,
                updatedAt: new Date().toISOString(),
              })
            );
          });
        }
        await batch.commit();
      } else {
        const id = 'rka-' + Date.now();
        await setDoc(doc(db, 'rka_items', id), { id, ...payload });
      }
      setIsModalOpen(false);
      setFeedbackBanner({
        type: 'success',
        message: editingItem
          ? `Pos induk ${formCode.toUpperCase()} berhasil diperbarui.`
          : resolvedStatus === 'Usulan'
          ? `Usulan program unit ${formCode.toUpperCase()} berhasil diajukan untuk persetujuan RKAP.`
          : `Pos induk ${formCode.toUpperCase()} (${RKA_ENTRY_TYPE_LABELS[formEntryType]}) berhasil disimpan.`,
      });
    } catch (err) {
      console.error('Error saving RKA item:', err);
      setFeedbackBanner({
        type: 'error',
        message: 'Gagal menyimpan data RKA. Periksa koneksi dan coba kembali.',
      });
    }
  };

  const handleDelete = async (id: string) => {
    const childList = subItems.filter((s) => s.parentRkaId === id);
    const msg =
      childList.length > 0
        ? `Hapus Pos Anggaran Induk ini beserta ${childList.length} Sub-Program Kerja turunannya?`
        : 'Hapus program RKA ini? Jika sudah tertaut ke PKPT, tautan referensi tetap aman namun item RKA ini dihapus.';
    if (!window.confirm(msg)) return;
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'rka_items', id));
      childList.forEach((c) => {
        batch.delete(doc(db, 'rka_sub_items', c.id));
      });
      await batch.commit();
      setFeedbackBanner({
        type: 'info',
        message: 'Pos induk RKA beserta sub-program turunannya berhasil dihapus.',
      });
    } catch (err) {
      console.error('Error deleting RKA item:', err);
      handleFirestoreError(err, OperationType.DELETE, `rka_items/${id}`);
    }
  };

  const handleOpenApprovalModal = (item: RKAItem, decision: 'DISETUJUI' | 'DITOLAK') => {
    setApprovalTarget({ item, decision });
    setApprovalNotesInput(item.approvalNotes || '');
  };

  const handleConfirmApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvalTarget || !canApproveRka) return;
    const { item, decision } = approvalTarget;
    if (decision === 'DITOLAK' && !approvalNotesInput.trim()) {
      setFeedbackBanner({
        type: 'error',
        message: 'Alasan penolakan usulan unit wajib diisi.',
      });
      return;
    }

    setApprovalSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const nextStatus: RKAStatus = decision === 'DISETUJUI' ? 'Disetujui RKAP' : 'Ditolak';
      await updateDoc(
        doc(db, 'rka_items', item.id),
        sanitizeFirestoreObj({
          status: nextStatus,
          approvalDecision: decision,
          approvedBy: userProfile?.displayName || 'SPI / Keuangan',
          approvedAt: getTodayIsoDate(),
          approvalNotes: approvalNotesInput.trim(),
          updatedAt: nowIso,
        })
      );
      setApprovalTarget(null);
      setFeedbackBanner({
        type: 'success',
        message:
          decision === 'DISETUJUI'
            ? `Usulan ${item.code} (${item.programName}) disetujui masuk RKAP.`
            : `Usulan ${item.code} (${item.programName}) ditolak.`,
      });
    } catch (err) {
      console.error('Error updating RKA approval:', err);
      setFeedbackBanner({
        type: 'error',
        message: 'Gagal memproses persetujuan usulan RKA.',
      });
    } finally {
      setApprovalSaving(false);
    }
  };

  const openParentRevisionModal = (item: RKAItem) => {
    setRevisionTarget({ mode: 'parent', item });
    setRevNewBudget(item.budgetAmount || 0);
    setRevDate(getTodayIsoDate());
    setRevReason('');
  };

  const openSubRevisionModal = (parent: RKAItem, sub: RKASubItem) => {
    setRevisionTarget({ mode: 'sub', parent, sub });
    setRevNewBudget(sub.allocatedBudget || 0);
    setRevDate(getTodayIsoDate());
    setRevReason('');
  };

  const handleSaveRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisionTarget) return;
    if (!revReason.trim()) {
      setFeedbackBanner({
        type: 'error',
        message: 'Alasan RKA Perubahan wajib diisi.',
      });
      return;
    }
    const newVal = Math.max(0, Number(revNewBudget) || 0);
    setRevSaving(true);
    const nowIso = new Date().toISOString();
    const actorName = userProfile?.displayName || 'Pejabat RKA';

    try {
      const batch = writeBatch(db);
      if (revisionTarget.mode === 'parent') {
        const item = revisionTarget.item;
        const existingChildren = subItems.filter((s) => s.parentRkaId === item.id);
        const totalExistingSubAlloc = existingChildren.reduce(
          (sum, c) => sum + (c.allocatedBudget || 0),
          0
        );
        if (existingChildren.length > 0 && newVal > 0 && newVal < totalExistingSubAlloc) {
          setFeedbackBanner({
            type: 'error',
            message: `Perubahan Pos Induk ditolak: nilai baru (Rp ${newVal.toLocaleString('id-ID')}) lebih kecil dari total alokasi ${existingChildren.length} sub-program (Rp ${totalExistingSubAlloc.toLocaleString('id-ID')}).`,
          });
          setRevSaving(false);
          return;
        }
        const bd = getRkaBudgetBreakdown(item);
        const nextRevNum = bd.revisionNumber + 1;
        const deltaFromCurrent = newVal - bd.effectiveBudget;
        const cumulativeChange = newVal - bd.murniBudget;
        const entryType = resolveRkaEntryType(item);

        batch.update(
          doc(db, 'rka_items', item.id),
          sanitizeFirestoreObj({
            entryType,
            budgetStage: 'PERUBAHAN' as RKABudgetStage,
            originalBudgetAmount: bd.murniBudget,
            changeAmount: cumulativeChange,
            budgetAmount: newVal,
            revisionNumber: nextRevNum,
            revisionDate: revDate.trim() || getTodayIsoDate(),
            revisionReason: revReason.trim(),
            revisedBy: actorName,
            updatedAt: nowIso,
          })
        );

        const revId = `rka-rev-${Date.now()}`;
        const revRecord: RKARevisionRecord = sanitizeFirestoreObj<RKARevisionRecord>({
          id: revId,
          rkaId: item.id,
          rkaCode: item.code,
          year: item.year,
          entryType,
          level: 'INDUK' as const,
          programName: item.programName,
          revisionNumber: nextRevNum,
          revisionDate: revDate.trim() || getTodayIsoDate(),
          oldBudget: bd.effectiveBudget,
          newBudget: newVal,
          deltaBudget: deltaFromCurrent,
          reason: revReason.trim(),
          actorName,
          actorRole: userProfile?.role,
          createdAt: nowIso,
        });
        batch.set(doc(db, 'rka_revisions', revId), revRecord);
        await batch.commit();

        setFeedbackBanner({
          type: 'success',
          message: `RKA Perubahan ke-${nextRevNum} untuk Pos Induk ${item.code} berhasil dicatat.`,
        });
      } else {
        const { parent, sub } = revisionTarget;
        const siblingAllocated = subItems
          .filter((s) => s.parentRkaId === parent.id && s.id !== sub.id)
          .reduce((sum, s) => sum + (s.allocatedBudget || 0), 0);
        const projectedTotal = siblingAllocated + newVal;
        const parentCeiling = parent.budgetAmount || 0;
        if (parentCeiling > 0 && projectedTotal > parentCeiling) {
          setFeedbackBanner({
            type: 'error',
            message: `Perubahan Sub-Program ditolak: total alokasi sub-program (Rp ${projectedTotal.toLocaleString('id-ID')}) melebihi Pagu/Target Pos Induk ${parent.code} (Rp ${parentCeiling.toLocaleString('id-ID')}). Lakukan RKA Perubahan pada Pos Induk terlebih dahulu.`,
          });
          setRevSaving(false);
          return;
        }
        const subBd = getSubBudgetBreakdown(sub);
        const nextRevNum = subBd.revisionNumber + 1;
        const deltaFromCurrent = newVal - subBd.effectiveBudget;
        const cumulativeChange = newVal - subBd.murniBudget;
        const entryType = resolveSubEntryType(sub, parent);

        batch.update(
          doc(db, 'rka_sub_items', sub.id),
          sanitizeFirestoreObj({
            entryType,
            budgetStage: 'PERUBAHAN' as RKABudgetStage,
            originalAllocatedBudget: subBd.murniBudget,
            allocatedChangeAmount: cumulativeChange,
            allocatedBudget: newVal,
            revisionNumber: nextRevNum,
            revisionDate: revDate.trim() || getTodayIsoDate(),
            revisionReason: revReason.trim(),
            revisedBy: actorName,
            updatedAt: nowIso,
          })
        );

        const revId = `rka-rev-${Date.now()}`;
        const revRecord: RKARevisionRecord = sanitizeFirestoreObj<RKARevisionRecord>({
          id: revId,
          rkaId: parent.id,
          rkaCode: parent.code,
          rkaSubId: sub.id,
          subCode: sub.subCode,
          year: sub.year,
          entryType,
          level: 'SUB' as const,
          programName: sub.programName,
          revisionNumber: nextRevNum,
          revisionDate: revDate.trim() || getTodayIsoDate(),
          oldBudget: subBd.effectiveBudget,
          newBudget: newVal,
          deltaBudget: deltaFromCurrent,
          reason: revReason.trim(),
          actorName,
          actorRole: userProfile?.role,
          createdAt: nowIso,
        });
        batch.set(doc(db, 'rka_revisions', revId), revRecord);
        await batch.commit();

        setFeedbackBanner({
          type: 'success',
          message: `RKA Perubahan ke-${nextRevNum} untuk Sub-Program ${sub.subCode} berhasil dicatat.`,
        });
      }
      setRevisionTarget(null);
    } catch (err) {
      console.error('Error saving RKA revision:', err);
      setFeedbackBanner({
        type: 'error',
        message: 'Gagal menyimpan RKA Perubahan.',
      });
    } finally {
      setRevSaving(false);
    }
  };

  // Compute parent summary update payload whenever sub-items change
  const buildParentSyncFields = (parent: RKAItem, nextChildren: RKASubItem[]) => {
    const nowIso = new Date().toISOString();
    if (nextChildren.length === 0) {
      return {
        realizationAmount: 0,
        financeBaselineRealization: 0,
        financePostedRealization: 0,
        realizationDate: '',
        verificationStatus: 'Menunggu Verifikasi' as RKAVerificationStatus,
        verifiedAt: '',
        verifiedBy: '',
        updatedAt: nowIso,
      };
    }

    const totalReal = nextChildren.reduce((sum, c) => sum + (c.realizationAmount || 0), 0);
    const totalPosted = nextChildren.reduce(
      (sum, c) => sum + Math.max(0, c.financePostedRealization || 0),
      0
    );
    const totalBaseline = nextChildren.reduce((sum, c) => {
      const base =
        typeof c.financeBaselineRealization === 'number'
          ? Math.max(0, c.financeBaselineRealization)
          : Math.max(0, (c.realizationAmount || 0) - (c.financePostedRealization || 0));
      return sum + base;
    }, 0);
    const realDates = nextChildren
      .map((c) => (c.realizationDate || '').trim())
      .filter(Boolean)
      .sort((a, b) => b.localeCompare(a));
    const latestRealDate = realDates[0] || '';

    const verifiedChildren = nextChildren.filter(
      (c) => c.verificationStatus === 'Terverifikasi Keuangan'
    );
    const revisionChildren = nextChildren.filter(
      (c) => c.verificationStatus === 'Perlu Revisi'
    );
    const verDates = verifiedChildren
      .map((c) => ({ date: (c.verifiedAt || '').trim(), by: c.verifiedBy || '' }))
      .filter((x) => Boolean(x.date))
      .sort((a, b) => b.date.localeCompare(a.date));

    let nextVerStatus: RKAVerificationStatus = 'Menunggu Verifikasi';
    if (verifiedChildren.length === nextChildren.length) {
      nextVerStatus = 'Terverifikasi Keuangan';
    } else if (revisionChildren.length > 0) {
      nextVerStatus = 'Perlu Revisi';
    }

    return {
      realizationAmount: totalReal,
      financeBaselineRealization: totalBaseline,
      financePostedRealization: totalPosted,
      realizationDate: latestRealDate,
      verificationStatus: nextVerStatus,
      verifiedAt: verDates[0]?.date || '',
      verifiedBy: verDates[0]?.by || verifiedChildren[0]?.verifiedBy || parent.verifiedBy || '',
      updatedAt: nowIso,
    };
  };

  const openAddSubModal = (parent: RKAItem) => {
    const existing = subItems.filter((s) => s.parentRkaId === parent.id);
    const nextIdx = existing.length + 1;
    const allocatedSoFar = existing.reduce((s, c) => s + (c.allocatedBudget || 0), 0);
    const remaining = Math.max(0, (parent.budgetAmount || 0) - allocatedSoFar);
    const parentIsServiceUnit = serviceLocationUnits.some((u) => u.id === parent.unitId);

    setSubParentItem(parent);
    setEditingSubItem(null);
    setSubFormCode(`${parent.code}.${String(nextIdx).padStart(2, '0')}`);
    setSubFormEntryType(resolveRkaEntryType(parent) === 'PENDAPATAN' ? 'PENDAPATAN' : 'BELANJA');
    setSubFormProgramName('');
    setSubFormExecutionMonth(resolveExecutionMonth(parent));
    setSubFormLocationUnitId(parentIsServiceUnit ? parent.unitId : '');
    setSubFormAllocatedBudget(remaining > 0 ? remaining : 0);
    setSubFormVolume(0);
    setSubFormUnitMeasure(parent.unitMeasure || '');
    setSubFormUnitPrice(0);
    setSubFormTargetOutput('');
    setSubFormRealizationAmount(0);
    setSubFormRealizationDate(getTodayIsoDate());
    setSubFormStatus(parent.status === 'Usulan' ? 'Usulan' : 'Berjalan');
    setSubFormPic(parent.pic || parent.unitName || '');
    setSubFormNotes('');
    setSubFormError('');
    setSyncParentBudgetWithSubs(false);
    setIsSubModalOpen(true);
  };

  const openEditSubModal = (parent: RKAItem, sub: RKASubItem) => {
    setSubParentItem(parent);
    setEditingSubItem(sub);
    setSubFormCode(sub.subCode);
    setSubFormEntryType(resolveSubEntryType(sub, parent));
    setSubFormProgramName(sub.programName);
    setSubFormExecutionMonth(
      sub.executionMonth && FISCAL_MONTHS.includes(sub.executionMonth as any)
        ? sub.executionMonth
        : resolveExecutionMonth(parent)
    );
    setSubFormLocationUnitId(sub.locationUnitId || '');
    setSubFormAllocatedBudget(sub.allocatedBudget || 0);
    setSubFormVolume(sub.volume || 0);
    setSubFormUnitMeasure(sub.unitMeasure || '');
    setSubFormUnitPrice(sub.unitPrice || 0);
    setSubFormTargetOutput(sub.targetOutput || '');
    setSubFormRealizationAmount(sub.realizationAmount || 0);
    setSubFormRealizationDate(sub.realizationDate || '');
    setSubFormStatus(sub.status || 'Berjalan');
    setSubFormPic(sub.pic || '');
    setSubFormNotes(sub.notes || '');
    setSubFormError('');
    setSyncParentBudgetWithSubs(false);
    setIsSubModalOpen(true);
  };

  const handleSaveSubItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subParentItem || !subFormCode.trim() || !subFormProgramName.trim()) return;
    setSubFormError('');
    if (serviceLocationUnits.length > 0 && !subFormLocationUnitId) {
      setSubFormError('Silakan pilih Unit Lokasi dari Master Data Unit Pelayanan terlebih dahulu.');
      return;
    }

    const subId = editingSubItem ? editingSubItem.id : `rka-sub-${Date.now()}`;
    const siblingSubs = subItems.filter(
      (s) => s.parentRkaId === subParentItem.id && s.id !== subId
    );
    const siblingAllocated = siblingSubs.reduce((sum, s) => sum + (s.allocatedBudget || 0), 0);
    const numericAlloc = Math.max(0, Number(subFormAllocatedBudget) || 0);
    const projectedTotal = siblingAllocated + numericAlloc;
    const parentCeiling = subParentItem.budgetAmount || 0;
    const willAutoRaiseParent =
      parentCeiling > 0 &&
      projectedTotal > parentCeiling &&
      syncParentBudgetWithSubs &&
      canEditOrDeleteParent(subParentItem);

    if (parentCeiling > 0 && projectedTotal > parentCeiling && !willAutoRaiseParent) {
      const excess = projectedTotal - parentCeiling;
      setSubFormError(
        `Total alokasi sub-program (Rp ${projectedTotal.toLocaleString('id-ID')}) melebihi Pagu/Target Pos Induk (Rp ${parentCeiling.toLocaleString('id-ID')}) sebesar Rp ${excess.toLocaleString('id-ID')}. Kurangi nominal sub-program agar tidak melebihi Pos Induk${canEditOrDeleteParent(subParentItem) ? ', atau centang opsi penyesuaian Pos Induk di atas' : ''}.`
      );
      return;
    }

    const realAmt = Math.max(0, Number(subFormRealizationAmount) || 0);
    const prevPosted = Math.max(0, editingSubItem?.financePostedRealization || 0);
    if (editingSubItem && prevPosted > 0 && realAmt < prevPosted) {
      setSubFormError(
        `Realisasi tidak boleh lebih kecil dari realisasi transaksi yang sudah diposting di Manajemen Keuangan (Rp ${prevPosted.toLocaleString('id-ID')}).`
      );
      return;
    }

    setSubSaving(true);
    const nowIso = new Date().toISOString();
    const resolvedRealDate =
      subFormRealizationDate.trim() || (realAmt > 0 ? getTodayIsoDate() : '');
    const selectedLocUnit = effectiveUnits.find((u) => u.id === subFormLocationUnitId);
    const resolvedLocUnitName = (
      selectedLocUnit?.name ||
      (subFormLocationUnitId === editingSubItem?.locationUnitId
        ? editingSubItem?.locationUnitName
        : '') ||
      ''
    ).slice(0, 128);
    const resolvedLocName = (
      selectedLocUnit?.location ||
      (subFormLocationUnitId === editingSubItem?.locationUnitId
        ? editingSubItem?.locationName
        : '') ||
      ''
    ).slice(0, 128);

    const prevSubBd = editingSubItem ? getSubBudgetBreakdown(editingSubItem) : null;
    const isSubPerubahan = prevSubBd?.stage === 'PERUBAHAN';
    const originalAllocatedBudget = isSubPerubahan
      ? prevSubBd.murniBudget
      : numericAlloc;
    const allocatedChangeAmount = isSubPerubahan
      ? numericAlloc - originalAllocatedBudget
      : 0;

    const parentCls = resolveRkaAccountingClassification(
      subParentItem,
      masterCategories,
      masterGroupCategories
    );

    const subPayload: RKASubItem = sanitizeFirestoreObj<RKASubItem>({
      id: subId,
      parentRkaId: subParentItem.id,
      parentRkaCode: subParentItem.code,
      year: subParentItem.year,
      subCode: subFormCode.trim().toUpperCase(),
      entryType: subFormEntryType,
      accountingScope: parentCls.accountingScope,
      balanceSheetGroup: parentCls.balanceSheetGroup,
      cashFlowGroup: parentCls.cashFlowGroup,
      programName: subFormProgramName.trim(),
      executionMonth: subFormExecutionMonth,
      locationUnitId: (selectedLocUnit?.id || subFormLocationUnitId || '').slice(0, 64),
      locationUnitName: resolvedLocUnitName,
      locationName: resolvedLocName,
      budgetStage: isSubPerubahan ? ('PERUBAHAN' as const) : ('MURNI' as const),
      originalAllocatedBudget,
      allocatedChangeAmount,
      allocatedBudget: numericAlloc,
      revisionNumber: editingSubItem?.revisionNumber ?? 0,
      revisionDate: editingSubItem?.revisionDate,
      revisionReason: editingSubItem?.revisionReason,
      revisedBy: editingSubItem?.revisedBy,
      volume: Number(subFormVolume) > 0 ? Number(subFormVolume) : undefined,
      unitMeasure: subFormUnitMeasure.trim() || undefined,
      unitPrice: Number(subFormUnitPrice) > 0 ? Number(subFormUnitPrice) : undefined,
      targetOutput: subFormTargetOutput.trim() || undefined,
      realizationAmount: realAmt,
      financePostedRealization: prevPosted,
      financeBaselineRealization: Math.max(0, realAmt - prevPosted),
      realizationDate: resolvedRealDate,
      pic: subFormPic.trim() || subParentItem.pic || subParentItem.unitName,
      notes: subFormNotes.trim(),
      status: subFormStatus,
      verificationStatus: editingSubItem?.verificationStatus || 'Menunggu Verifikasi',
      verifiedBy: editingSubItem?.verifiedBy || '',
      verifiedAt: editingSubItem?.verifiedAt || '',
      verificationNotes: editingSubItem?.verificationNotes || '',
      createdBy: editingSubItem?.createdBy || userProfile?.displayName || 'Bidang Keuangan',
      createdByRole: editingSubItem?.createdByRole || userProfile?.role || 'BIDANG_KEUANGAN',
      createdAt: editingSubItem?.createdAt || nowIso,
      updatedAt: nowIso,
    });

    try {
      const nextChildren = [...siblingSubs, subPayload];
      const parentSync: Record<string, unknown> = {
        ...buildParentSyncFields(subParentItem, nextChildren),
      };

      if (willAutoRaiseParent) {
        const parentBd = getRkaBudgetBreakdown(subParentItem);
        const isParentPerubahan = parentBd.stage === 'PERUBAHAN';
        parentSync.budgetAmount = projectedTotal;
        parentSync.originalBudgetAmount = isParentPerubahan ? parentBd.murniBudget : projectedTotal;
        parentSync.changeAmount = isParentPerubahan ? projectedTotal - parentBd.murniBudget : 0;
      }

      const batch = writeBatch(db);
      batch.set(doc(db, 'rka_sub_items', subId), subPayload);
      batch.update(doc(db, 'rka_items', subParentItem.id), parentSync);
      await batch.commit();

      setExpandedParentIds((prev) => ({ ...prev, [subParentItem.id]: true }));
      setIsSubModalOpen(false);
      setFeedbackBanner({
        type: 'success',
        message: willAutoRaiseParent
          ? `Sub-Program ${subPayload.subCode} berhasil disimpan dan Pagu/Target Pos Induk ${subParentItem.code} diselaraskan menjadi Rp ${projectedTotal.toLocaleString('id-ID')}.`
          : `Sub-Program ${subPayload.subCode} berhasil disimpan dan siap ditarik ke PKPT.`,
      });
    } catch (err) {
      console.error('Error saving RKA sub-program:', err);
      handleFirestoreError(err, OperationType.WRITE, `rka_sub_items/${subId}`);
      setFeedbackBanner({
        type: 'error',
        message: 'Gagal menyimpan Sub-Program RKA.',
      });
    } finally {
      setSubSaving(false);
    }
  };

  const handleDeleteSubItem = async (parent: RKAItem, sub: RKASubItem) => {
    if (!window.confirm(`Hapus sub-program "${sub.subCode} — ${sub.programName}"?`)) return;
    try {
      const remainingSubs = subItems.filter(
        (s) => s.parentRkaId === parent.id && s.id !== sub.id
      );
      const parentSync = buildParentSyncFields(parent, remainingSubs);
      const batch = writeBatch(db);
      batch.delete(doc(db, 'rka_sub_items', sub.id));
      batch.update(doc(db, 'rka_items', parent.id), parentSync);
      await batch.commit();
    } catch (err) {
      console.error('Error deleting RKA sub-program:', err);
      handleFirestoreError(err, OperationType.DELETE, `rka_sub_items/${sub.id}`);
    }
  };

  const openVerifySubModal = (parent: RKAItem, sub: RKASubItem) => {
    setVerifyTarget({ mode: 'sub', sub, parent });
    setVerifyRealizationAmount(sub.realizationAmount || 0);
    setVerifyRealizationDate(sub.realizationDate || (sub.realizationAmount > 0 ? getTodayIsoDate() : ''));
    setVerifyStatus(
      sub.verificationStatus === 'Terverifikasi Keuangan' || sub.verificationStatus === 'Perlu Revisi'
        ? sub.verificationStatus
        : 'Terverifikasi Keuangan'
    );
    setVerifyDate(sub.verifiedAt || getTodayIsoDate());
    setVerifyBy(
      sub.verifiedBy ||
        `${userProfile?.displayName || 'Petugas Keuangan'}${
          isBidangKeuangan ? ' (Bidang Keuangan)' : ''
        }`
    );
    setVerifyNotes(sub.verificationNotes || '');
    setIsVerifyModalOpen(true);
  };

  const openVerifyParentModal = (parent: RKAItem) => {
    setVerifyTarget({ mode: 'parent', parent });
    setVerifyRealizationAmount(parent.realizationAmount || 0);
    setVerifyRealizationDate(
      parent.realizationDate || ((parent.realizationAmount || 0) > 0 ? getTodayIsoDate() : '')
    );
    setVerifyStatus(
      parent.verificationStatus === 'Terverifikasi Keuangan' || parent.verificationStatus === 'Perlu Revisi'
        ? parent.verificationStatus
        : 'Terverifikasi Keuangan'
    );
    setVerifyDate(parent.verifiedAt || getTodayIsoDate());
    setVerifyBy(
      parent.verifiedBy ||
        `${userProfile?.displayName || 'Petugas Keuangan'}${
          isBidangKeuangan ? ' (Bidang Keuangan)' : ''
        }`
    );
    setVerifyNotes(parent.verificationNotes || '');
    setIsVerifyModalOpen(true);
  };

  const handleSaveVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyTarget) return;
    setVerifySaving(true);
    const nowIso = new Date().toISOString();
    const realAmt = Number(verifyRealizationAmount) || 0;
    const resolvedRealDate =
      verifyRealizationDate.trim() || (realAmt > 0 ? getTodayIsoDate() : '');
    const resolvedVerifyDate =
      verifyStatus === 'Menunggu Verifikasi' ? '' : verifyDate.trim() || getTodayIsoDate();
    const resolvedVerifier =
      verifyStatus === 'Menunggu Verifikasi'
        ? ''
        : verifyBy.trim() || userProfile?.displayName || 'Bidang Keuangan';

    try {
      if (verifyTarget.mode === 'sub') {
        const prevPosted = Math.max(0, verifyTarget.sub.financePostedRealization || 0);
        if (prevPosted > 0 && realAmt < prevPosted) {
          setFeedbackBanner({
            type: 'error',
            message: `Realisasi verifikasi (Rp ${realAmt.toLocaleString('id-ID')}) tidak boleh lebih kecil dari realisasi terposting Manajemen Keuangan (Rp ${prevPosted.toLocaleString('id-ID')}).`,
          });
          setVerifySaving(false);
          return;
        }
        const nextBaseline = Math.max(0, realAmt - prevPosted);
        const updatedSub: RKASubItem = {
          ...verifyTarget.sub,
          realizationAmount: realAmt,
          financePostedRealization: prevPosted,
          financeBaselineRealization: nextBaseline,
          realizationDate: resolvedRealDate,
          verificationStatus: verifyStatus,
          verifiedAt: resolvedVerifyDate,
          verifiedBy: resolvedVerifier,
          verificationNotes: verifyNotes.trim(),
          updatedAt: nowIso,
        };
        const siblingSubs = subItems.filter(
          (s) => s.parentRkaId === verifyTarget.parent.id && s.id !== updatedSub.id
        );
        const nextChildren = [...siblingSubs, updatedSub];
        const parentSync = buildParentSyncFields(verifyTarget.parent, nextChildren);

        const batch = writeBatch(db);
        batch.update(doc(db, 'rka_sub_items', updatedSub.id), {
          realizationAmount: updatedSub.realizationAmount,
          financePostedRealization: prevPosted,
          financeBaselineRealization: nextBaseline,
          realizationDate: updatedSub.realizationDate,
          verificationStatus: updatedSub.verificationStatus,
          verifiedAt: updatedSub.verifiedAt,
          verifiedBy: updatedSub.verifiedBy,
          verificationNotes: updatedSub.verificationNotes,
          updatedAt: nowIso,
        });
        batch.update(doc(db, 'rka_items', verifyTarget.parent.id), parentSync);
        await batch.commit();
      } else {
        const prevPosted = Math.max(0, verifyTarget.parent.financePostedRealization || 0);
        if (prevPosted > 0 && realAmt < prevPosted) {
          setFeedbackBanner({
            type: 'error',
            message: `Realisasi verifikasi (Rp ${realAmt.toLocaleString('id-ID')}) tidak boleh lebih kecil dari realisasi terposting Manajemen Keuangan (Rp ${prevPosted.toLocaleString('id-ID')}).`,
          });
          setVerifySaving(false);
          return;
        }
        await updateDoc(doc(db, 'rka_items', verifyTarget.parent.id), {
          realizationAmount: realAmt,
          financePostedRealization: prevPosted,
          financeBaselineRealization: Math.max(0, realAmt - prevPosted),
          realizationDate: resolvedRealDate,
          verificationStatus: verifyStatus,
          verifiedAt: resolvedVerifyDate,
          verifiedBy: resolvedVerifier,
          verificationNotes: verifyNotes.trim(),
          updatedAt: nowIso,
        });
      }
      setIsVerifyModalOpen(false);
    } catch (err) {
      console.error('Error saving verification:', err);
      handleFirestoreError(err, OperationType.UPDATE, 'rka_verification');
      setFeedbackBanner({
        type: 'error',
        message: 'Gagal menyimpan verifikasi keuangan.',
      });
    } finally {
      setVerifySaving(false);
    }
  };

  // PKPT ditarik khusus dari Sub-Program Kerja (rkaSubId), bukan Pos Induk
  const linkedPkptSubMap = useMemo(() => {
    const map = new Map<string, PKPT>();
    pkptList.forEach((p) => {
      if (p.rkaSubId) map.set(p.rkaSubId, p);
    });
    return map;
  }, [pkptList]);

  const legacyLinkedParentMap = useMemo(() => {
    const map = new Map<string, PKPT>();
    pkptList.forEach((p) => {
      if (p.rkaId && !p.rkaSubId) map.set(p.rkaId, p);
    });
    return map;
  }, [pkptList]);

  // Group sub-items by parentRkaId and compute rollup metrics per parent RKA
  const subItemsByParentMap = useMemo(() => {
    const map = new Map<string, RKASubItem[]>();
    subItems.forEach((sub) => {
      const list = map.get(sub.parentRkaId) || [];
      list.push(sub);
      map.set(sub.parentRkaId, list);
    });
    map.forEach((list, key) => {
      list.sort((a, b) => (a.subCode || '').localeCompare(b.subCode || ''));
      map.set(key, list);
    });
    return map;
  }, [subItems]);

  const getParentSummary = (item: RKAItem) => {
    const children = subItemsByParentMap.get(item.id) || [];
    const hasChildren = children.length > 0;
    const totalAllocatedSub = children.reduce((s, c) => s + (c.allocatedBudget || 0), 0);
    const remainingCeiling = (item.budgetAmount || 0) - totalAllocatedSub;
    const isOverCeiling = hasChildren && totalAllocatedSub > (item.budgetAmount || 0);
    const effectiveRealization = hasChildren
      ? children.reduce((s, c) => s + (c.realizationAmount || 0), 0)
      : item.realizationAmount || 0;

    const linkedSubCount = children.filter((c) => linkedPkptSubMap.has(c.id)).length;
    const verifiedCount = children.filter(
      (c) => c.verificationStatus === 'Terverifikasi Keuangan'
    ).length;
    const revisionCount = children.filter(
      (c) => c.verificationStatus === 'Perlu Revisi'
    ).length;

    let effectiveVerificationStatus: RKAVerificationStatus =
      item.verificationStatus || 'Menunggu Verifikasi';
    if (hasChildren) {
      if (verifiedCount === children.length) {
        effectiveVerificationStatus = 'Terverifikasi Keuangan';
      } else if (revisionCount > 0) {
        effectiveVerificationStatus = 'Perlu Revisi';
      } else {
        effectiveVerificationStatus = 'Menunggu Verifikasi';
      }
    }

    const latestRealizationDate = hasChildren
      ? children
          .map((c) => (c.realizationDate || '').trim())
          .filter(Boolean)
          .sort((a, b) => b.localeCompare(a))[0] ||
        item.realizationDate ||
        ''
      : item.realizationDate || '';

    const latestVerifiedEntry = hasChildren
      ? children
          .filter((c) => c.verificationStatus === 'Terverifikasi Keuangan' && (c.verifiedAt || '').trim())
          .sort((a, b) => (b.verifiedAt || '').localeCompare(a.verifiedAt || ''))[0]
      : null;

    const latestVerificationDate = hasChildren
      ? latestVerifiedEntry?.verifiedAt || item.verifiedAt || ''
      : item.verifiedAt || '';

    const latestVerifiedBy = hasChildren
      ? latestVerifiedEntry?.verifiedBy || item.verifiedBy || ''
      : item.verifiedBy || '';

    return {
      children,
      hasChildren,
      linkedSubCount,
      totalAllocatedSub,
      remainingCeiling,
      isOverCeiling,
      effectiveRealization,
      verifiedCount,
      revisionCount,
      effectiveVerificationStatus,
      latestRealizationDate,
      latestVerificationDate,
      latestVerifiedBy,
    };
  };

  const formatParentScheduleLabel = (item: RKAItem, children: RKASubItem[]): string => {
    if (children.length > 0) {
      const monthSet = new Set(
        children
          .map((c) => (c.executionMonth || '').trim())
          .filter((m) => FISCAL_MONTHS.includes(m as any))
      );
      const orderedMonths = FISCAL_MONTHS.filter((m) => monthSet.has(m));
      if (orderedMonths.length === 1) {
        return `${orderedMonths[0]} ${item.year}`;
      }
      if (orderedMonths.length === 2) {
        return `${orderedMonths[0]}, ${orderedMonths[1]} ${item.year}`;
      }
      if (orderedMonths.length > 2) {
        return `${orderedMonths[0].slice(0, 3)}–${orderedMonths[orderedMonths.length - 1].slice(0, 3)} ${item.year} (${orderedMonths.length} bln)`;
      }
    }
    if ((item.executionMonth && item.executionMonth.trim()) || item.targetQuarter) {
      return formatRkaExecutionSchedule(item);
    }
    return `TA ${item.year} · Menunggu Sub-Program`;
  };

  const currentCalendarMonth = FISCAL_MONTHS[new Date().getMonth()];

  // Items matching all filters except month (used for the 12-Month Dashboard comparison)
  const rkaForDashboard = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return rkaList.filter((r) => {
      const children = subItemsByParentMap.get(r.id) || [];
      const summary = getParentSummary(r);
      const entryType = resolveRkaEntryType(r);
      const breakdown = getRkaBudgetBreakdown(r);
      const accCls = resolveRkaAccountingClassification(
        r,
        masterCategories,
        masterGroupCategories
      );

      const matchYear = selectedYear === 0 || r.year === selectedYear;
      const matchEntryType = selectedEntryType === 'ALL' || entryType === selectedEntryType;
      const matchAccScope =
        selectedAccountingScope === 'ALL' || accCls.accountingScope === selectedAccountingScope;
      const matchBudgetStage =
        selectedBudgetStage === 'ALL' || breakdown.stage === selectedBudgetStage;
      const parentGroupName = (r.parentCategory || '').trim() || 'Tanpa Kategori';
      const matchGroupCat =
        selectedGroupCategory === 'ALL' ||
        parentGroupName.toLowerCase() === selectedGroupCategory.toLowerCase();
      const matchCat = selectedCategory === 'ALL' || r.category === selectedCategory;
      const matchUnit =
        selectedUnitId === 'ALL' ||
        r.unitId === selectedUnitId ||
        r.proposingUnitId === selectedUnitId ||
        children.some((c) => c.locationUnitId === selectedUnitId);
      const matchPriority = selectedPriority === 'ALL' || r.strategicPriority === selectedPriority;
      const matchStatus = selectedStatus === 'ALL' || r.status === selectedStatus;
      const hasSubLinked = children.some((c) => linkedPkptSubMap.has(c.id));
      const matchPkpt =
        selectedPkptStatus === 'ALL' ||
        (selectedPkptStatus === 'LINKED' && hasSubLinked) ||
        (selectedPkptStatus === 'UNLINKED' && !hasSubLinked);
      const matchVerification =
        selectedVerificationFilter === 'ALL' ||
        (selectedVerificationFilter === 'HAS_SUB' && summary.hasChildren) ||
        (selectedVerificationFilter !== 'HAS_SUB' &&
          summary.effectiveVerificationStatus === selectedVerificationFilter);
      const matchChildSearch = children.some(
        (c) =>
          c.subCode.toLowerCase().includes(q) ||
          c.programName.toLowerCase().includes(q) ||
          (c.pic || '').toLowerCase().includes(q) ||
          (c.locationUnitName || '').toLowerCase().includes(q) ||
          (c.locationName || '').toLowerCase().includes(q)
      );
      const matchSearch =
        !q ||
        r.programName.toLowerCase().includes(q) ||
        r.code.toLowerCase().includes(q) ||
        (r.parentCategory || '').toLowerCase().includes(q) ||
        r.unitName.toLowerCase().includes(q) ||
        (r.proposingUnitName || '').toLowerCase().includes(q) ||
        (r.pic || '').toLowerCase().includes(q) ||
        matchChildSearch;
      return (
        matchYear &&
        matchEntryType &&
        matchAccScope &&
        matchBudgetStage &&
        matchGroupCat &&
        matchCat &&
        matchUnit &&
        matchPriority &&
        matchStatus &&
        matchPkpt &&
        matchVerification &&
        matchSearch
      );
    });
  }, [
    rkaList,
    subItemsByParentMap,
    selectedYear,
    selectedEntryType,
    selectedAccountingScope,
    selectedBudgetStage,
    selectedGroupCategory,
    selectedCategory,
    selectedUnitId,
    selectedPriority,
    selectedStatus,
    selectedPkptStatus,
    selectedVerificationFilter,
    searchTerm,
    linkedPkptSubMap,
    masterCategories,
    masterGroupCategories,
  ]);

  const filteredRka = useMemo(() => {
    return rkaForDashboard
      .filter((r) => {
        if (selectedMonth === 'ALL') return true;
        const children = subItemsByParentMap.get(r.id) || [];
        return children.some((c) => c.executionMonth === selectedMonth);
      })
      .sort((a, b) => (b.budgetAmount || 0) - (a.budgetAmount || 0));
  }, [rkaForDashboard, selectedMonth, subItemsByParentMap]);

  // 12-Month Dashboard aggregates strictly from approved/active Sub-Program Kerja (memisahkan Pendapatan vs Belanja)
  const monthlyStats = useMemo(() => {
    const map = new Map<
      string,
      {
        month: string;
        shortMonth: string;
        count: number;
        revBudget: number;
        revRealization: number;
        expBudget: number;
        expRealization: number;
        budget: number;
        realization: number;
        highPriorityCount: number;
        linkedCount: number;
        absorptionPct: number;
      }
    >();

    FISCAL_MONTHS.forEach((m) => {
      map.set(m, {
        month: m,
        shortMonth: m.slice(0, 3),
        count: 0,
        revBudget: 0,
        revRealization: 0,
        expBudget: 0,
        expRealization: 0,
        budget: 0,
        realization: 0,
        highPriorityCount: 0,
        linkedCount: 0,
        absorptionPct: 0,
      });
    });

    let unscheduledParentCount = 0;
    let overAllocatedParentCount = 0;

    rkaForDashboard.forEach((item) => {
      if (item.status === 'Ditolak') return;
      const summary = getParentSummary(item);
      const entryType = resolveRkaEntryType(item);
      if (summary.isOverCeiling) {
        overAllocatedParentCount += 1;
      }
      if (summary.hasChildren) {
        summary.children.forEach((sub) => {
          const m = resolveExecutionMonth({ executionMonth: sub.executionMonth });
          const entry = map.get(m);
          if (!entry) return;
          entry.count += 1;
          const alloc = sub.allocatedBudget || 0;
          const real = sub.realizationAmount || 0;
          // Klasifikasi Pendapatan vs Belanja bulanan mengikuti jenis Pos Induk agar total bulanan
          // selalu konsisten dan tidak pernah melebihi Total Pos Induk Pendapatan / Belanja.
          if (entryType === 'PENDAPATAN') {
            entry.revBudget += alloc;
            entry.revRealization += real;
          } else if (entryType === 'BELANJA') {
            entry.expBudget += alloc;
            entry.expRealization += real;
          }
          entry.budget += alloc;
          entry.realization += real;
          if (item.strategicPriority === 'Tinggi') entry.highPriorityCount += 1;
          if (linkedPkptSubMap.has(sub.id)) entry.linkedCount += 1;
        });
      } else {
        unscheduledParentCount += 1;
      }
    });

    const list = Array.from(map.values()).map((entry) => ({
      ...entry,
      absorptionPct:
        entry.expBudget > 0
          ? Math.min(100, Math.round((entry.expRealization / entry.expBudget) * 100))
          : entry.revBudget > 0
          ? Math.min(100, Math.round((entry.revRealization / entry.revBudget) * 100))
          : 0,
    }));

    const maxBudget = list.reduce(
      (mx, cur) => Math.max(mx, cur.revBudget, cur.expBudget, cur.revRealization, cur.expRealization),
      0
    );
    const peakMonth = list.reduce(
      (best, cur) => (cur.expBudget + cur.revBudget > best.expBudget + best.revBudget ? cur : best),
      list[0]
    );
    const activeMonthsCount = list.filter((m) => m.count > 0).length;

    return {
      list,
      maxBudget,
      peakMonth,
      activeMonthsCount,
      unscheduledParentCount,
      overAllocatedParentCount,
    };
  }, [rkaForDashboard, linkedPkptSubMap, subItemsByParentMap]);

  // Dedicated 12-Month Dashboard khusus Sub-Program Kategori Investasi (Pagu & Realisasi per Bulan)
  const investasiMonthlyStats = useMemo(() => {
    const map = new Map<
      string,
      {
        month: string;
        shortMonth: string;
        count: number;
        pagu: number;
        realization: number;
        remaining: number;
        absorptionPct: number;
        actualPct: number;
        verifiedCount: number;
        subEntries: Array<{ parent: RKAItem; sub: RKASubItem }>;
      }
    >();

    FISCAL_MONTHS.forEach((m) => {
      map.set(m, {
        month: m,
        shortMonth: m.slice(0, 3),
        count: 0,
        pagu: 0,
        realization: 0,
        remaining: 0,
        absorptionPct: 0,
        actualPct: 0,
        verifiedCount: 0,
        subEntries: [],
      });
    });

    let parentCount = 0;
    let totalParentPagu = 0;
    let totalSubPagu = 0;
    let totalRealization = 0;
    let totalSubCount = 0;
    let verifiedSubCount = 0;
    let unscheduledParentCount = 0;
    let unscheduledParentPagu = 0;
    const allSubEntries: Array<{ parent: RKAItem; sub: RKASubItem; month: string; monthIdx: number }> = [];

    rkaList.forEach((item) => {
      if (item.status === 'Ditolak') return;
      const matchYear = selectedYear === 0 || item.year === selectedYear;
      if (!matchYear) return;
      if (selectedStatus !== 'ALL' && item.status !== selectedStatus) return;

      const breakdown = getRkaBudgetBreakdown(item);
      if (selectedBudgetStage !== 'ALL' && breakdown.stage !== selectedBudgetStage) return;

      const accCls = resolveRkaAccountingClassification(
        item,
        masterCategories,
        masterGroupCategories
      );
      const parentCatLower = (item.parentCategory || '').trim().toLowerCase();
      const subCatLower = (item.category || '').trim().toLowerCase();
      const isInvestasi =
        parentCatLower.includes('investasi') ||
        subCatLower.includes('investasi') ||
        (accCls.accountingScope === 'NERACA_ARUS_KAS' && accCls.cashFlowGroup === 'Investasi');
      if (!isInvestasi) return;

      const summary = getParentSummary(item);
      const matchUnit =
        selectedUnitId === 'ALL' ||
        item.unitId === selectedUnitId ||
        item.proposingUnitId === selectedUnitId ||
        summary.children.some((c) => c.locationUnitId === selectedUnitId);
      if (!matchUnit) return;

      parentCount += 1;
      totalParentPagu += item.budgetAmount || 0;

      if (summary.hasChildren) {
        summary.children.forEach((sub) => {
          if (selectedUnitId !== 'ALL' && sub.locationUnitId && sub.locationUnitId !== selectedUnitId && item.unitId !== selectedUnitId) {
            return;
          }
          const m = resolveExecutionMonth({ executionMonth: sub.executionMonth });
          const entry = map.get(m);
          if (!entry) return;
          const alloc = sub.allocatedBudget || 0;
          const real = sub.realizationAmount || 0;
          entry.count += 1;
          entry.pagu += alloc;
          entry.realization += real;
          if (sub.verificationStatus === 'Terverifikasi Keuangan') {
            entry.verifiedCount += 1;
            verifiedSubCount += 1;
          }
          entry.subEntries.push({ parent: item, sub });
          totalSubCount += 1;
          totalSubPagu += alloc;
          totalRealization += real;
          allSubEntries.push({
            parent: item,
            sub,
            month: m,
            monthIdx: FISCAL_MONTHS.indexOf(m as (typeof FISCAL_MONTHS)[number]),
          });
        });
      } else {
        unscheduledParentCount += 1;
        unscheduledParentPagu += item.budgetAmount || 0;
        totalRealization += item.realizationAmount || 0;
      }
    });

    const list = Array.from(map.values()).map((entry) => {
      const actualPct =
        entry.pagu > 0 ? Math.round((entry.realization / entry.pagu) * 1000) / 10 : 0;
      return {
        ...entry,
        remaining: entry.pagu - entry.realization,
        actualPct,
        absorptionPct: Math.min(100, Math.round(actualPct)),
      };
    });

    allSubEntries.sort((a, b) => {
      if (a.monthIdx !== b.monthIdx) return a.monthIdx - b.monthIdx;
      return (a.sub.subCode || '').localeCompare(b.sub.subCode || '');
    });

    const effectiveTotalPagu = totalSubCount > 0 ? totalSubPagu : totalParentPagu;
    const totalRemaining = effectiveTotalPagu - totalRealization;
    const overallActualPct =
      effectiveTotalPagu > 0
        ? Math.round((totalRealization / effectiveTotalPagu) * 1000) / 10
        : 0;
    const maxVal = list.reduce((mx, cur) => Math.max(mx, cur.pagu, cur.realization), 0);
    const peakMonth = list.reduce((best, cur) => (cur.pagu > best.pagu ? cur : best), list[0]);
    const activeMonthsCount = list.filter((m) => m.count > 0).length;

    return {
      list,
      allSubEntries,
      parentCount,
      totalSubCount,
      verifiedSubCount,
      unscheduledParentCount,
      unscheduledParentPagu,
      totalParentPagu,
      totalSubPagu,
      effectiveTotalPagu,
      totalRealization,
      totalRemaining,
      overallActualPct,
      maxVal,
      peakMonth,
      activeMonthsCount,
    };
  }, [
    rkaList,
    subItemsByParentMap,
    selectedYear,
    selectedUnitId,
    selectedStatus,
    selectedBudgetStage,
    masterCategories,
    masterGroupCategories,
  ]);

  const handleSelectInvestasiMonth = (month: string) => {
    const nextMonth = selectedInvestasiMonth === month ? 'ALL' : month;
    setSelectedInvestasiMonth(nextMonth);
    if (nextMonth !== 'ALL') {
      setInvestasiViewMode('RINCIAN');
    }
  };

  const handleJumpToInvestasiDashboard = () => {
    setShowInvestasiDashboard(true);
    setTimeout(() => {
      investasiDashboardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const handleSelectMonthCard = (month: string) => {
    const nextMonth = selectedMonth === month ? 'ALL' : month;
    setSelectedMonth(nextMonth);
    if (nextMonth !== 'ALL') {
      const expandIds: Record<string, boolean> = { ...expandedParentIds };
      const unhideGroups: Record<string, boolean> = { ...hiddenGroupCategories };
      rkaForDashboard.forEach((parent) => {
        const children = subItemsByParentMap.get(parent.id) || [];
        if (children.some((c) => c.executionMonth === nextMonth)) {
          expandIds[parent.id] = true;
          const grpKey = ((parent.parentCategory || '').trim() || 'Tanpa Kategori').toLowerCase();
          unhideGroups[grpKey] = false;
        }
      });
      setExpandedParentIds(expandIds);
      setHiddenGroupCategories(unhideGroups);
    }
  };

  const yearTotalForContext = useMemo(
    () => rkaList.filter((r) => selectedYear === 0 || r.year === selectedYear).length,
    [rkaList, selectedYear]
  );

  const yearRevisions = useMemo(
    () => rkaRevisions.filter((rev) => selectedYear === 0 || rev.year === selectedYear),
    [rkaRevisions, selectedYear]
  );

  const hasActiveFilters =
    selectedEntryType !== 'ALL' ||
    selectedAccountingScope !== 'ALL' ||
    selectedBudgetStage !== 'ALL' ||
    selectedGroupCategory !== 'ALL' ||
    selectedCategory !== 'ALL' ||
    selectedMonth !== 'ALL' ||
    selectedUnitId !== 'ALL' ||
    selectedPriority !== 'ALL' ||
    selectedStatus !== 'ALL' ||
    selectedPkptStatus !== 'ALL' ||
    selectedVerificationFilter !== 'ALL' ||
    searchTerm.trim() !== '';

  const resetAllFilters = () => {
    setSearchTerm('');
    setSelectedEntryType('ALL');
    setSelectedAccountingScope('ALL');
    setSelectedBudgetStage('ALL');
    setSelectedGroupCategory('ALL');
    setSelectedCategory('ALL');
    setSelectedMonth('ALL');
    setSelectedUnitId('ALL');
    setSelectedPriority('ALL');
    setSelectedStatus('ALL');
    setSelectedPkptStatus('ALL');
    setSelectedVerificationFilter('ALL');
  };

  const rkaSummary = useMemo(
    () =>
      computeRkaCrossModuleSummary({
        rkaItems: filteredRka,
        rkaSubItems: subItems,
        pkptList,
        rkaCategories: masterCategories,
        rkaGroupCategories: masterGroupCategories,
        year: selectedYear,
        unitId: 'ALL',
      }),
    [filteredRka, subItems, pkptList, masterCategories, masterGroupCategories, selectedYear]
  );

  const totalSubProgramsCount = filteredRka.reduce(
    (sum, r) => sum + getParentSummary(r).children.length,
    0
  );
  const verifiedProgramsCount = filteredRka.filter(
    (r) => getParentSummary(r).effectiveVerificationStatus === 'Terverifikasi Keuangan'
  ).length;
  const highPriorityCount = filteredRka.filter((r) => r.strategicPriority === 'Tinggi').length;

  // Group filtered Pos Induk items by Kategori (top-level hierarchy)
  const groupedRkaByCategory = useMemo(() => {
    const orderMap = new Map<string, number>();
    masterGroupCategories.forEach((g, idx) => {
      orderMap.set(g.name.trim().toLowerCase(), g.order ?? idx + 1);
    });
    const groups = new Map<string, { categoryName: string; items: RKAItem[] }>();
    filteredRka.forEach((item) => {
      const categoryName = (item.parentCategory || '').trim() || 'Tanpa Kategori';
      const key = categoryName.toLowerCase();
      if (!groups.has(key)) {
        groups.set(key, { categoryName, items: [] });
      }
      groups.get(key)!.items.push(item);
    });
    return Array.from(groups.values()).sort((a, b) => {
      if (a.categoryName === 'Tanpa Kategori') return 1;
      if (b.categoryName === 'Tanpa Kategori') return -1;
      const oa = orderMap.get(a.categoryName.toLowerCase()) ?? 9999;
      const ob = orderMap.get(b.categoryName.toLowerCase()) ?? 9999;
      if (oa !== ob) return oa - ob;
      return a.categoryName.localeCompare(b.categoryName);
    });
  }, [filteredRka, masterGroupCategories]);

  const toggleGroupVisibility = (categoryName: string) => {
    const key = categoryName.toLowerCase();
    setHiddenGroupCategories((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const areAllGroupsHidden =
    groupedRkaByCategory.length > 0 &&
    groupedRkaByCategory.every((g) => Boolean(hiddenGroupCategories[g.categoryName.toLowerCase()]));

  const toggleAllGroupsVisibility = () => {
    if (areAllGroupsHidden) {
      setHiddenGroupCategories({});
    } else {
      const next: Record<string, boolean> = {};
      groupedRkaByCategory.forEach((g) => {
        next[g.categoryName.toLowerCase()] = true;
      });
      setHiddenGroupCategories(next);
    }
  };

  const allExpandableIds = useMemo(
    () => filteredRka.filter((r) => (subItemsByParentMap.get(r.id) || []).length > 0).map((r) => r.id),
    [filteredRka, subItemsByParentMap]
  );
  const areAllExpanded =
    allExpandableIds.length > 0 && allExpandableIds.every((id) => Boolean(expandedParentIds[id]));

  const toggleExpandAll = () => {
    if (areAllExpanded) {
      setExpandedParentIds({});
    } else {
      const next: Record<string, boolean> = {};
      allExpandableIds.forEach((id) => {
        next[id] = true;
      });
      setExpandedParentIds(next);
    }
  };

  const buildSheetRowsByType = (items: RKAItem[]) => {
    const rows: Record<string, unknown>[] = [];
    let rowIdx = 0;

    items.forEach((r) => {
      rowIdx += 1;
      const summary = getParentSummary(r);
      const bd = getRkaBudgetBreakdown(r);
      const cls = resolveRkaAccountingClassification(r, masterCategories, masterGroupCategories);
      const scopeLabel =
        cls.accountingScope === 'NERACA_ARUS_KAS'
          ? 'Non-Laba Rugi (Masuk Neraca & Arus Kas)'
          : 'Masuk Laba Rugi';
      const bsLabel =
        cls.accountingScope === 'NERACA_ARUS_KAS' && cls.balanceSheetGroup
          ? RKA_BALANCE_SHEET_SHORT_LABELS[cls.balanceSheetGroup]
          : 'Laba Rugi';
      const cfLabel = cls.cashFlowGroup;
      const entryLabel = RKA_ENTRY_TYPE_LABELS[resolveRkaEntryType(r)];
      rows.push({
        No: rowIdx,
        Jenis: entryLabel,
        'Perlakuan Laporan': scopeLabel,
        'Pos Neraca': bsLabel,
        'Kelompok Arus Kas': cfLabel,
        Tahap: bd.stage,
        Kategori: (r.parentCategory || '').trim() || 'Tanpa Kategori',
        Tingkat: 'Pos Anggaran Induk',
        Tahun: r.year,
        'Kode Induk': r.code,
        'Kode Program': r.code,
        'Unit Kerja / Pengusul': r.proposingUnitName || r.unitName,
        'Unit Lokasi (Unit Pelayanan)': '-',
        'Nama Program / Sub-Program': r.programName,
        'Bidang / Kategori Program': r.category,
        'Volume & Satuan': r.volume ? `${r.volume} ${r.unitMeasure || ''}`.trim() : '-',
        'Output Target': r.targetOutput || '-',
        'Sumber Dana': r.fundingSource || '-',
        'RKA Murni (Rp)': bd.murniBudget,
        'Perubahan (+/- Rp)': bd.changeAmount,
        'Pagu / Target Efektif (Rp)': bd.effectiveBudget,
        'Realisasi (Rp)': summary.effectiveRealization,
        'Tanggal Realisasi': formatDateId(summary.latestRealizationDate),
        'Status Verifikasi Keuangan': summary.hasChildren
          ? `${summary.effectiveVerificationStatus} (${summary.verifiedCount}/${summary.children.length})`
          : summary.effectiveVerificationStatus,
        'Tanggal Verifikasi': formatDateId(summary.latestVerificationDate),
        'Diverifikasi Oleh': summary.latestVerifiedBy || '-',
        'Waktu Pelaksanaan': formatParentScheduleLabel(r, summary.children),
        'Prioritas Strategis': r.strategicPriority,
        'Bobot Materialitas RKA': calculateRkaWeightScore(bd.effectiveBudget, r.strategicPriority),
        Status: r.status,
        'Cakupan PKPT Sub-Program': `${summary.linkedSubCount}/${summary.children.length} Sub Masuk PKPT`,
      });

      summary.children.forEach((sub) => {
        rowIdx += 1;
        const subBd = getSubBudgetBreakdown(sub);
        const subEntryLabel =
          resolveSubEntryType(sub, r) === 'PENDAPATAN' ? 'Sub: Pendapatan' : 'Sub: Pengeluaran';
        const linkedSubPkpt = linkedPkptSubMap.get(sub.id);
        rows.push({
          No: rowIdx,
          Jenis: subEntryLabel,
          'Perlakuan Laporan': scopeLabel,
          'Pos Neraca': bsLabel,
          'Kelompok Arus Kas': cfLabel,
          Tahap: subBd.stage,
          Kategori: (r.parentCategory || '').trim() || 'Tanpa Kategori',
          Tingkat: 'Sub-Program Kerja',
          Tahun: sub.year,
          'Kode Induk': r.code,
          'Kode Program': sub.subCode,
          'Unit Kerja / Pengusul': r.proposingUnitName || r.unitName,
          'Unit Lokasi (Unit Pelayanan)': sub.locationUnitName
            ? sub.locationName && !sub.locationUnitName.toLowerCase().includes(sub.locationName.toLowerCase())
              ? `${sub.locationUnitName} (${sub.locationName})`
              : sub.locationUnitName
            : '-',
          'Nama Program / Sub-Program': `   └ ${sub.programName}`,
          'Bidang / Kategori Program': r.category,
          'Volume & Satuan': sub.volume ? `${sub.volume} ${sub.unitMeasure || ''}`.trim() : '-',
          'Output Target': sub.targetOutput || '-',
          'Sumber Dana': r.fundingSource || '-',
          'RKA Murni (Rp)': subBd.murniBudget,
          'Perubahan (+/- Rp)': subBd.changeAmount,
          'Pagu / Target Efektif (Rp)': subBd.effectiveBudget,
          'Realisasi (Rp)': sub.realizationAmount || 0,
          'Tanggal Realisasi': formatDateId(sub.realizationDate),
          'Status Verifikasi Keuangan': sub.verificationStatus || 'Menunggu Verifikasi',
          'Tanggal Verifikasi': formatDateId(sub.verifiedAt),
          'Diverifikasi Oleh': sub.verifiedBy || '-',
          'Waktu Pelaksanaan': `${sub.executionMonth} ${sub.year}`,
          'Prioritas Strategis': r.strategicPriority,
          'Bobot Materialitas RKA': '-',
          Status: sub.status,
          'Cakupan PKPT Sub-Program': linkedSubPkpt ? `Sudah Masuk PKPT (${linkedSubPkpt.priorityScore})` : 'Belum Dijadwalkan',
        });
      });
    });

    return rows;
  };

  const exportToExcel = () => {
    const wb = XLSX.utils.book_new();

    const summaryRows = [
      {
        Indikator: 'Target Pendapatan RKA — Total',
        'RKA Murni (Rp)': rkaSummary.pendapatan.murniTarget,
        'Perubahan (+/- Rp)': rkaSummary.pendapatan.changeDelta,
        'Setelah Perubahan (Rp)': rkaSummary.pendapatan.effectiveTarget,
        'Realisasi (Rp)': rkaSummary.pendapatan.realization,
        'Capaian / Serapan (%)': `${rkaSummary.pendapatan.achievementPct}%`,
      },
      {
        Indikator: 'Pagu Belanja / Pengeluaran RKA — Total',
        'RKA Murni (Rp)': rkaSummary.belanja.murniBudget,
        'Perubahan (+/- Rp)': rkaSummary.belanja.changeDelta,
        'Setelah Perubahan (Rp)': rkaSummary.belanja.effectiveBudget,
        'Realisasi (Rp)': rkaSummary.belanja.realization,
        'Capaian / Serapan (%)': `${rkaSummary.belanja.absorptionPct}%`,
      },
      {
        Indikator: 'Proyeksi Laba / (Rugi) RKA (Khusus Kategori Laba Rugi)',
        'RKA Murni (Rp)': rkaSummary.labaRugi.proyeksiMurni,
        'Perubahan (+/- Rp)': rkaSummary.labaRugi.proyeksiEfektif - rkaSummary.labaRugi.proyeksiMurni,
        'Setelah Perubahan (Rp)': rkaSummary.labaRugi.proyeksiEfektif,
        'Realisasi (Rp)': rkaSummary.labaRugi.realizedLabaRugi,
        'Capaian / Serapan (%)': '-',
      },
      {
        Indikator: 'Pos Non-Laba Rugi (Dikecualikan dari Laba/Rugi → Masuk Neraca & Arus Kas)',
        'RKA Murni (Rp)': rkaSummary.neracaArusKas.penerimaanMurni - rkaSummary.neracaArusKas.pengeluaranMurni,
        'Perubahan (+/- Rp)': rkaSummary.neracaArusKas.netCashImpactPlan - (rkaSummary.neracaArusKas.penerimaanMurni - rkaSummary.neracaArusKas.pengeluaranMurni),
        'Setelah Perubahan (Rp)': rkaSummary.neracaArusKas.netCashImpactPlan,
        'Realisasi (Rp)': rkaSummary.neracaArusKas.netCashImpactRealized,
        'Capaian / Serapan (%)': `${rkaSummary.neracaArusKas.programCount} Pos`,
      },
      {
        Indikator: '  • Pos Non-Laba Rugi — Pengeluaran (Investasi Aset / Pelunasan Kewajiban)',
        'RKA Murni (Rp)': rkaSummary.neracaArusKas.pengeluaranMurni,
        'Perubahan (+/- Rp)': rkaSummary.neracaArusKas.pengeluaranEfektif - rkaSummary.neracaArusKas.pengeluaranMurni,
        'Setelah Perubahan (Rp)': rkaSummary.neracaArusKas.pengeluaranEfektif,
        'Realisasi (Rp)': rkaSummary.neracaArusKas.pengeluaranRealized,
        'Capaian / Serapan (%)': '-',
      },
      {
        Indikator: '  • Pos Non-Laba Rugi — Penerimaan (Pendanaan / Modal / Pinjaman)',
        'RKA Murni (Rp)': rkaSummary.neracaArusKas.penerimaanMurni,
        'Perubahan (+/- Rp)': rkaSummary.neracaArusKas.penerimaanEfektif - rkaSummary.neracaArusKas.penerimaanMurni,
        'Setelah Perubahan (Rp)': rkaSummary.neracaArusKas.penerimaanEfektif,
        'Realisasi (Rp)': rkaSummary.neracaArusKas.penerimaanRealized,
        'Capaian / Serapan (%)': '-',
      },
      {
        Indikator: 'Pos Tidak Masuk Belanja & Pendapatan (Non-Belanja / Non-Pendapatan)',
        'RKA Murni (Rp)': rkaSummary.nonPendapatanBelanja.murniTotal,
        'Perubahan (+/- Rp)': rkaSummary.nonPendapatanBelanja.changeDelta,
        'Setelah Perubahan (Rp)': rkaSummary.nonPendapatanBelanja.effectiveTotal,
        'Realisasi (Rp)': rkaSummary.nonPendapatanBelanja.realization,
        'Capaian / Serapan (%)': `${rkaSummary.nonPendapatanBelanja.programCount} Pos · ${rkaSummary.nonPendapatanBelanja.subCount} Sub`,
      },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Ringkasan_RKA');

    const revItems = filteredRka.filter((r) => resolveRkaEntryType(r) === 'PENDAPATAN');
    const expItems = filteredRka.filter((r) => resolveRkaEntryType(r) === 'BELANJA');
    const nonPbItems = filteredRka.filter(
      (r) => resolveRkaEntryType(r) === 'NON_PENDAPATAN_BELANJA'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(buildSheetRowsByType(revItems)),
      'Pendapatan_Penghasil_Uang'
    );
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(buildSheetRowsByType(expItems)),
      'Belanja_Program_Kerja'
    );
    if (nonPbItems.length > 0) {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(buildSheetRowsByType(nonPbItems)),
        'Non_Belanja_Pendapatan'
      );
    }

    const revLogRows = yearRevisions.map((rev, idx) => ({
      No: idx + 1,
      Tanggal: formatDateId(rev.revisionDate),
      Kode: rev.subCode || rev.rkaCode,
      Tingkat: rev.level,
      Jenis:
        rev.level === 'SUB'
          ? rev.entryType === 'PENDAPATAN'
            ? 'Sub: Pendapatan'
            : 'Sub: Pengeluaran'
          : RKA_ENTRY_TYPE_SHORT_LABELS[rev.entryType] || rev.entryType,
      Program: rev.programName,
      'Revisi Ke': rev.revisionNumber,
      'Nilai Semula (Rp)': rev.oldBudget,
      'Nilai Menjadi (Rp)': rev.newBudget,
      'Selisih (+/- Rp)': rev.deltaBudget,
      Alasan: rev.reason,
      'Oleh Pejabat': rev.actorName,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(revLogRows), 'Riwayat_Perubahan_RKA');

    XLSX.writeFile(wb, `RKA_Tirta_Saiyo_${selectedYear === 0 ? 'Semua' : selectedYear}.xlsx`);
  };

  // Ensure editing category stays visible in dropdown even if deleted from master later
  const modalCategoryOptions = useMemo(() => {
    if (
      editingItem &&
      editingItem.category &&
      !categoryOptions.some(
        (c) => c.toLowerCase() === editingItem.category.trim().toLowerCase()
      )
    ) {
      return [...categoryOptions, editingItem.category.trim()];
    }
    return categoryOptions;
  }, [categoryOptions, editingItem]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Wallet className="w-5 h-5 text-emerald-700" />
            <span>{getFeatureLabel('rka', 'Rencana Kerja dan Anggaran (RKA Manual) & Pengaruh PKPT')}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pengelolaan RKA lengkap: Program Penghasil Uang (Pendapatan), Program Kerja (Belanja) &amp; Usulan Unit, RKA Perubahan, serta penarikan Sub-Program ke PKPT
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowRevisionsPanel((prev) => !prev)}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showRevisionsPanel
                ? 'bg-amber-50 text-amber-900 border-amber-300'
                : 'bg-white text-slate-700 hover:bg-slate-100 border-slate-300'
            }`}
          >
            <FileClock className="w-3.5 h-3.5 text-amber-700" />
            <span>Riwayat Perubahan ({yearRevisions.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setIsPrintModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-emerald-700" />
            <span>Cetak RKA</span>
          </button>

          <button
            type="button"
            onClick={exportToExcel}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-700" />
            <span>Ekspor Excel</span>
          </button>

          {isSuperUser && (
            <button
              type="button"
              onClick={() => setIsCategoryModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              title="Tambah, edit, atau hapus daftar Bidang / Kategori Program RKA"
            >
              <Tags className="w-3.5 h-3.5 text-emerald-700" />
              <span>Kelola Bidang / Kategori</span>
            </button>
          )}

          {canAddPendapatan && (
            <button
              type="button"
              onClick={() => openAddModal('PENDAPATAN')}
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Program Pendapatan</span>
            </button>
          )}

          {canManage ? (
            <button
              type="button"
              onClick={() => openAddModal('BELANJA')}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Input RKA Manual</span>
            </button>
          ) : (
            canAjukanUsulan && (
              <button
                type="button"
                onClick={() => openAddModal('BELANJA')}
                className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Ajukan Usulan Unit</span>
              </button>
            )
          )}
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {feedbackBanner && (
        <div
          className={`px-4 py-3 rounded-xl border flex items-center justify-between gap-3 text-xs ${
            feedbackBanner.type === 'error'
              ? 'bg-rose-50 border-rose-300 text-rose-900'
              : feedbackBanner.type === 'info'
              ? 'bg-amber-50 border-amber-300 text-amber-900'
              : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}
        >
          <div className="flex items-center gap-2 font-medium">
            {feedbackBanner.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-700" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
            )}
            <span>{feedbackBanner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-slate-500 hover:text-slate-800 font-bold px-1.5 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Info Banner: Alur RKA Menyeluruh & Sub-Program PKPT */}
      <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
            {isBidangKeuangan ? (
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
            ) : (
              <TrendingUp className="w-4 h-4 text-emerald-700" />
            )}
            <span>
              {isBidangKeuangan
                ? 'Portal Realisasi, Verifikasi & Perubahan Anggaran (Bidang Keuangan)'
                : 'RKA Pendapatan & Belanja, Usulan Unit, RKA Perubahan & Penarikan Sub-Program ke PKPT'}
            </span>
          </p>
          <p className="text-[11px] text-emerald-900 leading-relaxed">
            Setiap unit dapat mengajukan <strong>Usulan Program Kerja (Belanja)</strong> maupun{' '}
            <strong>Program Penghasil Uang (Pendapatan)</strong> beserta volume &amp; satuan. Penyesuaian anggaran tahun berjalan dicatat melalui tombol{' '}
            <strong>Perubahan</strong> (Adendum Murni → Perubahan). Objek yang ditarik ke <strong>PKPT Berbasis Risiko</strong> adalah rincian{' '}
            <strong>Sub-Program</strong> (bukan Pos Induk).
          </p>
          {isAuditeeRole && (!canAddPendapatan || !canAjukanUsulan) && (
            <p className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-1.5">
              Catatan Akses Unit Kerja: Fitur{' '}
              {!canAddPendapatan && !canAjukanUsulan
                ? 'Tambah Program Pendapatan dan Ajukan Usulan Unit'
                : !canAddPendapatan
                ? 'Tambah Program Pendapatan'
                : 'Ajukan Usulan Unit'}{' '}
              saat ini dinonaktifkan sementara sampai diizinkan kembali oleh Super User.
            </p>
          )}
        </div>
      </div>

      {/* KPI Summary Cards (Separated Pendapatan vs Belanja vs Surplus/(Defisit) vs Sub-Program PKPT) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 bg-white rounded-xl border border-slate-200">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-500">
              Target Pendapatan (Penghasil Uang)
            </span>
            <span className="text-[10px] font-mono font-bold text-teal-800 bg-teal-50 border border-teal-200 px-1.5 py-0.5 rounded-sm">
              {rkaSummary.pendapatan.programCount} Pos · {rkaSummary.pendapatan.subCount} Sub
            </span>
          </div>
          <p className="text-xl font-extrabold text-teal-800 mt-1.5 font-mono tabular-nums">
            Rp {rkaSummary.pendapatan.effectiveTarget.toLocaleString('id-ID')}
          </p>
          <div className="mt-1 space-y-0.5 text-[10px] font-mono tabular-nums">
            <p className="text-slate-600">
              Realisasi: Rp {rkaSummary.pendapatan.realization.toLocaleString('id-ID')} (
              {rkaSummary.pendapatan.achievementPct}%)
            </p>
            {rkaSummary.pendapatan.perubahanCount > 0 && (
              <p className="text-amber-700">
                Murni: Rp {rkaSummary.pendapatan.murniTarget.toLocaleString('id-ID')} (
                {rkaSummary.pendapatan.changeDelta >= 0 ? '+' : ''}
                {rkaSummary.pendapatan.changeDelta.toLocaleString('id-ID')})
              </p>
            )}
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-slate-200">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-500">
              Pagu Belanja (Program Kerja)
            </span>
            <span className="text-[10px] font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-sm">
              {rkaSummary.belanja.programCount} Pos · {rkaSummary.belanja.subCount} Sub
            </span>
          </div>
          <p className="text-xl font-extrabold text-slate-900 mt-1.5 font-mono tabular-nums">
            Rp {rkaSummary.belanja.effectiveBudget.toLocaleString('id-ID')}
          </p>
          <div className="mt-1 space-y-0.5 text-[10px] font-mono tabular-nums">
            <p className="text-slate-600">
              Serapan: Rp {rkaSummary.belanja.realization.toLocaleString('id-ID')} (
              {rkaSummary.belanja.absorptionPct}%)
            </p>
            {rkaSummary.belanja.perubahanCount > 0 && (
              <p className="text-amber-700">
                Murni: Rp {rkaSummary.belanja.murniBudget.toLocaleString('id-ID')} (
                {rkaSummary.belanja.changeDelta >= 0 ? '+' : ''}
                {rkaSummary.belanja.changeDelta.toLocaleString('id-ID')})
              </p>
            )}
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-slate-200">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-500">
              Proyeksi Laba / (Rugi) RKA
            </span>
            {rkaSummary.proposals.usulanCount > 0 && (
              <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-sm tabular-nums">
                {rkaSummary.proposals.usulanCount} Usulan
              </span>
            )}
          </div>
          <p
            className={`text-xl font-extrabold mt-1.5 font-mono tabular-nums ${
              rkaSummary.labaRugi.proyeksiEfektif >= 0 ? 'text-emerald-800' : 'text-rose-700'
            }`}
          >
            {rkaSummary.labaRugi.proyeksiEfektif < 0 ? '(' : ''}
            Rp {Math.abs(rkaSummary.labaRugi.proyeksiEfektif).toLocaleString('id-ID')}
            {rkaSummary.labaRugi.proyeksiEfektif < 0 ? ')' : ''}
          </p>
          <div className="mt-1 space-y-0.5 text-[10px] text-slate-500 font-mono tabular-nums">
            <p>
              Realisasi L/R:{' '}
              {rkaSummary.labaRugi.realizedLabaRugi < 0 ? '-' : ''}Rp{' '}
              {Math.abs(rkaSummary.labaRugi.realizedLabaRugi).toLocaleString('id-ID')}
            </p>
            {rkaSummary.neracaArusKas.programCount > 0 ? (
              <p className="font-sans text-indigo-800 font-semibold">
                Non-Laba Rugi ({rkaSummary.neracaArusKas.programCount} Pos → Neraca &amp; Arus Kas): Rp{' '}
                {(
                  rkaSummary.neracaArusKas.pengeluaranEfektif +
                  rkaSummary.neracaArusKas.penerimaanEfektif
                ).toLocaleString('id-ID')}
              </p>
            ) : (
              <p className="font-sans">
                Verifikasi: {verifiedProgramsCount}/{filteredRka.length} · {highPriorityCount} prioritas tinggi
              </p>
            )}
          </div>
        </div>

        <div className="p-4 bg-white rounded-xl border border-slate-200">
          <span className="text-[11px] font-semibold text-slate-500">
            Cakupan Sub-Program Masuk PKPT
          </span>
          <p className="text-2xl font-extrabold text-slate-900 mt-1.5 font-mono tabular-nums">
            {rkaSummary.pkptCoverage.linkedSubProgramsCount} /{' '}
            {rkaSummary.pkptCoverage.totalSubPrograms}
          </p>
          <span className="text-[10px] text-emerald-700 font-semibold block mt-1 tabular-nums">
            {rkaSummary.pkptCoverage.coveragePct}% Sub-Program Terjadwal di PKPT
          </span>
          {rkaSummary.proposals.ditolakCount > 0 && (
            <span className="text-[10px] text-rose-700 block tabular-nums">
              {rkaSummary.proposals.ditolakCount} usulan ditolak (dikecualikan dari pagu)
            </span>
          )}
        </div>
      </div>

      {/* Ringkasan Pos Tidak Masuk Belanja & Pendapatan (jika ada) */}
      {rkaSummary.nonPendapatanBelanja.programCount > 0 && (
        <div className="px-4 py-3 bg-indigo-50/70 border border-indigo-200 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs">
          <div className="space-y-0.5">
            <p className="font-bold text-indigo-950">
              Pos Tidak Masuk Belanja &amp; Pendapatan ({rkaSummary.nonPendapatanBelanja.programCount} Pos Induk ·{' '}
              {rkaSummary.nonPendapatanBelanja.subCount} Sub-Program)
            </p>
            <p className="text-[11px] text-indigo-900">
              Dikecualikan dari Total Target Pendapatan, Total Pagu Belanja, maupun Laba Rugi Perusahaan — dicatat langsung ke Neraca &amp; Arus Kas.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-[11px] shrink-0">
            <div>
              <span className="text-indigo-700 block text-[10px] font-sans">Total Nilai Pos</span>
              <strong className="text-indigo-950">
                Rp {rkaSummary.nonPendapatanBelanja.effectiveTotal.toLocaleString('id-ID')}
              </strong>
            </div>
            <div>
              <span className="text-teal-700 block text-[10px] font-sans">Sub Pendapatan</span>
              <strong className="text-teal-800">
                Rp {rkaSummary.nonPendapatanBelanja.subPendapatanPlan.toLocaleString('id-ID')}
              </strong>
            </div>
            <div>
              <span className="text-emerald-700 block text-[10px] font-sans">Sub Pengeluaran</span>
              <strong className="text-emerald-900">
                Rp {rkaSummary.nonPendapatanBelanja.subPengeluaranPlan.toLocaleString('id-ID')}
              </strong>
            </div>
            <div>
              <span className="text-slate-600 block text-[10px] font-sans">Realisasi</span>
              <strong className="text-slate-900">
                Rp {rkaSummary.nonPendapatanBelanja.realization.toLocaleString('id-ID')}
              </strong>
            </div>
          </div>
        </div>
      )}

      {/* Collapsible Panel Riwayat RKA Perubahan (Adendum) */}
      {showRevisionsPanel && (
        <div className="bg-white rounded-xl border border-amber-300 overflow-hidden">
          <div className="px-5 py-3 bg-amber-50 border-b border-amber-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
              <FileClock className="w-4 h-4 text-amber-700" />
              <span>
                Jejak Adendum RKA Perubahan ({yearRevisions.length} Catatan{' '}
                {selectedYear === 0 ? 'Semua Tahun' : `TA ${selectedYear}`})
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowRevisionsPanel(false)}
              className="text-xs font-semibold text-amber-900 hover:underline cursor-pointer"
            >
              Tutup
            </button>
          </div>
          {yearRevisions.length === 0 ? (
            <p className="p-5 text-xs text-slate-500 text-center">
              Belum ada catatan RKA Perubahan pada tahun anggaran ini.
            </p>
          ) : (
            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0">
                  <tr>
                    <th className="py-2.5 px-4">Tanggal</th>
                    <th className="py-2.5 px-4">Kode &amp; Tingkat</th>
                    <th className="py-2.5 px-4">Nama Program / Sub-Program</th>
                    <th className="py-2.5 px-4 text-right">Nilai Semula</th>
                    <th className="py-2.5 px-4 text-right">Menjadi</th>
                    <th className="py-2.5 px-4 text-right">Selisih (+/-)</th>
                    <th className="py-2.5 px-4">Alasan &amp; Pejabat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {yearRevisions.map((rev) => (
                    <tr key={rev.id} className="hover:bg-slate-50">
                      <td className="py-2 px-4 font-mono text-[11px] whitespace-nowrap">
                        {formatDateId(rev.revisionDate)}
                      </td>
                      <td className="py-2 px-4 whitespace-nowrap">
                        <span className="font-mono font-bold text-slate-900 block">
                          {rev.subCode || rev.rkaCode}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {rev.level} · Rev #{rev.revisionNumber} · {rev.entryType}
                        </span>
                      </td>
                      <td className="py-2 px-4 font-medium text-slate-800">{rev.programName}</td>
                      <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        Rp {rev.oldBudget.toLocaleString('id-ID')}
                      </td>
                      <td className="py-2 px-4 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                        Rp {rev.newBudget.toLocaleString('id-ID')}
                      </td>
                      <td
                        className={`py-2 px-4 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                          rev.deltaBudget >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {rev.deltaBudget >= 0 ? '+' : '-'}Rp{' '}
                        {Math.abs(rev.deltaBudget).toLocaleString('id-ID')}
                      </td>
                      <td className="py-2 px-4 text-[11px] text-slate-600">
                        <p className="text-slate-800">{rev.reason}</p>
                        <p className="text-[10px] text-slate-400">Oleh: {rev.actorName}</p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Dashboard Bulanan (12 Bulan) */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>Dashboard Bulanan (Januari – Desember {selectedYear === 0 ? 'Semua Tahun' : selectedYear})</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Bulan Berjalan: <strong className="text-emerald-800">{currentCalendarMonth}</strong>
              {' · '}
              {monthlyStats.activeMonthsCount}/12 bulan terdapat sub-program
              {monthlyStats.peakMonth && monthlyStats.peakMonth.budget > 0 && (
                <>
                  {' · '}
                  Aktivitas anggaran tertinggi:{' '}
                  <strong className="text-slate-800">
                    {monthlyStats.peakMonth.month} (Belanja Rp{' '}
                    {monthlyStats.peakMonth.expBudget.toLocaleString('id-ID')} · Pendapatan Rp{' '}
                    {monthlyStats.peakMonth.revBudget.toLocaleString('id-ID')})
                  </strong>
                </>
              )}
              {monthlyStats.unscheduledParentCount > 0 && (
                <>
                  {' · '}
                  <span className="text-amber-700 font-medium">
                    {monthlyStats.unscheduledParentCount} pos induk belum memiliki sub-program
                  </span>
                </>
              )}
              {monthlyStats.overAllocatedParentCount > 0 && (
                <>
                  {' · '}
                  <span className="text-rose-700 font-semibold">
                    {monthlyStats.overAllocatedParentCount} pos induk memiliki total sub-program melebihi pagu induk (harap sesuaikan)
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {selectedMonth !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedMonth('ALL')}
                className="px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Tampilkan Semua Bulan
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowMonthlyDashboard((prev) => !prev)}
              className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{showMonthlyDashboard ? 'Tutup Grafik' : 'Buka Dashboard Bulan'}</span>
              {showMonthlyDashboard ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {showMonthlyDashboard && (
          <div className="p-5 space-y-5">
            {/* 12-Month Visual Comparison Bars (Pendapatan vs Belanja) */}
            <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="text-[11px] font-semibold text-slate-600">
                  Distribusi Target Pendapatan &amp; Alokasi Belanja Sub-Program per Bulan (klik bulan untuk memfilter)
                </span>
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-teal-500" />
                    Pendapatan
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-200 border border-emerald-400" />
                    Pagu Belanja
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-emerald-700" />
                    Realisasi Belanja
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-6 sm:grid-cols-12 gap-2 items-end h-36 pt-3">
                {monthlyStats.list.map((m) => {
                  const revHeightPct =
                    monthlyStats.maxBudget > 0 && m.revBudget > 0
                      ? Math.max(8, Math.round((m.revBudget / monthlyStats.maxBudget) * 100))
                      : 0;
                  const expBudgetHeightPct =
                    monthlyStats.maxBudget > 0 && m.expBudget > 0
                      ? Math.max(8, Math.round((m.expBudget / monthlyStats.maxBudget) * 100))
                      : 4;
                  const expRealHeightPct =
                    monthlyStats.maxBudget > 0 && m.expRealization > 0
                      ? Math.max(6, Math.round((m.expRealization / monthlyStats.maxBudget) * 100))
                      : 0;
                  const isSelected = selectedMonth === m.month;
                  const isCurrent = m.month === currentCalendarMonth;

                  return (
                    <button
                      key={m.month}
                      type="button"
                      onClick={() => handleSelectMonthCard(m.month)}
                      title={`${m.month}: ${m.count} sub-program | Pendapatan Rp ${m.revBudget.toLocaleString('id-ID')} | Belanja Rp ${m.expBudget.toLocaleString('id-ID')} (Realisasi Rp ${m.expRealization.toLocaleString('id-ID')})`}
                      className={`group flex flex-col items-center h-full justify-end rounded-lg p-1 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-100/80 ring-1 ring-emerald-600'
                          : isCurrent
                          ? 'bg-amber-50/70 ring-1 ring-amber-300'
                          : 'hover:bg-white'
                      }`}
                    >
                      <span className="text-[10px] font-mono font-semibold text-slate-500 mb-1 tabular-nums">
                        {m.count > 0 ? m.count : '-'}
                      </span>
                      <div className="w-full max-w-[30px] h-20 flex items-end justify-center gap-0.5">
                        <div
                          className="w-1/3 rounded-t-xs bg-teal-500 transition-all"
                          style={{ height: `${revHeightPct}%` }}
                        />
                        <div
                          className={`w-1/3 rounded-t-xs transition-all ${
                            m.expBudget > 0
                              ? isSelected
                                ? 'bg-emerald-500'
                                : 'bg-emerald-200 group-hover:bg-emerald-300'
                              : 'bg-slate-200'
                          }`}
                          style={{ height: `${expBudgetHeightPct}%` }}
                        />
                        <div
                          className="w-1/3 rounded-t-xs bg-emerald-700 transition-all"
                          style={{ height: `${expRealHeightPct}%` }}
                        />
                      </div>
                      <span
                        className={`mt-1.5 text-[10px] font-bold ${
                          isSelected
                            ? 'text-emerald-900'
                            : isCurrent
                            ? 'text-amber-800'
                            : 'text-slate-600'
                        }`}
                      >
                        {m.shortMonth}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 12-Month Breakdown Grid (Sub-Program Counts) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2.5">
              {monthlyStats.list.map((m) => {
                const isSelected = selectedMonth === m.month;
                const isCurrent = m.month === currentCalendarMonth;

                return (
                  <button
                    key={m.month}
                    type="button"
                    onClick={() => handleSelectMonthCard(m.month)}
                    className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50 border-emerald-600 ring-1 ring-emerald-600'
                        : isCurrent
                        ? 'bg-amber-50/50 border-amber-300 hover:border-amber-400'
                        : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold text-slate-900 truncate">{m.month}</span>
                      {isCurrent && (
                        <span className="text-[9px] font-bold text-amber-800 uppercase tracking-wide shrink-0">
                          Berjalan
                        </span>
                      )}
                    </div>
                    <div className="mt-1 space-y-0.5 text-[10px] font-mono tabular-nums">
                      <p className="font-bold text-emerald-800 truncate">
                        B: Rp {m.expBudget.toLocaleString('id-ID')}
                      </p>
                      <p className="font-semibold text-teal-700 truncate">
                        P: Rp {m.revBudget.toLocaleString('id-ID')}
                      </p>
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-slate-500 mt-1 tabular-nums">
                      <span>{m.count} sub-program</span>
                      <span className="font-mono font-semibold text-slate-700">{m.absorptionPct}%</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          m.absorptionPct >= 75
                            ? 'bg-emerald-600'
                            : m.absorptionPct > 0
                            ? 'bg-amber-500'
                            : 'bg-slate-200'
                        }`}
                        style={{ width: `${m.absorptionPct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Dashboard Bulanan Khusus Sub-Program Kategori Investasi */}
      {investasiMonthlyStats.parentCount > 0 && (
        <div
          ref={investasiDashboardRef}
          className="bg-white rounded-xl border border-indigo-200 overflow-hidden"
        >
          <div className="px-5 py-4 border-b border-indigo-100 bg-indigo-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-indigo-700 shrink-0" />
                <span>
                  Dashboard Bulanan Sub-Program — Kategori Investasi (Januari – Desember{' '}
                  {selectedYear === 0 ? 'Semua Tahun' : selectedYear})
                </span>
              </h3>
              <p className="text-[11px] text-slate-600 mt-0.5">
                <strong className="text-indigo-900">{investasiMonthlyStats.parentCount} Pos Induk</strong>
                {' · '}
                <strong className="text-slate-800">{investasiMonthlyStats.totalSubCount} Sub-Program</strong>
                {' · '}
                {investasiMonthlyStats.activeMonthsCount}/12 bulan terjadwal
                {investasiMonthlyStats.peakMonth && investasiMonthlyStats.peakMonth.pagu > 0 && (
                  <>
                    {' · '}
                    Puncak jadwal:{' '}
                    <strong className="text-indigo-900">
                      {investasiMonthlyStats.peakMonth.month} (Pagu Rp{' '}
                      {investasiMonthlyStats.peakMonth.pagu.toLocaleString('id-ID')})
                    </strong>
                  </>
                )}
                {investasiMonthlyStats.unscheduledParentCount > 0 && (
                  <>
                    {' · '}
                    <span className="text-amber-700 font-medium">
                      {investasiMonthlyStats.unscheduledParentCount} pos induk belum memiliki sub-program
                    </span>
                  </>
                )}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {selectedInvestasiMonth !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setSelectedInvestasiMonth('ALL')}
                  className="px-2.5 py-1.5 text-[11px] font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Semua Bulan (12)
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowInvestasiDashboard((prev) => !prev)}
                className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{showInvestasiDashboard ? 'Tutup Dashboard' : 'Buka Dashboard Investasi'}</span>
                {showInvestasiDashboard ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {showInvestasiDashboard && (
            <div>
              {/* 4-Column KPI Strip (Hairline Dividers, Tabular Figures) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200">
                <div className="px-5 py-3.5">
                  <p className="text-[11px] font-medium text-slate-500">Total Pagu Sub-Program Investasi</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-indigo-950 mt-0.5">
                    Rp {investasiMonthlyStats.totalSubPagu.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    Pagu Induk: Rp {investasiMonthlyStats.totalParentPagu.toLocaleString('id-ID')} ·{' '}
                    {investasiMonthlyStats.totalSubCount} sub-program
                  </p>
                </div>

                <div className="px-5 py-3.5">
                  <p className="text-[11px] font-medium text-slate-500">Total Realisasi Investasi</p>
                  <p className="text-lg font-bold font-mono tabular-nums text-emerald-800 mt-0.5">
                    Rp {investasiMonthlyStats.totalRealization.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    Serapan {investasiMonthlyStats.overallActualPct.toFixed(1)}% ·{' '}
                    {investasiMonthlyStats.verifiedSubCount} terverifikasi keuangan
                  </p>
                </div>

                <div className="px-5 py-3.5">
                  <p className="text-[11px] font-medium text-slate-500">Sisa Pagu Investasi</p>
                  <p
                    className={`text-lg font-bold font-mono tabular-nums mt-0.5 ${
                      investasiMonthlyStats.totalRemaining < 0 ? 'text-rose-700' : 'text-slate-900'
                    }`}
                  >
                    Rp {investasiMonthlyStats.totalRemaining.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {investasiMonthlyStats.totalRemaining < 0
                      ? 'Melebihi pagu sub-program'
                      : 'Tersedia · Masuk Neraca & Arus Kas'}
                  </p>
                </div>

                <div className="px-5 py-3.5">
                  <p className="text-[11px] font-medium text-slate-500">Puncak Jadwal Bulanan</p>
                  <p className="text-lg font-bold text-slate-900 mt-0.5 truncate">
                    {investasiMonthlyStats.peakMonth && investasiMonthlyStats.peakMonth.pagu > 0
                      ? investasiMonthlyStats.peakMonth.month
                      : '-'}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums truncate">
                    {investasiMonthlyStats.peakMonth && investasiMonthlyStats.peakMonth.pagu > 0
                      ? `Rp ${investasiMonthlyStats.peakMonth.pagu.toLocaleString('id-ID')} · ${investasiMonthlyStats.peakMonth.count} sub`
                      : 'Belum ada jadwal sub-program'}
                  </p>
                </div>
              </div>

              <div className="p-5 space-y-5">
                {/* 12-Month Dual Bar Chart (Pagu vs Realisasi Investasi) */}
                <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] font-semibold text-slate-700">
                      Perbandingan Pagu &amp; Realisasi Sub-Program Investasi per Bulan (klik bulan untuk lihat rincian)
                    </span>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-indigo-200 border border-indigo-400" />
                        Pagu Sub-Program
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-indigo-700" />
                        Realisasi
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-6 sm:grid-cols-12 gap-2 items-end h-36 pt-3">
                    {investasiMonthlyStats.list.map((m) => {
                      const paguHeightPct =
                        investasiMonthlyStats.maxVal > 0 && m.pagu > 0
                          ? Math.max(8, Math.round((m.pagu / investasiMonthlyStats.maxVal) * 100))
                          : 4;
                      const realHeightPct =
                        investasiMonthlyStats.maxVal > 0 && m.realization > 0
                          ? Math.max(6, Math.round((m.realization / investasiMonthlyStats.maxVal) * 100))
                          : 0;
                      const isSelected = selectedInvestasiMonth === m.month;
                      const isCurrent = m.month === currentCalendarMonth;

                      return (
                        <button
                          key={m.month}
                          type="button"
                          onClick={() => handleSelectInvestasiMonth(m.month)}
                          title={`${m.month}: ${m.count} sub-program | Pagu Rp ${m.pagu.toLocaleString('id-ID')} | Realisasi Rp ${m.realization.toLocaleString('id-ID')} (${m.actualPct.toFixed(1)}%)`}
                          className={`group flex flex-col items-center h-full justify-end rounded-lg p-1 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-indigo-100/80 ring-1 ring-indigo-600'
                              : isCurrent
                              ? 'bg-amber-50/70 ring-1 ring-amber-300'
                              : 'hover:bg-white'
                          }`}
                        >
                          <span className="text-[10px] font-mono font-semibold text-slate-500 mb-1 tabular-nums">
                            {m.count > 0 ? m.count : '-'}
                          </span>
                          <div className="w-full max-w-[28px] h-20 flex items-end justify-center gap-0.5">
                            <div
                              className={`w-1/2 rounded-t-xs transition-all ${
                                m.pagu > 0
                                  ? isSelected
                                    ? 'bg-indigo-500'
                                    : 'bg-indigo-200 group-hover:bg-indigo-300'
                                  : 'bg-slate-200'
                              }`}
                              style={{ height: `${paguHeightPct}%` }}
                            />
                            <div
                              className="w-1/2 rounded-t-xs bg-indigo-700 transition-all"
                              style={{ height: `${realHeightPct}%` }}
                            />
                          </div>
                          <span
                            className={`mt-1.5 text-[10px] font-bold ${
                              isSelected
                                ? 'text-indigo-900'
                                : isCurrent
                                ? 'text-amber-800'
                                : 'text-slate-600'
                            }`}
                          >
                            {m.shortMonth}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 12-Month Breakdown Cards (Pagu & Realisasi Investasi per Bulan) */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2.5">
                  {investasiMonthlyStats.list.map((m) => {
                    const isSelected = selectedInvestasiMonth === m.month;
                    const isCurrent = m.month === currentCalendarMonth;

                    return (
                      <button
                        key={m.month}
                        type="button"
                        onClick={() => handleSelectInvestasiMonth(m.month)}
                        className={`text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-indigo-50 border-indigo-600 ring-1 ring-indigo-600'
                            : isCurrent
                            ? 'bg-amber-50/50 border-amber-300 hover:border-amber-400'
                            : 'bg-white border-slate-200 hover:border-indigo-300 hover:bg-slate-50/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-slate-900 truncate">{m.month}</span>
                          {isCurrent && (
                            <span className="text-[9px] font-bold text-amber-800 uppercase tracking-wide shrink-0">
                              Berjalan
                            </span>
                          )}
                        </div>
                        <div className="mt-1.5 space-y-0.5 text-[10px] font-mono tabular-nums">
                          <p className="font-bold text-indigo-900 truncate" title={`Pagu: Rp ${m.pagu.toLocaleString('id-ID')}`}>
                            Pagu: Rp {m.pagu.toLocaleString('id-ID')}
                          </p>
                          <p
                            className={`font-semibold truncate ${
                              m.realization > 0 ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                            title={`Realisasi: Rp ${m.realization.toLocaleString('id-ID')}`}
                          >
                            Real: Rp {m.realization.toLocaleString('id-ID')}
                          </p>
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-500 mt-1.5 tabular-nums">
                          <span>{m.count} sub-program</span>
                          <span className="font-mono font-semibold text-slate-700">
                            {m.actualPct.toFixed(0)}%
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              m.absorptionPct >= 75
                                ? 'bg-indigo-700'
                                : m.absorptionPct > 0
                                ? 'bg-indigo-500'
                                : 'bg-slate-200'
                            }`}
                            style={{ width: `${m.absorptionPct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Segmented Ledger View: Rekap 12 Bulan vs Rincian Sub-Program */}
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
                      <button
                        type="button"
                        onClick={() => setInvestasiViewMode('REKAP')}
                        className={`px-3 py-1.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          investasiViewMode === 'REKAP'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Rekap Per Bulan (Jan – Des)
                      </button>
                      <button
                        type="button"
                        onClick={() => setInvestasiViewMode('RINCIAN')}
                        className={`px-3 py-1.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          investasiViewMode === 'RINCIAN'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Rincian Sub-Program{' '}
                        {selectedInvestasiMonth === 'ALL'
                          ? `(${investasiMonthlyStats.totalSubCount})`
                          : `— ${selectedInvestasiMonth} (${
                              investasiMonthlyStats.list.find((m) => m.month === selectedInvestasiMonth)?.count || 0
                            })`}
                      </button>
                    </div>

                    {investasiViewMode === 'RINCIAN' && (
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="text-slate-500">Filter Bulan:</span>
                        <select
                          value={selectedInvestasiMonth}
                          onChange={(e) => setSelectedInvestasiMonth(e.target.value)}
                          className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-[11px] font-medium text-slate-800"
                        >
                          <option value="ALL">Semua Bulan ({investasiMonthlyStats.totalSubCount} sub-program)</option>
                          {investasiMonthlyStats.list.map((m) => (
                            <option key={m.month} value={m.month}>
                              {m.month} ({m.count} sub · Pagu Rp {m.pagu.toLocaleString('id-ID')})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </div>

                  {investasiViewMode === 'REKAP' ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-white border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-2.5 px-4">Bulan Pelaksanaan</th>
                            <th className="py-2.5 px-4 text-right">Jml Sub-Program</th>
                            <th className="py-2.5 px-4 text-right">Jumlah Pagu (Rp)</th>
                            <th className="py-2.5 px-4 text-right">Realisasi (Rp)</th>
                            <th className="py-2.5 px-4 text-right">Sisa Pagu (Rp)</th>
                            <th className="py-2.5 px-4 text-right">Serapan</th>
                            <th className="py-2.5 px-4 text-right">Rincian</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {investasiMonthlyStats.list.map((m) => {
                            const isCurrent = m.month === currentCalendarMonth;
                            const isSelected = selectedInvestasiMonth === m.month;
                            return (
                              <tr
                                key={m.month}
                                className={`transition-colors ${
                                  isSelected
                                    ? 'bg-indigo-50/70'
                                    : isCurrent
                                    ? 'bg-amber-50/30 hover:bg-amber-50/60'
                                    : 'hover:bg-slate-50/80'
                                }`}
                              >
                                <td className="py-2 px-4 font-semibold text-slate-900">
                                  <span>{m.month}</span>
                                  {isCurrent && (
                                    <span className="ml-2 text-[10px] font-semibold text-amber-800">
                                      · Bulan Berjalan
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 px-4 text-right font-mono tabular-nums text-slate-700">
                                  {m.count}
                                </td>
                                <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-indigo-950">
                                  Rp {m.pagu.toLocaleString('id-ID')}
                                </td>
                                <td
                                  className={`py-2 px-4 text-right font-mono tabular-nums font-semibold ${
                                    m.realization > 0 ? 'text-emerald-700' : 'text-slate-500'
                                  }`}
                                >
                                  Rp {m.realization.toLocaleString('id-ID')}
                                </td>
                                <td
                                  className={`py-2 px-4 text-right font-mono tabular-nums ${
                                    m.remaining < 0 ? 'text-rose-700 font-semibold' : 'text-slate-700'
                                  }`}
                                >
                                  Rp {m.remaining.toLocaleString('id-ID')}
                                </td>
                                <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-slate-800">
                                  {m.actualPct.toFixed(1)}%
                                </td>
                                <td className="py-2 px-4 text-right">
                                  {m.count > 0 ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedInvestasiMonth(m.month);
                                        setInvestasiViewMode('RINCIAN');
                                      }}
                                      className="text-[11px] font-semibold text-indigo-700 hover:text-indigo-900 underline underline-offset-2 whitespace-nowrap shrink-0 cursor-pointer"
                                    >
                                      Lihat {m.count} Sub
                                    </button>
                                  ) : (
                                    <span className="text-[11px] text-slate-400">-</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="bg-indigo-50/70 border-t-2 border-indigo-200 font-bold text-slate-900">
                            <td className="py-2.5 px-4">Total Tahunan (12 Bulan)</td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                              {investasiMonthlyStats.totalSubCount}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-indigo-950">
                              Rp {investasiMonthlyStats.totalSubPagu.toLocaleString('id-ID')}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-800">
                              Rp {investasiMonthlyStats.totalRealization.toLocaleString('id-ID')}
                            </td>
                            <td
                              className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                                investasiMonthlyStats.totalRemaining < 0 ? 'text-rose-700' : 'text-slate-900'
                              }`}
                            >
                              Rp {investasiMonthlyStats.totalRemaining.toLocaleString('id-ID')}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                              {investasiMonthlyStats.overallActualPct.toFixed(1)}%
                            </td>
                            <td className="py-2.5 px-4 text-right text-[11px] font-normal text-slate-500">
                              {investasiMonthlyStats.parentCount} Induk
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  ) : (
                    (() => {
                      const visibleSubs =
                        selectedInvestasiMonth === 'ALL'
                          ? investasiMonthlyStats.allSubEntries
                          : investasiMonthlyStats.allSubEntries.filter(
                              (e) => e.month === selectedInvestasiMonth
                            );
                      const visiblePagu = visibleSubs.reduce(
                        (sum, e) => sum + (e.sub.allocatedBudget || 0),
                        0
                      );
                      const visibleReal = visibleSubs.reduce(
                        (sum, e) => sum + (e.sub.realizationAmount || 0),
                        0
                      );
                      const visibleRemaining = visiblePagu - visibleReal;
                      const visiblePct =
                        visiblePagu > 0 ? Math.round((visibleReal / visiblePagu) * 1000) / 10 : 0;

                      return (
                        <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead className="sticky top-0 bg-white z-10 shadow-2xs">
                              <tr className="border-b border-slate-200 text-slate-600 font-semibold">
                                <th className="py-2.5 px-4">Bulan &amp; Kode</th>
                                <th className="py-2.5 px-4">Sub-Program &amp; Pos Induk</th>
                                <th className="py-2.5 px-4">Unit / PIC</th>
                                <th className="py-2.5 px-4 text-right">Pagu (Rp)</th>
                                <th className="py-2.5 px-4 text-right">Realisasi (Rp)</th>
                                <th className="py-2.5 px-4 text-right">Sisa &amp; %</th>
                                <th className="py-2.5 px-4 text-right">Aksi</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {visibleSubs.length === 0 ? (
                                <tr>
                                  <td colSpan={7} className="py-8 text-center text-slate-500">
                                    Tidak ada sub-program Investasi terjadwal pada bulan{' '}
                                    <strong>{selectedInvestasiMonth}</strong>.
                                  </td>
                                </tr>
                              ) : (
                                visibleSubs.map(({ parent, sub, month }) => {
                                  const alloc = sub.allocatedBudget || 0;
                                  const real = sub.realizationAmount || 0;
                                  const rem = alloc - real;
                                  const pct =
                                    alloc > 0 ? Math.round((real / alloc) * 1000) / 10 : 0;
                                  const subFlow =
                                    resolveSubEntryType(sub, parent) === 'PENDAPATAN'
                                      ? 'Pendapatan'
                                      : 'Pengeluaran';
                                  const canEditSubHere = canManageSubForItem(parent);

                                  return (
                                    <tr key={sub.id} className="hover:bg-slate-50/80 transition-colors">
                                      <td className="py-2 px-4 whitespace-nowrap align-top">
                                        <div className="font-semibold text-slate-900">{month}</div>
                                        <div className="text-[11px] font-mono text-indigo-800">
                                          {sub.subCode}
                                        </div>
                                      </td>
                                      <td className="py-2 px-4 align-top">
                                        <div className="font-semibold text-slate-900">
                                          {sub.programName}
                                        </div>
                                        <div className="text-[11px] text-slate-500 mt-0.5">
                                          Induk {parent.code} · {parent.programName} ·{' '}
                                          <span
                                            className={
                                              subFlow === 'Pendapatan'
                                                ? 'text-teal-700 font-medium'
                                                : 'text-slate-600 font-medium'
                                            }
                                          >
                                            Sub: {subFlow}
                                          </span>
                                        </div>
                                      </td>
                                      <td className="py-2 px-4 align-top text-[11px] text-slate-600">
                                        <div className="font-medium text-slate-800">
                                          {sub.locationUnitName || parent.unitName || '-'}
                                        </div>
                                        {sub.pic && <div className="text-slate-500">{sub.pic}</div>}
                                      </td>
                                      <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-indigo-950 whitespace-nowrap align-top">
                                        Rp {alloc.toLocaleString('id-ID')}
                                      </td>
                                      <td
                                        className={`py-2 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap align-top ${
                                          real > 0 ? 'text-emerald-700' : 'text-slate-500'
                                        }`}
                                      >
                                        Rp {real.toLocaleString('id-ID')}
                                        {sub.realizationDate && (
                                          <div className="text-[10px] font-normal text-slate-400">
                                            {sub.realizationDate}
                                          </div>
                                        )}
                                      </td>
                                      <td className="py-2 px-4 text-right font-mono tabular-nums whitespace-nowrap align-top">
                                        <div className={rem < 0 ? 'text-rose-700 font-semibold' : 'text-slate-700'}>
                                          Rp {rem.toLocaleString('id-ID')}
                                        </div>
                                        <div className="text-[10px] text-slate-500">{pct.toFixed(1)}%</div>
                                      </td>
                                      <td className="py-2 px-4 text-right whitespace-nowrap align-top">
                                        {canEditSubHere ? (
                                          <button
                                            type="button"
                                            onClick={() => openEditSubModal(parent, sub)}
                                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                            title="Edit Sub-Program & Input Realisasi"
                                          >
                                            <Edit2 className="w-3 h-3" />
                                            <span>Edit</span>
                                          </button>
                                        ) : (
                                          <span className="text-[11px] text-slate-400">-</span>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                            </tbody>
                            {visibleSubs.length > 0 && (
                              <tfoot className="sticky bottom-0 bg-indigo-50 border-t-2 border-indigo-200">
                                <tr className="font-bold text-slate-900">
                                  <td colSpan={3} className="py-2.5 px-4">
                                    Total{' '}
                                    {selectedInvestasiMonth === 'ALL'
                                      ? `Semua Bulan (${visibleSubs.length} Sub-Program)`
                                      : `Bulan ${selectedInvestasiMonth} (${visibleSubs.length} Sub-Program)`}
                                  </td>
                                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-indigo-950 whitespace-nowrap">
                                    Rp {visiblePagu.toLocaleString('id-ID')}
                                  </td>
                                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-800 whitespace-nowrap">
                                    Rp {visibleReal.toLocaleString('id-ID')}
                                  </td>
                                  <td className="py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                                    <span className={visibleRemaining < 0 ? 'text-rose-700' : 'text-slate-900'}>
                                      Rp {visibleRemaining.toLocaleString('id-ID')}
                                    </span>{' '}
                                    <span className="text-[10px] text-slate-600">
                                      ({visiblePct.toFixed(1)}%)
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-4" />
                                </tr>
                              </tfoot>
                            )}
                          </table>
                        </div>
                      );
                    })()
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Filter & Search Panel */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <Filter className="w-3.5 h-3.5 text-emerald-700" />
            <span>Filter Daftar Program &amp; Anggaran</span>
            <span className="text-[11px] font-normal text-slate-500 tabular-nums">
              (Menampilkan <strong className="text-slate-900">{filteredRka.length}</strong> dari{' '}
              {yearTotalForContext} item)
            </span>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Filter</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari kode, nama program, unit lokasi, PIC..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800 focus:bg-white focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
            />
          </div>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
            className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
          >
            {yearOptions.map((yr) => (
              <option key={yr} value={yr}>
                Tahun {yr}
              </option>
            ))}
            <option value={0}>Semua Tahun</option>
          </select>

          <select
            value={selectedEntryType}
            onChange={(e) => setSelectedEntryType(e.target.value as 'ALL' | RKAEntryType)}
            className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
          >
            <option value="ALL">Semua Jenis Pos RKA</option>
            <option value="PENDAPATAN">Pendapatan (Program Penghasil Uang)</option>
            <option value="BELANJA">Belanja (Program Kerja &amp; Biaya)</option>
            <option value="NON_PENDAPATAN_BELANJA">Tidak Masuk Belanja &amp; Pendapatan</option>
          </select>

          <select
            value={selectedBudgetStage}
            onChange={(e) => setSelectedBudgetStage(e.target.value as 'ALL' | RKABudgetStage)}
            className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
          >
            <option value="ALL">Semua Tahap (Murni &amp; Perubahan)</option>
            <option value="MURNI">RKAP Murni</option>
            <option value="PERUBAHAN">RKA Perubahan (Adendum)</option>
          </select>

          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
          >
            <option value="ALL">Semua Bulan Berjalan (Jan – Des)</option>
            {FISCAL_MONTHS.map((m) => (
              <option key={m} value={m}>
                Bulan: {m}{m === currentCalendarMonth ? ' (Berjalan)' : ''}
              </option>
            ))}
          </select>

          <select
            value={selectedGroupCategory}
            onChange={(e) => setSelectedGroupCategory(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
          >
            <option value="ALL">Semua Kategori Pos Induk</option>
            {groupCategoryOptions.map((gc) => (
              <option key={gc} value={gc}>
                Kategori: {gc}
              </option>
            ))}
            {rkaList.some((r) => !(r.parentCategory || '').trim()) && (
              <option value="Tanpa Kategori">Tanpa Kategori</option>
            )}
          </select>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
          >
            <option value="ALL">Semua Bidang / Kategori Program</option>
            {categoryOptions.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={selectedUnitId}
            onChange={(e) => setSelectedUnitId(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
          >
            <option value="ALL">Semua Unit / Lokasi Pelayanan</option>
            {effectiveUnits.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>

          <select
            value={selectedPriority}
            onChange={(e) => setSelectedPriority(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
          >
            <option value="ALL">Semua Prioritas Strategis</option>
            <option value="Tinggi">Prioritas Tinggi</option>
            <option value="Sedang">Prioritas Sedang</option>
            <option value="Rendah">Prioritas Rendah</option>
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
          >
            <option value="ALL">Semua Status Pelaksanaan</option>
            <option value="Usulan">Usulan Unit (Menunggu)</option>
            <option value="Disetujui RKAP">Disetujui RKAP</option>
            <option value="Berjalan">Berjalan</option>
            <option value="Selesai">Selesai</option>
            <option value="Ditolak">Ditolak</option>
          </select>

          <select
            value={selectedPkptStatus}
            onChange={(e) => setSelectedPkptStatus(e.target.value as 'ALL' | 'LINKED' | 'UNLINKED')}
            className="px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
          >
            <option value="ALL">Semua Status PKPT (Sub-Program)</option>
            <option value="LINKED">Memiliki Sub Masuk PKPT</option>
            <option value="UNLINKED">Belum Ada Sub di PKPT</option>
          </select>

          <select
            value={selectedVerificationFilter}
            onChange={(e) => setSelectedVerificationFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
          >
            <option value="ALL">Semua Verifikasi Keuangan</option>
            <option value="Terverifikasi Keuangan">Terverifikasi Keuangan</option>
            <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
            <option value="Perlu Revisi">Perlu Revisi</option>
            <option value="HAS_SUB">Memiliki Sub-Program Berjenjang</option>
          </select>

          <select
            value={selectedAccountingScope}
            onChange={(e) => setSelectedAccountingScope(e.target.value as 'ALL' | RKAAccountingScope)}
            className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg text-slate-800"
          >
            <option value="ALL">Semua Perlakuan Laporan Keuangan</option>
            <option value="LABA_RUGI">Masuk Laba Rugi (Operasional)</option>
            <option value="NERACA_ARUS_KAS">Non-Laba Rugi (Neraca &amp; Arus Kas)</option>
          </select>
        </div>
      </div>

      {/* Hierarchical RKA Table (Kategori -> Pos Induk -> Sub-Program Kerja) */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50/70 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-700 font-semibold">
            <GitBranch className="w-3.5 h-3.5 text-emerald-700" />
            <span>Daftar Anggaran Berjenjang (Kategori · Pos Induk · Sub-Program Kerja)</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManage && (
              <button
                type="button"
                onClick={() => setIsGroupCategoryModalOpen(true)}
                className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Tambah, edit, atau hapus daftar Kategori Pos Induk"
              >
                <FolderKanban className="w-3.5 h-3.5 text-emerald-700" />
                <span>Kelola Kategori</span>
              </button>
            )}

            {groupedRkaByCategory.length > 0 && (
              <button
                type="button"
                onClick={toggleAllGroupsVisibility}
                className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Sembunyikan atau tampilkan seluruh hierarki kategori"
              >
                {areAllGroupsHidden ? (
                  <>
                    <Eye className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Show Semua Kategori ({groupedRkaByCategory.length})</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="w-3.5 h-3.5 text-slate-500" />
                    <span>Hide Semua Kategori</span>
                  </>
                )}
              </button>
            )}

            {allExpandableIds.length > 0 && (
              <button
                type="button"
                onClick={toggleExpandAll}
                className="flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {areAllExpanded ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Tutup Semua Sub-Program</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Buka Semua Sub-Program ({totalSubProgramsCount})</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4 w-44">Kategori</th>
                <th className="py-3 px-4 w-44">Kode &amp; Pelaksanaan</th>
                <th className="py-3 px-4">Program Kerja &amp; Anggaran (Induk / Sub)</th>
                <th className="py-3 px-4">Unit / PIC</th>
                <th className="py-3 px-4 text-right">Pagu &amp; Alokasi</th>
                <th className="py-3 px-4 text-right">Realisasi &amp; Tgl</th>
                <th className="py-3 px-4 text-center">Verifikasi Keuangan</th>
                <th className="py-3 px-4 text-center">PKPT &amp; Bobot</th>
                <th className="py-3 px-4 text-center w-48">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800">
              {filteredRka.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    Belum ada data RKA yang sesuai filter untuk tahun ini.
                  </td>
                </tr>
              ) : (
                groupedRkaByCategory.map((group) => {
                  const isHidden = Boolean(hiddenGroupCategories[group.categoryName.toLowerCase()]);
                  const activeGroupItems = group.items.filter((it) => it.status !== 'Ditolak');
                  const groupRevBudget = activeGroupItems
                    .filter((it) => resolveRkaEntryType(it) === 'PENDAPATAN')
                    .reduce((sum, it) => sum + (it.budgetAmount || 0), 0);
                  const groupRevRealization = activeGroupItems
                    .filter((it) => resolveRkaEntryType(it) === 'PENDAPATAN')
                    .reduce((sum, it) => sum + getParentSummary(it).effectiveRealization, 0);
                  const groupExpBudget = activeGroupItems
                    .filter((it) => resolveRkaEntryType(it) === 'BELANJA')
                    .reduce((sum, it) => sum + (it.budgetAmount || 0), 0);
                  const groupExpRealization = activeGroupItems
                    .filter((it) => resolveRkaEntryType(it) === 'BELANJA')
                    .reduce((sum, it) => sum + getParentSummary(it).effectiveRealization, 0);
                  const groupNonPbBudget = activeGroupItems
                    .filter((it) => resolveRkaEntryType(it) === 'NON_PENDAPATAN_BELANJA')
                    .reduce((sum, it) => sum + (it.budgetAmount || 0), 0);
                  const groupNonPbRealization = activeGroupItems
                    .filter((it) => resolveRkaEntryType(it) === 'NON_PENDAPATAN_BELANJA')
                    .reduce((sum, it) => sum + getParentSummary(it).effectiveRealization, 0);
                  const groupTotalSub = group.items.reduce(
                    (sum, it) => sum + getParentSummary(it).children.length,
                    0
                  );
                  const groupExpAbsPct =
                    groupExpBudget > 0
                      ? Math.round((groupExpRealization / groupExpBudget) * 100)
                      : 0;
                  const groupRevAchPct =
                    groupRevBudget > 0
                      ? Math.round((groupRevRealization / groupRevBudget) * 100)
                      : 0;
                  const groupNonPbPct =
                    groupNonPbBudget > 0
                      ? Math.round((groupNonPbRealization / groupNonPbBudget) * 100)
                      : 0;

                  return (
                    <React.Fragment key={group.categoryName}>
                      {/* TOP-LEVEL KATEGORI HIERARCHY ROW WITH HIDE / SHOW */}
                      <tr className="bg-slate-100/90 hover:bg-slate-100 border-t-2 border-slate-200">
                        <td className="py-2.5 px-4 align-middle">
                          <button
                            type="button"
                            onClick={() => toggleGroupVisibility(group.categoryName)}
                            className="inline-flex items-center gap-1.5 font-bold text-slate-900 hover:text-emerald-800 cursor-pointer text-left"
                            title={
                              isHidden
                                ? `Tampilkan seluruh hierarki kategori ${group.categoryName}`
                                : `Sembunyikan seluruh hierarki kategori ${group.categoryName}`
                            }
                          >
                            {isHidden ? (
                              <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                            ) : (
                              <ChevronDown className="w-4 h-4 text-emerald-700 shrink-0" />
                            )}
                            <span>{group.categoryName}</span>
                          </button>
                        </td>

                        <td colSpan={3} className="py-2.5 px-4 align-middle text-[11px] text-slate-600">
                          <span className="font-semibold text-slate-800">
                            {group.items.length} Pos Induk
                          </span>
                          {' · '}
                          <span>{groupTotalSub} Sub-Program</span>
                          {(() => {
                            const grpMeta = masterGroupCategories.find(
                              (g) => g.name.trim().toLowerCase() === group.categoryName.trim().toLowerCase()
                            );
                            const nonPlItems = group.items.filter(
                              (it) =>
                                resolveRkaAccountingClassification(
                                  it,
                                  masterCategories,
                                  masterGroupCategories
                                ).accountingScope === 'NERACA_ARUS_KAS'
                            );
                            if (
                              grpMeta?.accountingScope === 'NERACA_ARUS_KAS' ||
                              (nonPlItems.length > 0 && nonPlItems.length === group.items.length)
                            ) {
                              return (
                                <span className="ml-2 text-indigo-800 font-semibold">
                                  · Dikecualikan dari Laba Rugi (Masuk Neraca &amp; Arus Kas)
                                </span>
                              );
                            }
                            if (nonPlItems.length > 0) {
                              return (
                                <span className="ml-2 text-indigo-800 font-semibold">
                                  · {nonPlItems.length} Pos Non-Laba Rugi (Neraca &amp; Arus Kas)
                                </span>
                              );
                            }
                            return null;
                          })()}
                          {isHidden && (
                            <span className="ml-2 text-amber-800 font-semibold">
                              · Hierarki disembunyikan
                            </span>
                          )}
                        </td>

                        <td className="py-2.5 px-4 align-middle text-right font-mono tabular-nums whitespace-nowrap">
                          {groupExpBudget > 0 && (
                            <span className="block font-bold text-slate-900">
                              B: Rp {groupExpBudget.toLocaleString('id-ID')}
                            </span>
                          )}
                          {groupRevBudget > 0 && (
                            <span className="block font-bold text-teal-800">
                              P: Rp {groupRevBudget.toLocaleString('id-ID')}
                            </span>
                          )}
                          {groupNonPbBudget > 0 && (
                            <span className="block font-bold text-indigo-800">
                              Non-BP: Rp {groupNonPbBudget.toLocaleString('id-ID')}
                            </span>
                          )}
                          {groupExpBudget === 0 && groupRevBudget === 0 && groupNonPbBudget === 0 && (
                            <span className="text-slate-400">Rp 0</span>
                          )}
                        </td>

                        <td className="py-2.5 px-4 align-middle text-right font-mono tabular-nums whitespace-nowrap">
                          {groupExpBudget > 0 && (
                            <span className="block text-[11px] font-bold text-emerald-800">
                              B: Rp {groupExpRealization.toLocaleString('id-ID')} ({groupExpAbsPct}%)
                            </span>
                          )}
                          {groupRevBudget > 0 && (
                            <span className="block text-[11px] font-bold text-teal-700">
                              P: Rp {groupRevRealization.toLocaleString('id-ID')} ({groupRevAchPct}%)
                            </span>
                          )}
                          {groupNonPbBudget > 0 && (
                            <span className="block text-[11px] font-bold text-indigo-700">
                              Non-BP: Rp {groupNonPbRealization.toLocaleString('id-ID')} ({groupNonPbPct}%)
                            </span>
                          )}
                        </td>

                        <td colSpan={3} className="py-2.5 px-4 align-middle text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {group.categoryName.toLowerCase().includes('investasi') && (
                              <button
                                type="button"
                                onClick={handleJumpToInvestasiDashboard}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                title="Lihat Dashboard Bulanan Pagu & Realisasi Sub-Program Investasi"
                              >
                                <BarChart3 className="w-3.5 h-3.5" />
                                <span>Dashboard Bulanan</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => toggleGroupVisibility(group.categoryName)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                isHidden
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                              }`}
                            >
                              {isHidden ? (
                                <>
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Show ({group.items.length})</span>
                                </>
                              ) : (
                                <>
                                  <EyeOff className="w-3.5 h-3.5" />
                                  <span>Hide</span>
                                </>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* POS INDUK & SUB-PROGRAM HIERARCHY UNDER KATEGORI */}
                      {!isHidden &&
                        group.items.map((item) => {
                          const entryType = resolveRkaEntryType(item);
                          const isRevenue = entryType === 'PENDAPATAN';
                          const isNonPb = entryType === 'NON_PENDAPATAN_BELANJA';
                          const accCls = resolveRkaAccountingClassification(
                            item,
                            masterCategories,
                            masterGroupCategories
                          );
                          const isNonLabaRugi = accCls.accountingScope === 'NERACA_ARUS_KAS';
                          const bd = getRkaBudgetBreakdown(item);
                          const weight = calculateRkaWeightScore(
                            bd.effectiveBudget,
                            item.strategicPriority
                          );
                          const legacyParentPkpt = legacyLinkedParentMap.get(item.id);
                          const summary = getParentSummary(item);
                          const isExpanded = Boolean(expandedParentIds[item.id]);
                          const isRejected = item.status === 'Ditolak';
                          const parentAbsorptionPct =
                            bd.effectiveBudget > 0
                              ? Math.round((summary.effectiveRealization / bd.effectiveBudget) * 100)
                              : 0;
                          const canAddOrEditSubHere = canManageSubForItem(item);
                          const canEditThisParent = canEditOrDeleteParent(item);

                          return (
                            <React.Fragment key={item.id}>
                              {/* PARENT ROW (POS ANGGARAN INDUK) */}
                              <tr
                                className={`transition-colors ${
                                  isRejected
                                    ? 'bg-rose-50/40 opacity-75'
                                    : 'hover:bg-slate-50/80 bg-white'
                                }`}
                              >
                                <td className="py-3 px-4 align-top">
                                  <span className="inline-block text-[11px] font-semibold text-slate-700">
                                    {(item.parentCategory || '').trim() || 'Tanpa Kategori'}
                                  </span>
                                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                                    <span
                                      className={
                                        isRevenue
                                          ? 'text-teal-800'
                                          : isNonPb
                                          ? 'text-indigo-800'
                                          : 'text-slate-700'
                                      }
                                    >
                                      {RKA_ENTRY_TYPE_SHORT_LABELS[entryType]}
                                    </span>
                                    {bd.stage === 'PERUBAHAN' && (
                                      <>
                                        <span className="text-slate-300">·</span>
                                        <span className="text-amber-800">
                                          Perubahan #{bd.revisionNumber || 1}
                                        </span>
                                      </>
                                    )}
                                  </div>
                                  {isNonLabaRugi && (
                                    <p
                                      className="mt-0.5 text-[10px] text-indigo-700 font-medium"
                                      title={`Dikecualikan dari Laba Rugi · Pos ${accCls.balanceSheetGroup ? RKA_BALANCE_SHEET_SHORT_LABELS[accCls.balanceSheetGroup] : 'Neraca'} · Arus Kas ${accCls.cashFlowGroup}`}
                                    >
                                      Non-LR · {accCls.balanceSheetGroup ? RKA_BALANCE_SHEET_SHORT_LABELS[accCls.balanceSheetGroup] : 'Neraca'} · Kas {accCls.cashFlowGroup}
                                    </p>
                                  )}
                                </td>

                                <td className="py-3 px-4 align-top">
                                  <div className="flex items-start gap-1.5">
                                    {summary.hasChildren ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedParentIds((prev) => ({
                                            ...prev,
                                            [item.id]: !prev[item.id],
                                          }))
                                        }
                                        className="mt-0.5 p-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-colors cursor-pointer shrink-0"
                                        title={
                                          isExpanded
                                            ? 'Tutup sub-program'
                                            : 'Lihat sub-program berjenjang'
                                        }
                                      >
                                        {isExpanded ? (
                                          <ChevronDown className="w-3.5 h-3.5" />
                                        ) : (
                                          <ChevronRight className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    ) : (
                                      <span className="w-5 shrink-0" />
                                    )}
                                    <div className="min-w-0">
                                      <span
                                        className={`font-mono font-bold block whitespace-nowrap ${
                                          isRevenue ? 'text-teal-800' : 'text-emerald-800'
                                        }`}
                                      >
                                        {item.code}
                                      </span>
                                      <span className="text-[11px] font-semibold text-slate-500 block">
                                        {formatParentScheduleLabel(item, summary.children)}
                                      </span>
                                      {summary.hasChildren && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExpandedParentIds((prev) => ({
                                              ...prev,
                                              [item.id]: !prev[item.id],
                                            }))
                                          }
                                          className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 hover:underline cursor-pointer whitespace-nowrap"
                                        >
                                          <GitBranch className="w-3 h-3" />
                                          <span>{summary.children.length} Sub-Program</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                </td>

                                <td className="py-3 px-4 align-top">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                      Pos Induk
                                    </span>
                                    <span className="text-slate-300">·</span>
                                    <span className="text-[11px] text-slate-500">
                                      {item.category}
                                    </span>
                                    <span className="text-slate-300">·</span>
                                    <span
                                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded-sm ${
                                        item.status === 'Usulan'
                                          ? 'bg-amber-100 text-amber-800'
                                          : item.status === 'Ditolak'
                                          ? 'bg-rose-100 text-rose-800'
                                          : 'bg-emerald-50 text-emerald-800'
                                      }`}
                                    >
                                      {item.status}
                                    </span>
                                  </div>
                                  <p className="font-bold text-slate-900 mt-0.5">
                                    {item.programName}
                                  </p>
                                  {(item.volume || item.targetOutput || item.fundingSource) && (
                                    <p className="text-[10px] text-slate-500 mt-0.5">
                                      {item.volume
                                        ? `Vol: ${item.volume.toLocaleString('id-ID')} ${item.unitMeasure || ''}`
                                        : ''}
                                      {item.targetOutput ? ` · Output: ${item.targetOutput}` : ''}
                                      {item.fundingSource ? ` · Sumber: ${item.fundingSource}` : ''}
                                    </p>
                                  )}
                                  {item.notes && (
                                    <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-1">
                                      {item.notes}
                                    </p>
                                  )}
                                  {item.approvalNotes && (
                                    <p className="text-[10px] text-amber-800 mt-0.5 italic">
                                      Catatan RKAP: {item.approvalNotes}
                                    </p>
                                  )}
                                </td>

                                <td className="py-3 px-4 align-top">
                                  <p className="font-semibold text-slate-800">{item.unitName}</p>
                                  {item.proposingUnitName && item.proposingUnitName !== item.unitName && (
                                    <p className="text-[10px] text-emerald-700">
                                      Pengusul: {item.proposingUnitName}
                                    </p>
                                  )}
                                  <p className="text-[10px] text-slate-500">
                                    PIC: {item.pic || '-'}
                                  </p>
                                </td>

                                <td className="py-3 px-4 align-top text-right font-mono tabular-nums">
                                  <p
                                    className={`font-bold whitespace-nowrap ${
                                      isRevenue ? 'text-teal-800' : 'text-slate-900'
                                    }`}
                                  >
                                    Rp {bd.effectiveBudget.toLocaleString('id-ID')}
                                  </p>
                                  {bd.stage === 'PERUBAHAN' && (
                                    <p className="text-[10px] text-amber-700 whitespace-nowrap">
                                      Murni: Rp {bd.murniBudget.toLocaleString('id-ID')} (
                                      {bd.changeAmount >= 0 ? '+' : ''}
                                      {bd.changeAmount.toLocaleString('id-ID')})
                                    </p>
                                  )}
                                  {summary.hasChildren && (
                                    <div className="mt-1 space-y-0.5 text-[10px]">
                                      <p className="text-slate-600 whitespace-nowrap">
                                        Sub-Alokasi: Rp{' '}
                                        {summary.totalAllocatedSub.toLocaleString('id-ID')}
                                      </p>
                                      <p
                                        className={`font-semibold whitespace-nowrap ${
                                          summary.isOverCeiling
                                            ? 'text-rose-600'
                                            : 'text-emerald-700'
                                        }`}
                                      >
                                        {summary.isOverCeiling
                                          ? `Melebihi pagu Rp ${Math.abs(
                                              summary.remainingCeiling
                                            ).toLocaleString('id-ID')}`
                                          : `Sisa: Rp ${summary.remainingCeiling.toLocaleString(
                                              'id-ID'
                                            )}`}
                                      </p>
                                    </div>
                                  )}
                                </td>

                                <td className="py-3 px-4 align-top text-right font-mono tabular-nums">
                                  <p className="font-bold text-emerald-800 whitespace-nowrap">
                                    Rp {summary.effectiveRealization.toLocaleString('id-ID')}
                                  </p>
                                  <p className="text-[10px] text-slate-500">
                                    {isRevenue ? 'Capaian' : 'Serapan'} {parentAbsorptionPct}%
                                  </p>
                                  <p className="text-[10px] text-slate-600 mt-0.5 whitespace-nowrap">
                                    Tgl: {formatDateId(summary.latestRealizationDate)}
                                  </p>
                                </td>

                                <td className="py-3 px-4 align-top text-center">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-md whitespace-nowrap ${
                                      summary.effectiveVerificationStatus ===
                                      'Terverifikasi Keuangan'
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : summary.effectiveVerificationStatus === 'Perlu Revisi'
                                        ? 'bg-rose-100 text-rose-800'
                                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                                    }`}
                                  >
                                    {summary.effectiveVerificationStatus ===
                                    'Terverifikasi Keuangan' ? (
                                      <CheckCircle2 className="w-3 h-3" />
                                    ) : summary.effectiveVerificationStatus === 'Perlu Revisi' ? (
                                      <AlertCircle className="w-3 h-3" />
                                    ) : (
                                      <Clock className="w-3 h-3" />
                                    )}
                                    <span>
                                      {summary.hasChildren
                                        ? `${summary.verifiedCount}/${summary.children.length} Terverifikasi`
                                        : summary.effectiveVerificationStatus}
                                    </span>
                                  </span>
                                  <p className="text-[10px] font-mono text-slate-500 mt-1 tabular-nums whitespace-nowrap">
                                    Tgl Verif: {formatDateId(summary.latestVerificationDate)}
                                  </p>
                                  {summary.latestVerifiedBy && (
                                    <p
                                      className="text-[10px] text-slate-400 truncate max-w-[140px] mx-auto"
                                      title={summary.latestVerifiedBy}
                                    >
                                      {summary.latestVerifiedBy}
                                    </p>
                                  )}
                                </td>

                                <td className="py-3 px-4 align-top text-center">
                                  <div className="flex flex-col items-center gap-1">
                                    <span
                                      className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded-md tabular-nums ${
                                        item.strategicPriority === 'Tinggi'
                                          ? 'bg-rose-100 text-rose-800'
                                          : item.strategicPriority === 'Sedang'
                                          ? 'bg-amber-100 text-amber-800'
                                          : 'bg-slate-100 text-slate-700'
                                      }`}
                                    >
                                      {item.strategicPriority} · {weight}
                                    </span>
                                    {summary.hasChildren ? (
                                      <span className="text-[10px] font-bold text-emerald-700 tabular-nums">
                                        {summary.linkedSubCount} / {summary.children.length} Sub PKPT
                                      </span>
                                    ) : (
                                      <span className="text-[10px] text-slate-400">
                                        Buat Sub utk PKPT
                                      </span>
                                    )}
                                    {legacyParentPkpt && (
                                      <span
                                        className="text-[9px] text-slate-400 font-mono"
                                        title={legacyParentPkpt.title}
                                      >
                                        Tautan lama: {legacyParentPkpt.priorityScore}
                                      </span>
                                    )}
                                  </div>
                                </td>

                                <td className="py-3 px-4 align-top text-center">
                                  <div className="flex items-center justify-center gap-1 flex-wrap">
                                    {canAddOrEditSubHere && !isRejected && (
                                      <button
                                        type="button"
                                        onClick={() => openAddSubModal(item)}
                                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                        title="Tambah Sub-Program Kerja & Realisasi di bawah Pos Induk ini"
                                      >
                                        <Plus className="w-3 h-3" />
                                        <span>Sub-Program</span>
                                      </button>
                                    )}

                                    {(canApproveRka || canManage) && !isRejected && (
                                      <button
                                        type="button"
                                        onClick={() => openParentRevisionModal(item)}
                                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                        title="Catat Adendum RKA Perubahan Pos Induk"
                                      >
                                        <FileClock className="w-3 h-3" />
                                        <span>Perubahan</span>
                                      </button>
                                    )}

                                    {item.status === 'Usulan' && canApproveRka && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => handleOpenApprovalModal(item, 'DISETUJUI')}
                                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                          title="Setujui Usulan Unit ke RKAP"
                                        >
                                          <ThumbsUp className="w-3 h-3" />
                                          <span>Setujui</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleOpenApprovalModal(item, 'DITOLAK')}
                                          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                          title="Tolak Usulan Unit"
                                        >
                                          <ThumbsDown className="w-3 h-3" />
                                          <span>Tolak</span>
                                        </button>
                                      </>
                                    )}

                                    {canVerifyFinance && !summary.hasChildren && !isRejected && (
                                      <button
                                        type="button"
                                        onClick={() => openVerifyParentModal(item)}
                                        className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                        title="Isi Realisasi & Verifikasi Bidang Keuangan"
                                      >
                                        <ShieldCheck className="w-3 h-3" />
                                        <span>Verifikasi</span>
                                      </button>
                                    )}

                                    {canEditThisParent && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => openEditModal(item)}
                                          className="p-1 text-slate-500 hover:text-emerald-700 rounded-md transition-colors cursor-pointer"
                                          title="Edit Pos Induk RKA"
                                        >
                                          <Edit2 className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleDelete(item.id)}
                                          className="p-1 text-slate-500 hover:text-rose-600 rounded-md transition-colors cursor-pointer"
                                          title="Hapus Pos Induk RKA"
                                        >
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </>
                                    )}
                                  </div>
                                </td>
                              </tr>

                              {/* CHILD SUB-PROGRAM ROWS (BERJENJANG — OBJEK PENARIKAN PKPT) */}
                              {isExpanded &&
                                summary.children.map((sub) => {
                                  const subBd = getSubBudgetBreakdown(sub);
                                  const subType = resolveSubEntryType(sub, item);
                                  const isSubRevenue = subType === 'PENDAPATAN';
                                  const linkedSubPkpt = linkedPkptSubMap.get(sub.id);
                                  const subAbsPct =
                                    subBd.effectiveBudget > 0
                                      ? Math.round(
                                          ((sub.realizationAmount || 0) / subBd.effectiveBudget) * 100
                                        )
                                      : 0;
                                  const shareOfParentPct =
                                    bd.effectiveBudget > 0
                                      ? Math.round(
                                          (subBd.effectiveBudget / bd.effectiveBudget) * 100
                                        )
                                      : 0;
                                  const canDeleteThisSub =
                                    canManage ||
                                    (canManageSubForItem(item) &&
                                      sub.verificationStatus !== 'Terverifikasi Keuangan');
                                  const isMonthMatch =
                                    selectedMonth !== 'ALL' && sub.executionMonth === selectedMonth;

                                  return (
                                    <tr
                                      key={sub.id}
                                      className={`${
                                        isMonthMatch
                                          ? 'bg-emerald-100/60 hover:bg-emerald-100/80'
                                          : 'bg-emerald-50/25 hover:bg-emerald-50/50'
                                      } transition-colors border-t border-slate-100`}
                                    >
                                      <td className="py-2.5 pl-6 pr-4 align-top">
                                        <span className="text-[10px] font-medium text-slate-400 block">
                                          └ {group.categoryName}
                                        </span>
                                        <span
                                          className={`text-[10px] font-semibold block mt-0.5 ${
                                            isSubRevenue ? 'text-teal-800' : 'text-emerald-800'
                                          }`}
                                        >
                                          {isSubRevenue ? 'Pendapatan' : 'Pengeluaran'}
                                        </span>
                                        {subBd.stage === 'PERUBAHAN' && (
                                          <span className="text-[10px] font-semibold text-amber-800 block mt-0.5">
                                            Perubahan #{subBd.revisionNumber || 1}
                                          </span>
                                        )}
                                      </td>

                                      <td className="py-2.5 pl-6 pr-4 align-top">
                                        <div className="flex items-start gap-1.5">
                                          <span className="text-emerald-600 font-mono font-bold select-none">
                                            └
                                          </span>
                                          <div>
                                            <span className="font-mono font-bold text-slate-800 block whitespace-nowrap">
                                              {sub.subCode}
                                            </span>
                                            <span className="text-[10px] font-medium text-slate-500">
                                              {sub.executionMonth} {sub.year}
                                            </span>
                                          </div>
                                        </div>
                                      </td>

                                      <td className="py-2.5 px-4 align-top">
                                        <div className="flex items-center gap-1.5 text-[10px] font-semibold">
                                          <span className={isSubRevenue ? 'text-teal-800' : 'text-emerald-800'}>
                                            {isSubRevenue ? 'Pendapatan' : 'Pengeluaran'} · Sub {item.code}
                                          </span>
                                          <span className="text-slate-300">·</span>
                                          <span className="text-slate-500">{sub.status}</span>
                                        </div>
                                        <p className="font-semibold text-slate-900 mt-0.5">
                                          {sub.programName}
                                        </p>
                                        {(sub.volume || sub.targetOutput) && (
                                          <p className="text-[10px] text-slate-500 mt-0.5">
                                            {sub.volume
                                              ? `Vol: ${sub.volume.toLocaleString('id-ID')} ${sub.unitMeasure || ''}`
                                              : ''}
                                            {sub.targetOutput ? ` · Output: ${sub.targetOutput}` : ''}
                                          </p>
                                        )}
                                        {sub.notes && (
                                          <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-1">
                                            {sub.notes}
                                          </p>
                                        )}
                                      </td>

                                      <td className="py-2.5 px-4 align-top">
                                        {sub.locationUnitName && (
                                          <p className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-800 mb-0.5">
                                            <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
                                            <span>
                                              {sub.locationUnitName}
                                              {sub.locationName &&
                                              !sub.locationUnitName
                                                .toLowerCase()
                                                .includes(sub.locationName.toLowerCase())
                                                ? ` (${sub.locationName})`
                                                : ''}
                                            </span>
                                          </p>
                                        )}
                                        <p className="text-[11px] font-medium text-slate-700">
                                          PIC: {sub.pic || item.pic || '-'}
                                        </p>
                                        {sub.createdBy && (
                                          <p className="text-[10px] text-slate-400">
                                            Input: {sub.createdBy}
                                          </p>
                                        )}
                                      </td>

                                      <td className="py-2.5 px-4 align-top text-right font-mono tabular-nums">
                                        <p className="font-semibold text-slate-900 whitespace-nowrap">
                                          Rp {subBd.effectiveBudget.toLocaleString('id-ID')}
                                        </p>
                                        {subBd.stage === 'PERUBAHAN' && (
                                          <p className="text-[10px] text-amber-700 whitespace-nowrap">
                                            Murni: Rp {subBd.murniBudget.toLocaleString('id-ID')} (
                                            {subBd.changeAmount >= 0 ? '+' : ''}
                                            {subBd.changeAmount.toLocaleString('id-ID')})
                                          </p>
                                        )}
                                        <p className="text-[10px] text-slate-500">
                                          {shareOfParentPct}% dari induk
                                        </p>
                                      </td>

                                      <td className="py-2.5 px-4 align-top text-right font-mono tabular-nums">
                                        <p className="font-semibold text-emerald-800 whitespace-nowrap">
                                          Rp {(sub.realizationAmount || 0).toLocaleString('id-ID')}
                                        </p>
                                        <p className="text-[10px] text-slate-500">
                                          {isSubRevenue ? 'Capaian' : 'Serapan'} {subAbsPct}%
                                        </p>
                                        <p className="text-[10px] text-slate-600 mt-0.5 whitespace-nowrap">
                                          Tgl: {formatDateId(sub.realizationDate)}
                                        </p>
                                      </td>

                                      <td className="py-2.5 px-4 align-top text-center">
                                        <span
                                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-md whitespace-nowrap ${
                                            sub.verificationStatus === 'Terverifikasi Keuangan'
                                              ? 'bg-emerald-100 text-emerald-800'
                                              : sub.verificationStatus === 'Perlu Revisi'
                                              ? 'bg-rose-100 text-rose-800'
                                              : 'bg-amber-50 text-amber-800 border border-amber-200'
                                          }`}
                                        >
                                          {sub.verificationStatus === 'Terverifikasi Keuangan' ? (
                                            <CheckCircle2 className="w-3 h-3" />
                                          ) : sub.verificationStatus === 'Perlu Revisi' ? (
                                            <AlertCircle className="w-3 h-3" />
                                          ) : (
                                            <Clock className="w-3 h-3" />
                                          )}
                                          <span>{sub.verificationStatus || 'Menunggu Verifikasi'}</span>
                                        </span>
                                        <p className="text-[10px] font-mono text-slate-500 mt-1 tabular-nums whitespace-nowrap">
                                          Tgl Verif: {formatDateId(sub.verifiedAt)}
                                        </p>
                                        {sub.verifiedBy && (
                                          <p
                                            className="text-[10px] text-slate-500 truncate max-w-[140px] mx-auto"
                                            title={sub.verifiedBy}
                                          >
                                            {sub.verifiedBy}
                                          </p>
                                        )}
                                        {sub.verificationNotes && (
                                          <p
                                            className="text-[10px] text-slate-400 italic truncate max-w-[150px] mx-auto"
                                            title={sub.verificationNotes}
                                          >
                                            &ldquo;{sub.verificationNotes}&rdquo;
                                          </p>
                                        )}
                                      </td>

                                      <td className="py-2.5 px-4 align-top text-center">
                                        {linkedSubPkpt ? (
                                          <span
                                            className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 rounded-md whitespace-nowrap"
                                            title={linkedSubPkpt.title}
                                          >
                                            <CheckCircle2 className="w-3 h-3" />
                                            <span>PKPT ({linkedSubPkpt.priorityScore})</span>
                                          </span>
                                        ) : onNavigateToPkptWithRkaSub && !isRejected && sub.status !== 'Ditolak' ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onNavigateToPkptWithRkaSub({
                                                subItem: sub,
                                                parentItem: item,
                                              })
                                            }
                                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-slate-700 bg-white hover:bg-emerald-50 hover:text-emerald-900 border border-slate-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                            title="Tarik Sub-Program ini menjadi objek pengawasan PKPT"
                                          >
                                            <CalendarCheck className="w-3 h-3 text-emerald-700" />
                                            <span>PKPT</span>
                                            <ArrowRight className="w-3 h-3" />
                                          </button>
                                        ) : (
                                          <span className="text-[10px] text-slate-400">
                                            Belum PKPT
                                          </span>
                                        )}
                                      </td>

                                      <td className="py-2.5 px-4 align-top text-center">
                                        <div className="flex items-center justify-center gap-1 flex-wrap">
                                          {(canApproveRka || canManage) && !isRejected && (
                                            <button
                                              type="button"
                                              onClick={() => openSubRevisionModal(item, sub)}
                                              className="inline-flex items-center gap-1 px-2 py-1 text-[10px] font-bold text-amber-900 bg-amber-50 hover:bg-amber-100 border border-amber-300 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                              title="Catat Adendum RKA Perubahan Sub-Program"
                                            >
                                              <FileClock className="w-3 h-3" />
                                              <span>Perubahan</span>
                                            </button>
                                          )}
                                          {canVerifyFinance && !isRejected && (
                                            <button
                                              type="button"
                                              onClick={() => openVerifySubModal(item, sub)}
                                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                              title="Verifikasi Realisasi & Tetapkan Tanggal Verifikasi (Bidang Keuangan)"
                                            >
                                              <ShieldCheck className="w-3 h-3" />
                                              <span>Verifikasi</span>
                                            </button>
                                          )}
                                          {canAddOrEditSubHere && (
                                            <button
                                              type="button"
                                              onClick={() => openEditSubModal(item, sub)}
                                              className="p-1 text-slate-500 hover:text-emerald-700 rounded-md transition-colors cursor-pointer"
                                              title="Edit Sub-Program & Realisasi"
                                            >
                                              <Edit2 className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                          {canDeleteThisSub && (
                                            <button
                                              type="button"
                                              onClick={() => handleDeleteSubItem(item, sub)}
                                              className="p-1 text-slate-500 hover:text-rose-600 rounded-md transition-colors cursor-pointer"
                                              title="Hapus Sub-Program"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                })}
                            </React.Fragment>
                          );
                        })}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Add / Edit RKA (Mendukung Program Pendapatan & Belanja + Usulan Unit) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-[#0d3824] to-[#105234] text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {editingItem
                  ? 'Edit Pos Anggaran Induk (RKA)'
                  : canManage
                  ? 'Input Pos Anggaran Induk (RKA Manual)'
                  : 'Ajukan Usulan Program Unit (RKA)'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-emerald-200 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 text-xs overflow-y-auto flex-1">
              {/* Jenis Program: Belanja vs Pendapatan vs Tidak Masuk Belanja & Pendapatan */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Jenis Pos RKA
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={!editingItem && !canManage && !canAjukanUsulan}
                    onClick={() => {
                      setFormEntryType('BELANJA');
                      if (!editingItem) {
                        const activeParentCat = isManualGroupCategoryMode
                          ? formManualGroupCategory
                          : formParentCategory;
                        const activeCat =
                          isSuperUser && isManualCategoryMode ? formManualCategory : formCategory;
                        applyScopeFromCategories(activeParentCat, activeCat, 'BELANJA');
                      }
                    }}
                    className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      formEntryType === 'BELANJA'
                        ? 'bg-emerald-50 border-emerald-600 text-emerald-950 ring-1 ring-emerald-600'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <p className="font-bold">Program Kerja / Belanja (Biaya &amp; Investasi)</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Alokasi pagu biaya operasional, pemeliharaan, atau belanja modal unit
                    </p>
                  </button>
                  <button
                    type="button"
                    disabled={!editingItem && !canAddPendapatan}
                    onClick={() => {
                      setFormEntryType('PENDAPATAN');
                      if (!editingItem) {
                        const activeParentCat = isManualGroupCategoryMode
                          ? formManualGroupCategory
                          : formParentCategory;
                        const activeCat =
                          isSuperUser && isManualCategoryMode ? formManualCategory : formCategory;
                        applyScopeFromCategories(activeParentCat, activeCat, 'PENDAPATAN');
                      }
                    }}
                    className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      formEntryType === 'PENDAPATAN'
                        ? 'bg-teal-50 border-teal-600 text-teal-950 ring-1 ring-teal-600'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <p className="font-bold">Program Penghasil Uang (Target Pendapatan)</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Rekening air, pasang baru (SR), jasa non-air, denda, atau pendapatan lain-lain
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormEntryType('NON_PENDAPATAN_BELANJA');
                      setFormAccountingScope('NERACA_ARUS_KAS');
                      const hint =
                        (isManualGroupCategoryMode
                          ? formManualGroupCategory
                          : formParentCategory) ||
                        (isSuperUser && isManualCategoryMode ? formManualCategory : formCategory) ||
                        formProgramName;
                      const inferred = inferDefaultNonPlGroups(hint, 'NON_PENDAPATAN_BELANJA');
                      setFormBalanceSheetGroup(inferred.balanceSheetGroup);
                      setFormCashFlowGroup(inferred.cashFlowGroup);
                    }}
                    className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      formEntryType === 'NON_PENDAPATAN_BELANJA'
                        ? 'bg-indigo-50 border-indigo-600 text-indigo-950 ring-1 ring-indigo-600'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <p className="font-bold">Tidak Masuk Belanja &amp; Pendapatan</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Pos pembiayaan, neraca, atau kegiatan khusus di luar total Belanja, Pendapatan &amp; Laba Rugi
                    </p>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tahun Anggaran</label>
                  <input
                    type="number"
                    required
                    min={2020}
                    max={2100}
                    value={formYear}
                    onChange={(e) => setFormYear(parseInt(e.target.value, 10) || activeYear)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kode Rekening / Pos Induk RKA
                  </label>
                  <input
                    type="text"
                    required
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    placeholder={
                      formEntryType === 'PENDAPATAN'
                        ? 'RKA-PDPT-2027-001'
                        : formEntryType === 'NON_PENDAPATAN_BELANJA'
                        ? 'RKA-NON-2027-001'
                        : 'RKA-2027-001'
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold uppercase"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block font-semibold text-slate-700">
                    Kategori (Pengelompokan Hierarki Daftar Anggaran)
                  </label>
                  <div className="flex items-center gap-2">
                    {canManage && (
                      <>
                        <button
                          type="button"
                          onClick={() => setIsGroupCategoryModalOpen(true)}
                          className="text-[11px] font-semibold text-slate-600 hover:text-emerald-800 underline cursor-pointer"
                          title="Tambah, edit, atau hapus daftar Kategori"
                        >
                          Kelola Kategori
                        </button>
                        <span className="text-slate-300">·</span>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const nextMode = !isManualGroupCategoryMode;
                        setIsManualGroupCategoryMode(nextMode);
                        if (nextMode && !formManualGroupCategory) {
                          setFormManualGroupCategory('');
                        }
                      }}
                      className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 underline cursor-pointer"
                    >
                      {isManualGroupCategoryMode ? 'Pilih dari Daftar' : '+ Tambah Kategori Baru'}
                    </button>
                  </div>
                </div>

                {isManualGroupCategoryMode ? (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      value={formManualGroupCategory}
                      onChange={(e) => setFormManualGroupCategory(e.target.value)}
                      placeholder="Ketik nama Kategori baru (contoh: Pendapatan Usaha, Belanja Investasi)..."
                      className="w-full px-3 py-2 bg-emerald-50/70 border border-emerald-400 rounded-lg font-semibold text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
                    />
                    <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={saveNewGroupCategoryToMaster}
                        onChange={(e) => setSaveNewGroupCategoryToMaster(e.target.checked)}
                        className="rounded-xs text-emerald-700 focus:ring-emerald-600"
                      />
                      <span>Simpan kategori ini ke daftar pilihan agar bisa dipakai kembali</span>
                    </label>
                  </div>
                ) : (
                  <select
                    value={formParentCategory}
                    onChange={(e) => {
                      if (e.target.value === '__MANUAL_GROUP__') {
                        setIsManualGroupCategoryMode(true);
                        setFormManualGroupCategory('');
                      } else {
                        const nextVal = e.target.value;
                        setFormParentCategory(nextVal);
                        const activeCat =
                          isSuperUser && isManualCategoryMode ? formManualCategory : formCategory;
                        applyScopeFromCategories(nextVal, activeCat, formEntryType);
                      }
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold text-slate-900"
                  >
                    <option value="">-- Pilih / Tanpa Kategori --</option>
                    {groupCategoryOptions.map((gc) => {
                      const gcMeta = masterGroupCategories.find(
                        (m) => m.name.trim().toLowerCase() === gc.trim().toLowerCase()
                      );
                      const isNonPl = gcMeta?.accountingScope === 'NERACA_ARUS_KAS';
                      return (
                        <option key={gc} value={gc}>
                          {gc}
                          {isNonPl ? ' [Non-Laba Rugi → Neraca & Arus Kas]' : ''}
                        </option>
                      );
                    })}
                    <option value="__MANUAL_GROUP__">+ Tambah Kategori Baru...</option>
                  </select>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {formEntryType === 'PENDAPATAN'
                    ? 'Nama Program Penghasil Uang / Pos Pendapatan'
                    : formEntryType === 'NON_PENDAPATAN_BELANJA'
                    ? 'Nama Pos / Kegiatan (Tidak Masuk Belanja & Pendapatan)'
                    : 'Nama Program Kerja / Kegiatan RKA'}
                </label>
                <input
                  type="text"
                  required
                  value={formProgramName}
                  onChange={(e) => setFormProgramName(e.target.value)}
                  placeholder={
                    formEntryType === 'PENDAPATAN'
                      ? 'Contoh: Target Penjualan Air Minum Pelanggan Rumah Tangga & Niaga'
                      : formEntryType === 'NON_PENDAPATAN_BELANJA'
                      ? 'Contoh: Penyertaan Modal Daerah / Angsuran Pokok Pinjaman / Dana Cadangan'
                      : 'Contoh: Rehabilitasi Jaringan Pipa Distribusi & Penggantian Water Meter Pelanggan'
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Unit Kerja Pelaksana / Pemilik Risiko
                  </label>
                  <select
                    value={formUnitId}
                    onChange={(e) => {
                      const uid = e.target.value;
                      setFormUnitId(uid);
                      if (!formProposingUnitId) setFormProposingUnitId(uid);
                      const found = effectiveUnits.find((u) => u.id === uid);
                      if (found) setFormPic(found.headName || found.name);
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    {effectiveUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Bidang / Unit Pengusul Program
                  </label>
                  <select
                    value={formProposingUnitId || formUnitId}
                    onChange={(e) => setFormProposingUnitId(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    {effectiveUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block font-semibold text-slate-700">Bidang / Kategori Program</label>
                    {isSuperUser && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsCategoryModalOpen(true)}
                          className="text-[11px] font-semibold text-slate-600 hover:text-emerald-800 underline cursor-pointer"
                          title="Tambah, edit, atau hapus daftar Bidang / Kategori"
                        >
                          Kelola Daftar
                        </button>
                        <span className="text-slate-300">·</span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextMode = !isManualCategoryMode;
                            setIsManualCategoryMode(nextMode);
                            if (nextMode && !formManualCategory) {
                              setFormManualCategory('');
                            }
                          }}
                          className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 underline cursor-pointer"
                        >
                          {isManualCategoryMode ? 'Pilih dari Daftar' : '+ Input Manual'}
                        </button>
                      </div>
                    )}
                  </div>

                  {isSuperUser && isManualCategoryMode ? (
                    <div className="space-y-1.5">
                      <input
                        type="text"
                        required
                        value={formManualCategory}
                        onChange={(e) => setFormManualCategory(e.target.value)}
                        placeholder="Ketik bidang / kategori program manual..."
                        className="w-full px-3 py-2 bg-emerald-50/70 border border-emerald-400 rounded-lg font-semibold text-slate-900 focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
                      />
                      <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={saveNewCategoryToMaster}
                          onChange={(e) => setSaveNewCategoryToMaster(e.target.checked)}
                          className="rounded-xs text-emerald-700 focus:ring-emerald-600"
                        />
                        <span>Simpan bidang ini ke daftar pilihan RKA</span>
                      </label>
                    </div>
                  ) : (
                    <select
                      value={formCategory}
                      onChange={(e) => {
                        if (e.target.value === '__MANUAL__') {
                          setIsManualCategoryMode(true);
                          setFormManualCategory('');
                        } else {
                          const nextVal = e.target.value;
                          setFormCategory(nextVal);
                          const activeParentCat = isManualGroupCategoryMode
                            ? formManualGroupCategory
                            : formParentCategory;
                          applyScopeFromCategories(activeParentCat, nextVal, formEntryType);
                        }
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    >
                      {modalCategoryOptions.map((cat) => {
                        const catMeta = masterCategories.find(
                          (m) => m.name.trim().toLowerCase() === cat.trim().toLowerCase()
                        );
                        const isNonPl = catMeta?.accountingScope === 'NERACA_ARUS_KAS';
                        return (
                          <option key={cat} value={cat}>
                            {cat}
                            {isNonPl ? ' [Non-Laba Rugi → Neraca & Arus Kas]' : ''}
                          </option>
                        );
                      })}
                      {isSuperUser && (
                        <option value="__MANUAL__">+ Input Bidang / Kategori Manual...</option>
                      )}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {formEntryType === 'PENDAPATAN'
                      ? 'Sumber Penerimaan'
                      : formEntryType === 'NON_PENDAPATAN_BELANJA'
                      ? 'Sumber Pembiayaan / Keterangan Pos Neraca'
                      : 'Sumber Dana'}
                  </label>
                  <input
                    type="text"
                    value={formFundingSource}
                    onChange={(e) => setFormFundingSource(e.target.value)}
                    placeholder={
                      formEntryType === 'PENDAPATAN'
                        ? 'Contoh: Rekening Air / Sambungan Baru / Non-Air'
                        : formEntryType === 'NON_PENDAPATAN_BELANJA'
                        ? 'Contoh: Penyertaan Modal Pemda / Fasilitas Pinjaman / Kas Cadangan'
                        : 'Contoh: Kas Operasional PDAM / Penyertaan Modal / APBD'
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              {/* Perlakuan Laporan Keuangan: Laba Rugi vs Neraca & Arus Kas */}
              <div
                className={`p-3.5 rounded-xl border space-y-2.5 ${
                  formAccountingScope === 'NERACA_ARUS_KAS'
                    ? 'bg-indigo-50/70 border-indigo-200'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-slate-800">
                      Perlakuan Laporan Keuangan (Integrasi Manajemen Keuangan)
                    </p>
                    <p className="text-[10px] text-slate-500">
                      Tentukan apakah kategori/pos ini dihitung ke Laba Rugi Perusahaan atau dikecualikan ke Neraca &amp; Arus Kas.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const activeParentCat = isManualGroupCategoryMode
                        ? formManualGroupCategory
                        : formParentCategory;
                      const activeCat =
                        isSuperUser && isManualCategoryMode ? formManualCategory : formCategory;
                      applyScopeFromCategories(activeParentCat, activeCat, formEntryType);
                    }}
                    className="text-[10px] font-semibold text-emerald-700 hover:text-emerald-900 underline cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Ikuti Default Kategori
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={formEntryType === 'NON_PENDAPATAN_BELANJA'}
                    onClick={() => {
                      setFormAccountingScope('LABA_RUGI');
                      setFormCashFlowGroup('Operasional');
                    }}
                    className={`p-2.5 rounded-lg border text-left transition-colors ${
                      formEntryType === 'NON_PENDAPATAN_BELANJA'
                        ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
                        : formAccountingScope === 'LABA_RUGI'
                        ? 'bg-white border-emerald-600 text-emerald-950 ring-1 ring-emerald-600 cursor-pointer'
                        : 'bg-white/70 border-slate-200 text-slate-700 hover:bg-white cursor-pointer'
                    }`}
                  >
                    <p className="font-bold text-[11px]">Masuk Laba Rugi (Operasional)</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      {formEntryType === 'NON_PENDAPATAN_BELANJA'
                        ? 'Non-aktif untuk Pos Tidak Masuk Belanja & Pendapatan (otomatis ke Neraca & Arus Kas).'
                        : 'Dihitung dalam Proyeksi Laba/(Rugi) RKA & Laporan Laba Rugi Perusahaan.'}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormAccountingScope('NERACA_ARUS_KAS');
                      const hint =
                        (isManualGroupCategoryMode
                          ? formManualGroupCategory
                          : formParentCategory) ||
                        (isSuperUser && isManualCategoryMode ? formManualCategory : formCategory) ||
                        formProgramName;
                      const inferred = inferDefaultNonPlGroups(hint, formEntryType);
                      if (!formBalanceSheetGroup) {
                        setFormBalanceSheetGroup(inferred.balanceSheetGroup);
                      }
                      if (formCashFlowGroup === 'Operasional') {
                        setFormCashFlowGroup(inferred.cashFlowGroup);
                      }
                    }}
                    className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      formAccountingScope === 'NERACA_ARUS_KAS'
                        ? 'bg-white border-indigo-600 text-indigo-950 ring-1 ring-indigo-600'
                        : 'bg-white/70 border-slate-200 text-slate-700 hover:bg-white'
                    }`}
                  >
                    <p className="font-bold text-[11px]">Non-Laba Rugi — Masuk Neraca &amp; Arus Kas</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Tidak dihitung ke Laba/Rugi; dicatat ke Pos Neraca &amp; Laporan Arus Kas.
                    </p>
                  </button>
                </div>

                {formAccountingScope === 'NERACA_ARUS_KAS' && (
                  <div className="space-y-2 pt-1">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-indigo-950 mb-1">
                          Pos Neraca Target
                        </label>
                        <select
                          value={formBalanceSheetGroup}
                          onChange={(e) =>
                            setFormBalanceSheetGroup(e.target.value as RKABalanceSheetGroup)
                          }
                          className="w-full px-2.5 py-1.5 bg-white border border-indigo-300 rounded-lg text-xs font-semibold text-slate-800"
                        >
                          <option value="ASET_TETAP">
                            {RKA_BALANCE_SHEET_GROUP_LABELS.ASET_TETAP}
                          </option>
                          <option value="ASET_LANCAR">
                            {RKA_BALANCE_SHEET_GROUP_LABELS.ASET_LANCAR}
                          </option>
                          <option value="KEWAJIBAN">
                            {RKA_BALANCE_SHEET_GROUP_LABELS.KEWAJIBAN}
                          </option>
                          <option value="EKUITAS">
                            {RKA_BALANCE_SHEET_GROUP_LABELS.EKUITAS}
                          </option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-indigo-950 mb-1">
                          Kelompok Arus Kas Target
                        </label>
                        <select
                          value={formCashFlowGroup}
                          onChange={(e) =>
                            setFormCashFlowGroup(e.target.value as RKACashFlowCategory)
                          }
                          className="w-full px-2.5 py-1.5 bg-white border border-indigo-300 rounded-lg text-xs font-semibold text-slate-800"
                        >
                          <option value="Investasi">{RKA_CASH_FLOW_LABELS.Investasi}</option>
                          <option value="Pendanaan">{RKA_CASH_FLOW_LABELS.Pendanaan}</option>
                          <option value="Operasional">{RKA_CASH_FLOW_LABELS.Operasional}</option>
                        </select>
                      </div>
                    </div>
                    <p className="text-[10px] text-indigo-900 bg-white/80 border border-indigo-200 rounded-lg px-2.5 py-1.5 leading-relaxed">
                      <strong>Penyelarasan Otomatis:</strong> Pos ini dikecualikan dari perhitungan{' '}
                      <strong>Laba/Rugi Perusahaan</strong>. Saat direalisasikan melalui BKM/BKK di{' '}
                      <strong>Manajemen Keuangan</strong>, akun lawan otomatis diarahkan ke COA{' '}
                      <strong>Neraca ({RKA_BALANCE_SHEET_SHORT_LABELS[formBalanceSheetGroup]})</strong> dan diklasifikasikan sebagai{' '}
                      <strong>{RKA_CASH_FLOW_LABELS[formCashFlowGroup]}</strong>.
                    </p>
                  </div>
                )}
              </div>

              {/* Kalkulator Volume & Satuan -> Pagu/Target */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                    <Calculator className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Rincian Volume, Satuan &amp; Harga Satuan (Opsional)</span>
                  </span>
                  {formVolume > 0 && formUnitPrice > 0 && (
                    <button
                      type="button"
                      onClick={() => setFormBudgetAmount(Math.round(formVolume * formUnitPrice))}
                      className="px-2 py-0.5 text-[10px] font-bold text-emerald-900 bg-emerald-100 hover:bg-emerald-200 rounded-sm cursor-pointer"
                    >
                      Terapkan (Rp {Math.round(formVolume * formUnitPrice).toLocaleString('id-ID')})
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Volume / Kuantitas
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={formVolume}
                      onChange={(e) => setFormVolume(parseFloat(e.target.value) || 0)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Satuan (m3, SR, Unit, Paket)
                    </label>
                    <input
                      type="text"
                      value={formUnitMeasure}
                      onChange={(e) => setFormUnitMeasure(e.target.value)}
                      placeholder="Contoh: SR / Paket / Meter"
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Tarif / Harga Satuan (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={formUnitPrice}
                      onChange={(e) => setFormUnitPrice(parseInt(e.target.value, 10) || 0)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Output / Indikator Kinerja Utama Program
                  </label>
                  <input
                    type="text"
                    value={formTargetOutput}
                    onChange={(e) => setFormTargetOutput(e.target.value)}
                    placeholder="Contoh: Penambahan 350 SR aktif / Penurunan NRW 2%"
                    className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {formEntryType === 'PENDAPATAN'
                      ? 'Target Pendapatan Induk (Rp)'
                      : formEntryType === 'NON_PENDAPATAN_BELANJA'
                      ? 'Nilai Pagu / Alokasi Pos Induk (Rp)'
                      : 'Pagu Anggaran Induk (Rp)'}
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={formBudgetAmount}
                    onChange={(e) => setFormBudgetAmount(parseInt(e.target.value, 10) || 0)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold text-emerald-900"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Prioritas Strategis</label>
                  <select
                    value={formStrategicPriority}
                    onChange={(e) => setFormStrategicPriority(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                  >
                    <option value="Tinggi">Tinggi (Program Utama)</option>
                    <option value="Sedang">Sedang</option>
                    <option value="Rendah">Rendah</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status Pos Induk</label>
                  {canApproveRka ? (
                    <select
                      value={formStatus}
                      onChange={(e) => setFormStatus(e.target.value as RKAStatus)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                    >
                      <option value="Usulan">Usulan Unit</option>
                      <option value="Disetujui RKAP">Disetujui RKAP</option>
                      <option value="Berjalan">Berjalan</option>
                      <option value="Selesai">Selesai</option>
                      <option value="Ditolak">Ditolak</option>
                    </select>
                  ) : (
                    <div className="px-3 py-2 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 font-semibold">
                      Usulan Unit (Menunggu Persetujuan SPI / Keuangan / Direktur)
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Penanggung Jawab (PIC)</label>
                  <input
                    type="text"
                    value={formPic}
                    onChange={(e) => setFormPic(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                Setelah Pos Induk tersimpan, pecahkan ke dalam rincian <strong>Sub-Program Kerja</strong> (bulanan &amp; unit lokasi pelayanan) agar dapat diverifikasi Bidang Keuangan dan ditarik ke <strong>PKPT</strong>.
              </p>

              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center justify-between">
                <span className="text-[11px] font-semibold text-emerald-900">
                  Estimasi Bobot Pengaruh Materialitas RKA terhadap Prioritas PKPT:
                </span>
                <span className="text-sm font-black font-mono text-emerald-800">
                  {calculateRkaWeightScore(formBudgetAmount, formStrategicPriority)} / 100
                </span>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Catatan / Keterangan Anggaran</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Rincian sumber dana, asumsi perhitungan, atau catatan evaluasi SPI..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-sm cursor-pointer"
                >
                  {canApproveRka ? 'Simpan Pos Anggaran Induk' : 'Kirim Usulan Program'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit Sub-Program Kerja & Realisasi (Berjenjang — Objek Penarikan PKPT) */}
      {isSubModalOpen && subParentItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-xl max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-[#0d3824] to-[#105234] text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-amber-300" />
                  <span>
                    {editingSubItem ? 'Edit Sub-Program Kerja & Realisasi' : 'Tambah Sub-Program Kerja RKA'}
                  </span>
                </h3>
                <p className="text-[11px] text-emerald-200 mt-0.5">
                  Pos Induk: <span className="font-mono font-bold text-white">{subParentItem.code}</span> (
                  {RKA_ENTRY_TYPE_SHORT_LABELS[resolveRkaEntryType(subParentItem)]}) ·{' '}
                  {subParentItem.programName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSubModalOpen(false)}
                className="text-emerald-200 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveSubItem} className="p-6 space-y-4 text-xs overflow-y-auto flex-1">
              {(() => {
                const siblingAllocated = (subItemsByParentMap.get(subParentItem.id) || [])
                  .filter((s) => s.id !== editingSubItem?.id)
                  .reduce((sum, s) => sum + (s.allocatedBudget || 0), 0);
                const projectedTotal = siblingAllocated + (Number(subFormAllocatedBudget) || 0);
                const parentCeiling = subParentItem.budgetAmount || 0;
                const ceilingDiff = parentCeiling - projectedTotal;
                const isExceeded = parentCeiling > 0 && ceilingDiff < 0;
                const canAutoRaise = canEditOrDeleteParent(subParentItem);

                return (
                  <div
                    className={`p-3 rounded-xl border text-[11px] space-y-2 ${
                      isExceeded
                        ? 'bg-rose-50 border-rose-300 text-rose-900'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <span className="text-slate-500 block">
                          {resolveRkaEntryType(subParentItem) === 'PENDAPATAN'
                            ? 'Target Induk'
                            : resolveRkaEntryType(subParentItem) === 'NON_PENDAPATAN_BELANJA'
                            ? 'Alokasi Induk'
                            : 'Pagu Induk'}
                        </span>
                        <strong className="font-mono text-slate-900">
                          Rp {parentCeiling.toLocaleString('id-ID')}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Total Alokasi Sub</span>
                        <strong className="font-mono">Rp {projectedTotal.toLocaleString('id-ID')}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block">
                          {isExceeded ? 'Melebihi Induk' : 'Sisa Pagu/Target Induk'}
                        </span>
                        <strong
                          className={`font-mono ${
                            isExceeded ? 'text-rose-700' : 'text-emerald-800'
                          }`}
                        >
                          Rp {Math.abs(ceilingDiff).toLocaleString('id-ID')}
                        </strong>
                      </div>
                    </div>
                    {isExceeded && (
                      <div className="pt-2 border-t border-rose-200 space-y-1.5 text-[11px]">
                        <p className="font-semibold text-rose-800">
                          Total sub-program tidak boleh melebihi Pos Induk (lebih Rp{' '}
                          {Math.abs(ceilingDiff).toLocaleString('id-ID')}).
                        </p>
                        {canAutoRaise && (
                          <label className="flex items-start gap-2 cursor-pointer text-rose-900 font-medium">
                            <input
                              type="checkbox"
                              checked={syncParentBudgetWithSubs}
                              onChange={(e) => {
                                setSyncParentBudgetWithSubs(e.target.checked);
                                setSubFormError('');
                              }}
                              className="mt-0.5 rounded border-rose-400 text-emerald-700 focus:ring-emerald-600"
                            />
                            <span>
                              Otomatis naikkan Pagu/Target Pos Induk menjadi{' '}
                              <strong className="font-mono">
                                Rp {projectedTotal.toLocaleString('id-ID')}
                              </strong>{' '}
                              agar selaras dengan total sub-program.
                            </span>
                          </label>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Pilihan Jenis Sub-Program: Pendapatan vs Pengeluaran */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Jenis Sub-Program (Pendapatan / Pengeluaran)
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSubFormEntryType('BELANJA')}
                    className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      subFormEntryType === 'BELANJA'
                        ? 'bg-emerald-50 border-emerald-600 text-emerald-950 ring-1 ring-emerald-600'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <p className="font-bold">Pengeluaran</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Alokasi belanja, biaya operasional, investasi aset, atau pengeluaran kas sub-program
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubFormEntryType('PENDAPATAN')}
                    className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      subFormEntryType === 'PENDAPATAN'
                        ? 'bg-teal-50 border-teal-600 text-teal-950 ring-1 ring-teal-600'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <p className="font-bold">Pendapatan</p>
                    <p className="text-[10px] text-slate-500 mt-0.5">
                      Target pendapatan, penerimaan usaha, atau arus kas masuk sub-program
                    </p>
                  </button>
                </div>
                {(() => {
                  const parentType = resolveRkaEntryType(subParentItem);
                  if (
                    parentType !== 'NON_PENDAPATAN_BELANJA' &&
                    subFormEntryType !== parentType
                  ) {
                    return (
                      <p className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-[10px] text-amber-900">
                        Catatan: Pos Induk ini bertipe{' '}
                        <strong>{RKA_ENTRY_TYPE_SHORT_LABELS[parentType]}</strong>. Sub-program tetap
                        dihitung dalam plafon Pos Induk tersebut pada rekap RKA &amp; Dashboard Bulanan.
                        Gunakan Pos Induk yang sesuai atau tipe{' '}
                        <strong>Tidak Masuk Belanja &amp; Pendapatan</strong> bila membutuhkan arus kas
                        campuran.
                      </p>
                    );
                  }
                  return null;
                })()}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Kode Sub-Program</label>
                  <input
                    type="text"
                    required
                    value={subFormCode}
                    onChange={(e) => setSubFormCode(e.target.value)}
                    placeholder={`${subParentItem.code}.01`}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold uppercase"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Waktu Pelaksanaan</label>
                  <select
                    value={subFormExecutionMonth}
                    onChange={(e) => setSubFormExecutionMonth(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                  >
                    {FISCAL_MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {m} {subParentItem.year}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nama Sub-Program Kerja / Uraian Kegiatan (Objek PKPT)
                </label>
                <input
                  type="text"
                  required
                  value={subFormProgramName}
                  onChange={(e) => setSubFormProgramName(e.target.value)}
                  placeholder="Contoh: Pengadaan Pipa HDPE Zona II / Target Penjualan Air Unit Timur"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Unit Lokasi (Master Data Unit Pelayanan)</span>
                </label>
                <select
                  required={serviceLocationUnits.length > 0}
                  value={subFormLocationUnitId}
                  onChange={(e) => setSubFormLocationUnitId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold text-slate-900"
                >
                  <option value="">-- Pilih Unit Lokasi Pelayanan --</option>
                  {editingSubItem?.locationUnitId &&
                    !effectiveUnits.some((u) => u.id === editingSubItem.locationUnitId) && (
                      <option value={editingSubItem.locationUnitId}>
                        {editingSubItem.locationUnitName || editingSubItem.locationUnitId}
                      </option>
                    )}
                  {serviceLocationUnits.length > 0 && (
                    <optgroup label="Master Data Unit Pelayanan">
                      {serviceLocationUnits.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                          {u.location && !u.name.toLowerCase().includes(u.location.toLowerCase())
                            ? ` — ${u.location}`
                            : ''}{' '}
                          ({u.code})
                        </option>
                      ))}
                    </optgroup>
                  )}
                  {otherLocationUnits.length > 0 && (
                    <optgroup label="Kantor Pusat & Bidang Lainnya">
                      {otherLocationUnits.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                          {u.location ? ` — ${u.location}` : ''} ({u.code})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                {(() => {
                  const chosen = effectiveUnits.find((u) => u.id === subFormLocationUnitId);
                  if (!chosen) return null;
                  return (
                    <p className="text-[10px] text-emerald-700 mt-1">
                      Wilayah / Lokasi: <strong>{chosen.location || chosen.name}</strong> · Kepala Unit:{' '}
                      {chosen.headName || '-'}
                    </p>
                  );
                })()}
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-700">
                    Volume &amp; Target Output Sub-Program (Opsional)
                  </span>
                  {subFormVolume > 0 && subFormUnitPrice > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSubFormAllocatedBudget(Math.round(subFormVolume * subFormUnitPrice))
                      }
                      className="px-2 py-0.5 text-[10px] font-bold text-emerald-900 bg-emerald-100 hover:bg-emerald-200 rounded-sm cursor-pointer"
                    >
                      Hitung Rp {Math.round(subFormVolume * subFormUnitPrice).toLocaleString('id-ID')}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={0}
                    value={subFormVolume}
                    onChange={(e) => setSubFormVolume(parseFloat(e.target.value) || 0)}
                    placeholder="Volume"
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                  <input
                    type="text"
                    value={subFormUnitMeasure}
                    onChange={(e) => setSubFormUnitMeasure(e.target.value)}
                    placeholder="Satuan (m3, SR, Paket)"
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                  />
                  <input
                    type="number"
                    min={0}
                    value={subFormUnitPrice}
                    onChange={(e) => setSubFormUnitPrice(parseInt(e.target.value, 10) || 0)}
                    placeholder="Harga Satuan (Rp)"
                    className="px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <input
                  type="text"
                  value={subFormTargetOutput}
                  onChange={(e) => setSubFormTargetOutput(e.target.value)}
                  placeholder="Output target sub-program (mis. Pemasangan 45 SR baru)"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {subFormEntryType === 'PENDAPATAN'
                      ? 'Target Pendapatan Sub-Program (Rp)'
                      : 'Pagu Pengeluaran Sub-Program (Rp)'}
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={subFormAllocatedBudget}
                    onChange={(e) => setSubFormAllocatedBudget(parseInt(e.target.value, 10) || 0)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    {subFormEntryType === 'PENDAPATAN' ? 'Realisasi Penerimaan (Rp)' : 'Realisasi Pengeluaran (Rp)'}
                  </label>
                  <input
                    type="number"
                    min={editingSubItem?.financePostedRealization || 0}
                    value={subFormRealizationAmount}
                    onChange={(e) => {
                      setSubFormRealizationAmount(parseInt(e.target.value, 10) || 0);
                      setSubFormError('');
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold text-emerald-900"
                  />
                  {(editingSubItem?.financePostedRealization || 0) > 0 && (
                    <p className="text-[10px] text-slate-500 mt-1 font-mono">
                      Termasuk Rp {(editingSubItem?.financePostedRealization || 0).toLocaleString('id-ID')} dari Manajemen Keuangan
                    </p>
                  )}
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tanggal Realisasi</label>
                  <input
                    type="date"
                    value={subFormRealizationDate}
                    onChange={(e) => setSubFormRealizationDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status Pelaksanaan</label>
                  <select
                    value={subFormStatus}
                    onChange={(e) => setSubFormStatus(e.target.value as RKAStatus)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                  >
                    <option value="Usulan">Usulan</option>
                    <option value="Disetujui RKAP">Disetujui RKAP</option>
                    <option value="Berjalan">Berjalan</option>
                    <option value="Selesai">Selesai</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Penanggung Jawab (PIC)</label>
                  <input
                    type="text"
                    value={subFormPic}
                    onChange={(e) => setSubFormPic(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Keterangan / Bukti SPJ</label>
                <textarea
                  rows={2}
                  value={subFormNotes}
                  onChange={(e) => setSubFormNotes(e.target.value)}
                  placeholder="Nomor SPJ, nomor kontrak/SPK, atau keterangan realisasi keuangan..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              {subFormError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-[11px] font-medium flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{subFormError}</span>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsSubModalOpen(false)}
                  disabled={subSaving}
                  className="px-4 py-2 font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={subSaving}
                  className="px-4 py-2 font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {subSaving ? 'Menyimpan...' : 'Simpan Sub-Program'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Verifikasi Realisasi Bidang Keuangan */}
      {isVerifyModalOpen && verifyTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-[#0d3824] to-[#105234] text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-amber-300" />
                  <span>Verifikasi Realisasi Anggaran (Bidang Keuangan)</span>
                </h3>
                <p className="text-[11px] text-emerald-200 mt-0.5 font-mono">
                  {verifyTarget.mode === 'sub'
                    ? `${verifyTarget.sub.subCode} (Induk: ${verifyTarget.parent.code})`
                    : verifyTarget.parent.code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsVerifyModalOpen(false)}
                className="text-emerald-200 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveVerification} className="p-6 space-y-4 text-xs overflow-y-auto flex-1">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <p className="font-bold text-slate-900">
                  {verifyTarget.mode === 'sub'
                    ? verifyTarget.sub.programName
                    : verifyTarget.parent.programName}
                </p>
                {verifyTarget.mode === 'sub' && verifyTarget.sub.locationUnitName && (
                  <p className="text-[11px] font-semibold text-emerald-800 flex items-center gap-1">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span>{verifyTarget.sub.locationUnitName}</span>
                  </p>
                )}
                <p className="text-[11px] text-slate-600 font-mono">
                  Pagu / Alokasi: Rp{' '}
                  {(verifyTarget.mode === 'sub'
                    ? verifyTarget.sub.allocatedBudget
                    : verifyTarget.parent.budgetAmount
                  ).toLocaleString('id-ID')}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nilai Realisasi Terverifikasi (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={verifyRealizationAmount}
                    onChange={(e) => setVerifyRealizationAmount(parseInt(e.target.value, 10) || 0)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold text-emerald-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Tanggal Realisasi</span>
                  </label>
                  <input
                    type="date"
                    value={verifyRealizationDate}
                    onChange={(e) => setVerifyRealizationDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Status Verifikasi Keuangan
                  </label>
                  <select
                    value={verifyStatus}
                    onChange={(e) => setVerifyStatus(e.target.value as RKAVerificationStatus)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-bold text-slate-900"
                  >
                    <option value="Terverifikasi Keuangan">Terverifikasi Keuangan (Sah)</option>
                    <option value="Perlu Revisi">Perlu Revisi / Lengkapi SPJ</option>
                    <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Tanggal Verifikasi</span>
                  </label>
                  <input
                    type="date"
                    required={verifyStatus !== 'Menunggu Verifikasi'}
                    value={verifyDate}
                    onChange={(e) => setVerifyDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Petugas Verifikator (Bidang Keuangan)
                </label>
                <input
                  type="text"
                  required={verifyStatus !== 'Menunggu Verifikasi'}
                  value={verifyBy}
                  onChange={(e) => setVerifyBy(e.target.value)}
                  placeholder="Nama Pejabat / Staf Bidang Keuangan"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Catatan Pemeriksaan &amp; Verifikasi Keuangan
                </label>
                <textarea
                  rows={2}
                  value={verifyNotes}
                  onChange={(e) => setVerifyNotes(e.target.value)}
                  placeholder="Catatan kecocokan bukti kas, SP2D/SPJ, pajak, atau alasan revisi..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsVerifyModalOpen(false)}
                  disabled={verifySaving}
                  className="px-4 py-2 font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={verifySaving}
                  className="flex items-center gap-1.5 px-4 py-2 font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-sm cursor-pointer disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{verifySaving ? 'Menyimpan...' : 'Simpan Verifikasi'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Catat Adendum RKA Perubahan */}
      {revisionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-lg max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-[#0d3824] to-[#105234] text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <FileClock className="w-4 h-4 text-amber-300" />
                  <span>Catat Adendum RKA Perubahan</span>
                </h3>
                <p className="text-[11px] text-emerald-200 mt-0.5 font-mono">
                  {revisionTarget.mode === 'sub'
                    ? `${revisionTarget.sub.subCode} · Sub-Program`
                    : `${revisionTarget.item.code} · Pos Induk`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRevisionTarget(null)}
                className="text-emerald-200 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveRevision} className="p-6 space-y-4 text-xs overflow-y-auto flex-1">
              {(() => {
                const isSubRev = revisionTarget.mode === 'sub';
                const currentBd = isSubRev
                  ? getSubBudgetBreakdown(revisionTarget.sub)
                  : getRkaBudgetBreakdown(revisionTarget.item);
                const progName = isSubRev
                  ? revisionTarget.sub.programName
                  : revisionTarget.item.programName;
                const delta = (Number(revNewBudget) || 0) - currentBd.effectiveBudget;

                return (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1.5">
                    <p className="font-bold text-slate-900">{progName}</p>
                    <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] font-mono tabular-nums">
                      <div>
                        <span className="text-slate-500 block font-sans">RKAP Murni</span>
                        <strong className="text-slate-800">
                          Rp {currentBd.murniBudget.toLocaleString('id-ID')}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block font-sans">Nilai Saat Ini</span>
                        <strong className="text-slate-900">
                          Rp {currentBd.effectiveBudget.toLocaleString('id-ID')}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500 block font-sans">Selisih Perubahan</span>
                        <strong className={delta >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                          {delta >= 0 ? '+' : '-'}Rp {Math.abs(delta).toLocaleString('id-ID')}
                        </strong>
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nilai Setelah Perubahan (Rp)
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={revNewBudget}
                    onChange={(e) => setRevNewBudget(parseInt(e.target.value, 10) || 0)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold text-slate-900"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tanggal Efektif Perubahan
                  </label>
                  <input
                    type="date"
                    required
                    value={revDate}
                    onChange={(e) => setRevDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Dasar / Alasan RKA Perubahan (Wajib)
                </label>
                <textarea
                  rows={3}
                  required
                  value={revReason}
                  onChange={(e) => setRevReason(e.target.value)}
                  placeholder="Contoh: Penyesuaian harga material / Pergeseran anggaran berdasarkan Berita Acara Adendum RKAP..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setRevisionTarget(null)}
                  disabled={revSaving}
                  className="px-4 py-2 font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={revSaving}
                  className="flex items-center gap-1.5 px-4 py-2 font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  <FileClock className="w-4 h-4" />
                  <span>{revSaving ? 'Menyimpan...' : 'Simpan RKA Perubahan'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Persetujuan / Penolakan Usulan Unit */}
      {approvalTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-[#0d3824] to-[#105234] text-white flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                {approvalTarget.decision === 'DISETUJUI' ? (
                  <ThumbsUp className="w-4 h-4 text-emerald-300" />
                ) : (
                  <ThumbsDown className="w-4 h-4 text-rose-300" />
                )}
                <span>
                  {approvalTarget.decision === 'DISETUJUI'
                    ? 'Setujui Usulan Unit ke RKAP'
                    : 'Tolak Usulan Unit'}
                </span>
              </h3>
              <button
                type="button"
                onClick={() => setApprovalTarget(null)}
                className="text-emerald-200 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmApproval} className="p-6 space-y-4 text-xs">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                <p className="font-mono font-bold text-emerald-800">{approvalTarget.item.code}</p>
                <p className="font-bold text-slate-900">{approvalTarget.item.programName}</p>
                <p className="text-[11px] text-slate-600">
                  Pengusul: {approvalTarget.item.proposingUnitName || approvalTarget.item.unitName} ·{' '}
                  <span className="font-mono font-semibold">
                    Rp {(approvalTarget.item.budgetAmount || 0).toLocaleString('id-ID')}
                  </span>
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {approvalTarget.decision === 'DITOLAK'
                    ? 'Alasan Penolakan (Wajib Diisi)'
                    : 'Catatan Persetujuan RKAP (Opsional)'}
                </label>
                <textarea
                  rows={3}
                  required={approvalTarget.decision === 'DITOLAK'}
                  value={approvalNotesInput}
                  onChange={(e) => setApprovalNotesInput(e.target.value)}
                  placeholder={
                    approvalTarget.decision === 'DITOLAK'
                      ? 'Jelaskan alasan penolakan atau arahan revisi untuk unit pengusul...'
                      : 'Catatan penetapan RKAP...'
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setApprovalTarget(null)}
                  disabled={approvalSaving}
                  className="px-4 py-2 font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={approvalSaving}
                  className={`px-4 py-2 font-bold text-white rounded-lg cursor-pointer disabled:opacity-60 ${
                    approvalTarget.decision === 'DISETUJUI'
                      ? 'bg-emerald-700 hover:bg-emerald-800'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {approvalSaving
                    ? 'Memproses...'
                    : approvalTarget.decision === 'DISETUJUI'
                    ? 'Setujui Masuk RKAP'
                    : 'Tolak Usulan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Print Modal */}
      {isPrintModalOpen && (
        <DocumentPrintPreviewModal
          isOpen={isPrintModalOpen}
          onClose={() => setIsPrintModalOpen(false)}
          documentTitle="REKAPITULASI RENCANA KERJA DAN ANGGARAN (RKA)"
          documentSubtitle={`Tahun Anggaran ${selectedYear === 0 ? 'Multi Tahun' : selectedYear}`}
          documentNumber={`RKA/PTS/${selectedYear === 0 ? activeYear : selectedYear}`}
          initialSignatory1Role="Kepala Satuan Pengawasan Intern"
          initialSignatory2Role="Direktur Perumda Air Minum Tirta Saiyo"
          defaultShowSignatory2={true}
        >
          {() => (
            <div className="space-y-4 text-xs font-sans">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <p className="text-slate-500">Target Pendapatan:</p>
                  <p className="font-bold text-teal-800 font-mono tabular-nums">
                    Rp {rkaSummary.pendapatan.effectiveTarget.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10px] text-slate-500 font-mono tabular-nums">
                    Realisasi: Rp {rkaSummary.pendapatan.realization.toLocaleString('id-ID')} (
                    {rkaSummary.pendapatan.achievementPct}%)
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Pagu Belanja:</p>
                  <p className="font-bold text-slate-900 font-mono tabular-nums">
                    Rp {rkaSummary.belanja.effectiveBudget.toLocaleString('id-ID')}
                  </p>
                  <p className="text-[10px] text-slate-500 font-mono tabular-nums">
                    Serapan: Rp {rkaSummary.belanja.realization.toLocaleString('id-ID')} (
                    {rkaSummary.belanja.absorptionPct}%)
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Proyeksi Laba/(Rugi) RKA:</p>
                  <p
                    className={`font-bold font-mono tabular-nums ${
                      rkaSummary.labaRugi.proyeksiEfektif >= 0
                        ? 'text-emerald-800'
                        : 'text-rose-700'
                    }`}
                  >
                    {rkaSummary.labaRugi.proyeksiEfektif < 0 ? '(' : ''}Rp{' '}
                    {Math.abs(rkaSummary.labaRugi.proyeksiEfektif).toLocaleString('id-ID')}
                    {rkaSummary.labaRugi.proyeksiEfektif < 0 ? ')' : ''}
                  </p>
                  <p className="text-[9px] text-slate-500">Khusus pos Laba Rugi</p>
                </div>
                <div>
                  <p className="text-slate-500">Non-LR (Neraca &amp; Arus Kas):</p>
                  <p className="font-bold text-indigo-800 font-mono tabular-nums">
                    Rp{' '}
                    {(
                      rkaSummary.neracaArusKas.penerimaanEfektif +
                      rkaSummary.neracaArusKas.pengeluaranEfektif
                    ).toLocaleString('id-ID')}
                  </p>
                  <p className="text-[9px] text-slate-500">
                    {rkaSummary.neracaArusKas.programCount} Pos · Dikecualikan dari LR
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Cakupan PKPT Sub-Program:</p>
                  <p className="font-bold text-slate-900 font-mono tabular-nums">
                    {rkaSummary.pkptCoverage.linkedSubProgramsCount}/
                    {rkaSummary.pkptCoverage.totalSubPrograms} Sub ({rkaSummary.pkptCoverage.coveragePct}%)
                  </p>
                </div>
              </div>

              <table className="w-full text-left text-[10px] border-collapse border border-slate-300">
                <thead>
                  <tr className="bg-slate-100 font-bold text-slate-800">
                    <th className="p-2 border border-slate-300 w-8 text-center">No</th>
                    <th className="p-2 border border-slate-300">Jenis, Kategori &amp; Perlakuan</th>
                    <th className="p-2 border border-slate-300">Kode &amp; Uraian Program (Pos Induk / Sub-Program)</th>
                    <th className="p-2 border border-slate-300">Waktu</th>
                    <th className="p-2 border border-slate-300">Unit / PIC</th>
                    <th className="p-2 border border-slate-300 text-right">Murni &amp; Perubahan (Rp)</th>
                    <th className="p-2 border border-slate-300 text-right">Realisasi &amp; Tgl</th>
                    <th className="p-2 border border-slate-300 text-center">Verifikasi &amp; PKPT</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRka.map((r, i) => {
                    const summary = getParentSummary(r);
                    const bd = getRkaBudgetBreakdown(r);
                    const entryLabel = RKA_ENTRY_TYPE_SHORT_LABELS[resolveRkaEntryType(r)];
                    const cls = resolveRkaAccountingClassification(
                      r,
                      masterCategories,
                      masterGroupCategories
                    );
                    const isNonPl = cls.accountingScope === 'NERACA_ARUS_KAS';
                    return (
                      <React.Fragment key={r.id}>
                        <tr className={summary.hasChildren ? 'bg-slate-50/90 font-semibold' : ''}>
                          <td className="p-2 border border-slate-300 text-center align-top">{i + 1}</td>
                          <td className="p-2 border border-slate-300 align-top font-semibold text-slate-700">
                            <p>{(r.parentCategory || '').trim() || 'Tanpa Kategori'}</p>
                            <p className="text-[9px] font-bold uppercase text-slate-500">
                              {entryLabel} · {bd.stage}
                            </p>
                            {isNonPl ? (
                              <p className="text-[9px] font-bold text-indigo-800 mt-0.5">
                                Non-LR → {cls.balanceSheetGroup ? RKA_BALANCE_SHEET_SHORT_LABELS[cls.balanceSheetGroup] : 'Neraca'} · Kas {cls.cashFlowGroup}
                              </p>
                            ) : (
                              <p className="text-[9px] text-emerald-800">Masuk Laba Rugi</p>
                            )}
                          </td>
                          <td className="p-2 border border-slate-300 align-top">
                            <p className="font-bold text-slate-900">{r.programName}</p>
                            <p className="text-[9px] text-slate-600 font-mono">
                              {r.code} ({r.status}) · Bobot: {calculateRkaWeightScore(bd.effectiveBudget, r.strategicPriority)}
                            </p>
                          </td>
                          <td className="p-2 border border-slate-300 align-top">
                            {formatParentScheduleLabel(r, summary.children)}
                          </td>
                          <td className="p-2 border border-slate-300 align-top">
                            <p>{r.proposingUnitName || r.unitName}</p>
                            <p className="text-[9px] text-slate-500">PIC: {r.pic || '-'}</p>
                          </td>
                          <td className="p-2 border border-slate-300 text-right font-mono font-bold align-top">
                            <p>Rp {bd.effectiveBudget.toLocaleString('id-ID')}</p>
                            {bd.stage === 'PERUBAHAN' && (
                              <p className="text-[9px] font-normal text-amber-800">
                                Murni: Rp {bd.murniBudget.toLocaleString('id-ID')}
                              </p>
                            )}
                          </td>
                          <td className="p-2 border border-slate-300 text-right font-mono align-top">
                            <p className="font-bold text-slate-900">
                              Rp {summary.effectiveRealization.toLocaleString('id-ID')}
                            </p>
                            <p className="text-[9px] text-slate-600">
                              Tgl: {formatDateId(summary.latestRealizationDate)}
                            </p>
                          </td>
                          <td className="p-2 border border-slate-300 text-center align-top">
                            <p className="font-bold text-slate-900">
                              {summary.hasChildren
                                ? `${summary.verifiedCount}/${summary.children.length} Verif`
                                : summary.effectiveVerificationStatus}
                            </p>
                            <p className="text-[9px] font-mono text-slate-600">
                              {summary.linkedSubCount}/{summary.children.length} Sub PKPT
                            </p>
                          </td>
                        </tr>

                        {summary.children.map((sub, subIdx) => {
                          const subBd = getSubBudgetBreakdown(sub);
                          const subTypeLabel =
                            resolveSubEntryType(sub, r) === 'PENDAPATAN'
                              ? 'Pendapatan'
                              : 'Pengeluaran';
                          const subPkpt = linkedPkptSubMap.get(sub.id);
                          return (
                            <tr key={sub.id} className="bg-white">
                              <td className="p-1.5 border border-slate-300 text-center text-slate-500 align-top">
                                {i + 1}.{subIdx + 1}
                              </td>
                              <td className="p-1.5 border border-slate-300 align-top text-slate-500">
                                └ {subTypeLabel} · {subBd.stage}
                              </td>
                              <td className="p-1.5 pl-5 border border-slate-300 align-top">
                                <p className="font-semibold text-slate-800">└ {sub.programName}</p>
                                <p className="text-[9px] text-slate-500 font-mono">
                                  {sub.subCode} · {sub.status}
                                </p>
                              </td>
                              <td className="p-1.5 border border-slate-300 align-top">
                                {sub.executionMonth} {sub.year}
                              </td>
                              <td className="p-1.5 border border-slate-300 align-top text-slate-600">
                                {sub.locationUnitName && (
                                  <p className="font-semibold text-slate-800">{sub.locationUnitName}</p>
                                )}
                                <p>PIC: {sub.pic || '-'}</p>
                              </td>
                              <td className="p-1.5 border border-slate-300 text-right font-mono align-top">
                                Rp {subBd.effectiveBudget.toLocaleString('id-ID')}
                              </td>
                              <td className="p-1.5 border border-slate-300 text-right font-mono align-top">
                                <p className="font-semibold text-emerald-800">
                                  Rp {(sub.realizationAmount || 0).toLocaleString('id-ID')}
                                </p>
                                <p className="text-[9px] text-slate-600">
                                  Tgl: {formatDateId(sub.realizationDate)}
                                </p>
                              </td>
                              <td className="p-1.5 border border-slate-300 text-center align-top">
                                <p className="font-semibold text-slate-800">
                                  {sub.verificationStatus || 'Menunggu Verifikasi'}
                                </p>
                                <p className="text-[9px] font-mono text-emerald-800">
                                  {subPkpt ? `PKPT (${subPkpt.priorityScore})` : 'Belum PKPT'}
                                </p>
                              </td>
                            </tr>
                          );
                        })}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>

              {yearRevisions.length > 0 && (
                <div className="pt-2">
                  <p className="font-bold text-slate-900 mb-1.5">
                    Lampiran Riwayat RKA Perubahan ({yearRevisions.length} Adendum)
                  </p>
                  <table className="w-full text-left text-[10px] border-collapse border border-slate-300">
                    <thead>
                      <tr className="bg-slate-100 font-bold text-slate-800">
                        <th className="p-1.5 border border-slate-300">Tanggal</th>
                        <th className="p-1.5 border border-slate-300">Kode</th>
                        <th className="p-1.5 border border-slate-300">Uraian Program</th>
                        <th className="p-1.5 border border-slate-300 text-right">Semula</th>
                        <th className="p-1.5 border border-slate-300 text-right">Menjadi</th>
                        <th className="p-1.5 border border-slate-300 text-right">Selisih</th>
                        <th className="p-1.5 border border-slate-300">Alasan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {yearRevisions.map((rev) => (
                        <tr key={rev.id}>
                          <td className="p-1.5 border border-slate-300 font-mono">
                            {formatDateId(rev.revisionDate)}
                          </td>
                          <td className="p-1.5 border border-slate-300 font-mono">
                            {rev.subCode || rev.rkaCode}
                          </td>
                          <td className="p-1.5 border border-slate-300">{rev.programName}</td>
                          <td className="p-1.5 border border-slate-300 text-right font-mono">
                            Rp {rev.oldBudget.toLocaleString('id-ID')}
                          </td>
                          <td className="p-1.5 border border-slate-300 text-right font-mono font-bold">
                            Rp {rev.newBudget.toLocaleString('id-ID')}
                          </td>
                          <td className="p-1.5 border border-slate-300 text-right font-mono">
                            {rev.deltaBudget >= 0 ? '+' : '-'}Rp{' '}
                            {Math.abs(rev.deltaBudget).toLocaleString('id-ID')}
                          </td>
                          <td className="p-1.5 border border-slate-300">{rev.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </DocumentPrintPreviewModal>
      )}

      {/* Modal Kelola Bidang / Kategori Program (Full CRUD Super User) */}
      {isCategoryModalOpen && isSuperUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-xl max-h-[85vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-[#0d3824] to-[#105234] text-white flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Tags className="w-4 h-4 text-amber-300" />
                <span>Kelola Bidang / Kategori Program RKA (Super User)</span>
              </h3>
              <button
                onClick={() => {
                  setIsCategoryModalOpen(false);
                  setEditingCatId(null);
                }}
                className="text-emerald-200 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-5 text-xs overflow-y-auto flex-1">
              {/* Tambah Bidang Baru */}
              <form
                onSubmit={handleAddMasterCategory}
                className="space-y-2.5 p-3.5 bg-slate-50 border border-slate-200 rounded-xl"
              >
                <label className="block font-semibold text-slate-700">
                  Tambah Bidang / Kategori Program Baru
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    value={newMasterCategoryName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewMasterCategoryName(val);
                      if (newMasterCatScope === 'NERACA_ARUS_KAS') {
                        const inf = inferDefaultNonPlGroups(val);
                        setNewMasterCatBsGroup(inf.balanceSheetGroup);
                        setNewMasterCatCfGroup(inf.cashFlowGroup);
                      }
                    }}
                    placeholder="Contoh: Belanja Modal / Investasi Jaringan, Penyertaan Modal..."
                    className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
                  />
                  <button
                    type="submit"
                    disabled={catSaving}
                    className="px-3.5 py-2 font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    + Tambah
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                      Perlakuan Laba Rugi / Neraca
                    </label>
                    <select
                      value={newMasterCatScope}
                      onChange={(e) => {
                        const nextScope = e.target.value as RKAAccountingScope;
                        setNewMasterCatScope(nextScope);
                        if (nextScope === 'NERACA_ARUS_KAS') {
                          const inf = inferDefaultNonPlGroups(newMasterCategoryName);
                          setNewMasterCatBsGroup(inf.balanceSheetGroup);
                          setNewMasterCatCfGroup(inf.cashFlowGroup);
                        }
                      }}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px] font-semibold text-slate-800"
                    >
                      <option value="LABA_RUGI">Masuk Laba Rugi</option>
                      <option value="NERACA_ARUS_KAS">Non-LR → Neraca &amp; Arus Kas</option>
                    </select>
                  </div>
                  {newMasterCatScope === 'NERACA_ARUS_KAS' && (
                    <>
                      <div>
                        <label className="block text-[10px] font-semibold text-indigo-900 mb-1">
                          Pos Neraca Default
                        </label>
                        <select
                          value={newMasterCatBsGroup}
                          onChange={(e) =>
                            setNewMasterCatBsGroup(e.target.value as RKABalanceSheetGroup)
                          }
                          className="w-full px-2.5 py-1.5 bg-indigo-50/70 border border-indigo-300 rounded-lg text-[11px] font-semibold text-indigo-950"
                        >
                          <option value="ASET_TETAP">Aset Tetap / Investasi</option>
                          <option value="ASET_LANCAR">Aset Lancar</option>
                          <option value="KEWAJIBAN">Kewajiban / Utang</option>
                          <option value="EKUITAS">Ekuitas / Modal</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-indigo-900 mb-1">
                          Arus Kas Default
                        </label>
                        <select
                          value={newMasterCatCfGroup}
                          onChange={(e) =>
                            setNewMasterCatCfGroup(e.target.value as RKACashFlowCategory)
                          }
                          className="w-full px-2.5 py-1.5 bg-indigo-50/70 border border-indigo-300 rounded-lg text-[11px] font-semibold text-indigo-950"
                        >
                          <option value="Investasi">Aktivitas Investasi</option>
                          <option value="Pendanaan">Aktivitas Pendanaan</option>
                          <option value="Operasional">Aktivitas Operasional</option>
                        </select>
                      </div>
                    </>
                  )}
                </div>
              </form>

              {/* Opsi Sinkronisasi Rename & Scope */}
              <div className="flex items-center justify-between gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncEditedCategoryToRka}
                    onChange={(e) => setSyncEditedCategoryToRka(e.target.checked)}
                    className="rounded-xs text-emerald-700 focus:ring-emerald-600"
                  />
                  <span>
                    Saat mengubah (Edit) bidang atau perlakuan Laba Rugi / Neraca, sinkronkan otomatis ke seluruh pos &amp; sub-program RKA terkait
                  </span>
                </label>
              </div>

              {/* Daftar Lengkap Bidang (Bisa Edit & Hapus Semua) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-slate-700">
                    Daftar Seluruh Bidang / Kategori Program ({masterCategories.length})
                  </p>
                  <button
                    type="button"
                    onClick={handleRestoreDefaultCategories}
                    disabled={catSaving}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                    title="Tambahkan kembali bidang standar awal yang terhapus"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Pulihkan Standar</span>
                  </button>
                </div>

                {masterCategories.length === 0 ? (
                  <p className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-slate-500 text-center">
                    Belum ada Bidang / Kategori Program. Tambahkan melalui formulir di atas atau klik &ldquo;Pulihkan Standar&rdquo;.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {masterCategories.map((cat) => {
                      const isEditing = editingCatId === cat.id;
                      const usageCount = categoryUsageCounts.get(cat.name.trim().toLowerCase()) || 0;
                      const isNonPl = cat.accountingScope === 'NERACA_ARUS_KAS';

                      return (
                        <li
                          key={cat.id}
                          className="px-3.5 py-2.5 bg-white flex items-center justify-between gap-2 hover:bg-slate-50/70"
                        >
                          {isEditing ? (
                            <div className="flex-1 space-y-2">
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={editingCatName}
                                  onChange={(e) => setEditingCatName(e.target.value)}
                                  autoFocus
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleSaveEditCategory(cat);
                                    } else if (e.key === 'Escape') {
                                      setEditingCatId(null);
                                    }
                                  }}
                                  className="flex-1 px-2.5 py-1.5 text-xs font-semibold bg-emerald-50/60 border border-emerald-400 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveEditCategory(cat)}
                                  disabled={catSaving}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                                  title="Simpan perubahan bidang & perlakuan akuntansi"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Simpan</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCatId(null)}
                                  className="p-1.5 text-slate-500 hover:text-slate-800 bg-slate-100 rounded-md cursor-pointer"
                                  title="Batal edit"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <select
                                  value={editingCatScope}
                                  onChange={(e) => {
                                    const nextScope = e.target.value as RKAAccountingScope;
                                    setEditingCatScope(nextScope);
                                    if (nextScope === 'NERACA_ARUS_KAS') {
                                      const inf = inferDefaultNonPlGroups(editingCatName);
                                      setEditingCatBsGroup(inf.balanceSheetGroup);
                                      setEditingCatCfGroup(inf.cashFlowGroup);
                                    }
                                  }}
                                  className="px-2 py-1.5 bg-white border border-slate-300 rounded-md text-[11px] font-semibold text-slate-800"
                                >
                                  <option value="LABA_RUGI">Masuk Laba Rugi</option>
                                  <option value="NERACA_ARUS_KAS">Non-LR → Neraca &amp; Arus Kas</option>
                                </select>
                                {editingCatScope === 'NERACA_ARUS_KAS' && (
                                  <>
                                    <select
                                      value={editingCatBsGroup}
                                      onChange={(e) =>
                                        setEditingCatBsGroup(
                                          e.target.value as RKABalanceSheetGroup
                                        )
                                      }
                                      className="px-2 py-1.5 bg-indigo-50/70 border border-indigo-300 rounded-md text-[11px] font-semibold text-indigo-950"
                                    >
                                      <option value="ASET_TETAP">Aset Tetap / Investasi</option>
                                      <option value="ASET_LANCAR">Aset Lancar</option>
                                      <option value="KEWAJIBAN">Kewajiban / Utang</option>
                                      <option value="EKUITAS">Ekuitas / Modal</option>
                                    </select>
                                    <select
                                      value={editingCatCfGroup}
                                      onChange={(e) =>
                                        setEditingCatCfGroup(
                                          e.target.value as RKACashFlowCategory
                                        )
                                      }
                                      className="px-2 py-1.5 bg-indigo-50/70 border border-indigo-300 rounded-md text-[11px] font-semibold text-indigo-950"
                                    >
                                      <option value="Investasi">Arus Kas Investasi</option>
                                      <option value="Pendanaan">Arus Kas Pendanaan</option>
                                      <option value="Operasional">Arus Kas Operasional</option>
                                    </select>
                                  </>
                                )}
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="font-semibold text-slate-800 truncate">{cat.name}</p>
                                  {isNonPl ? (
                                    <span className="px-1.5 py-0.5 text-[10px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-xs whitespace-nowrap">
                                      Non-LR ·{' '}
                                      {cat.defaultBalanceSheetGroup
                                        ? RKA_BALANCE_SHEET_SHORT_LABELS[cat.defaultBalanceSheetGroup]
                                        : 'Neraca'}{' '}
                                      · Kas {cat.defaultCashFlowGroup || 'Investasi'}
                                    </span>
                                  ) : (
                                    <span className="px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xs whitespace-nowrap">
                                      Masuk Laba Rugi
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] text-slate-400 mt-0.5">
                                  Dipakai oleh <strong className="font-mono text-slate-600">{usageCount}</strong> program RKA ·{' '}
                                  {cat.updatedBy
                                    ? `Diubah oleh ${cat.updatedBy}`
                                    : `Sumber: ${cat.createdBy || 'Super User'}`}
                                </p>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => startEditCategory(cat)}
                                  disabled={catSaving}
                                  className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                                  title="Edit nama bidang & perlakuan Laba Rugi / Neraca"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteMasterCategory(cat)}
                                  disabled={catSaving}
                                  className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                                  title="Hapus bidang / kategori"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>

            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => {
                  setIsCategoryModalOpen(false);
                  setEditingCatId(null);
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Kelola Kategori Pos Anggaran Induk (CRUD) */}
      {isGroupCategoryModalOpen && canManage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-xl max-h-[85vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-[#0d3824] to-[#105234] text-white flex items-center justify-between">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <FolderKanban className="w-4 h-4 text-amber-300" />
                <span>Kelola Kategori Pos Anggaran Induk (RKA)</span>
              </h3>
              <button
                onClick={() => {
                  setIsGroupCategoryModalOpen(false);
                  setEditingGroupCatId(null);
                }}
                className="text-emerald-200 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-5 text-xs overflow-y-auto flex-1">
              <form
                onSubmit={handleAddGroupCategory}
                className="space-y-2.5 p-3.5 bg-slate-50 border border-slate-200 rounded-xl"
              >
                <label className="block font-semibold text-slate-700">
                  Tambah Kategori Pos Induk Baru
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    value={newGroupCategoryName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewGroupCategoryName(val);
                      if (newGroupCatScope === 'NERACA_ARUS_KAS') {
                        const inf = inferDefaultNonPlGroups(val);
                        setNewGroupCatBsGroup(inf.balanceSheetGroup);
                        setNewGroupCatCfGroup(inf.cashFlowGroup);
                      }
                    }}
                    placeholder="Contoh: Belanja Investasi / Modal, Penyertaan Modal, Pembayaran Utang..."
                    className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
                  />
                  <button
                    type="submit"
                    disabled={groupCatSaving}
                    className="px-3.5 py-2 font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    + Tambah
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                      Perlakuan Laba Rugi / Neraca
                    </label>
                    <select
                      value={newGroupCatScope}
                      onChange={(e) => {
                        const nextScope = e.target.value as RKAAccountingScope;
                        setNewGroupCatScope(nextScope);
                        if (nextScope === 'NERACA_ARUS_KAS') {
                          const inf = inferDefaultNonPlGroups(newGroupCategoryName);
                          setNewGroupCatBsGroup(inf.balanceSheetGroup);
                          setNewGroupCatCfGroup(inf.cashFlowGroup);
                        }
                      }}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px] font-semibold text-slate-800"
                    >
                      <option value="LABA_RUGI">Masuk Laba Rugi</option>
                      <option value="NERACA_ARUS_KAS">Non-LR → Neraca &amp; Arus Kas</option>
                    </select>
                  </div>
                  {newGroupCatScope === 'NERACA_ARUS_KAS' && (
                    <>
                      <div>
                        <label className="block text-[10px] font-semibold text-indigo-900 mb-1">
                          Pos Neraca Default
                        </label>
                        <select
                          value={newGroupCatBsGroup}
                          onChange={(e) =>
                            setNewGroupCatBsGroup(e.target.value as RKABalanceSheetGroup)
                          }
                          className="w-full px-2.5 py-1.5 bg-indigo-50/70 border border-indigo-300 rounded-lg text-[11px] font-semibold text-indigo-950"
                        >
                          <option value="ASET_TETAP">Aset Tetap / Investasi</option>
                          <option value="ASET_LANCAR">Aset Lancar</option>
                          <option value="KEWAJIBAN">Kewajiban / Utang</option>
                          <option value="EKUITAS">Ekuitas / Modal</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-indigo-900 mb-1">
                          Arus Kas Default
                        </label>
                        <select
                          value={newGroupCatCfGroup}
                          onChange={(e) =>
                            setNewGroupCatCfGroup(e.target.value as RKACashFlowCategory)
                          }
                          className="w-full px-2.5 py-1.5 bg-indigo-50/70 border border-indigo-300 rounded-lg text-[11px] font-semibold text-indigo-950"
                        >
                          <option value="Investasi">Aktivitas Investasi</option>
                          <option value="Pendanaan">Aktivitas Pendanaan</option>
                          <option value="Operasional">Aktivitas Operasional</option>
                        </select>
                      </div>
                    </>
                  )}
                </div>
              </form>

              <div className="flex items-center justify-between gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncEditedGroupCatToRka}
                    onChange={(e) => setSyncEditedGroupCatToRka(e.target.checked)}
                    className="rounded-xs text-emerald-700 focus:ring-emerald-600"
                  />
                  <span>
                    Saat mengubah (Edit) kategori atau perlakuan Laba Rugi / Neraca, sinkronkan otomatis ke seluruh Pos Induk &amp; Sub-Program RKA terkait
                  </span>
                </label>
              </div>

              <div className="space-y-2">
                <p className="font-semibold text-slate-700">
                  Daftar Kategori Pos Induk ({masterGroupCategories.length})
                </p>

                {masterGroupCategories.length === 0 ? (
                  <p className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-slate-500 text-center">
                    Belum ada Kategori tersimpan. Tambahkan kategori baru melalui formulir di atas.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {masterGroupCategories.map((cat) => {
                      const isEditing = editingGroupCatId === cat.id;
                      const usageCount =
                        groupCategoryUsageCounts.get(cat.name.trim().toLowerCase()) || 0;
                      const isNonPl = cat.accountingScope === 'NERACA_ARUS_KAS';

                      return (
                        <li
                          key={cat.id}
                          className="px-3.5 py-2.5 bg-white flex items-center justify-between gap-2 hover:bg-slate-50/70"
                        >
                          {isEditing ? (
                            <div className="flex-1 space-y-2">
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={editingGroupCatName}
                                  onChange={(e) => setEditingGroupCatName(e.target.value)}
                                  autoFocus
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleSaveEditGroupCategory(cat);
                                    } else if (e.key === 'Escape') {
                                      setEditingGroupCatId(null);
                                    }
                                  }}
                                  className="flex-1 px-2.5 py-1.5 text-xs font-semibold bg-emerald-50/60 border border-emerald-400 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleSaveEditGroupCategory(cat)}
                                  disabled={groupCatSaving}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Simpan</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingGroupCatId(null)}
                                  className="p-1.5 text-slate-500 hover:text-slate-800 bg-slate-100 rounded-md cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                <select
                                  value={editingGroupCatScope}
                                  onChange={(e) => {
                                    const nextScope = e.target.value as RKAAccountingScope;
                                    setEditingGroupCatScope(nextScope);
                                    if (nextScope === 'NERACA_ARUS_KAS') {
                                      const inf = inferDefaultNonPlGroups(editingGroupCatName);
                                      setEditingGroupCatBsGroup(inf.balanceSheetGroup);
                                      setEditingGroupCatCfGroup(inf.cashFlowGroup);
                                    }
                                  }}
                                  className="px-2 py-1.5 bg-white border border-slate-300 rounded-md text-[11px] font-semibold text-slate-800"
                                >
                                  <option value="LABA_RUGI">Masuk Laba Rugi</option>
                                  <option value="NERACA_ARUS_KAS">Non-LR → Neraca &amp; Arus Kas</option>
                                </select>
                                {editingGroupCatScope === 'NERACA_ARUS_KAS' && (
                                  <>
                                    <select
                                      value={editingGroupCatBsGroup}
                                      onChange={(e) =>
                                        setEditingGroupCatBsGroup(
                                          e.target.value as RKABalanceSheetGroup
                                        )
                                      }
                                      className="px-2 py-1.5 bg-indigo-50/70 border border-indigo-300 rounded-md text-[11px] font-semibold text-indigo-950"
                                    >
                                      <option value="ASET_TETAP">Aset Tetap / Investasi</option>
                                      <option value="ASET_LANCAR">Aset Lancar</option>
                                      <option value="KEWAJIBAN">Kewajiban / Utang</option>
                                      <option value="EKUITAS">Ekuitas / Modal</option>
                                    </select>
                                    <select
                                      value={editingGroupCatCfGroup}
                                      onChange={(e) =>
                                        setEditingGroupCatCfGroup(
                                          e.target.value as RKACashFlowCategory
                                        )
                                      }
                                      className="px-2 py-1.5 bg-indigo-50/70 border border-indigo-300 rounded-md text-[11px] font-semibold text-indigo-950"
                                    >
                                      <option value="Investasi">Arus Kas Investasi</option>
                                      <option value="Pendanaan">Arus Kas Pendanaan</option>
                                      <option value="Operasional">Arus Kas Operasional</option>
                                    </select>
                                  </>
                                )}
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="font-semibold text-slate-800 truncate">{cat.name}</p>
                                  {isNonPl ? (
                                    <span className="px-1.5 py-0.5 text-[10px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-xs whitespace-nowrap">
                                      Non-LR ·{' '}
                                      {cat.defaultBalanceSheetGroup
                                        ? RKA_BALANCE_SHEET_SHORT_LABELS[cat.defaultBalanceSheetGroup]
                                        : 'Neraca'}{' '}
                                      · Kas {cat.defaultCashFlowGroup || 'Investasi'}
                                    </span>
                                  ) : (
                                    <span className="px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xs whitespace-nowrap">
                                      Masuk Laba Rugi
                                    </span>
                                  )}
                                </div>
                                <p className="text-[10px] text-slate-400 mt-0.5">
                                  Dipakai oleh <strong className="font-mono text-slate-600">{usageCount}</strong> pos induk ·{' '}
                                  {cat.updatedBy
                                    ? `Diubah oleh ${cat.updatedBy}`
                                    : `Sumber: ${cat.createdBy || 'SPI'}`}
                                </p>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const inf = inferDefaultNonPlGroups(cat.name);
                                    setEditingGroupCatId(cat.id);
                                    setEditingGroupCatName(cat.name);
                                    setEditingGroupCatScope(cat.accountingScope || 'LABA_RUGI');
                                    setEditingGroupCatBsGroup(
                                      cat.defaultBalanceSheetGroup || inf.balanceSheetGroup
                                    );
                                    setEditingGroupCatCfGroup(
                                      cat.defaultCashFlowGroup || inf.cashFlowGroup
                                    );
                                  }}
                                  disabled={groupCatSaving}
                                  className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-md transition-colors cursor-pointer"
                                  title="Edit nama kategori & perlakuan Laba Rugi / Neraca"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteGroupCategory(cat)}
                                  disabled={groupCatSaving}
                                  className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                                  title="Hapus kategori"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>

            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                onClick={() => {
                  setIsGroupCategoryModalOpen(false);
                  setEditingGroupCatId(null);
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
