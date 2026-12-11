import React, { useEffect, useMemo, useState } from 'react';
import {
  ClipboardCheck,
  Plus,
  Search,
  Eye,
  EyeOff,
  Save,
  CheckCircle2,
  Send,
  FileSpreadsheet,
  Printer,
  Trash2,
  AlertTriangle,
  Package,
  RefreshCw,
  X,
  BarChart3,
  FileText,
  Layers,
  Loader2,
  CheckSquare,
} from 'lucide-react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useFiscalYear } from '../../context/FiscalYearContext';
import { useRolePermissions } from '../../context/RolePermissionsContext';
import { useAppBranding } from '../../context/AppBrandingContext';
import { Unit } from '../../types/audit';
import {
  FinanceAccount,
  FinanceGlobalFilter,
  FinanceInventoryItem,
  FinancePeriodClose,
  StockOpnameItem,
  StockOpnameMethod,
  StockOpnameScope,
  StockOpnameSession,
  StockOpnameVarianceStatus,
} from '../../types/finance';
import { FISCAL_MONTHS } from '../../lib/featureCatalog';
import { FINANCE_INVENTORY_CATEGORIES } from '../../data/financeStandards';
import {
  formatDateShort,
  formatRp,
  getTodayIso,
  isPeriodLocked,
} from '../../lib/financeEngine';
import {
  approveAndAdjustStockOpname,
  buildCategoryBreakdown,
  CATEGORY_LIST,
  computeSessionMetrics,
  createStockOpnameSession,
  deleteStockOpnameSession,
  exportBlankCountSheetExcel,
  exportOpnameRecapExcel,
  exportStockOpnameFullExcel,
  recomputeOpnameItem,
  saveOpnameItemsAndSession,
  STOCK_OPNAME_DISPOSITIONS,
  STOCK_OPNAME_METHODS,
  STOCK_OPNAME_SCOPES,
  STOCK_OPNAME_VARIANCE_REASONS,
} from '../../lib/stockOpnameEngine';
import { FinanceActor, FinancePermissions } from './financeShared';
import { DocumentPrintPreviewModal } from '../common/DocumentPrintPreviewModal';

interface FinanceStockOpnameModuleProps {
  externalFilter?: FinanceGlobalFilter;
  externalInventory?: FinanceInventoryItem[];
  externalAccounts?: FinanceAccount[];
  externalPeriodCloses?: FinancePeriodClose[];
  externalUnits?: Unit[];
  externalActor?: FinanceActor;
  externalPermissions?: FinancePermissions;
}

type OpnameSubView = 'SESSIONS' | 'WORKSHEET' | 'ANALYSIS' | 'REPORTS';
type OfficialReportId = 'BASO' | 'RINCIAN_HITUNG' | 'BERMASALAH_DEADSTOCK' | 'REKAP_MULTIPERIODE';

const VARIANCE_LABEL_MAP: Record<StockOpnameVarianceStatus, string> = {
  BELUM_DIHITUNG: 'Belum Dihitung',
  SESUAI: 'Sesuai',
  SELISIH_LEBIH: 'Selisih Lebih (+)',
  SELISIH_KURANG: 'Selisih Kurang (-)',
  KONDISI_BERMASALAH: 'Kondisi Bermasalah',
};

const getVarianceTextStyle = (status: StockOpnameVarianceStatus): string => {
  switch (status) {
    case 'SESUAI':
      return 'text-emerald-700 font-semibold';
    case 'SELISIH_LEBIH':
      return 'text-teal-700 font-bold';
    case 'SELISIH_KURANG':
      return 'text-rose-700 font-bold';
    case 'KONDISI_BERMASALAH':
      return 'text-amber-700 font-bold';
    case 'BELUM_DIHITUNG':
    default:
      return 'text-slate-400';
  }
};

export const FinanceStockOpnameModule: React.FC<FinanceStockOpnameModuleProps> = ({
  externalFilter,
  externalInventory,
  externalAccounts,
  externalPeriodCloses,
  externalUnits,
  externalActor,
  externalPermissions,
}) => {
  const { userProfile, hasRole } = useAuth();
  const { activeYear, availableYears } = useFiscalYear();
  const { branding } = useAppBranding();

  // Remote Firestore State (Always subscribe to Stock Opname; subscribe fallback collections only if standalone)
  const [sessions, setSessions] = useState<StockOpnameSession[]>([]);
  const [allOpnameItems, setAllOpnameItems] = useState<StockOpnameItem[]>([]);
  const [localInventory, setLocalInventory] = useState<FinanceInventoryItem[]>([]);
  const [localAccounts, setLocalAccounts] = useState<FinanceAccount[]>([]);
  const [localPeriodCloses, setLocalPeriodCloses] = useState<FinancePeriodClose[]>([]);
  const [localUnits, setLocalUnits] = useState<Unit[]>([]);

  useEffect(() => {
    const unsubs = [
      onSnapshot(collection(db, 'fin_stock_opnames'), (snap) => {
        setSessions(snap.docs.map((d) => ({ id: d.id, ...d.data() } as StockOpnameSession)));
      }),
      onSnapshot(collection(db, 'fin_stock_opname_items'), (snap) => {
        setAllOpnameItems(snap.docs.map((d) => ({ id: d.id, ...d.data() } as StockOpnameItem)));
      }),
    ];

    if (!externalInventory) {
      unsubs.push(
        onSnapshot(collection(db, 'fin_inventory'), (snap) => {
          setLocalInventory(
            snap.docs.map((d) => ({ id: d.id, ...d.data() } as FinanceInventoryItem))
          );
        })
      );
    }
    if (!externalAccounts) {
      unsubs.push(
        onSnapshot(collection(db, 'fin_accounts'), (snap) => {
          setLocalAccounts(snap.docs.map((d) => ({ id: d.id, ...d.data() } as FinanceAccount)));
        })
      );
    }
    if (!externalPeriodCloses) {
      unsubs.push(
        onSnapshot(collection(db, 'fin_period_closes'), (snap) => {
          setLocalPeriodCloses(
            snap.docs.map((d) => ({ id: d.id, ...d.data() } as FinancePeriodClose))
          );
        })
      );
    }
    if (!externalUnits) {
      unsubs.push(
        onSnapshot(collection(db, 'units'), (snap) => {
          setLocalUnits(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Unit)));
        })
      );
    }

    return () => unsubs.forEach((u) => u());
  }, [externalInventory, externalAccounts, externalPeriodCloses, externalUnits]);

  const inventory = externalInventory || localInventory;
  const accounts = externalAccounts || localAccounts;
  const periodCloses = externalPeriodCloses || localPeriodCloses;
  const units = externalUnits || localUnits;

  const actor: FinanceActor = useMemo(() => {
    if (externalActor) return externalActor;
    return {
      uid: userProfile?.uid || 'anon',
      displayName: userProfile?.displayName || 'Pengguna',
      role: userProfile?.role || 'VIEWER',
      unitId: userProfile?.unitId,
      unitName: userProfile?.unitName,
    };
  }, [externalActor, userProfile]);

  const { canViewFeature, canEditFeature } = useRolePermissions();
  const canViewOpname = canViewFeature('stock_opname');
  const canEditOpname = canEditFeature('stock_opname');

  const permissions: FinancePermissions = useMemo(() => {
    const isSuperUser = hasRole(['KEPALA_SPI', 'ADMIN_SISTEM']);
    const isDirektur = hasRole(['DIREKTUR']);
    if (externalPermissions) {
      return {
        ...externalPermissions,
        canOperate: externalPermissions.isSuperUser || (canEditOpname && !isDirektur),
        canApprove:
          externalPermissions.isSuperUser ||
          (canEditOpname && hasRole(['BIDANG_KEUANGAN', 'DIREKTUR'])),
        isReadOnly: !externalPermissions.isSuperUser && !canEditOpname,
      };
    }
    const canOperate = isSuperUser || (canEditOpname && !isDirektur);
    const canApprove = isSuperUser || (canEditOpname && hasRole(['BIDANG_KEUANGAN', 'DIREKTUR']));
    const canClosePeriod = canApprove;
    const canAudit = hasRole(['KEPALA_SPI', 'AUDITOR', 'ADMIN_SISTEM', 'DEWAN_PENGAWAS']);
    return {
      canOperate,
      canApprove,
      canClosePeriod,
      canAudit,
      isSuperUser,
      isReadOnly: !isSuperUser && !canEditOpname,
    };
  }, [externalPermissions, hasRole, canEditOpname]);

  const canCreateOrCount = useMemo(
    () => permissions.isSuperUser || canEditOpname,
    [permissions.isSuperUser, canEditOpname]
  );

  // Module Local Filters & Navigation
  const [subView, setSubView] = useState<OpnameSubView>('SESSIONS');
  const [filterYear, setFilterYear] = useState<number>(externalFilter?.year ?? activeYear);
  const [filterMonth, setFilterMonth] = useState<string>(externalFilter?.month ?? 'ALL');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [sessionSearch, setSessionSearch] = useState('');

  useEffect(() => {
    if (externalFilter) {
      setFilterYear(externalFilter.year);
      setFilterMonth(externalFilter.month);
    } else {
      setFilterYear(activeYear);
    }
  }, [externalFilter, activeYear]);

  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [draftItems, setDraftItems] = useState<StockOpnameItem[]>([]);
  const [hasUnsavedEdits, setHasUnsavedEdits] = useState(false);

  // Worksheet filters
  const [wsSearch, setWsSearch] = useState('');
  const [wsCategoryFilter, setWsCategoryFilter] = useState<string>('ALL');
  const [wsVarianceFilter, setWsVarianceFilter] = useState<string>('ALL');
  const [wsBlindOverride, setWsBlindOverride] = useState<boolean | null>(null);

  // Reports state
  const [selectedReportId, setSelectedReportId] = useState<OfficialReportId>('BASO');
  const [isPrintOpen, setIsPrintOpen] = useState(false);

  // UI Feedback & Busy states
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Create Session Modal State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newNumber, setNewNumber] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newOpnameDate, setNewOpnameDate] = useState(getTodayIso());
  const [newCutoffDate, setNewCutoffDate] = useState(getTodayIso());
  const [newYear, setNewYear] = useState<number>(activeYear || 2026);
  const [newMonth, setNewMonth] = useState<string>('Januari');
  const [newUnitId, setNewUnitId] = useState<string>('');
  const [newLocation, setNewLocation] = useState('Gudang Logistik Pusat Kantor Lubuk Sikaping');
  const [newScope, setNewScope] = useState<StockOpnameScope>('SEMUA_KATEGORI');
  const [newMethod, setNewMethod] = useState<StockOpnameMethod>('Full Count');
  const [newTeamLeader, setNewTeamLeader] = useState(actor.displayName);
  const [newTeamMembers, setNewTeamMembers] = useState('Tim Gudang, Akuntansi & Pemeriksa SPI');
  const [newCustodian, setNewCustodian] = useState('Pengurus Barang / Gudang Logistik');
  const [newSpiSupervisor, setNewSpiSupervisor] = useState('Kepala Satuan Pengawasan Intern (SPI)');
  const [newNotes, setNewNotes] = useState('');

  // Add Physical Item / Unrecorded Finding Modal
  const [isAddItemModalOpen, setIsAddItemModalOpen] = useState(false);
  const [itemCoaCode, setItemCoaCode] = useState('15.03.90');
  const [itemCode, setItemCode] = useState('');
  const [itemName, setItemName] = useState('');
  const [itemCat, setItemCat] =
    useState<FinanceInventoryItem['category']>('Bahan Instalasi Bergerak');
  const [itemMeasure, setItemMeasure] = useState('Batang');
  const [itemUnitCost, setItemUnitCost] = useState('0');
  const [itemPhysicalQty, setItemPhysicalQty] = useState('1');
  const [itemBinLocation, setItemBinLocation] = useState('Rak Gudang Utama');
  const [itemIsNewFinding, setItemIsNewFinding] = useState(true);
  const [itemConditionNote, setItemConditionNote] = useState('');

  // Approve & Sync Modal State
  const [isApproveModalOpen, setIsApproveModalOpen] = useState(false);
  const [createAdjJournal, setCreateAdjJournal] = useState(true);
  const [approvalConclusion, setApprovalConclusion] = useState('');

  // Delete Confirmation Modal
  const [deleteTarget, setDeleteTarget] = useState<StockOpnameSession | null>(null);

  // Sorted Sessions & Auto-select most recent session if none selected
  const sortedSessions = useMemo(() => {
    return [...sessions].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [sessions]);

  const filteredSessions = useMemo(() => {
    const q = sessionSearch.trim().toLowerCase();
    return sortedSessions.filter((s) => {
      if (filterYear !== 0 && s.year !== filterYear) return false;
      if (filterMonth !== 'ALL' && s.month.toLowerCase() !== filterMonth.toLowerCase()) {
        return false;
      }
      if (filterStatus !== 'ALL' && s.status !== filterStatus) return false;
      if (q) {
        const hay = `${s.opnameNumber} ${s.title} ${s.warehouseUnitName} ${s.warehouseLocation} ${s.teamLeader}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sortedSessions, filterYear, filterMonth, filterStatus, sessionSearch]);

  useEffect(() => {
    if (!selectedSessionId && sortedSessions.length > 0) {
      setSelectedSessionId(sortedSessions[0].id);
    } else if (
      selectedSessionId &&
      !sortedSessions.some((s) => s.id === selectedSessionId)
    ) {
      setSelectedSessionId(sortedSessions[0]?.id || '');
    }
  }, [sortedSessions, selectedSessionId]);

  const activeSession = useMemo(
    () => sortedSessions.find((s) => s.id === selectedSessionId) || null,
    [sortedSessions, selectedSessionId]
  );

  // Sync draftItems whenever activeSession changes or remote items arrive while clean
  useEffect(() => {
    if (!activeSession) {
      setDraftItems([]);
      setHasUnsavedEdits(false);
      return;
    }
    if (hasUnsavedEdits) return;
    const remote = allOpnameItems
      .filter((i) => i.sessionId === activeSession.id)
      .sort((a, b) => {
        const c = a.coaCode.localeCompare(b.coaCode);
        if (c !== 0) return c;
        return a.itemCode.localeCompare(b.itemCode);
      });
    setDraftItems(remote);
  }, [activeSession, allOpnameItems, hasUnsavedEdits]);

  // Reset blind override when switching sessions
  useEffect(() => {
    setWsBlindOverride(null);
  }, [selectedSessionId]);

  const isBlindMode = activeSession
    ? wsBlindOverride !== null
      ? wsBlindOverride
      : activeSession.blindMode
    : false;

  const isWorksheetEditable = Boolean(
    activeSession &&
      canCreateOrCount &&
      activeSession.status !== 'Disetujui & Disesuaikan' &&
      activeSession.status !== 'Dibatalkan'
  );

  const liveMetrics = useMemo(() => computeSessionMetrics(draftItems), [draftItems]);
  const categoryBreakdown = useMemo(() => buildCategoryBreakdown(draftItems), [draftItems]);

  // Latest inventory month detection for Create Session helper
  const latestInventoryPeriod = useMemo(() => {
    if (inventory.length === 0) return { year: activeYear || 2026, month: 'Januari' };
    const months = FISCAL_MONTHS as readonly string[];
    const sorted = [...inventory].sort((a, b) => {
      if (b.year !== a.year) return b.year - a.year;
      return months.indexOf(b.month) - months.indexOf(a.month);
    });
    return { year: sorted[0].year, month: sorted[0].month };
  }, [inventory, activeYear]);

  const previewSnapshotCount = useMemo(() => {
    if (newScope === 'PILIHAN_KHUSUS') return 0;
    return inventory.filter((inv) => {
      if (inv.year !== newYear) return false;
      if (inv.month.toLowerCase() !== newMonth.toLowerCase()) return false;
      if (newUnitId && inv.unitId && inv.unitId !== newUnitId) return false;
      if (newScope === 'SEMUA_KATEGORI') return true;
      if (newScope === 'BAHAN_KIMIA') return inv.category === 'Bahan Kimia';
      if (newScope === 'INSTALASI_BERGERAK') return inv.category === 'Bahan Instalasi Bergerak';
      if (newScope === 'DEAD_STOCK') return inv.category === 'Bahan Instalasi Tidak Bergerak';
      if (newScope === 'ATK_UMUM') return inv.category === 'ATK & Umum';
      return false;
    }).length;
  }, [inventory, newYear, newMonth, newUnitId, newScope]);

  const openCreateModal = () => {
    const monthIndex = FISCAL_MONTHS.indexOf(latestInventoryPeriod.month as typeof FISCAL_MONTHS[number]);
    const monthNum = String(monthIndex >= 0 ? monthIndex + 1 : 1).padStart(2, '0');
    const seq = String(sessions.length + 1).padStart(3, '0');
    const y = latestInventoryPeriod.year;
    const m = latestInventoryPeriod.month;

    setNewYear(y);
    setNewMonth(m);
    setNewNumber(`SO/${y}/${monthNum}/${seq}`);
    setNewTitle(`Stock Opname Fisik Persediaan Gudang Periode ${m} ${y}`);
    setNewOpnameDate(getTodayIso());
    setNewCutoffDate(getTodayIso());
    setNewUnitId('');
    setNewLocation('Gudang Logistik Pusat Lubuk Sikaping');
    setNewScope('SEMUA_KATEGORI');
    setNewMethod('Full Count');
    setNewTeamLeader(actor.displayName);
    setNewTeamMembers('Bagian Logistik, Akuntansi & Pemeriksa SPI');
    setNewCustodian('Pengurus Barang / Gudang');
    setNewSpiSupervisor('Kepala Satuan Pengawasan Intern (SPI)');
    setNewNotes('');
    setIsCreateModalOpen(true);
  };

  const handleCreateSession = async () => {
    if (!newNumber.trim() || !newTitle.trim()) {
      setFeedback({ type: 'error', message: 'Nomor BASO dan Judul Stock Opname wajib diisi.' });
      return;
    }
    setBusy(true);
    try {
      const unitObj = units.find((u) => u.id === newUnitId);
      const { session, items } = await createStockOpnameSession({
        opnameNumber: newNumber,
        title: newTitle,
        opnameDate: newOpnameDate,
        cutoffDate: newCutoffDate,
        year: newYear,
        month: newMonth,
        warehouseUnitId: unitObj?.id || '',
        warehouseUnitName: unitObj?.name || 'Gudang Logistik Pusat (Konsolidasi)',
        warehouseLocation: newLocation,
        scope: newScope,
        method: newMethod,
        teamLeader: newTeamLeader,
        teamMembers: newTeamMembers,
        warehouseCustodian: newCustodian,
        spiSupervisor: newSpiSupervisor,
        notes: newNotes,
        inventoryPool: inventory,
        actor,
      });
      setIsCreateModalOpen(false);
      setSelectedSessionId(session.id);
      setDraftItems(items);
      setHasUnsavedEdits(false);
      setSubView('WORKSHEET');
      setFeedback({
        type: 'success',
        message: `Sesi ${session.opnameNumber} dibuat dengan ${items.length} SKU dari saldo persediaan ${newMonth} ${newYear}. Silakan mulai pengisian hitung fisik.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: `Gagal membuat sesi stock opname: ${err instanceof Error ? err.message : 'Error'}`,
      });
    } finally {
      setBusy(false);
    }
  };

  const updateLocalItem = (
    itemId: string,
    patch: Partial<StockOpnameItem>,
    options?: { overridePhysicalValue?: boolean }
  ) => {
    if (!isWorksheetEditable) return;
    const now = new Date().toISOString();
    setHasUnsavedEdits(true);
    setDraftItems((prev) =>
      prev.map((itm) => {
        if (itm.id !== itemId) return itm;
        return recomputeOpnameItem(
          itm,
          {
            ...patch,
            countedAt: itm.countedAt || now,
            countedBy: itm.countedBy || actor.displayName,
          },
          options
        );
      })
    );
  };

  const handleMarkAllMatchingBook = () => {
    if (!isWorksheetEditable || isBlindMode) return;
    const now = new Date().toISOString();
    setHasUnsavedEdits(true);
    setDraftItems((prev) =>
      prev.map((itm) => {
        if (itm.countedAt) return itm;
        const sysQty = Number(itm.systemQty) || 0;
        const isDead =
          itm.coaCode === '15.03.91' || itm.category === 'Bahan Instalasi Tidak Bergerak';
        return recomputeOpnameItem(itm, {
          physicalQty: sysQty,
          qtyBaik: isDead ? 0 : sysQty,
          qtyRusak: 0,
          qtyKadaluarsa: 0,
          qtyUsang: isDead ? sysQty : 0,
          varianceReason: isDead ? 'Barang Usang / Tidak Bergerak (Dead Stock)' : 'Sesuai (Tidak Ada Selisih)',
          countedAt: now,
          countedBy: actor.displayName,
        });
      })
    );
    setFeedback({
      type: 'success',
      message:
        'Seluruh SKU yang belum dihitung diisi sesuai saldo buku sementara. Silakan ubah baris yang memiliki selisih fisik lalu klik Simpan Kertas Kerja.',
    });
  };

  const handleSaveWorksheet = async (nextStatus?: StockOpnameSession['status']) => {
    if (!activeSession) return;
    setBusy(true);
    try {
      const targetStatus =
        nextStatus ||
        (activeSession.status === 'Draft' && draftItems.some((i) => i.countedAt)
          ? 'Proses Hitung'
          : activeSession.status);

      const updated = await saveOpnameItemsAndSession({
        session: activeSession,
        items: draftItems,
        nextStatus: targetStatus,
        sessionPatch:
          nextStatus === 'Menunggu Verifikasi'
            ? { verifiedBy: actor.displayName, verifiedAt: new Date().toISOString() }
            : undefined,
        actorName: actor.displayName,
      });
      setHasUnsavedEdits(false);
      setFeedback({
        type: 'success',
        message:
          nextStatus === 'Menunggu Verifikasi'
            ? `Kertas kerja ${updated.opnameNumber} diajukan untuk verifikasi & persetujuan penyesuaian saldo gudang.`
            : `Kertas kerja ${updated.opnameNumber} tersimpan (${updated.countedSkuCount}/${updated.totalSkuCount} SKU dihitung · Akurasi ${updated.accuracyPct.toFixed(2)}%).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: `Gagal menyimpan kertas kerja: ${err instanceof Error ? err.message : 'Error'}`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddManualItem = async () => {
    if (!activeSession || !itemName.trim() || !itemCoaCode.trim()) {
      setFeedback({ type: 'error', message: 'Kode COA dan Nama Barang wajib diisi.' });
      return;
    }
    const now = new Date().toISOString();
    const qty = Math.max(0, Number(itemPhysicalQty) || 0);
    const cost = Math.max(0, Number(itemUnitCost) || 0);
    const newId = `${activeSession.id}-man-${Date.now().toString().slice(-5)}`;
    const baseItem: StockOpnameItem = {
      id: newId,
      sessionId: activeSession.id,
      year: activeSession.year,
      month: activeSession.month,
      coaCode: itemCoaCode.trim(),
      itemCode: itemCode.trim() || `FND-${draftItems.length + 1}`,
      itemName: itemName.trim(),
      category: itemCat,
      unitMeasure: itemMeasure.trim() || 'Unit',
      unitCost: cost,
      systemQty: 0,
      systemValue: 0,
      physicalQty: qty,
      physicalValue: Math.round(qty * cost * 100) / 100,
      qtyBaik: itemCat === 'Bahan Instalasi Tidak Bergerak' ? 0 : qty,
      qtyRusak: 0,
      qtyKadaluarsa: 0,
      qtyUsang: itemCat === 'Bahan Instalasi Tidak Bergerak' ? qty : 0,
      varianceQty: qty,
      varianceValue: Math.round(qty * cost * 100) / 100,
      varianceStatus: itemIsNewFinding ? 'SELISIH_LEBIH' : 'BELUM_DIHITUNG',
      binLocation: itemBinLocation.trim() || activeSession.warehouseLocation,
      varianceReason: itemIsNewFinding ? 'Temuan Fisik Belum Tercatat' : 'Belum Dibukukan Masuk / Keluar',
      conditionNote: itemConditionNote.trim(),
      correctiveAction: 'Sesuaikan Saldo Sistem (Adj +/-)',
      countedBy: actor.displayName,
      countedAt: now,
      recounted: false,
      isAdjusted: false,
      isNewPhysicalFinding: itemIsNewFinding,
      updatedAt: now,
    };

    const nextItems = [...draftItems, recomputeOpnameItem(baseItem, {})];
    setBusy(true);
    try {
      await saveOpnameItemsAndSession({
        session: activeSession,
        items: nextItems,
        nextStatus: activeSession.status === 'Draft' ? 'Proses Hitung' : activeSession.status,
        actorName: actor.displayName,
      });
      setDraftItems(nextItems);
      setHasUnsavedEdits(false);
      setIsAddItemModalOpen(false);
      setFeedback({
        type: 'success',
        message: `Barang "${baseItem.itemName}" ditambahkan ke kertas kerja ${activeSession.opnameNumber}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: `Gagal menambah barang: ${err instanceof Error ? err.message : 'Error'}`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleOpenApproveModal = () => {
    if (!activeSession) return;
    const defaultNote =
      liveMetrics.shortageCount === 0 && liveMetrics.surplusCount === 0
        ? `Berdasarkan hasil Stock Opname fisik per ${formatDateShort(activeSession.opnameDate)}, seluruh saldo persediaan fisik gudang dinyatakan SESUAI dengan catatan buku (${formatRp(liveMetrics.totalPhysicalValue)}). Persediaan rusak/tidak bergerak sebesar ${formatRp(liveMetrics.problematicValue)} perlu dipantau pemanfaatan dan penghapusannya.`
        : `Stock Opname fisik periode ${activeSession.month} ${activeSession.year} selesai dilaksanakan dengan tingkat akurasi ${liveMetrics.accuracyPct.toFixed(2)}%. Terdapat ${liveMetrics.surplusCount} SKU selisih lebih dan ${liveMetrics.shortageCount} SKU selisih kurang dengan selisih bersih ${formatRp(liveMetrics.totalVarianceValue)}. Saldo persediaan sistem disinkronkan ke hasil hitung fisik dan dibukukan melalui jurnal penyesuaian.`;
    setApprovalConclusion(activeSession.conclusionAndRecommendation || defaultNote);
    setIsApproveModalOpen(true);
  };

  const handleConfirmApproveAndSync = async () => {
    if (!activeSession || !permissions.canApprove) return;
    setBusy(true);
    try {
      const res = await approveAndAdjustStockOpname({
        session: activeSession,
        items: draftItems,
        inventory,
        accounts,
        periodCloses,
        createAdjustmentJournal: createAdjJournal,
        conclusionAndRecommendation: approvalConclusion,
        actor,
      });
      setIsApproveModalOpen(false);
      setHasUnsavedEdits(false);
      setFeedback({
        type: 'success',
        message: `BASO ${res.session.opnameNumber} disetujui! ${res.adjustedCount} SKU diperbarui & ${res.createdInventoryCount} temuan baru ditambahkan ke Persediaan${
          res.journalNumber ? ` · Jurnal ${res.journalNumber} diposting ke Buku Besar.` : '.'
        }`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Gagal menyetujui stock opname.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteSession = async () => {
    if (!deleteTarget || !permissions.isSuperUser) return;
    setBusy(true);
    try {
      await deleteStockOpnameSession({ session: deleteTarget, actor });
      setDeleteTarget(null);
      setHasUnsavedEdits(false);
      setFeedback({
        type: 'success',
        message: `Sesi Stock Opname ${deleteTarget.opnameNumber} berhasil dihapus.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: `Gagal menghapus sesi: ${err instanceof Error ? err.message : 'Error'}`,
      });
    } finally {
      setBusy(false);
    }
  };

  const filteredWorksheetItems = useMemo(() => {
    const q = wsSearch.trim().toLowerCase();
    return draftItems.filter((itm) => {
      if (wsCategoryFilter !== 'ALL' && itm.category !== wsCategoryFilter) return false;
      if (wsVarianceFilter !== 'ALL' && itm.varianceStatus !== wsVarianceFilter) return false;
      if (q) {
        const hay = `${itm.coaCode} ${itm.itemCode} ${itm.itemName} ${itm.binLocation || ''} ${itm.varianceReason || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [draftItems, wsSearch, wsCategoryFilter, wsVarianceFilter]);

  // Dashboard Multi-Session KPIs
  const overviewKpis = useMemo(() => {
    const scoped = filteredSessions.filter((s) => s.status !== 'Dibatalkan');
    const avgAccuracy =
      scoped.length > 0
        ? scoped.reduce((sum, s) => sum + (Number(s.accuracyPct) || 0), 0) / scoped.length
        : 0;
    const latest = scoped[0];
    const currentSysVal = latest ? latest.totalSystemValue : 0;
    const currentPhysVal = latest ? latest.totalPhysicalValue : 0;
    const currentProbVal = latest ? latest.problematicValue : 0;
    const adjustedCount = scoped.filter((s) => s.inventoryAdjusted).length;

    return {
      sessionCount: scoped.length,
      adjustedCount,
      avgAccuracy,
      currentSysVal,
      currentPhysVal,
      currentProbVal,
      latestLabel: latest ? `${latest.opnameNumber} (${latest.month} ${latest.year})` : 'Belum ada sesi',
    };
  }, [filteredSessions]);

  // Variance & Problematic items for Analysis Tab & Report 3
  const varianceItems = useMemo(
    () =>
      draftItems.filter(
        (i) =>
          Math.abs(i.varianceQty) > 0.0001 ||
          Math.abs(i.varianceValue) >= 1 ||
          i.isNewPhysicalFinding
      ),
    [draftItems]
  );

  const problematicItems = useMemo(
    () =>
      draftItems.filter(
        (i) =>
          (i.qtyRusak || 0) > 0 ||
          (i.qtyKadaluarsa || 0) > 0 ||
          (i.qtyUsang || 0) > 0 ||
          i.coaCode === '15.03.91' ||
          i.category === 'Bahan Instalasi Tidak Bergerak'
      ),
    [draftItems]
  );

  // =========================================================================
  // OFFICIAL REPORT BODY RENDERER (FOR SCREEN & PRINT/WORD/HTML EXPORT)
  // =========================================================================
  const reportTitleMap: Record<OfficialReportId, string> = {
    BASO: 'Berita Acara Stock Opname Persediaan Gudang (BASO)',
    RINCIAN_HITUNG: 'Laporan Rincian Kartu Hitung Fisik & Selisih Persediaan',
    BERMASALAH_DEADSTOCK: 'Laporan Barang Rusak, Kadaluarsa & Dead Stock (15.03.91)',
    REKAP_MULTIPERIODE: 'Rekapitulasi Pelaksanaan & Akurasi Stock Opname Gudang',
  };

  const renderOfficialReportBody = (forPrint = false) => {
    const instName =
      branding.institutionName || 'PERUMDA AIR MINUM TIRTA SAIYO KABUPATEN PASAMAN';

    if (selectedReportId === 'REKAP_MULTIPERIODE') {
      const recapRows = filteredSessions;
      const totBook = recapRows.reduce((s, r) => s + (r.totalSystemValue || 0), 0);
      const totPhys = recapRows.reduce((s, r) => s + (r.totalPhysicalValue || 0), 0);
      const totVar = recapRows.reduce((s, r) => s + (r.totalVarianceValue || 0), 0);
      const totProb = recapRows.reduce((s, r) => s + (r.problematicValue || 0), 0);

      return (
        <div className={`space-y-4 text-xs text-slate-900 ${forPrint ? '' : 'p-2'}`}>
          <div className="text-center border-b border-slate-300 pb-3">
            <h2 className="text-sm font-bold uppercase tracking-wide">{instName}</h2>
            <h3 className="text-base font-extrabold uppercase mt-1">
              REKAPITULASI PELAKSANAAN &amp; AKURASI STOCK OPNAME GUDANG
            </h3>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Periode: {filterYear === 0 ? 'Semua Tahun Anggaran' : `Tahun Anggaran ${filterYear}`}{' '}
              {filterMonth !== 'ALL' ? `· Bulan ${filterMonth}` : ''}
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300 font-bold">
                  <th className="py-2 px-2">No</th>
                  <th className="py-2 px-2">Nomor BASO</th>
                  <th className="py-2 px-2">Periode &amp; Tgl</th>
                  <th className="py-2 px-2">Gudang / Lokasi</th>
                  <th className="py-2 px-2 text-right">SKU</th>
                  <th className="py-2 px-2 text-right">Nilai Buku (Rp)</th>
                  <th className="py-2 px-2 text-right">Nilai Fisik (Rp)</th>
                  <th className="py-2 px-2 text-right">Selisih Netto (Rp)</th>
                  <th className="py-2 px-2 text-right">Akurasi %</th>
                  <th className="py-2 px-2">Status &amp; Sinkron</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {recapRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-6 text-center text-slate-500">
                      Belum ada sesi Stock Opname pada filter periode ini.
                    </td>
                  </tr>
                ) : (
                  recapRows.map((s, idx) => (
                    <tr key={s.id}>
                      <td className="py-1.5 px-2 font-mono">{idx + 1}</td>
                      <td className="py-1.5 px-2 font-mono font-bold">{s.opnameNumber}</td>
                      <td className="py-1.5 px-2">
                        {s.month} {s.year} ({formatDateShort(s.opnameDate)})
                      </td>
                      <td className="py-1.5 px-2">{s.warehouseUnitName}</td>
                      <td className="py-1.5 px-2 text-right font-mono">{s.totalSkuCount}</td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                        {formatRp(s.totalSystemValue)}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                        {formatRp(s.totalPhysicalValue)}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums font-bold">
                        {formatRp(s.totalVarianceValue)}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums font-bold">
                        {s.accuracyPct.toFixed(2)}%
                      </td>
                      <td className="py-1.5 px-2">
                        {s.status} {s.linkedJournalNumber ? `(${s.linkedJournalNumber})` : ''}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {recapRows.length > 0 && (
                <tfoot>
                  <tr className="bg-slate-100 font-bold border-t-2 border-slate-400">
                    <td colSpan={5} className="py-2 px-2 text-right">
                      TOTAL KONSOLIDASI ({recapRows.length} Sesi)
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">
                      {formatRp(totBook)}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">
                      {formatRp(totPhys)}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">
                      {formatRp(totVar)}
                    </td>
                    <td className="py-2 px-2 text-right font-mono tabular-nums">
                      {overviewKpis.avgAccuracy.toFixed(2)}%
                    </td>
                    <td className="py-2 px-2 font-mono text-[10px]">
                      Rusak/DeadStock: {formatRp(totProb)}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      );
    }

    if (!activeSession) {
      return (
        <div className="py-12 text-center text-xs text-slate-500">
          Pilih atau buat terlebih dahulu satu Sesi Stock Opname pada tab Daftar Sesi untuk mencetak laporan BASO dan rincian kartu hitung fisik.
        </div>
      );
    }

    if (selectedReportId === 'BASO') {
      return (
        <div className={`space-y-4 text-xs text-slate-900 leading-relaxed ${forPrint ? '' : 'p-2'}`}>
          <div className="text-center border-b border-slate-400 pb-3">
            <h2 className="text-sm font-bold uppercase">{instName}</h2>
            <h3 className="text-base font-extrabold uppercase tracking-wide mt-1 underline underline-offset-4">
              BERITA ACARA STOCK OPNAME PERSEDIAAN GUDANG
            </h3>
            <p className="font-mono text-xs font-semibold mt-1">
              Nomor: {activeSession.opnameNumber}
            </p>
          </div>

          <p className="text-justify">
            Pada hari ini, tanggal <strong>{formatDateShort(activeSession.opnameDate)}</strong> (Cut-off pencatatan buku per tanggal{' '}
            <strong>{formatDateShort(activeSession.cutoffDate)}</strong>), kami Tim Pelaksana Stock Opname Persediaan Gudang{' '}
            <strong>{instName}</strong> telah melaksanakan pemeriksaan dan penghitungan fisik persediaan untuk periode akuntansi{' '}
            <strong>
              {activeSession.month} {activeSession.year}
            </strong>{' '}
            bertempat di <strong>{activeSession.warehouseUnitName}</strong> ({activeSession.warehouseLocation}).
          </p>

          <table className="table-borderless w-full text-xs">
            <tbody>
              <tr>
                <td className="w-48 font-semibold py-0.5">Metode Pemeriksaan</td>
                <td className="w-4">:</td>
                <td>{activeSession.method}</td>
              </tr>
              <tr>
                <td className="font-semibold py-0.5">Ketua Tim Opname</td>
                <td>:</td>
                <td>{activeSession.teamLeader}</td>
              </tr>
              <tr>
                <td className="font-semibold py-0.5">Anggota Tim Pemeriksa</td>
                <td>:</td>
                <td>{activeSession.teamMembers || '-'}</td>
              </tr>
              <tr>
                <td className="font-semibold py-0.5">Penanggung Jawab Gudang</td>
                <td>:</td>
                <td>{activeSession.warehouseCustodian}</td>
              </tr>
              <tr>
                <td className="font-semibold py-0.5">Pengawas / Verifikator SPI</td>
                <td>:</td>
                <td>{activeSession.spiSupervisor}</td>
              </tr>
              <tr>
                <td className="font-semibold py-0.5">Status Dokumen</td>
                <td>:</td>
                <td>
                  <strong>{activeSession.status}</strong>
                  {activeSession.linkedJournalNumber
                    ? ` (Jurnal Penyesuaian: ${activeSession.linkedJournalNumber})`
                    : ''}
                </td>
              </tr>
            </tbody>
          </table>

          <div>
            <h4 className="font-bold uppercase text-xs mb-1.5">
              I. Ikhtisar Hasil Penghitungan Fisik Per Kelompok Persediaan (COA 15.xx)
            </h4>
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300 font-bold">
                  <th className="py-2 px-2">Kelompok Persediaan</th>
                  <th className="py-2 px-2 text-right">SKU</th>
                  <th className="py-2 px-2 text-right">Nilai Saldo Buku (Rp)</th>
                  <th className="py-2 px-2 text-right">Nilai Hasil Fisik (Rp)</th>
                  <th className="py-2 px-2 text-right">Selisih (+/-) Rp</th>
                  <th className="py-2 px-2 text-right">Rusak / Dead Stock (Rp)</th>
                  <th className="py-2 px-2 text-right">Akurasi %</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {categoryBreakdown.map((row) => (
                  <tr key={row.category}>
                    <td className="py-1.5 px-2 font-semibold">{row.category}</td>
                    <td className="py-1.5 px-2 text-right font-mono">{row.skuCount}</td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                      {formatRp(row.systemValue)}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                      {formatRp(row.physicalValue)}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums font-bold">
                      {formatRp(row.varianceValue)}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                      {formatRp(row.problematicValue)}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono tabular-nums font-bold">
                      {row.accuracyPct.toFixed(2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 font-bold border-t-2 border-slate-400">
                  <td className="py-2 px-2">TOTAL PERSEDIAAN GUDANG</td>
                  <td className="py-2 px-2 text-right font-mono">{liveMetrics.totalSkuCount}</td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">
                    {formatRp(liveMetrics.totalSystemValue)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">
                    {formatRp(liveMetrics.totalPhysicalValue)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">
                    {formatRp(liveMetrics.totalVarianceValue)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">
                    {formatRp(liveMetrics.problematicValue)}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums">
                    {liveMetrics.accuracyPct.toFixed(2)}%
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div>
            <h4 className="font-bold uppercase text-xs mb-1">
              II. Ringkasan Temuan Selisih &amp; Kondisi Barang
            </h4>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Jumlah jenis barang (SKU) diperiksa: <strong>{liveMetrics.totalSkuCount} SKU</strong> (Sudah dihitung:{' '}
                <strong>{liveMetrics.countedSkuCount} SKU</strong> · Sesuai Buku:{' '}
                <strong>{liveMetrics.matchedCount} SKU</strong>).
              </li>
              <li>
                Selisih Lebih (+): <strong>{liveMetrics.surplusCount} SKU</strong> · Selisih Kurang (-):{' '}
                <strong>{liveMetrics.shortageCount} SKU</strong> · Selisih Nilai Bersih:{' '}
                <strong>{formatRp(liveMetrics.totalVarianceValue)}</strong>.
              </li>
              <li>
                Persediaan Kondisi Bermasalah (Rusak, Kadaluarsa &amp; Bahan Instalasi Tidak Bergerak / Dead Stock 15.03.91):{' '}
                <strong>{liveMetrics.damagedOrExpiredCount} SKU</strong> dengan estimasi nilai sebesar{' '}
                <strong>{formatRp(liveMetrics.problematicValue)}</strong>.
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-bold uppercase text-xs mb-1">
              III. Kesimpulan &amp; Rekomendasi Tindak Lanjut
            </h4>
            <p className="p-2.5 bg-slate-50 border border-slate-300 rounded text-justify">
              {activeSession.conclusionAndRecommendation ||
                activeSession.notes ||
                `Pelaksanaan Stock Opname Gudang periode ${activeSession.month} ${activeSession.year} telah diselesaikan dengan tingkat akurasi nilai persediaan sebesar ${liveMetrics.accuracyPct.toFixed(2)}%. Rincian kartu hitung fisik terlampir merupakan bagian yang tidak terpisahkan dari Berita Acara ini.`}
            </p>
          </div>

          <p className="text-justify pt-1">
            Demikian Berita Acara Stock Opname Persediaan Gudang ini dibuat dengan sebenarnya untuk dipergunakan sebagai dasar pertanggungjawaban penatausahaan barang dan penyusunan laporan keuangan perusahaan.
          </p>
        </div>
      );
    }

    if (selectedReportId === 'BERMASALAH_DEADSTOCK') {
      return (
        <div className={`space-y-4 text-xs text-slate-900 ${forPrint ? '' : 'p-2'}`}>
          <div className="text-center border-b border-slate-300 pb-3">
            <h2 className="text-sm font-bold uppercase">{instName}</h2>
            <h3 className="text-base font-extrabold uppercase mt-1">
              LAPORAN BARANG RUSAK, KADALUARSA &amp; DEAD STOCK (15.03.91)
            </h3>
            <p className="text-[11px] text-slate-600 mt-0.5">
              Lampiran BASO No: {activeSession.opnameNumber} · Periode {activeSession.month}{' '}
              {activeSession.year}
            </p>
          </div>

          <table className="w-full text-left border-collapse text-[11px]">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-300 font-bold">
                <th className="py-2 px-2">No</th>
                <th className="py-2 px-2">COA / Kode</th>
                <th className="py-2 px-2">Nama Persediaan &amp; Lokasi</th>
                <th className="py-2 px-2 text-right">Fisik Total</th>
                <th className="py-2 px-2 text-right">Rusak</th>
                <th className="py-2 px-2 text-right">Kadaluarsa</th>
                <th className="py-2 px-2 text-right">Usang / Dead Stock</th>
                <th className="py-2 px-2 text-right">Estimasi Nilai (Rp)</th>
                <th className="py-2 px-2">Usulan Tindak Lanjut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {problematicItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-6 text-center text-slate-500">
                    Tidak terdapat persediaan rusak, kadaluarsa, atau dead stock yang tercatat pada sesi ini.
                  </td>
                </tr>
              ) : (
                problematicItems.map((itm, idx) => {
                  const badQty = (itm.qtyRusak || 0) + (itm.qtyKadaluarsa || 0) + (itm.qtyUsang || 0);
                  const estVal =
                    itm.coaCode === '15.03.91' || itm.category === 'Bahan Instalasi Tidak Bergerak'
                      ? itm.physicalValue || itm.systemValue
                      : itm.physicalQty > 0
                      ? Math.min(itm.physicalValue, (badQty / itm.physicalQty) * itm.physicalValue)
                      : badQty * itm.unitCost;
                  return (
                    <tr key={itm.id}>
                      <td className="py-1.5 px-2 font-mono">{idx + 1}</td>
                      <td className="py-1.5 px-2 font-mono font-bold">
                        {itm.coaCode} / {itm.itemCode}
                      </td>
                      <td className="py-1.5 px-2">
                        <div className="font-semibold">{itm.itemName}</div>
                        <div className="text-[10px] text-slate-500">
                          {itm.category} · {itm.binLocation}
                        </div>
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono">
                        {itm.physicalQty} {itm.unitMeasure}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono text-rose-700 font-bold">
                        {itm.qtyRusak || 0}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono text-amber-700 font-bold">
                        {itm.qtyKadaluarsa || 0}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono font-bold">
                        {itm.qtyUsang || 0}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums font-bold">
                        {formatRp(estVal)}
                      </td>
                      <td className="py-1.5 px-2">
                        {itm.correctiveAction || 'Evaluasi Pemanfaatan / Penghapusan'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      );
    }

    // Default: RINCIAN_HITUNG
    return (
      <div className={`space-y-4 text-xs text-slate-900 ${forPrint ? '' : 'p-2'}`}>
        <div className="text-center border-b border-slate-300 pb-3">
          <h2 className="text-sm font-bold uppercase">{instName}</h2>
          <h3 className="text-base font-extrabold uppercase mt-1">
            LAPORAN RINCIAN KARTU HITUNG FISIK &amp; SELISIH PERSEDIAAN
          </h3>
          <p className="text-[11px] text-slate-600 mt-0.5">
            Nomor BASO: {activeSession.opnameNumber} · Periode {activeSession.month}{' '}
            {activeSession.year} · Gudang: {activeSession.warehouseUnitName}
          </p>
        </div>

        <table className="w-full text-left border-collapse text-[10px]">
          <thead>
            <tr className="bg-slate-100 border-b border-slate-300 font-bold">
              <th className="py-1.5 px-1.5">No</th>
              <th className="py-1.5 px-1.5">COA / Kode</th>
              <th className="py-1.5 px-1.5">Nama Barang &amp; Rak</th>
              <th className="py-1.5 px-1.5">Sat</th>
              <th className="py-1.5 px-1.5 text-right">Buku Qty</th>
              <th className="py-1.5 px-1.5 text-right">Nilai Buku (Rp)</th>
              <th className="py-1.5 px-1.5 text-right">Fisik Qty</th>
              <th className="py-1.5 px-1.5 text-right">Nilai Fisik (Rp)</th>
              <th className="py-1.5 px-1.5 text-right">Selisih Qty</th>
              <th className="py-1.5 px-1.5 text-right">Selisih Rp</th>
              <th className="py-1.5 px-1.5">Kondisi / Keterangan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {draftItems.map((itm, idx) => (
              <tr key={itm.id}>
                <td className="py-1.5 px-1.5 font-mono">{idx + 1}</td>
                <td className="py-1.5 px-1.5 font-mono">
                  <div className="font-bold">{itm.coaCode}</div>
                  <div className="text-[9px] text-slate-500">{itm.itemCode}</div>
                </td>
                <td className="py-1.5 px-1.5">
                  <div className="font-semibold">{itm.itemName}</div>
                  <div className="text-[9px] text-slate-500">
                    {itm.category} · {itm.binLocation}
                  </div>
                </td>
                <td className="py-1.5 px-1.5">{itm.unitMeasure}</td>
                <td className="py-1.5 px-1.5 text-right font-mono tabular-nums">
                  {itm.systemQty.toLocaleString('id-ID')}
                </td>
                <td className="py-1.5 px-1.5 text-right font-mono tabular-nums">
                  {formatRp(itm.systemValue)}
                </td>
                <td className="py-1.5 px-1.5 text-right font-mono tabular-nums font-bold">
                  {itm.physicalQty.toLocaleString('id-ID')}
                </td>
                <td className="py-1.5 px-1.5 text-right font-mono tabular-nums font-bold">
                  {formatRp(itm.physicalValue)}
                </td>
                <td className="py-1.5 px-1.5 text-right font-mono tabular-nums font-bold">
                  {itm.varianceQty > 0 ? `+${itm.varianceQty}` : itm.varianceQty}
                </td>
                <td className="py-1.5 px-1.5 text-right font-mono tabular-nums font-bold">
                  {formatRp(itm.varianceValue)}
                </td>
                <td className="py-1.5 px-1.5">
                  <div>{VARIANCE_LABEL_MAP[itm.varianceStatus]}</div>
                  {itm.varianceReason && (
                    <div className="text-[9px] text-slate-500">{itm.varianceReason}</div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold border-t-2 border-slate-400">
              <td colSpan={4} className="py-2 px-1.5 text-right">
                TOTAL ({draftItems.length} SKU)
              </td>
              <td className="py-2 px-1.5 text-right font-mono tabular-nums">
                {liveMetrics.totalSystemQty.toLocaleString('id-ID')}
              </td>
              <td className="py-2 px-1.5 text-right font-mono tabular-nums">
                {formatRp(liveMetrics.totalSystemValue)}
              </td>
              <td className="py-2 px-1.5 text-right font-mono tabular-nums">
                {liveMetrics.totalPhysicalQty.toLocaleString('id-ID')}
              </td>
              <td className="py-2 px-1.5 text-right font-mono tabular-nums">
                {formatRp(liveMetrics.totalPhysicalValue)}
              </td>
              <td className="py-2 px-1.5 text-right font-mono tabular-nums">
                {(liveMetrics.totalPhysicalQty - liveMetrics.totalSystemQty).toLocaleString('id-ID')}
              </td>
              <td className="py-2 px-1.5 text-right font-mono tabular-nums">
                {formatRp(liveMetrics.totalVarianceValue)}
              </td>
              <td className="py-2 px-1.5 font-mono">
                Akurasi: {liveMetrics.accuracyPct.toFixed(2)}%
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    );
  };

  if (!canViewOpname) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
        <ClipboardCheck className="w-8 h-8 text-slate-300 mx-auto" />
        <p className="text-sm font-bold text-slate-800">Akses Stock Opname Gudang Dibatasi</p>
        <p className="text-xs text-slate-500">
          Role Anda saat ini tidak memiliki izin untuk melihat fitur Stock Opname Gudang. Hubungi Super User apabila memerlukan akses.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="underline font-semibold cursor-pointer shrink-0"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Top Module Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5 text-emerald-700" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-bold text-slate-900">
              Stock Opname Gudang &amp; Rekonsiliasi Persediaan Fisik
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Penghitungan fisik bahan kimia, pipa &amp; aksesoris (COA 15.xx), deteksi dead stock, penyesuaian otomatis ke persediaan &amp; cetak BASO resmi
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportOpnameRecapExcel(
                filteredSessions,
                filterYear === 0 ? 'Semua_Tahun' : String(filterYear)
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>Export Rekap (Excel)</span>
          </button>

          {canCreateOrCount && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Buat Sesi Stock Opname</span>
            </button>
          )}
        </div>
      </div>

      {/* Sub-Navigation Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 flex items-center gap-1 overflow-x-auto">
        <button
          type="button"
          onClick={() => setSubView('SESSIONS')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
            subView === 'SESSIONS'
              ? 'bg-emerald-700 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Daftar Sesi ({filteredSessions.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubView('WORKSHEET')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
            subView === 'WORKSHEET'
              ? 'bg-emerald-700 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <ClipboardCheck className="w-3.5 h-3.5" />
          <span>
            Kertas Kerja Hitung Fisik
            {activeSession ? ` (${liveMetrics.countedSkuCount}/${liveMetrics.totalSkuCount})` : ''}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSubView('ANALYSIS')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
            subView === 'ANALYSIS'
              ? 'bg-emerald-700 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Analisis Selisih &amp; Dead Stock</span>
        </button>

        <button
          type="button"
          onClick={() => setSubView('REPORTS')}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
            subView === 'REPORTS'
              ? 'bg-emerald-700 text-white'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <FileText className="w-3.5 h-3.5" />
          <span>Pusat Laporan &amp; BASO Resmi</span>
        </button>
      </div>

      {/* =================================================================== */}
      {/* TAB 1: SESSIONS LIST & OVERVIEW                                     */}
      {/* =================================================================== */}
      {subView === 'SESSIONS' && (
        <div className="space-y-4">
          {/* 4-Card KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-[11px] font-semibold text-slate-500">Total Sesi Stock Opname</p>
              <p className="mt-1 text-lg font-bold text-slate-900 font-mono tabular-nums">
                {overviewKpis.sessionCount} Sesi
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {overviewKpis.adjustedCount} disetujui &amp; disinkron ke buku
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-[11px] font-semibold text-slate-500">Akurasi Persediaan Rata-rata</p>
              <p
                className={`mt-1 text-lg font-bold font-mono tabular-nums ${
                  overviewKpis.avgAccuracy >= 98
                    ? 'text-emerald-800'
                    : overviewKpis.avgAccuracy >= 90
                    ? 'text-amber-700'
                    : 'text-slate-900'
                }`}
              >
                {overviewKpis.sessionCount > 0 ? `${overviewKpis.avgAccuracy.toFixed(2)}%` : '-'}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                {overviewKpis.latestLabel}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-[11px] font-semibold text-slate-500">Nilai Fisik vs Buku (Sesi Terbaru)</p>
              <p className="mt-1 text-lg font-bold text-slate-900 font-mono tabular-nums">
                {formatRp(overviewKpis.currentPhysVal)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                Saldo buku: {formatRp(overviewKpis.currentSysVal)}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <p className="text-[11px] font-semibold text-slate-500">Nilai Rusak / Dead Stock</p>
              <p className="mt-1 text-lg font-bold text-amber-800 font-mono tabular-nums">
                {formatRp(overviewKpis.currentProbVal)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Barang rusak, kadaluarsa &amp; COA 15.03.91
              </p>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                Tahun Anggaran
              </label>
              <select
                value={filterYear}
                onChange={(e) => setFilterYear(parseInt(e.target.value, 10))}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg font-semibold"
              >
                <option value={0}>Semua Tahun</option>
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    TA {y}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                Bulan Pelaksanaan
              </label>
              <select
                value={filterMonth}
                onChange={(e) => setFilterMonth(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="ALL">Semua Bulan</option>
                {FISCAL_MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                Status Sesi
              </label>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
              >
                <option value="ALL">Semua Status</option>
                <option value="Draft">Draft</option>
                <option value="Proses Hitung">Proses Hitung</option>
                <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
                <option value="Disetujui & Disesuaikan">Disetujui &amp; Disesuaikan</option>
                <option value="Dibatalkan">Dibatalkan</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                Pencarian Sesi / Gudang
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                <input
                  type="text"
                  value={sessionSearch}
                  onChange={(e) => setSessionSearch(e.target.value)}
                  placeholder="Cari nomor BASO, judul, gudang..."
                  className="w-full pl-8 pr-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* Sessions Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3">Nomor BASO &amp; Judul Sesi</th>
                    <th className="py-2.5 px-3">Periode &amp; Gudang</th>
                    <th className="py-2.5 px-3 text-right">Progres Hitung</th>
                    <th className="py-2.5 px-3 text-right">Nilai Buku</th>
                    <th className="py-2.5 px-3 text-right">Nilai Fisik</th>
                    <th className="py-2.5 px-3 text-right">Selisih Netto</th>
                    <th className="py-2.5 px-3 text-right">Akurasi</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSessions.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-10 text-center text-slate-500">
                        <Package className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        <p className="font-semibold text-slate-700">
                          Belum ada sesi Stock Opname Gudang untuk filter ini.
                        </p>
                        <p className="text-[11px] text-slate-500 mt-1">
                          Sistem siap mengambil snapshot saldo persediaan ({inventory.length} SKU tersedia di master Persediaan) ke Kertas Kerja Hitung Fisik.
                        </p>
                        {canCreateOrCount && (
                          <button
                            type="button"
                            onClick={openCreateModal}
                            className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Mulai Sesi Stock Opname Baru</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredSessions.map((s) => {
                      const isSel = s.id === selectedSessionId;
                      return (
                        <tr
                          key={s.id}
                          className={`hover:bg-slate-50/90 ${
                            isSel ? 'bg-emerald-50/40' : ''
                          }`}
                        >
                          <td className="py-2.5 px-3">
                            <div className="font-mono text-[11px] font-bold text-emerald-800">
                              {s.opnameNumber} · {s.method}
                            </div>
                            <div className="font-semibold text-slate-900">{s.title}</div>
                            <div className="text-[11px] text-slate-500">
                              Ketua: {s.teamLeader}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">
                            <div className="font-medium">
                              {s.month} {s.year} · {formatDateShort(s.opnameDate)}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {s.warehouseUnitName}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            <div className="font-semibold text-slate-900">
                              {s.countedSkuCount}/{s.totalSkuCount} SKU
                            </div>
                            <div className="text-[10px] text-slate-500">
                              +{s.surplusCount} / -{s.shortageCount}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                            {formatRp(s.totalSystemValue)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                            {formatRp(s.totalPhysicalValue)}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono tabular-nums font-bold ${
                              s.totalVarianceValue === 0
                                ? 'text-emerald-700'
                                : s.totalVarianceValue > 0
                                ? 'text-teal-700'
                                : 'text-rose-700'
                            }`}
                          >
                            {s.totalVarianceValue > 0 ? '+' : ''}
                            {formatRp(s.totalVarianceValue)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                            {s.accuracyPct.toFixed(2)}%
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`text-[11px] font-semibold ${
                                s.status === 'Disetujui & Disesuaikan'
                                  ? 'text-emerald-700'
                                  : s.status === 'Menunggu Verifikasi'
                                  ? 'text-amber-700'
                                  : s.status === 'Dibatalkan'
                                  ? 'text-rose-700'
                                  : 'text-slate-700'
                              }`}
                            >
                              {s.status}
                            </span>
                            {s.linkedJournalNumber && (
                              <div className="text-[10px] font-mono text-slate-500">
                                {s.linkedJournalNumber}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedSessionId(s.id);
                                  setHasUnsavedEdits(false);
                                  setSubView('WORKSHEET');
                                }}
                                className="px-2.5 py-1 text-[11px] font-semibold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md cursor-pointer whitespace-nowrap"
                              >
                                Kertas Kerja
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedSessionId(s.id);
                                  setHasUnsavedEdits(false);
                                  setSelectedReportId('BASO');
                                  setSubView('REPORTS');
                                }}
                                className="px-2.5 py-1 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md cursor-pointer whitespace-nowrap"
                              >
                                Laporan
                              </button>
                              {permissions.isSuperUser && (
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(s)}
                                  className="p-1 text-rose-700 hover:bg-rose-50 rounded cursor-pointer"
                                  title="Hapus Sesi Stock Opname"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: INTERACTIVE COUNTING WORKSHEET                               */}
      {/* =================================================================== */}
      {subView === 'WORKSHEET' && (
        <div className="space-y-4">
          {!activeSession ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              Pilih atau buat sesi Stock Opname terlebih dahulu untuk mengisi Kertas Kerja Hitung Fisik.
            </div>
          ) : (
            <>
              {/* Active Session Toolbar */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <select
                        value={selectedSessionId}
                        onChange={(e) => {
                          setSelectedSessionId(e.target.value);
                          setHasUnsavedEdits(false);
                        }}
                        className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg font-mono font-bold text-emerald-800 text-xs"
                      >
                        {sortedSessions.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.opnameNumber} · {s.month} {s.year} ({s.status})
                          </option>
                        ))}
                      </select>
                      <span className="text-slate-400">·</span>
                      <span className="font-bold text-slate-900">{activeSession.title}</span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Gudang: {activeSession.warehouseUnitName} · Lokasi: {activeSession.warehouseLocation} · Cut-off:{' '}
                      {formatDateShort(activeSession.cutoffDate)} · Pengurus: {activeSession.warehouseCustodian}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setWsBlindOverride(!isBlindMode)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
                        isBlindMode
                          ? 'bg-amber-50 text-amber-900 border-amber-300'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                      title="Sembunyikan saldo buku saat tim gudang menghitung fisik di lapangan"
                    >
                      {isBlindMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{isBlindMode ? 'Mode Blind Aktif' : 'Tampilkan Saldo Buku'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => exportBlankCountSheetExcel(activeSession, draftItems)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Form Hitung Kosong</span>
                    </button>

                    {isWorksheetEditable && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setItemCoaCode('15.03.90');
                            setItemCode(`FND-${String(draftItems.length + 1).padStart(3, '0')}`);
                            setItemName('');
                            setItemCat('Bahan Instalasi Bergerak');
                            setItemMeasure('Batang');
                            setItemUnitCost('0');
                            setItemPhysicalQty('1');
                            setItemBinLocation(activeSession.warehouseLocation);
                            setItemIsNewFinding(true);
                            setItemConditionNote('');
                            setIsAddItemModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Tambah Barang Fisik</span>
                        </button>

                        {!isBlindMode && (
                          <button
                            type="button"
                            onClick={handleMarkAllMatchingBook}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <CheckSquare className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Samakan Yg Belum Dihitung</span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleSaveWorksheet()}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                            hasUnsavedEdits
                              ? 'bg-emerald-700 hover:bg-emerald-800 text-white'
                              : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200'
                          }`}
                        >
                          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                          <span>{hasUnsavedEdits ? 'Simpan Perubahan*' : 'Simpan Hitungan'}</span>
                        </button>

                        {activeSession.status !== 'Menunggu Verifikasi' && (
                          <button
                            type="button"
                            disabled={busy || liveMetrics.countedSkuCount === 0}
                            onClick={() => handleSaveWorksheet('Menunggu Verifikasi')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-amber-950 bg-amber-100 hover:bg-amber-200 border border-amber-300 rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Ajukan Verifikasi</span>
                          </button>
                        )}
                      </>
                    )}

                    {permissions.canApprove &&
                      activeSession.status !== 'Disetujui & Disesuaikan' &&
                      activeSession.status !== 'Dibatalkan' && (
                        <button
                          type="button"
                          disabled={busy || draftItems.length === 0}
                          onClick={handleOpenApproveModal}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-teal-800 hover:bg-teal-900 rounded-lg whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Setujui &amp; Sinkronkan Buku</span>
                        </button>
                      )}
                  </div>
                </div>

                {/* Live Session Metrics & Progress Bar */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                  <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200/80">
                    <span className="text-[10px] font-semibold text-slate-500 block">
                      Progres Hitung Fisik
                    </span>
                    <span className="font-mono font-bold text-slate-900 tabular-nums">
                      {liveMetrics.countedSkuCount} / {liveMetrics.totalSkuCount} SKU
                    </span>
                  </div>
                  {!isBlindMode && (
                    <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200/80">
                      <span className="text-[10px] font-semibold text-slate-500 block">
                        Total Nilai Buku
                      </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {formatRp(liveMetrics.totalSystemValue)}
                      </span>
                    </div>
                  )}
                  <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200/80">
                    <span className="text-[10px] font-semibold text-slate-500 block">
                      Total Nilai Fisik
                    </span>
                    <span className="font-mono font-bold text-emerald-800 tabular-nums">
                      {formatRp(liveMetrics.totalPhysicalValue)}
                    </span>
                  </div>
                  {!isBlindMode && (
                    <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200/80">
                      <span className="text-[10px] font-semibold text-slate-500 block">
                        Selisih Netto (+/-)
                      </span>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          liveMetrics.totalVarianceValue === 0
                            ? 'text-emerald-700'
                            : liveMetrics.totalVarianceValue > 0
                            ? 'text-teal-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {formatRp(liveMetrics.totalVarianceValue)}
                      </span>
                    </div>
                  )}
                  <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200/80">
                    <span className="text-[10px] font-semibold text-slate-500 block">
                      Rusak / Expired / Dead Stock
                    </span>
                    <span className="font-mono font-bold text-amber-800 tabular-nums">
                      {formatRp(liveMetrics.problematicValue)}
                    </span>
                  </div>
                  {!isBlindMode && (
                    <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200/80">
                      <span className="text-[10px] font-semibold text-slate-500 block">
                        Akurasi Nilai
                      </span>
                      <span className="font-mono font-bold text-slate-900 tabular-nums">
                        {liveMetrics.accuracyPct.toFixed(2)}%
                      </span>
                    </div>
                  )}
                </div>

                {/* Progress Bar & Item Filters */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center pt-1">
                  <div className="md:col-span-4 space-y-1">
                    <div className="flex justify-between text-[11px] font-semibold text-slate-600">
                      <span>Kelengkapan Hitung SKU</span>
                      <span className="font-mono">
                        {liveMetrics.totalSkuCount > 0
                          ? Math.round((liveMetrics.countedSkuCount / liveMetrics.totalSkuCount) * 100)
                          : 0}
                        %
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                      <div
                        className="h-full bg-emerald-600 transition-all"
                        style={{
                          width: `${
                            liveMetrics.totalSkuCount > 0
                              ? Math.round((liveMetrics.countedSkuCount / liveMetrics.totalSkuCount) * 100)
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                  <div className="md:col-span-3">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                      <input
                        type="text"
                        value={wsSearch}
                        onChange={(e) => setWsSearch(e.target.value)}
                        placeholder="Cari COA, kode, atau nama barang..."
                        className="w-full pl-8 pr-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>
                  </div>
                  <div className="md:col-span-2">
                    <select
                      value={wsCategoryFilter}
                      onChange={(e) => setWsCategoryFilter(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    >
                      <option value="ALL">Semua Kategori</option>
                      {CATEGORY_LIST.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-3">
                    <select
                      value={wsVarianceFilter}
                      onChange={(e) => setWsVarianceFilter(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    >
                      <option value="ALL">Semua Status Hasil</option>
                      <option value="BELUM_DIHITUNG">Belum Dihitung</option>
                      <option value="SESUAI">Sesuai Buku</option>
                      <option value="SELISIH_LEBIH">Selisih Lebih (+)</option>
                      <option value="SELISIH_KURANG">Selisih Kurang (-)</option>
                      <option value="KONDISI_BERMASALAH">Kondisi Bermasalah (Rusak/Dead Stock)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Counting Grid */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2.5 px-3">COA &amp; Barang</th>
                        {!isBlindMode && (
                          <th className="py-2.5 px-3 text-right">Saldo Buku (Qty / Rp)</th>
                        )}
                        <th className="py-2.5 px-3 text-right w-36">Hitung Fisik Qty</th>
                        <th className="py-2.5 px-3 text-center">Rincian Kondisi (Baik / Rusak / Exp / Dead)</th>
                        <th className="py-2.5 px-3 text-right">Nilai Fisik (Rp)</th>
                        {!isBlindMode && (
                          <th className="py-2.5 px-3 text-right">Selisih (Qty &amp; Rp)</th>
                        )}
                        <th className="py-2.5 px-3">Penyebab &amp; Tindak Lanjut</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredWorksheetItems.length === 0 ? (
                        <tr>
                          <td
                            colSpan={isBlindMode ? 5 : 7}
                            className="py-8 text-center text-slate-500"
                          >
                            Tidak ada item persediaan yang sesuai dengan filter.
                          </td>
                        </tr>
                      ) : (
                        filteredWorksheetItems.map((itm) => {
                          const isAggregateUnit1 =
                            itm.systemQty === 1 && itm.systemValue > 1000 && itm.physicalQty === 1;
                          return (
                            <tr key={itm.id} className="hover:bg-slate-50/70 align-top">
                              <td className="py-2.5 px-3 max-w-xs">
                                <div className="font-mono text-[11px] font-bold text-emerald-800">
                                  {itm.coaCode} · {itm.itemCode}
                                  {itm.isNewPhysicalFinding ? ' · Temuan Baru' : ''}
                                </div>
                                <div className="font-semibold text-slate-900 mt-0.5">
                                  {itm.itemName}
                                </div>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  {itm.category} · {itm.unitMeasure} · @{' '}
                                  <span className="font-mono">{formatRp(itm.unitCost)}</span>
                                </div>
                                {isWorksheetEditable ? (
                                  <input
                                    type="text"
                                    value={itm.binLocation || ''}
                                    onChange={(e) =>
                                      updateLocalItem(itm.id, { binLocation: e.target.value })
                                    }
                                    placeholder="Lokasi Rak / Gudang"
                                    className="mt-1 w-full px-2 py-0.5 text-[11px] bg-slate-50 border border-slate-200 rounded"
                                  />
                                ) : (
                                  <div className="text-[10px] text-slate-500 mt-0.5">
                                    Lokasi: {itm.binLocation || '-'}
                                  </div>
                                )}
                              </td>

                              {!isBlindMode && (
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                  <div className="font-bold text-slate-900">
                                    {itm.systemQty.toLocaleString('id-ID')} {itm.unitMeasure}
                                  </div>
                                  <div className="text-[11px] text-slate-600">
                                    {formatRp(itm.systemValue)}
                                  </div>
                                </td>
                              )}

                              <td className="py-2.5 px-3 text-right">
                                {isWorksheetEditable ? (
                                  <div className="space-y-1">
                                    <input
                                      type="number"
                                      min={0}
                                      step="any"
                                      value={itm.physicalQty}
                                      onChange={(e) =>
                                        updateLocalItem(itm.id, {
                                          physicalQty: Math.max(0, Number(e.target.value) || 0),
                                        })
                                      }
                                      className="w-28 px-2 py-1 text-right font-mono font-bold bg-white border border-slate-300 rounded-md focus:border-emerald-600 focus:outline-hidden"
                                    />
                                    <div className="text-[10px] text-slate-500">
                                      {itm.unitMeasure}
                                    </div>
                                  </div>
                                ) : (
                                  <div className="font-mono tabular-nums font-bold text-slate-900">
                                    {itm.physicalQty.toLocaleString('id-ID')} {itm.unitMeasure}
                                  </div>
                                )}
                              </td>

                              <td className="py-2.5 px-3">
                                {isWorksheetEditable ? (
                                  <div className="grid grid-cols-4 gap-1 min-w-[210px]">
                                    <div>
                                      <span className="block text-[9px] text-slate-500 text-center">
                                        Baik
                                      </span>
                                      <input
                                        type="number"
                                        min={0}
                                        step="any"
                                        value={itm.qtyBaik}
                                        onChange={(e) =>
                                          updateLocalItem(itm.id, {
                                            qtyBaik: Math.max(0, Number(e.target.value) || 0),
                                          })
                                        }
                                        className="w-full px-1 py-1 text-center font-mono text-[11px] bg-emerald-50/40 border border-slate-200 rounded"
                                      />
                                    </div>
                                    <div>
                                      <span className="block text-[9px] text-rose-700 text-center">
                                        Rusak
                                      </span>
                                      <input
                                        type="number"
                                        min={0}
                                        step="any"
                                        value={itm.qtyRusak}
                                        onChange={(e) =>
                                          updateLocalItem(itm.id, {
                                            qtyRusak: Math.max(0, Number(e.target.value) || 0),
                                          })
                                        }
                                        className="w-full px-1 py-1 text-center font-mono text-[11px] bg-rose-50/40 border border-slate-200 rounded"
                                      />
                                    </div>
                                    <div>
                                      <span className="block text-[9px] text-amber-700 text-center">
                                        Exp
                                      </span>
                                      <input
                                        type="number"
                                        min={0}
                                        step="any"
                                        value={itm.qtyKadaluarsa}
                                        onChange={(e) =>
                                          updateLocalItem(itm.id, {
                                            qtyKadaluarsa: Math.max(0, Number(e.target.value) || 0),
                                          })
                                        }
                                        className="w-full px-1 py-1 text-center font-mono text-[11px] bg-amber-50/40 border border-slate-200 rounded"
                                      />
                                    </div>
                                    <div>
                                      <span className="block text-[9px] text-slate-600 text-center">
                                        Dead
                                      </span>
                                      <input
                                        type="number"
                                        min={0}
                                        step="any"
                                        value={itm.qtyUsang}
                                        onChange={(e) =>
                                          updateLocalItem(itm.id, {
                                            qtyUsang: Math.max(0, Number(e.target.value) || 0),
                                          })
                                        }
                                        className="w-full px-1 py-1 text-center font-mono text-[11px] bg-slate-100 border border-slate-200 rounded"
                                      />
                                    </div>
                                  </div>
                                ) : (
                                  <div className="text-center font-mono text-[11px] tabular-nums">
                                    B:{itm.qtyBaik} · R:{itm.qtyRusak} · E:{itm.qtyKadaluarsa} · D:
                                    {itm.qtyUsang}
                                  </div>
                                )}
                              </td>

                              <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                {isWorksheetEditable && isAggregateUnit1 ? (
                                  <div>
                                    <input
                                      type="number"
                                      min={0}
                                      step="any"
                                      value={itm.physicalValue}
                                      onChange={(e) =>
                                        updateLocalItem(
                                          itm.id,
                                          { physicalValue: Math.max(0, Number(e.target.value) || 0) },
                                          { overridePhysicalValue: true }
                                        )
                                      }
                                      className="w-32 px-2 py-1 text-right font-mono font-bold bg-white border border-slate-300 rounded-md"
                                    />
                                    <span className="block text-[9px] text-slate-400 mt-0.5">
                                      Nilai Paket (COA)
                                    </span>
                                  </div>
                                ) : (
                                  <div className="font-bold text-slate-900">
                                    {formatRp(itm.physicalValue)}
                                  </div>
                                )}
                              </td>

                              {!isBlindMode && (
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                  <div className={getVarianceTextStyle(itm.varianceStatus)}>
                                    {itm.countedAt
                                      ? `${itm.varianceQty > 0 ? '+' : ''}${itm.varianceQty} ${itm.unitMeasure}`
                                      : '-'}
                                  </div>
                                  <div className={`text-[11px] ${getVarianceTextStyle(itm.varianceStatus)}`}>
                                    {itm.countedAt ? formatRp(itm.varianceValue) : 'Belum dihitung'}
                                  </div>
                                  <div className="text-[10px] text-slate-500">
                                    {VARIANCE_LABEL_MAP[itm.varianceStatus]}
                                  </div>
                                </td>
                              )}

                              <td className="py-2.5 px-3 min-w-[200px] space-y-1">
                                {isWorksheetEditable ? (
                                  <>
                                    <select
                                      value={itm.varianceReason || ''}
                                      onChange={(e) =>
                                        updateLocalItem(itm.id, { varianceReason: e.target.value })
                                      }
                                      className="w-full px-2 py-1 text-[11px] bg-slate-50 border border-slate-200 rounded"
                                    >
                                      <option value="">-- Pilih Penyebab Selisih --</option>
                                      {STOCK_OPNAME_VARIANCE_REASONS.map((r) => (
                                        <option key={r} value={r}>
                                          {r}
                                        </option>
                                      ))}
                                    </select>
                                    <select
                                      value={itm.correctiveAction || 'Tidak Perlu Tindakan'}
                                      onChange={(e) =>
                                        updateLocalItem(itm.id, {
                                          correctiveAction: e.target.value,
                                        })
                                      }
                                      className="w-full px-2 py-1 text-[11px] bg-slate-50 border border-slate-200 rounded"
                                    >
                                      {STOCK_OPNAME_DISPOSITIONS.map((d) => (
                                        <option key={d} value={d}>
                                          {d}
                                        </option>
                                      ))}
                                    </select>
                                    <label className="inline-flex items-center gap-1.5 text-[10px] text-slate-600 cursor-pointer pt-0.5">
                                      <input
                                        type="checkbox"
                                        checked={Boolean(itm.recounted)}
                                        onChange={(e) =>
                                          updateLocalItem(itm.id, { recounted: e.target.checked })
                                        }
                                        className="rounded border-slate-300 text-emerald-700"
                                      />
                                      <span>Perlu Hitung Ulang (Recount)</span>
                                    </label>
                                  </>
                                ) : (
                                  <div className="text-[11px] text-slate-700">
                                    <div className="font-medium">{itm.varianceReason || '-'}</div>
                                    <div className="text-slate-500">{itm.correctiveAction || '-'}</div>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: VARIANCE & DEAD STOCK ANALYSIS                               */}
      {/* =================================================================== */}
      {subView === 'ANALYSIS' && (
        <div className="space-y-4">
          {!activeSession ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              Pilih atau buat sesi Stock Opname terlebih dahulu untuk melihat analisis selisih dan dead stock.
            </div>
          ) : (
            <>
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Analisis Hasil Stock Opname Per Kelompok Persediaan ({activeSession.opnameNumber})
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Periode {activeSession.month} {activeSession.year} · Akurasi Keseluruhan:{' '}
                      {liveMetrics.accuracyPct.toFixed(2)}%
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                        <th className="py-2.5 px-3">Kategori Persediaan</th>
                        <th className="py-2.5 px-3 text-right">SKU / Dihitung</th>
                        <th className="py-2.5 px-3 text-right">Nilai Saldo Buku</th>
                        <th className="py-2.5 px-3 text-right">Nilai Hasil Fisik</th>
                        <th className="py-2.5 px-3 text-right">Selisih Netto</th>
                        <th className="py-2.5 px-3 text-right">Rusak / Dead Stock</th>
                        <th className="py-2.5 px-3 text-right">Akurasi %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {categoryBreakdown.map((row) => (
                        <tr key={row.category} className="hover:bg-slate-50/80">
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            {row.category}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {row.countedCount} / {row.skuCount}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {formatRp(row.systemValue)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold">
                            {formatRp(row.physicalValue)}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-mono tabular-nums font-bold ${
                              row.varianceValue === 0
                                ? 'text-emerald-700'
                                : row.varianceValue > 0
                                ? 'text-teal-700'
                                : 'text-rose-700'
                            }`}
                          >
                            {formatRp(row.varianceValue)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-800">
                            {formatRp(row.problematicValue)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold">
                            {row.accuracyPct.toFixed(2)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Daftar Selisih */}
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
                    <h4 className="text-xs font-bold text-slate-900">
                      Daftar Item Berselisih ({varianceItems.length} SKU)
                    </h4>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                    {varianceItems.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        Tidak terdapat selisih kuantitas maupun nilai pada sesi ini.
                      </div>
                    ) : (
                      varianceItems.map((itm) => (
                        <div key={itm.id} className="p-3 text-xs flex items-start justify-between gap-3">
                          <div>
                            <div className="font-mono text-[11px] font-bold text-emerald-800">
                              {itm.coaCode} · {itm.itemCode}
                            </div>
                            <div className="font-semibold text-slate-900">{itm.itemName}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {itm.varianceReason || 'Belum ada keterangan'} ·{' '}
                              {itm.correctiveAction || '-'}
                            </div>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0">
                            <div className={getVarianceTextStyle(itm.varianceStatus)}>
                              {itm.varianceQty > 0 ? '+' : ''}
                              {itm.varianceQty} {itm.unitMeasure}
                            </div>
                            <div className={`text-[11px] ${getVarianceTextStyle(itm.varianceStatus)}`}>
                              {itm.varianceValue > 0 ? '+' : ''}
                              {formatRp(itm.varianceValue)}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Daftar Barang Bermasalah & Dead Stock */}
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-700" />
                    <h4 className="text-xs font-bold text-slate-900">
                      Barang Rusak, Kadaluarsa &amp; Dead Stock ({problematicItems.length} SKU)
                    </h4>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
                    {problematicItems.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        Tidak ditemukan barang rusak, kadaluarsa, maupun dead stock.
                      </div>
                    ) : (
                      problematicItems.map((itm) => (
                        <div key={itm.id} className="p-3 text-xs flex items-start justify-between gap-3">
                          <div>
                            <div className="font-mono text-[11px] font-bold text-amber-800">
                              {itm.coaCode} · {itm.itemCode}
                            </div>
                            <div className="font-semibold text-slate-900">{itm.itemName}</div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              Rusak: {itm.qtyRusak || 0} · Expired: {itm.qtyKadaluarsa || 0} · Usang:{' '}
                              {itm.qtyUsang || 0} ({itm.unitMeasure})
                            </div>
                            <div className="text-[11px] text-slate-600 mt-0.5">
                              Tindak lanjut: {itm.correctiveAction || 'Evaluasi Pemanfaatan'}
                            </div>
                          </div>
                          <div className="text-right font-mono tabular-nums shrink-0 font-bold text-slate-900">
                            {formatRp(itm.physicalValue || itm.systemValue)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: OFFICIAL REPORTS CENTER (BASO, CARDS, DEAD STOCK, RECAP)     */}
      {/* =================================================================== */}
      {subView === 'REPORTS' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Pusat Laporan Resmi Stock Opname Gudang
                </h3>
                <p className="text-[11px] text-slate-500">
                  Pilih format naskah resmi untuk dicetak ke PDF/Printer, diekspor ke Microsoft Word (.doc), atau diunduh ke Workbook Excel 4-Sheet
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activeSession && (
                  <button
                    type="button"
                    onClick={() => exportStockOpnameFullExcel(activeSession, draftItems)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Unduh Excel Lengkap (4 Sheet)</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsPrintOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak / Export PDF &amp; Word</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {(
                [
                  { id: 'BASO', label: '1. Berita Acara Stock Opname (BASO)' },
                  { id: 'RINCIAN_HITUNG', label: '2. Rincian Kartu Hitung & Selisih' },
                  { id: 'BERMASALAH_DEADSTOCK', label: '3. Barang Rusak, Exp & Dead Stock' },
                  { id: 'REKAP_MULTIPERIODE', label: '4. Rekapitulasi Akurasi Multi-Periode' },
                ] as { id: OfficialReportId; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSelectedReportId(opt.id)}
                  className={`px-3 py-2.5 text-left text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    selectedReportId === opt.id
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 overflow-x-auto">
            {renderOfficialReportBody(false)}
          </div>

          <DocumentPrintPreviewModal
            isOpen={isPrintOpen}
            onClose={() => setIsPrintOpen(false)}
            documentTitle={reportTitleMap[selectedReportId]}
            documentSubtitle={
              activeSession
                ? `${activeSession.warehouseUnitName} · Periode ${activeSession.month} ${activeSession.year}`
                : `Tahun Anggaran ${filterYear || activeYear}`
            }
            documentNumber={
              activeSession?.opnameNumber || `SO/REKAP/${filterYear || activeYear}`
            }
            initialSignatory1Role={activeSession?.teamLeader || 'Ketua Tim Stock Opname'}
            initialSignatory2Role="Kepala Satuan Pengawasan Intern"
            defaultShowSignatory2={true}
            defaultShowSignatory3={true}
          >
            {() => renderOfficialReportBody(true)}
          </DocumentPrintPreviewModal>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: CREATE NEW STOCK OPNAME SESSION                              */}
      {/* =================================================================== */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-2xl p-5 space-y-4 text-xs shadow-xl my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Buat Sesi Stock Opname Gudang Baru
                </h3>
                <p className="text-[11px] text-slate-500">
                  Mengambil snapshot saldo buku dari modul Persediaan (COA 15.xx) sesuai periode &amp; cakupan pilihan
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Nomor Berita Acara (BASO)
                </label>
                <input
                  type="text"
                  value={newNumber}
                  onChange={(e) => setNewNumber(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Metode Pelaksanaan
                </label>
                <select
                  value={newMethod}
                  onChange={(e) => setNewMethod(e.target.value as StockOpnameMethod)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {STOCK_OPNAME_METHODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Judul Pelaksanaan Stock Opname
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Tahun Buku Persediaan
                </label>
                <select
                  value={newYear}
                  onChange={(e) => setNewYear(parseInt(e.target.value, 10))}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Bulan Saldo Persediaan
                </label>
                <select
                  value={newMonth}
                  onChange={(e) => setNewMonth(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {FISCAL_MONTHS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Tanggal Pelaksanaan Fisik
                </label>
                <input
                  type="date"
                  value={newOpnameDate}
                  onChange={(e) => setNewOpnameDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Tanggal Cut-off Saldo Buku
                </label>
                <input
                  type="date"
                  value={newCutoffDate}
                  onChange={(e) => setNewCutoffDate(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Unit Kerja / Gudang
                </label>
                <select
                  value={newUnitId}
                  onChange={(e) => setNewUnitId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">Konsolidasi Gudang Pusat (Semua Unit)</option>
                  {units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Lokasi Fisik Gudang
                </label>
                <input
                  type="text"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Cakupan Item Persediaan
                </label>
                <select
                  value={newScope}
                  onChange={(e) => setNewScope(e.target.value as StockOpnameScope)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {STOCK_OPNAME_SCOPES.map((sc) => (
                    <option key={sc.value} value={sc.value}>
                      {sc.label}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-emerald-800 mt-1 font-medium">
                  Pratinjau snapshot otomatis: <strong>{previewSnapshotCount} SKU</strong> persediaan ditemukan pada periode {newMonth} {newYear}.
                  {previewSnapshotCount === 0 && newScope !== 'PILIHAN_KHUSUS'
                    ? ' Anda tetap dapat membuat sesi dan menambahkan item fisik gudang secara manual.'
                    : ''}
                </p>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Ketua Tim Opname
                </label>
                <input
                  type="text"
                  value={newTeamLeader}
                  onChange={(e) => setNewTeamLeader(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Penanggung Jawab Gudang / Saksi
                </label>
                <input
                  type="text"
                  value={newCustodian}
                  onChange={(e) => setNewCustodian(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Anggota Tim Pelaksana
                </label>
                <input
                  type="text"
                  value={newTeamMembers}
                  onChange={(e) => setNewTeamMembers(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Pengawas / Verifikator SPI
                </label>
                <input
                  type="text"
                  value={newSpiSupervisor}
                  onChange={(e) => setNewSpiSupervisor(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={busy}
                onClick={() => setIsCreateModalOpen(false)}
                className="px-4 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleCreateSession}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold cursor-pointer disabled:opacity-60"
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Buat &amp; Buka Kertas Kerja</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: ADD MANUAL / UNRECORDED PHYSICAL FINDING SKU                 */}
      {/* =================================================================== */}
      {isAddItemModalOpen && activeSession && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg p-5 space-y-3.5 text-xs shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h3 className="text-sm font-bold text-slate-900">
                Tambah Barang Fisik / Temuan Gudang Baru
              </h3>
              <button
                type="button"
                onClick={() => setIsAddItemModalOpen(false)}
                className="cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Kode COA Persediaan
                </label>
                <input
                  type="text"
                  value={itemCoaCode}
                  onChange={(e) => setItemCoaCode(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Kode Barang / SKU
                </label>
                <input
                  type="text"
                  value={itemCode}
                  onChange={(e) => setItemCode(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Nama Barang / Material Gudang
                </label>
                <input
                  type="text"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="Contoh: Pipa PVC AW 2 Inch, Water Meter 1/2 Inch, Kaporit..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Kategori
                </label>
                <select
                  value={itemCat}
                  onChange={(e) =>
                    setItemCat(e.target.value as FinanceInventoryItem['category'])
                  }
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {FINANCE_INVENTORY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Satuan
                </label>
                <input
                  type="text"
                  value={itemMeasure}
                  onChange={(e) => setItemMeasure(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Jumlah Hitung Fisik
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={itemPhysicalQty}
                  onChange={(e) => setItemPhysicalQty(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Harga Satuan Estimasi (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={itemUnitCost}
                  onChange={(e) => setItemUnitCost(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Lokasi Rak / Blok Penyimpanan
                </label>
                <input
                  type="text"
                  value={itemBinLocation}
                  onChange={(e) => setItemBinLocation(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={itemIsNewFinding}
                    onChange={(e) => setItemIsNewFinding(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700"
                  />
                  <span>Tandai sebagai Temuan Fisik Baru (belum tercatat di saldo buku)</span>
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={busy}
                onClick={() => setIsAddItemModalOpen(false)}
                className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleAddManualItem}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold cursor-pointer disabled:opacity-60"
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Tambahkan ke Kertas Kerja</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: APPROVE BASO & SYNC TO INVENTORY + ADJUSTMENT JOURNAL        */}
      {/* =================================================================== */}
      {isApproveModalOpen && activeSession && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-lg p-5 space-y-3.5 text-xs shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-emerald-700" />
                <h3 className="text-sm font-bold text-slate-900">
                  Setujui BASO &amp; Sinkronkan Saldo Persediaan
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsApproveModalOpen(false)}
                className="cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            {isPeriodLocked(periodCloses, activeSession.year, activeSession.month) ? (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-900">
                Periode akuntansi <strong>{activeSession.month} {activeSession.year}</strong> sedang dikunci (Tutup Buku). Buka kunci di sub-modul Akuntansi &amp; COA terlebih dahulu sebelum melakukan penyesuaian saldo.
              </div>
            ) : (
              <>
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5 font-mono tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-slate-600 font-sans">Nilai Saldo Buku Awal:</span>
                    <span className="font-semibold">{formatRp(liveMetrics.totalSystemValue)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600 font-sans">Nilai Hasil Hitung Fisik:</span>
                    <span className="font-bold text-emerald-800">
                      {formatRp(liveMetrics.totalPhysicalValue)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200 pt-1">
                    <span className="text-slate-600 font-sans">Selisih Penyesuaian Netto:</span>
                    <span
                      className={`font-bold ${
                        liveMetrics.totalVarianceValue >= 0 ? 'text-teal-700' : 'text-rose-700'
                      }`}
                    >
                      {formatRp(liveMetrics.totalVarianceValue)}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Kesimpulan &amp; Rekomendasi Resmi BASO
                  </label>
                  <textarea
                    rows={4}
                    value={approvalConclusion}
                    onChange={(e) => setApprovalConclusion(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                  />
                </div>

                <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer p-2.5 bg-emerald-50/50 border border-emerald-200 rounded-lg">
                  <input
                    type="checkbox"
                    checked={createAdjJournal}
                    onChange={(e) => setCreateAdjJournal(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700 mt-0.5"
                  />
                  <span>
                    <strong>Posting Otomatis Jurnal Penyesuaian (PENYESUAIAN)</strong> ke Buku Besar apabila terdapat selisih nilai Rupiah (COA 15.xx terhadap akun beban pemakaian / pendapatan lain-lain).
                  </span>
                </label>

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setIsApproveModalOpen(false)}
                    className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleConfirmApproveAndSync}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold cursor-pointer disabled:opacity-60"
                  >
                    {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>Setujui &amp; Terapkan Penyesuaian</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: DELETE CONFIRMATION (SUPER USER)                             */}
      {/* =================================================================== */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-md p-5 space-y-3.5 text-xs shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-rose-800">
                Hapus Sesi Stock Opname?
              </h3>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <p className="text-slate-600">
              Anda yakin ingin menghapus sesi <strong>{deleteTarget.opnameNumber}</strong> (
              {deleteTarget.title}) beserta seluruh baris kartu hitung fisiknya? Data saldo persediaan yang sudah tersinkron tidak otomatis dikembalikan.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 border border-slate-300 rounded-lg font-semibold cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleConfirmDeleteSession}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-lg font-bold cursor-pointer disabled:opacity-60"
              >
                {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Ya, Hapus Sesi</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
