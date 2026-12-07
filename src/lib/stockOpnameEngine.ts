import {
  collection,
  doc,
  DocumentReference,
  getDocs,
  query,
  where,
  writeBatch,
} from 'firebase/firestore';
import * as XLSX from 'xlsx';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  FinanceAccount,
  FinanceAuditTrail,
  FinanceInventoryItem,
  FinanceJournal,
  FinanceJournalLine,
  FinancePeriodClose,
  StockOpnameItem,
  StockOpnameMethod,
  StockOpnameScope,
  StockOpnameSession,
  StockOpnameStatus,
  StockOpnameVarianceStatus,
} from '../types/finance';
import {
  formatDateShort,
  formatRp,
  getTodayIso,
  isPeriodLocked,
  sanitizeFirestoreRecord,
} from './financeEngine';

const BATCH_LIMIT = 400;

export const STOCK_OPNAME_SCOPES: { value: StockOpnameScope; label: string; description: string }[] = [
  {
    value: 'SEMUA_KATEGORI',
    label: 'Semua Kategori Persediaan (Full Warehouse)',
    description: 'Mencakup Bahan Kimia, Bahan Instalasi Bergerak, Dead Stock, & ATK/Umum',
  },
  {
    value: 'BAHAN_KIMIA',
    label: 'Khusus Bahan Kimia Pengolahan (15.01.xx)',
    description: 'Soda Ash, Tawas, Kaporit, PAC & bahan kimia IPA lainnya',
  },
  {
    value: 'INSTALASI_BERGERAK',
    label: 'Bahan Instalasi Bergerak (15.03.90)',
    description: 'Pipa PVC/GI/HDPE, water meter, aksesoris sambungan rumah & jaringan',
  },
  {
    value: 'DEAD_STOCK',
    label: 'Bahan Instalasi Tidak Bergerak / Dead Stock (15.03.91)',
    description: 'Barang usang, slow-moving, rusak, atau tidak bergerak di gudang',
  },
  {
    value: 'ATK_UMUM',
    label: 'ATK & Barang Cetakan (15.02.50)',
    description: 'Alat tulis kantor, formulir rekening, segel & barang cetakan umum',
  },
  {
    value: 'PILIHAN_KHUSUS',
    label: 'Sesi Kosong / Input Manual SKU Lapangan',
    description: 'Memulai kertas kerja kosong untuk dicatat manual per item fisik gudang',
  },
];

export const STOCK_OPNAME_METHODS: { value: StockOpnameMethod; label: string }[] = [
  { value: 'Full Count', label: 'Full Count (Hitung Menyeluruh)' },
  { value: 'Cycle Count', label: 'Cycle Count (Sampling / Berkala)' },
  { value: 'Blind Count', label: 'Blind Count (Tanpa Angka Buku)' },
];

export const STOCK_OPNAME_VARIANCE_REASONS = [
  'Sesuai (Tidak Ada Selisih)',
  'Susut / Penguapan Alami',
  'Kesalahan Pencatatan Mutasi',
  'Belum Dibukukan Masuk / Keluar',
  'Barang Rusak / Pecah',
  'Kadaluarsa (Expired)',
  'Barang Usang / Tidak Bergerak (Dead Stock)',
  'Temuan Fisik Belum Tercatat',
  'Indikasi Kehilangan / Selisih Material',
] as const;

export const STOCK_OPNAME_DISPOSITIONS = [
  'Tidak Perlu Tindakan',
  'Sesuaikan Saldo Sistem (Adj +/-)',
  'Hitung Ulang (Recount)',
  'Reklasifikasi ke Dead Stock (15.03.91)',
  'Usulan Penghapusan Barang Rusak/Expired',
  'Pemakaian Prioritas (FIFO/FEFO)',
  'Klarifikasi & Pemeriksaan SPI',
] as const;

export const CATEGORY_LIST: FinanceInventoryItem['category'][] = [
  'Bahan Kimia',
  'Bahan Instalasi Bergerak',
  'Bahan Instalasi Tidak Bergerak',
  'ATK & Umum',
];

export const matchesScopeCategory = (
  category: FinanceInventoryItem['category'],
  scope: StockOpnameScope
): boolean => {
  switch (scope) {
    case 'SEMUA_KATEGORI':
      return true;
    case 'BAHAN_KIMIA':
      return category === 'Bahan Kimia';
    case 'INSTALASI_BERGERAK':
      return category === 'Bahan Instalasi Bergerak';
    case 'DEAD_STOCK':
      return category === 'Bahan Instalasi Tidak Bergerak';
    case 'ATK_UMUM':
      return category === 'ATK & Umum';
    case 'PILIHAN_KHUSUS':
    default:
      return false;
  }
};

export const classifyVarianceStatus = (
  item: Pick<
    StockOpnameItem,
    'countedAt' | 'varianceQty' | 'varianceValue' | 'qtyRusak' | 'qtyKadaluarsa' | 'qtyUsang'
  >
): StockOpnameVarianceStatus => {
  if (!item.countedAt) return 'BELUM_DIHITUNG';
  const hasBadCondition =
    (Number(item.qtyRusak) || 0) > 0 ||
    (Number(item.qtyKadaluarsa) || 0) > 0 ||
    (Number(item.qtyUsang) || 0) > 0;
  const valDiff = Math.round(Number(item.varianceValue) || 0);
  const qtyDiff = Number(item.varianceQty) || 0;
  if (valDiff > 0 || (valDiff === 0 && qtyDiff > 0.0001)) return 'SELISIH_LEBIH';
  if (valDiff < 0 || (valDiff === 0 && qtyDiff < -0.0001)) return 'SELISIH_KURANG';
  if (hasBadCondition) return 'KONDISI_BERMASALAH';
  return 'SESUAI';
};

export const recomputeOpnameItem = (
  current: StockOpnameItem,
  patch: Partial<StockOpnameItem>,
  options?: { overridePhysicalValue?: boolean }
): StockOpnameItem => {
  const merged: StockOpnameItem = {
    ...current,
    ...patch,
  };

  const unitCost = Math.max(0, Number(merged.unitCost) || 0);
  const systemQty = Math.max(0, Number(merged.systemQty) || 0);
  const systemValue = Number(merged.systemValue) || 0;

  let qtyRusak = Math.max(0, Number(merged.qtyRusak) || 0);
  let qtyKadaluarsa = Math.max(0, Number(merged.qtyKadaluarsa) || 0);
  let qtyUsang = Math.max(0, Number(merged.qtyUsang) || 0);
  let qtyBaik = Math.max(0, Number(merged.qtyBaik) || 0);
  let physicalQty = Math.max(0, Number(merged.physicalQty) || 0);

  const conditionEdited =
    patch.qtyBaik !== undefined ||
    patch.qtyRusak !== undefined ||
    patch.qtyKadaluarsa !== undefined ||
    patch.qtyUsang !== undefined;

  if (conditionEdited && patch.physicalQty === undefined) {
    const condTotal = qtyBaik + qtyRusak + qtyKadaluarsa + qtyUsang;
    if (patch.qtyBaik !== undefined || condTotal > physicalQty) {
      physicalQty = condTotal;
    } else {
      qtyBaik = Math.max(0, physicalQty - qtyRusak - qtyKadaluarsa - qtyUsang);
    }
  } else if (patch.physicalQty !== undefined) {
    const badTotal = qtyRusak + qtyKadaluarsa + qtyUsang;
    if (badTotal > physicalQty) {
      // Scale down bad quantities cleanly or keep Baik at 0
      qtyBaik = 0;
      const remainder = Math.max(0, physicalQty);
      if (qtyRusak > remainder) {
        qtyRusak = remainder;
        qtyKadaluarsa = 0;
        qtyUsang = 0;
      } else if (qtyRusak + qtyKadaluarsa > remainder) {
        qtyKadaluarsa = Math.max(0, remainder - qtyRusak);
        qtyUsang = 0;
      } else {
        qtyUsang = Math.max(0, remainder - qtyRusak - qtyKadaluarsa);
      }
    } else {
      qtyBaik = Math.max(0, physicalQty - badTotal);
    }
  }

  let physicalValue: number;
  if (options?.overridePhysicalValue && patch.physicalValue !== undefined) {
    physicalValue = Math.max(0, Number(patch.physicalValue) || 0);
  } else if (
    systemQty === 1 &&
    physicalQty === 1 &&
    systemValue > 0 &&
    Math.abs(unitCost - systemValue) < 1 &&
    patch.physicalValue === undefined &&
    patch.unitCost === undefined
  ) {
    // Preserve exact decimal Rupiah balance for aggregate COA rows when qty stays 1
    physicalValue = systemValue;
  } else {
    physicalValue = Math.round(physicalQty * unitCost * 100) / 100;
  }

  const varianceQty = Math.round((physicalQty - systemQty) * 1000) / 1000;
  const varianceValue = Math.round((physicalValue - systemValue) * 100) / 100;

  const next: StockOpnameItem = {
    ...merged,
    unitCost,
    systemQty,
    systemValue,
    physicalQty,
    physicalValue,
    qtyBaik,
    qtyRusak,
    qtyKadaluarsa,
    qtyUsang,
    varianceQty,
    varianceValue,
    updatedAt: new Date().toISOString(),
  };

  next.varianceStatus = classifyVarianceStatus(next);

  if (
    next.countedAt &&
    (!next.varianceReason ||
      next.varianceReason === 'Sesuai (Tidak Ada Selisih)' ||
      next.varianceReason === 'Temuan Fisik Belum Tercatat')
  ) {
    if (next.isNewPhysicalFinding) {
      next.varianceReason = 'Temuan Fisik Belum Tercatat';
    } else if (next.varianceStatus === 'SESUAI') {
      next.varianceReason = 'Sesuai (Tidak Ada Selisih)';
    }
  }

  return next;
};

export interface SessionComputedMetrics {
  totalSkuCount: number;
  countedSkuCount: number;
  matchedCount: number;
  surplusCount: number;
  shortageCount: number;
  damagedOrExpiredCount: number;
  totalSystemQty: number;
  totalPhysicalQty: number;
  totalSystemValue: number;
  totalPhysicalValue: number;
  totalVarianceValue: number;
  problematicValue: number;
  accuracyPct: number;
}

export const computeSessionMetrics = (items: StockOpnameItem[]): SessionComputedMetrics => {
  let countedSkuCount = 0;
  let matchedCount = 0;
  let surplusCount = 0;
  let shortageCount = 0;
  let damagedOrExpiredCount = 0;
  let totalSystemQty = 0;
  let totalPhysicalQty = 0;
  let totalSystemValue = 0;
  let totalPhysicalValue = 0;
  let totalAbsVarianceValue = 0;
  let problematicValue = 0;

  items.forEach((item) => {
    const sysQ = Number(item.systemQty) || 0;
    const physQ = Number(item.physicalQty) || 0;
    const sysV = Number(item.systemValue) || 0;
    const physV = Number(item.physicalValue) || 0;
    const badQty =
      (Number(item.qtyRusak) || 0) +
      (Number(item.qtyKadaluarsa) || 0) +
      (Number(item.qtyUsang) || 0);

    totalSystemQty += sysQ;
    totalPhysicalQty += physQ;
    totalSystemValue += sysV;
    totalPhysicalValue += physV;

    if (item.countedAt) {
      countedSkuCount += 1;
      totalAbsVarianceValue += Math.abs(physV - sysV);
    }

    const st = item.varianceStatus;
    if (st === 'SESUAI') matchedCount += 1;
    else if (st === 'SELISIH_LEBIH') surplusCount += 1;
    else if (st === 'SELISIH_KURANG') shortageCount += 1;
    else if (st === 'KONDISI_BERMASALAH') damagedOrExpiredCount += 1;

    if (st !== 'KONDISI_BERMASALAH' && badQty > 0) {
      damagedOrExpiredCount += 1;
    }

    if (badQty > 0) {
      const estBadVal =
        physQ > 0 ? Math.min(physV, (badQty / physQ) * physV) : badQty * (Number(item.unitCost) || 0);
      problematicValue += Math.round(estBadVal * 100) / 100;
    }
  });

  const totalVarianceValue = Math.round((totalPhysicalValue - totalSystemValue) * 100) / 100;
  const accuracyPct =
    totalSystemValue > 0
      ? Math.max(
          0,
          Math.min(100, Math.round((1 - totalAbsVarianceValue / totalSystemValue) * 10000) / 100)
        )
      : countedSkuCount > 0
      ? Math.round((matchedCount / countedSkuCount) * 10000) / 100
      : 100;

  return {
    totalSkuCount: items.length,
    countedSkuCount,
    matchedCount,
    surplusCount,
    shortageCount,
    damagedOrExpiredCount,
    totalSystemQty: Math.round(totalSystemQty * 1000) / 1000,
    totalPhysicalQty: Math.round(totalPhysicalQty * 1000) / 1000,
    totalSystemValue: Math.round(totalSystemValue * 100) / 100,
    totalPhysicalValue: Math.round(totalPhysicalValue * 100) / 100,
    totalVarianceValue,
    problematicValue: Math.round(problematicValue * 100) / 100,
    accuracyPct,
  };
};

export interface CategoryBreakdownRow {
  category: FinanceInventoryItem['category'];
  skuCount: number;
  countedCount: number;
  systemQty: number;
  physicalQty: number;
  systemValue: number;
  physicalValue: number;
  varianceValue: number;
  problematicValue: number;
  accuracyPct: number;
}

export const buildCategoryBreakdown = (items: StockOpnameItem[]): CategoryBreakdownRow[] => {
  return CATEGORY_LIST.map((cat) => {
    const sub = items.filter((i) => i.category === cat);
    const metrics = computeSessionMetrics(sub);
    return {
      category: cat,
      skuCount: sub.length,
      countedCount: metrics.countedSkuCount,
      systemQty: metrics.totalSystemQty,
      physicalQty: metrics.totalPhysicalQty,
      systemValue: metrics.totalSystemValue,
      physicalValue: metrics.totalPhysicalValue,
      varianceValue: metrics.totalVarianceValue,
      problematicValue: metrics.problematicValue,
      accuracyPct: metrics.accuracyPct,
    };
  }).filter((r) => r.skuCount > 0);
};

const commitWriteOps = async (
  ops: { type: 'set' | 'delete'; ref: DocumentReference; data?: Record<string, unknown> }[]
) => {
  for (let i = 0; i < ops.length; i += BATCH_LIMIT) {
    const batch = writeBatch(db);
    ops.slice(i, i + BATCH_LIMIT).forEach((op) => {
      if (op.type === 'delete') {
        batch.delete(op.ref);
      } else if (op.data) {
        batch.set(op.ref, sanitizeFirestoreRecord(op.data), { merge: true });
      }
    });
    await batch.commit();
  }
};

export const createStockOpnameSession = async (params: {
  opnameNumber: string;
  title: string;
  opnameDate: string;
  cutoffDate: string;
  year: number;
  month: string;
  warehouseUnitId: string;
  warehouseUnitName: string;
  warehouseLocation: string;
  scope: StockOpnameScope;
  method: StockOpnameMethod;
  teamLeader: string;
  teamMembers: string;
  warehouseCustodian: string;
  spiSupervisor: string;
  notes?: string;
  inventoryPool: FinanceInventoryItem[];
  actor: { uid: string; displayName: string; role: string };
}): Promise<{ session: StockOpnameSession; items: StockOpnameItem[] }> => {
  const now = new Date().toISOString();
  const sessionId = `so-${params.year}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const scopedInventory =
    params.scope === 'PILIHAN_KHUSUS'
      ? []
      : params.inventoryPool
          .filter((inv) => {
            if (inv.year !== params.year) return false;
            if (inv.month.toLowerCase() !== params.month.toLowerCase()) return false;
            if (
              params.warehouseUnitId &&
              inv.unitId &&
              inv.unitId !== params.warehouseUnitId
            ) {
              return false;
            }
            return matchesScopeCategory(inv.category, params.scope);
          })
          .sort((a, b) => a.coaCode.localeCompare(b.coaCode));

  const items: StockOpnameItem[] = scopedInventory.map((inv, idx) => {
    const sysQty = Math.max(0, Number(inv.endingQty) || 0);
    const sysVal = Math.max(0, Number(inv.endingValue) || 0);
    const unitCost =
      Number(inv.unitCost) > 0
        ? Number(inv.unitCost)
        : sysQty > 0
        ? sysVal / sysQty
        : sysVal;
    const isDeadStock =
      inv.coaCode === '15.03.91' || inv.category === 'Bahan Instalasi Tidak Bergerak';

    return {
      id: `${sessionId}-itm-${String(idx + 1).padStart(3, '0')}`,
      sessionId,
      year: params.year,
      month: params.month,
      inventoryItemId: inv.id,
      coaCode: inv.coaCode,
      itemCode: inv.itemCode,
      itemName: inv.name,
      category: inv.category,
      unitMeasure: inv.unitMeasure || 'Unit',
      unitCost,
      systemQty: sysQty,
      systemValue: sysVal,
      physicalQty: 0,
      physicalValue: 0,
      qtyBaik: 0,
      qtyRusak: 0,
      qtyKadaluarsa: 0,
      qtyUsang: isDeadStock ? 0 : 0,
      varianceQty: -sysQty,
      varianceValue: -sysVal,
      varianceStatus: 'BELUM_DIHITUNG',
      binLocation: inv.unitName || params.warehouseLocation || 'Gudang Logistik Pusat',
      varianceReason: '',
      conditionNote: '',
      correctiveAction: isDeadStock ? 'Reklasifikasi ke Dead Stock (15.03.91)' : 'Tidak Perlu Tindakan',
      countedBy: '',
      countedAt: '',
      recounted: false,
      isAdjusted: false,
      isNewPhysicalFinding: false,
      updatedAt: now,
    };
  });

  const metrics = computeSessionMetrics(items);
  const session: StockOpnameSession = sanitizeFirestoreRecord({
    id: sessionId,
    opnameNumber: params.opnameNumber.trim(),
    title: params.title.trim(),
    opnameDate: params.opnameDate,
    cutoffDate: params.cutoffDate,
    year: params.year,
    month: params.month,
    warehouseUnitId: params.warehouseUnitId,
    warehouseUnitName: params.warehouseUnitName,
    warehouseLocation: params.warehouseLocation.trim(),
    scope: params.scope,
    method: params.method,
    blindMode: params.method === 'Blind Count',
    teamLeader: params.teamLeader.trim(),
    teamMembers: params.teamMembers.trim(),
    warehouseCustodian: params.warehouseCustodian.trim(),
    spiSupervisor: params.spiSupervisor.trim(),
    status: items.length > 0 ? 'Proses Hitung' : 'Draft',
    notes: params.notes?.trim() || '',
    conclusionAndRecommendation: '',
    ...metrics,
    inventoryAdjusted: false,
    createdBy: params.actor.displayName,
    createdByUid: params.actor.uid,
    createdAt: now,
    updatedAt: now,
  });

  const auditId = `faud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const auditTrail: FinanceAuditTrail = sanitizeFirestoreRecord({
    id: auditId,
    timestamp: now,
    actorUid: params.actor.uid,
    actorName: params.actor.displayName,
    actorRole: params.actor.role,
    actionType: 'CREATE',
    entityType: 'Stock Opname Gudang',
    entityId: sessionId,
    entityLabel: `${session.opnameNumber} · ${session.title}`,
    summary: `Membuka sesi Stock Opname Gudang "${session.title}" (${session.month} ${session.year}, ${items.length} SKU, Nilai Buku ${formatRp(metrics.totalSystemValue)}).`,
    year: params.year,
  });

  const ops = [
    {
      type: 'set' as const,
      ref: doc(db, 'fin_stock_opnames', sessionId),
      data: session as unknown as Record<string, unknown>,
    },
    ...items.map((itm) => ({
      type: 'set' as const,
      ref: doc(db, 'fin_stock_opname_items', itm.id),
      data: itm as unknown as Record<string, unknown>,
    })),
    {
      type: 'set' as const,
      ref: doc(db, 'fin_audit_trails', auditId),
      data: auditTrail as unknown as Record<string, unknown>,
    },
  ];

  try {
    await commitWriteOps(ops);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'fin_stock_opnames');
  }

  return { session, items };
};

export const saveOpnameItemsAndSession = async (params: {
  session: StockOpnameSession;
  items: StockOpnameItem[];
  nextStatus?: StockOpnameStatus;
  sessionPatch?: Partial<StockOpnameSession>;
  actorName: string;
}): Promise<StockOpnameSession> => {
  const now = new Date().toISOString();
  const metrics = computeSessionMetrics(params.items);
  const updatedSession: StockOpnameSession = sanitizeFirestoreRecord({
    ...params.session,
    ...params.sessionPatch,
    ...metrics,
    status: params.nextStatus || params.session.status,
    updatedAt: now,
  });

  const ops = [
    {
      type: 'set' as const,
      ref: doc(db, 'fin_stock_opnames', updatedSession.id),
      data: updatedSession as unknown as Record<string, unknown>,
    },
    ...params.items.map((itm) => ({
      type: 'set' as const,
      ref: doc(db, 'fin_stock_opname_items', itm.id),
      data: { ...itm, countedBy: itm.countedBy || (itm.countedAt ? params.actorName : '') } as unknown as Record<string, unknown>,
    })),
  ];

  try {
    await commitWriteOps(ops);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'fin_stock_opname_items');
  }

  return updatedSession;
};

const pickVarianceCounterCoa = (
  invCoaCode: string,
  category: FinanceInventoryItem['category'],
  accounts: FinanceAccount[],
  isGain: boolean
): FinanceAccount | undefined => {
  if (isGain) {
    return (
      accounts.find((a) => a.code === '88.01.90') ||
      accounts.find((a) => a.type === 'Pendapatan' && a.code.startsWith('88.')) ||
      accounts.find((a) => a.type === 'Pendapatan')
    );
  }
  if (category === 'Bahan Kimia' || invCoaCode.startsWith('15.01')) {
    return (
      accounts.find((a) => a.code === '92.01.20') ||
      accounts.find((a) => a.code.startsWith('92.')) ||
      accounts.find((a) => a.type === 'Beban')
    );
  }
  if (category === 'ATK & Umum' || invCoaCode.startsWith('15.02')) {
    return (
      accounts.find((a) => a.code === '96.02.20') ||
      accounts.find((a) => a.code.startsWith('96.02')) ||
      accounts.find((a) => a.type === 'Beban')
    );
  }
  return (
    accounts.find((a) => a.code === '93.01.20') ||
    accounts.find((a) => a.code === '96.08.90') ||
    accounts.find((a) => a.type === 'Beban')
  );
};

export const approveAndAdjustStockOpname = async (params: {
  session: StockOpnameSession;
  items: StockOpnameItem[];
  inventory: FinanceInventoryItem[];
  accounts: FinanceAccount[];
  periodCloses: FinancePeriodClose[];
  createAdjustmentJournal: boolean;
  conclusionAndRecommendation: string;
  actor: { uid: string; displayName: string; role: string };
}): Promise<{
  session: StockOpnameSession;
  adjustedCount: number;
  createdInventoryCount: number;
  journalNumber?: string;
}> => {
  if (isPeriodLocked(params.periodCloses, params.session.year, params.session.month)) {
    throw new Error(
      `Periode akuntansi ${params.session.month} ${params.session.year} sudah ditutup (Lock). Buka kunci tutup buku terlebih dahulu untuk menyesuaikan persediaan.`
    );
  }

  const now = new Date().toISOString();
  const invMap = new Map(params.inventory.map((i) => [i.id, i]));
  const ops: { type: 'set' | 'delete'; ref: DocumentReference; data?: Record<string, unknown> }[] = [];

  let adjustedCount = 0;
  let createdInventoryCount = 0;

  const adjustedItems: StockOpnameItem[] = params.items.map((item) => {
    const nextItem: StockOpnameItem = {
      ...item,
      isAdjusted: true,
      countedAt: item.countedAt || now,
      countedBy: item.countedBy || params.actor.displayName,
      updatedAt: now,
    };

    if (item.inventoryItemId && invMap.has(item.inventoryItemId)) {
      const existingInv = invMap.get(item.inventoryItemId)!;
      const nextUnitCost =
        nextItem.physicalQty > 0
          ? nextItem.physicalValue / nextItem.physicalQty
          : existingInv.unitCost;
      const updatedInv: FinanceInventoryItem = sanitizeFirestoreRecord({
        ...existingInv,
        endingQty: nextItem.physicalQty,
        endingValue: nextItem.physicalValue,
        unitCost: nextUnitCost,
        notes: `Penyesuaian Stock Opname ${params.session.opnameNumber} (${formatDateShort(params.session.opnameDate)}): Selisih Rp ${Math.round(nextItem.varianceValue).toLocaleString('id-ID')}. ${nextItem.varianceReason || ''}`.trim(),
        updatedBy: params.actor.displayName,
        updatedAt: now,
      });
      ops.push({
        type: 'set',
        ref: doc(db, 'fin_inventory', existingInv.id),
        data: updatedInv as unknown as Record<string, unknown>,
      });
      adjustedCount += 1;
    } else if (nextItem.physicalQty > 0 || nextItem.physicalValue > 0) {
      const newInvId = `inv-${params.session.year}-${params.session.month.toLowerCase()}-so-${Date.now().toString().slice(-4)}-${createdInventoryCount + 1}`;
      const newInv: FinanceInventoryItem = sanitizeFirestoreRecord({
        id: newInvId,
        coaCode: nextItem.coaCode,
        itemCode: nextItem.itemCode,
        name: nextItem.itemName,
        category: nextItem.category,
        unitMeasure: nextItem.unitMeasure,
        year: params.session.year,
        month: params.session.month,
        unitId: params.session.warehouseUnitId || '',
        unitName: params.session.warehouseUnitName || 'Gudang Logistik Pusat',
        beginningQty: 0,
        inQty: nextItem.physicalQty,
        outQty: 0,
        endingQty: nextItem.physicalQty,
        unitCost: nextItem.unitCost,
        prevMonthValue: 0,
        endingValue: nextItem.physicalValue,
        minStockQty: 0,
        notes: `Temuan fisik baru hasil Stock Opname ${params.session.opnameNumber}`,
        updatedBy: params.actor.displayName,
        updatedAt: now,
        createdAt: now,
      });
      nextItem.inventoryItemId = newInvId;
      ops.push({
        type: 'set',
        ref: doc(db, 'fin_inventory', newInvId),
        data: newInv as unknown as Record<string, unknown>,
      });
      createdInventoryCount += 1;
    }

    ops.push({
      type: 'set',
      ref: doc(db, 'fin_stock_opname_items', nextItem.id),
      data: nextItem as unknown as Record<string, unknown>,
    });

    return nextItem;
  });

  // Build Optional Balanced PENYESUAIAN Journal
  let linkedJournalId: string | undefined;
  let linkedJournalNumber: string | undefined;

  const yearMonthCoa = params.accounts.filter(
    (a) =>
      a.isActive !== false &&
      a.year === params.session.year &&
      (!a.month || a.month.toLowerCase() === params.session.month.toLowerCase())
  );
  const coaPool = yearMonthCoa.length > 0 ? yearMonthCoa : params.accounts.filter((a) => a.isActive !== false);

  const coaVarianceMap = new Map<
    string,
    { coaCode: string; category: FinanceInventoryItem['category']; deltaValue: number }
  >();
  adjustedItems.forEach((itm) => {
    const dv = Math.round(itm.varianceValue || 0);
    if (dv === 0) return;
    const prev = coaVarianceMap.get(itm.coaCode) || {
      coaCode: itm.coaCode,
      category: itm.category,
      deltaValue: 0,
    };
    prev.deltaValue += dv;
    coaVarianceMap.set(itm.coaCode, prev);
  });

  if (params.createAdjustmentJournal && coaPool.length > 0) {
    const journalLines: FinanceJournalLine[] = [];
    coaVarianceMap.forEach((entry) => {
      const amount = Math.abs(Math.round(entry.deltaValue));
      if (amount === 0) return;
      const isGain = entry.deltaValue > 0;
      const invCoa =
        coaPool.find((a) => a.code === entry.coaCode) ||
        coaPool.find((a) => a.code.startsWith('15.'));
      const counterCoa = pickVarianceCounterCoa(entry.coaCode, entry.category, coaPool, isGain);
      if (!invCoa || !counterCoa) return;

      if (isGain) {
        journalLines.push({
          coaId: invCoa.id,
          coaCode: invCoa.code,
          coaName: invCoa.name,
          description: `Penambahan persediaan hasil Stock Opname ${params.session.opnameNumber}`,
          debit: amount,
          credit: 0,
        });
        journalLines.push({
          coaId: counterCoa.id,
          coaCode: counterCoa.code,
          coaName: counterCoa.name,
          description: `Selisih lebih persediaan (${entry.coaCode})`,
          debit: 0,
          credit: amount,
        });
      } else {
        journalLines.push({
          coaId: counterCoa.id,
          coaCode: counterCoa.code,
          coaName: counterCoa.name,
          description: `Beban selisih kurang/susut persediaan ${entry.coaCode} (${params.session.opnameNumber})`,
          debit: amount,
          credit: 0,
        });
        journalLines.push({
          coaId: invCoa.id,
          coaCode: invCoa.code,
          coaName: invCoa.name,
          description: `Koreksi penurunan persediaan (${entry.coaCode})`,
          debit: 0,
          credit: amount,
        });
      }
    });

    const totalDebit = journalLines.reduce((s, l) => s + l.debit, 0);
    const totalCredit = journalLines.reduce((s, l) => s + l.credit, 0);
    if (journalLines.length >= 2 && totalDebit > 0 && totalDebit === totalCredit) {
      linkedJournalId = `jrn-so-${Date.now()}`;
      linkedJournalNumber = `JRN-ADJ-${params.session.opnameNumber.replace(/[^a-zA-Z0-9]/g, '')}`;
      const journal: FinanceJournal = sanitizeFirestoreRecord({
        id: linkedJournalId,
        journalNumber: linkedJournalNumber,
        journalType: 'PENYESUAIAN',
        journalDate: params.session.opnameDate || getTodayIso(),
        year: params.session.year,
        month: params.session.month,
        referenceNumber: params.session.opnameNumber,
        description: `Jurnal Penyesuaian Persediaan hasil Stock Opname Gudang ${params.session.opnameNumber} (${params.session.month} ${params.session.year})`,
        unitId: params.session.warehouseUnitId || '',
        unitName: params.session.warehouseUnitName || 'Gudang Logistik Pusat',
        lines: journalLines,
        totalDebit,
        totalCredit,
        status: 'Posted',
        createdBy: params.actor.displayName,
        createdByUid: params.actor.uid,
        createdAt: now,
        updatedAt: now,
      });
      ops.push({
        type: 'set',
        ref: doc(db, 'fin_journals', linkedJournalId),
        data: journal as unknown as Record<string, unknown>,
      });
    }
  }

  const metrics = computeSessionMetrics(adjustedItems);
  const updatedSession: StockOpnameSession = sanitizeFirestoreRecord({
    ...params.session,
    ...metrics,
    status: 'Disetujui & Disesuaikan',
    conclusionAndRecommendation:
      params.conclusionAndRecommendation.trim() || params.session.conclusionAndRecommendation || '',
    inventoryAdjusted: true,
    adjustedAt: now,
    adjustedBy: params.actor.displayName,
    verifiedBy: params.session.verifiedBy || params.actor.displayName,
    verifiedAt: params.session.verifiedAt || now,
    approvedBy: params.actor.displayName,
    approvedAt: now,
    linkedJournalId,
    linkedJournalNumber,
    updatedAt: now,
  });

  ops.push({
    type: 'set',
    ref: doc(db, 'fin_stock_opnames', updatedSession.id),
    data: updatedSession as unknown as Record<string, unknown>,
  });

  const auditId = `faud-so-adj-${Date.now()}`;
  const auditTrail: FinanceAuditTrail = sanitizeFirestoreRecord({
    id: auditId,
    timestamp: now,
    actorUid: params.actor.uid,
    actorName: params.actor.displayName,
    actorRole: params.actor.role,
    actionType: 'APPROVE',
    entityType: 'Persetujuan & Penyesuaian Stock Opname',
    entityId: updatedSession.id,
    entityLabel: updatedSession.opnameNumber,
    summary: `Menyetujui BASO ${updatedSession.opnameNumber} (${updatedSession.month} ${updatedSession.year}). Nilai Buku ${formatRp(metrics.totalSystemValue)} -> Nilai Fisik ${formatRp(metrics.totalPhysicalValue)} (Selisih ${formatRp(metrics.totalVarianceValue)}, Akurasi ${metrics.accuracyPct.toFixed(2)}%). ${adjustedCount} SKU disinkronkan ke fin_inventory${linkedJournalNumber ? ` & Jurnal ${linkedJournalNumber} diposting` : ''}.`,
    year: updatedSession.year,
  });

  ops.push({
    type: 'set',
    ref: doc(db, 'fin_audit_trails', auditId),
    data: auditTrail as unknown as Record<string, unknown>,
  });

  try {
    await commitWriteOps(ops);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'fin_stock_opnames');
  }

  return {
    session: updatedSession,
    adjustedCount,
    createdInventoryCount,
    journalNumber: linkedJournalNumber,
  };
};

export const deleteStockOpnameSession = async (params: {
  session: StockOpnameSession;
  actor: { uid: string; displayName: string; role: string };
}): Promise<void> => {
  const now = new Date().toISOString();
  const qItems = query(
    collection(db, 'fin_stock_opname_items'),
    where('sessionId', '==', params.session.id)
  );
  const itemsSnap = await getDocs(qItems);

  const auditId = `faud-so-del-${Date.now()}`;
  const auditTrail: FinanceAuditTrail = sanitizeFirestoreRecord({
    id: auditId,
    timestamp: now,
    actorUid: params.actor.uid,
    actorName: params.actor.displayName,
    actorRole: params.actor.role,
    actionType: 'DELETE',
    entityType: 'Stock Opname Gudang',
    entityId: params.session.id,
    entityLabel: params.session.opnameNumber,
    summary: `Menghapus sesi Stock Opname ${params.session.opnameNumber} (${params.session.title}) beserta ${itemsSnap.size} baris item.`,
    year: params.session.year,
  });

  const ops = [
    { type: 'delete' as const, ref: doc(db, 'fin_stock_opnames', params.session.id) },
    ...itemsSnap.docs.map((d) => ({ type: 'delete' as const, ref: d.ref })),
    {
      type: 'set' as const,
      ref: doc(db, 'fin_audit_trails', auditId),
      data: auditTrail as unknown as Record<string, unknown>,
    },
  ];

  try {
    await commitWriteOps(ops);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'fin_stock_opnames');
  }
};

// =========================================================================
// MULTI-SHEET EXCEL EXPORTERS (XLSX)
// =========================================================================

export const exportBlankCountSheetExcel = (
  session: StockOpnameSession,
  items: StockOpnameItem[]
) => {
  const rows = items.map((itm, idx) => ({
    No: idx + 1,
    Kode_COA: itm.coaCode,
    Kode_Barang: itm.itemCode,
    Nama_Barang: itm.itemName,
    Kategori: itm.category,
    Lokasi_Rak_Gudang: itm.binLocation || session.warehouseLocation,
    Satuan: itm.unitMeasure,
    Saldo_Buku_Qty: session.blindMode ? '(Blind)' : itm.systemQty,
    Hitung_Fisik_Total: '',
    Kondisi_Baik: '',
    Kondisi_Rusak: '',
    Kondisi_Kadaluarsa: '',
    Kondisi_Usang_DeadStock: '',
    Catatan_Lapangan: '',
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Lembar_Hitung_Lapangan');
  const safeNo = session.opnameNumber.replace(/[^a-zA-Z0-9]/g, '_');
  XLSX.writeFile(wb, `Lembar_Hitung_StockOpname_${safeNo}.xlsx`);
};

export const exportStockOpnameFullExcel = (
  session: StockOpnameSession,
  items: StockOpnameItem[]
) => {
  const breakdown = buildCategoryBreakdown(items);

  const summaryRows = [
    { Keterangan: 'Nomor Berita Acara', Nilai: session.opnameNumber },
    { Keterangan: 'Judul Pelaksanaan', Nilai: session.title },
    { Keterangan: 'Tanggal Pelaksanaan / Cut-off', Nilai: `${session.opnameDate} / ${session.cutoffDate}` },
    { Keterangan: 'Periode Akuntansi', Nilai: `${session.month} ${session.year}` },
    { Keterangan: 'Unit / Lokasi Gudang', Nilai: `${session.warehouseUnitName} (${session.warehouseLocation})` },
    { Keterangan: 'Metode Perhitungan', Nilai: session.method },
    { Keterangan: 'Ketua Tim Opname', Nilai: session.teamLeader },
    { Keterangan: 'Penanggung Jawab Gudang', Nilai: session.warehouseCustodian },
    { Keterangan: 'Pengawas SPI', Nilai: session.spiSupervisor },
    { Keterangan: 'Status Sesi', Nilai: session.status },
    { Keterangan: 'Total SKU / Dihitung', Nilai: `${session.totalSkuCount} / ${session.countedSkuCount}` },
    { Keterangan: 'Total Nilai Buku (Rp)', Nilai: session.totalSystemValue },
    { Keterangan: 'Total Nilai Fisik (Rp)', Nilai: session.totalPhysicalValue },
    { Keterangan: 'Selisih Bersih Nilai (Rp)', Nilai: session.totalVarianceValue },
    { Keterangan: 'Nilai Barang Rusak/Expired/Dead Stock (Rp)', Nilai: session.problematicValue },
    { Keterangan: 'Tingkat Akurasi Nilai (%)', Nilai: session.accuracyPct },
    { Keterangan: 'Jurnal Penyesuaian Terhubung', Nilai: session.linkedJournalNumber || '-' },
  ];

  const categoryRows = breakdown.map((b) => ({
    Kategori: b.category,
    Jumlah_SKU: b.skuCount,
    Sudah_Dihitung: b.countedCount,
    Nilai_Buku_Rp: b.systemValue,
    Nilai_Fisik_Rp: b.physicalValue,
    Selisih_Rp: b.varianceValue,
    Nilai_Bermasalah_Rp: b.problematicValue,
    Akurasi_Pct: b.accuracyPct,
  }));

  const detailRows = items.map((itm, idx) => ({
    No: idx + 1,
    Kode_COA: itm.coaCode,
    Kode_Barang: itm.itemCode,
    Nama_Barang: itm.itemName,
    Kategori: itm.category,
    Lokasi_Rak: itm.binLocation || '-',
    Satuan: itm.unitMeasure,
    Harga_Satuan_Rp: itm.unitCost,
    Saldo_Buku_Qty: itm.systemQty,
    Nilai_Buku_Rp: itm.systemValue,
    Hitung_Fisik_Qty: itm.physicalQty,
    Nilai_Fisik_Rp: itm.physicalValue,
    Baik_Qty: itm.qtyBaik,
    Rusak_Qty: itm.qtyRusak,
    Kadaluarsa_Qty: itm.qtyKadaluarsa,
    Usang_DeadStock_Qty: itm.qtyUsang,
    Selisih_Qty: itm.varianceQty,
    Selisih_Nilai_Rp: itm.varianceValue,
    Status_Hasil: itm.varianceStatus,
    Penyebab_Selisih: itm.varianceReason || '-',
    Tindak_Lanjut: itm.correctiveAction || '-',
    Catatan: itm.conditionNote || '-',
    Dihitung_Oleh: itm.countedBy || '-',
  }));

  const varianceOnlyRows = detailRows.filter(
    (r) =>
      r.Selisih_Qty !== 0 ||
      r.Selisih_Nilai_Rp !== 0 ||
      r.Rusak_Qty > 0 ||
      r.Kadaluarsa_Qty > 0 ||
      r.Usang_DeadStock_Qty > 0
  );

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Ringkasan_Eksekutif');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(categoryRows), 'Rekap_Per_Kategori');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detailRows), 'Kertas_Kerja_Lengkap');
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(varianceOnlyRows.length > 0 ? varianceOnlyRows : [{ Info: 'Tidak ada selisih atau barang bermasalah' }]),
    'Daftar_Selisih_&_Rusak'
  );

  const safeNo = session.opnameNumber.replace(/[^a-zA-Z0-9]/g, '_');
  XLSX.writeFile(wb, `Laporan_Lengkap_StockOpname_${safeNo}.xlsx`);
};

export const exportOpnameRecapExcel = (
  sessions: StockOpnameSession[],
  yearLabel: string
) => {
  const rows = sessions.map((s, idx) => ({
    No: idx + 1,
    No_BASO: s.opnameNumber,
    Judul: s.title,
    Periode: `${s.month} ${s.year}`,
    Tanggal: s.opnameDate,
    Gudang_Unit: s.warehouseUnitName,
    Metode: s.method,
    Status: s.status,
    Total_SKU: s.totalSkuCount,
    Sesuai: s.matchedCount,
    Selisih_Lebih: s.surplusCount,
    Selisih_Kurang: s.shortageCount,
    Nilai_Buku_Rp: s.totalSystemValue,
    Nilai_Fisik_Rp: s.totalPhysicalValue,
    Selisih_Netto_Rp: s.totalVarianceValue,
    Barang_Bermasalah_Rp: s.problematicValue,
    Akurasi_Pct: s.accuracyPct,
    Sinkron_Persediaan: s.inventoryAdjusted ? 'Ya' : 'Belum',
    No_Jurnal_Penyesuaian: s.linkedJournalNumber || '-',
  }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Rekapitulasi_StockOpname');
  XLSX.writeFile(wb, `Rekapitulasi_Stock_Opname_Gudang_${yearLabel}.xlsx`);
};
