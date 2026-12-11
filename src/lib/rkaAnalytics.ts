import {
  PKPT,
  RKAAccountingScope,
  RKABalanceSheetGroup,
  RKABudgetStage,
  RKACashFlowCategory,
  RKACategoryItem,
  RKAEntryType,
  RKAGroupCategoryItem,
  RKAItem,
  RKASubEntryType,
  RKASubItem,
} from '../types/audit';
import { FinanceTransaction } from '../types/finance';

export const RKA_BALANCE_SHEET_GROUP_LABELS: Record<RKABalanceSheetGroup, string> = {
  ASET_LANCAR: 'Neraca — Aset Lancar (Kas / Piutang / Persediaan)',
  ASET_TETAP: 'Neraca — Aset Tetap / Investasi Infrastruktur',
  KEWAJIBAN: 'Neraca — Kewajiban / Utang / Pinjaman',
  EKUITAS: 'Neraca — Ekuitas / Penyertaan Modal / Cadangan',
};

export const RKA_BALANCE_SHEET_SHORT_LABELS: Record<RKABalanceSheetGroup, string> = {
  ASET_LANCAR: 'Aset Lancar',
  ASET_TETAP: 'Aset Tetap / Investasi',
  KEWAJIBAN: 'Kewajiban / Utang',
  EKUITAS: 'Ekuitas / Modal',
};

export const RKA_CASH_FLOW_LABELS: Record<RKACashFlowCategory, string> = {
  Operasional: 'Arus Kas Aktivitas Operasi (Non-LR)',
  Investasi: 'Arus Kas Aktivitas Investasi',
  Pendanaan: 'Arus Kas Aktivitas Pendanaan',
};

export const RKA_ENTRY_TYPE_LABELS: Record<RKAEntryType, string> = {
  BELANJA: 'Belanja (Program Kerja)',
  PENDAPATAN: 'Pendapatan (Penghasil Uang)',
  NON_PENDAPATAN_BELANJA: 'Tidak Masuk Belanja & Pendapatan',
};

export const RKA_ENTRY_TYPE_SHORT_LABELS: Record<RKAEntryType, string> = {
  BELANJA: 'Belanja',
  PENDAPATAN: 'Pendapatan',
  NON_PENDAPATAN_BELANJA: 'Non-Belanja & Pendapatan',
};

export const resolveRkaEntryType = (
  item?: Partial<Pick<RKAItem, 'entryType' | 'code' | 'parentCategory' | 'category' | 'programName'>> | null
): RKAEntryType => {
  if (
    item?.entryType === 'PENDAPATAN' ||
    item?.entryType === 'BELANJA' ||
    item?.entryType === 'NON_PENDAPATAN_BELANJA'
  ) {
    return item.entryType;
  }
  return 'BELANJA';
};

export const resolveSubEntryType = (
  sub?: Partial<Pick<RKASubItem, 'entryType'>> | null,
  parent?: Partial<Pick<RKAItem, 'entryType' | 'code' | 'parentCategory' | 'category' | 'programName'>> | null
): RKASubEntryType => {
  if (sub?.entryType === 'PENDAPATAN' || sub?.entryType === 'BELANJA') {
    return sub.entryType;
  }
  const parentType = resolveRkaEntryType(parent);
  return parentType === 'PENDAPATAN' ? 'PENDAPATAN' : 'BELANJA';
};

export const inferDefaultNonPlGroups = (
  categoryName?: string,
  entryType: RKAEntryType = 'BELANJA'
): { balanceSheetGroup: RKABalanceSheetGroup; cashFlowGroup: RKACashFlowCategory } => {
  const txt = (categoryName || '').toLowerCase();
  if (/modal|ekuitas|penyertaan|hibah|dividen|laba ditahan/.test(txt)) {
    return { balanceSheetGroup: 'EKUITAS', cashFlowGroup: 'Pendanaan' };
  }
  if (/pinjam|utang|hutang|kewajiban|kredit|angsuran|obligasi/.test(txt)) {
    return { balanceSheetGroup: 'KEWAJIBAN', cashFlowGroup: 'Pendanaan' };
  }
  if (/piutang|persediaan|uang muka|kas|bank|deposito|setara kas/.test(txt)) {
    return { balanceSheetGroup: 'ASET_LANCAR', cashFlowGroup: 'Operasional' };
  }
  if (/investasi|aktiva|aset|tetap|pompa|pipa|tanah|bangunan|kendaraan|instalasi|infrastruktur|pembangunan|pengadaan/.test(txt)) {
    return { balanceSheetGroup: 'ASET_TETAP', cashFlowGroup: 'Investasi' };
  }
  if (entryType === 'PENDAPATAN') {
    return { balanceSheetGroup: 'EKUITAS', cashFlowGroup: 'Pendanaan' };
  }
  return { balanceSheetGroup: 'ASET_TETAP', cashFlowGroup: 'Investasi' };
};

export interface RKAAccountingClassification {
  accountingScope: RKAAccountingScope;
  balanceSheetGroup?: RKABalanceSheetGroup;
  cashFlowGroup: RKACashFlowCategory;
  source: 'ITEM' | 'GROUP_CATEGORY' | 'CATEGORY' | 'DEFAULT';
}

export const resolveRkaAccountingClassification = (
  item?: Partial<
    Pick<
      RKAItem,
      | 'accountingScope'
      | 'balanceSheetGroup'
      | 'cashFlowGroup'
      | 'parentCategory'
      | 'category'
      | 'entryType'
      | 'programName'
    >
  > | null,
  categories?: RKACategoryItem[],
  groupCategories?: RKAGroupCategoryItem[]
): RKAAccountingClassification => {
  const entryType = resolveRkaEntryType(item);
  const parentCatNorm = (item?.parentCategory || '').trim().toLowerCase();
  const catNorm = (item?.category || '').trim().toLowerCase();

  const matchedGroup =
    parentCatNorm && groupCategories?.length
      ? groupCategories.find((g) => g.name.trim().toLowerCase() === parentCatNorm)
      : undefined;
  const matchedCat =
    catNorm && categories?.length
      ? categories.find((c) => c.name.trim().toLowerCase() === catNorm)
      : undefined;

  const inferred = inferDefaultNonPlGroups(
    item?.parentCategory || item?.category || item?.programName,
    entryType
  );

  if (entryType === 'NON_PENDAPATAN_BELANJA' || item?.accountingScope === 'NERACA_ARUS_KAS') {
    return {
      accountingScope: 'NERACA_ARUS_KAS',
      balanceSheetGroup:
        item?.balanceSheetGroup ||
        matchedGroup?.defaultBalanceSheetGroup ||
        matchedCat?.defaultBalanceSheetGroup ||
        inferred.balanceSheetGroup,
      cashFlowGroup:
        item?.cashFlowGroup ||
        matchedGroup?.defaultCashFlowGroup ||
        matchedCat?.defaultCashFlowGroup ||
        inferred.cashFlowGroup,
      source: 'ITEM',
    };
  }

  if (item?.accountingScope === 'LABA_RUGI') {
    return {
      accountingScope: 'LABA_RUGI',
      balanceSheetGroup: undefined,
      cashFlowGroup: item.cashFlowGroup || 'Operasional',
      source: 'ITEM',
    };
  }

  if (matchedGroup?.accountingScope === 'NERACA_ARUS_KAS') {
    return {
      accountingScope: 'NERACA_ARUS_KAS',
      balanceSheetGroup:
        matchedGroup.defaultBalanceSheetGroup ||
        matchedCat?.defaultBalanceSheetGroup ||
        inferred.balanceSheetGroup,
      cashFlowGroup:
        matchedGroup.defaultCashFlowGroup ||
        matchedCat?.defaultCashFlowGroup ||
        inferred.cashFlowGroup,
      source: 'GROUP_CATEGORY',
    };
  }

  if (matchedCat?.accountingScope === 'NERACA_ARUS_KAS') {
    return {
      accountingScope: 'NERACA_ARUS_KAS',
      balanceSheetGroup:
        matchedCat.defaultBalanceSheetGroup ||
        matchedGroup?.defaultBalanceSheetGroup ||
        inferred.balanceSheetGroup,
      cashFlowGroup:
        matchedCat.defaultCashFlowGroup ||
        matchedGroup?.defaultCashFlowGroup ||
        inferred.cashFlowGroup,
      source: 'CATEGORY',
    };
  }

  if (matchedGroup?.accountingScope === 'LABA_RUGI') {
    return {
      accountingScope: 'LABA_RUGI',
      cashFlowGroup: matchedGroup.defaultCashFlowGroup || 'Operasional',
      source: 'GROUP_CATEGORY',
    };
  }

  if (matchedCat?.accountingScope === 'LABA_RUGI') {
    return {
      accountingScope: 'LABA_RUGI',
      cashFlowGroup: matchedCat.defaultCashFlowGroup || 'Operasional',
      source: 'CATEGORY',
    };
  }

  return {
    accountingScope: 'LABA_RUGI',
    cashFlowGroup: 'Operasional',
    source: 'DEFAULT',
  };
};

export const resolveSubAccountingClassification = (
  sub?: Partial<Pick<RKASubItem, 'accountingScope' | 'balanceSheetGroup' | 'cashFlowGroup' | 'entryType' | 'programName'>> | null,
  parent?: RKAItem | null,
  categories?: RKACategoryItem[],
  groupCategories?: RKAGroupCategoryItem[]
): RKAAccountingClassification => {
  const parentCls = resolveRkaAccountingClassification(parent, categories, groupCategories);
  if (sub?.accountingScope === 'NERACA_ARUS_KAS') {
    const inferred = inferDefaultNonPlGroups(
      parent?.parentCategory || parent?.category || sub.programName,
      resolveSubEntryType(sub, parent)
    );
    return {
      accountingScope: 'NERACA_ARUS_KAS',
      balanceSheetGroup:
        sub.balanceSheetGroup || parentCls.balanceSheetGroup || inferred.balanceSheetGroup,
      cashFlowGroup: sub.cashFlowGroup || parentCls.cashFlowGroup || inferred.cashFlowGroup,
      source: 'ITEM',
    };
  }
  if (sub?.accountingScope === 'LABA_RUGI') {
    return {
      accountingScope: 'LABA_RUGI',
      cashFlowGroup: sub.cashFlowGroup || 'Operasional',
      source: 'ITEM',
    };
  }
  return parentCls;
};

export interface RKABudgetBreakdown {
  stage: RKABudgetStage;
  murniBudget: number;
  effectiveBudget: number;
  changeAmount: number;
  revisionNumber: number;
}

export const getRkaBudgetBreakdown = (item: Pick<
  RKAItem,
  'budgetStage' | 'originalBudgetAmount' | 'changeAmount' | 'budgetAmount' | 'revisionNumber'
>): RKABudgetBreakdown => {
  const effectiveBudget = Number(item.budgetAmount) || 0;
  const revisionNumber = Number(item.revisionNumber) || 0;
  const hasExplicitOriginal =
    typeof item.originalBudgetAmount === 'number' && !Number.isNaN(item.originalBudgetAmount);
  const stage: RKABudgetStage =
    item.budgetStage === 'PERUBAHAN' || revisionNumber > 0
      ? 'PERUBAHAN'
      : 'MURNI';
  const murniBudget = hasExplicitOriginal
    ? Number(item.originalBudgetAmount)
    : effectiveBudget;
  const changeAmount =
    typeof item.changeAmount === 'number' && !Number.isNaN(item.changeAmount)
      ? Number(item.changeAmount)
      : stage === 'PERUBAHAN'
      ? effectiveBudget - murniBudget
      : 0;

  return {
    stage,
    murniBudget,
    effectiveBudget,
    changeAmount,
    revisionNumber,
  };
};

export const getSubBudgetBreakdown = (sub: Pick<
  RKASubItem,
  | 'budgetStage'
  | 'originalAllocatedBudget'
  | 'allocatedChangeAmount'
  | 'allocatedBudget'
  | 'revisionNumber'
>): RKABudgetBreakdown => {
  const effectiveBudget = Number(sub.allocatedBudget) || 0;
  const revisionNumber = Number(sub.revisionNumber) || 0;
  const hasExplicitOriginal =
    typeof sub.originalAllocatedBudget === 'number' &&
    !Number.isNaN(sub.originalAllocatedBudget);
  const stage: RKABudgetStage =
    sub.budgetStage === 'PERUBAHAN' || revisionNumber > 0
      ? 'PERUBAHAN'
      : 'MURNI';
  const murniBudget = hasExplicitOriginal
    ? Number(sub.originalAllocatedBudget)
    : effectiveBudget;
  const changeAmount =
    typeof sub.allocatedChangeAmount === 'number' &&
    !Number.isNaN(sub.allocatedChangeAmount)
      ? Number(sub.allocatedChangeAmount)
      : stage === 'PERUBAHAN'
      ? effectiveBudget - murniBudget
      : 0;

  return {
    stage,
    murniBudget,
    effectiveBudget,
    changeAmount,
    revisionNumber,
  };
};

export const sanitizeFirestoreObj = <T extends object>(obj: T): T => {
  const clean: Record<string, unknown> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) {
      clean[k] = v;
    }
  });
  return clean as T;
};

export const countLinkedPkptForRka = (
  pkptList: PKPT[],
  rkaItems?: RKAItem[],
  rkaSubItems?: RKASubItem[]
): {
  linkedSubIds: Set<string>;
  linkedPkptCount: number;
  totalSubCount: number;
  coveragePct: number;
} => {
  const linkedSubIds = new Set<string>();
  const validSubIds = rkaSubItems ? new Set(rkaSubItems.map((s) => s.id)) : null;
  const validParentIds = rkaItems ? new Set(rkaItems.map((r) => r.id)) : null;

  let linkedPkptCount = 0;
  pkptList.forEach((p) => {
    if (p.rkaSubId) {
      if (!validSubIds || validSubIds.has(p.rkaSubId)) {
        linkedSubIds.add(p.rkaSubId);
        linkedPkptCount += 1;
      }
    } else if (p.rkaId) {
      if (!validParentIds || validParentIds.has(p.rkaId)) {
        linkedPkptCount += 1;
      }
    }
  });

  const totalSubCount = rkaSubItems ? rkaSubItems.length : linkedSubIds.size;
  const coveragePct =
    totalSubCount > 0 ? Math.round((linkedSubIds.size / totalSubCount) * 1000) / 10 : 0;

  return {
    linkedSubIds,
    linkedPkptCount,
    totalSubCount,
    coveragePct,
  };
};

export interface RKASeparatedTotals {
  pendapatan: {
    programCount: number;
    subCount: number;
    murniTarget: number;
    effectiveTarget: number;
    changeDelta: number;
    realization: number;
    achievementPct: number;
    perubahanCount: number;
  };
  belanja: {
    programCount: number;
    subCount: number;
    murniBudget: number;
    effectiveBudget: number;
    changeDelta: number;
    realization: number;
    remaining: number;
    absorptionPct: number;
    overbudgetCount: number;
    perubahanCount: number;
  };
  nonPendapatanBelanja: {
    programCount: number;
    subCount: number;
    murniTotal: number;
    effectiveTotal: number;
    changeDelta: number;
    realization: number;
    subPendapatanPlan: number;
    subPendapatanRealized: number;
    subPengeluaranPlan: number;
    subPengeluaranRealized: number;
    perubahanCount: number;
  };
  netSurplusDeficit: {
    murniPlan: number;
    effectivePlan: number;
    realizedNet: number;
  };
  labaRugi: {
    programCount: number;
    subCount: number;
    pendapatanMurni: number;
    pendapatanEfektif: number;
    pendapatanRealized: number;
    belanjaMurni: number;
    belanjaEfektif: number;
    belanjaRealized: number;
    proyeksiMurni: number;
    proyeksiEfektif: number;
    realizedLabaRugi: number;
  };
  neracaArusKas: {
    programCount: number;
    subCount: number;
    penerimaanMurni: number;
    penerimaanEfektif: number;
    penerimaanRealized: number;
    pengeluaranMurni: number;
    pengeluaranEfektif: number;
    pengeluaranRealized: number;
    netCashImpactPlan: number;
    netCashImpactRealized: number;
    investasiOutflowPagu: number;
    investasiOutflowRealized: number;
    investasiInflowTarget: number;
    investasiInflowRealized: number;
    pendanaanInflowTarget: number;
    pendanaanInflowRealized: number;
    pendanaanOutflowPagu: number;
    pendanaanOutflowRealized: number;
    operasionalNonLrInflowRealized: number;
    operasionalNonLrOutflowRealized: number;
    byBalanceSheetGroup: Record<
      RKABalanceSheetGroup,
      {
        programCount: number;
        targetOrBudget: number;
        realized: number;
      }
    >;
  };
  pkptCoverage: {
    totalSubPrograms: number;
    linkedSubProgramsCount: number;
    coveragePct: number;
  };
  proposals: {
    usulanCount: number;
    disetujuiCount: number;
    ditolakCount: number;
  };
}

export const computeRkaCrossModuleSummary = (params: {
  rkaItems: RKAItem[];
  rkaSubItems: RKASubItem[];
  pkptList: PKPT[];
  rkaCategories?: RKACategoryItem[];
  rkaGroupCategories?: RKAGroupCategoryItem[];
  transactions?: FinanceTransaction[];
  year?: number;
  unitId?: string;
}): RKASeparatedTotals => {
  const {
    rkaItems,
    rkaSubItems,
    pkptList,
    rkaCategories,
    rkaGroupCategories,
    year = 0,
    unitId = 'ALL',
  } = params;

  const scopedParents = rkaItems.filter(
    (r) =>
      (year === 0 || r.year === year) &&
      (unitId === 'ALL' || !unitId || r.unitId === unitId)
  );
  const parentMap = new Map(scopedParents.map((p) => [p.id, p]));
  const scopedSubs = rkaSubItems.filter((s) => parentMap.has(s.parentRkaId));

  let revProgramCount = 0;
  let revSubCount = 0;
  let revMurniTarget = 0;
  let revEffectiveTarget = 0;
  let revChangeDelta = 0;
  let revRealization = 0;
  let revPerubahanCount = 0;

  let expProgramCount = 0;
  let expSubCount = 0;
  let expMurniBudget = 0;
  let expEffectiveBudget = 0;
  let expChangeDelta = 0;
  let expRealization = 0;
  let expOverbudgetCount = 0;
  let expPerubahanCount = 0;

  // Non-Belanja & Non-Pendapatan (excluded from both Total Pendapatan & Total Belanja, routed to Neraca & Arus Kas)
  let nonPbProgramCount = 0;
  let nonPbSubCount = 0;
  let nonPbMurniTotal = 0;
  let nonPbEffectiveTotal = 0;
  let nonPbChangeDelta = 0;
  let nonPbRealization = 0;
  let nonPbSubPendapatanPlan = 0;
  let nonPbSubPendapatanRealized = 0;
  let nonPbSubPengeluaranPlan = 0;
  let nonPbSubPengeluaranRealized = 0;
  let nonPbPerubahanCount = 0;

  // Strictly Laba Rugi (Operasional)
  let lrProgramCount = 0;
  let lrSubCount = 0;
  let lrPendapatanMurni = 0;
  let lrPendapatanEfektif = 0;
  let lrPendapatanRealized = 0;
  let lrBelanjaMurni = 0;
  let lrBelanjaEfektif = 0;
  let lrBelanjaRealized = 0;

  // Strictly Non-Laba Rugi -> Neraca & Arus Kas
  let nrProgramCount = 0;
  let nrSubCount = 0;
  let nrPenerimaanMurni = 0;
  let nrPenerimaanEfektif = 0;
  let nrPenerimaanRealized = 0;
  let nrPengeluaranMurni = 0;
  let nrPengeluaranEfektif = 0;
  let nrPengeluaranRealized = 0;
  let investasiOutflowPagu = 0;
  let investasiOutflowRealized = 0;
  let investasiInflowTarget = 0;
  let investasiInflowRealized = 0;
  let pendanaanInflowTarget = 0;
  let pendanaanInflowRealized = 0;
  let pendanaanOutflowPagu = 0;
  let pendanaanOutflowRealized = 0;
  let operasionalNonLrInflowRealized = 0;
  let operasionalNonLrOutflowRealized = 0;

  const byBalanceSheetGroup: Record<
    RKABalanceSheetGroup,
    { programCount: number; targetOrBudget: number; realized: number }
  > = {
    ASET_LANCAR: { programCount: 0, targetOrBudget: 0, realized: 0 },
    ASET_TETAP: { programCount: 0, targetOrBudget: 0, realized: 0 },
    KEWAJIBAN: { programCount: 0, targetOrBudget: 0, realized: 0 },
    EKUITAS: { programCount: 0, targetOrBudget: 0, realized: 0 },
  };

  let usulanCount = 0;
  let disetujuiCount = 0;
  let ditolakCount = 0;

  scopedParents.forEach((p) => {
    if (p.status === 'Usulan') usulanCount += 1;
    else if (p.status === 'Ditolak') ditolakCount += 1;
    else disetujuiCount += 1;

    // Exclude rejected proposals from active fiscal ceiling totals
    if (p.status === 'Ditolak') return;

    const entryType = resolveRkaEntryType(p);
    const bd = getRkaBudgetBreakdown(p);
    const subs = scopedSubs.filter((s) => s.parentRkaId === p.id);
    const real =
      subs.length > 0
        ? subs.reduce((sum, s) => sum + (Number(s.realizationAmount) || 0), 0)
        : Number(p.realizationAmount) || 0;

    if (entryType === 'PENDAPATAN') {
      revProgramCount += 1;
      revSubCount += subs.length;
      revMurniTarget += bd.murniBudget;
      revEffectiveTarget += bd.effectiveBudget;
      revChangeDelta += bd.changeAmount;
      revRealization += real;
      if (bd.stage === 'PERUBAHAN') revPerubahanCount += 1;
    } else if (entryType === 'BELANJA') {
      expProgramCount += 1;
      expSubCount += subs.length;
      expMurniBudget += bd.murniBudget;
      expEffectiveBudget += bd.effectiveBudget;
      expChangeDelta += bd.changeAmount;
      expRealization += real;
      if (bd.effectiveBudget > 0 && real > bd.effectiveBudget) expOverbudgetCount += 1;
      if (bd.stage === 'PERUBAHAN') expPerubahanCount += 1;
    } else {
      // NON_PENDAPATAN_BELANJA: strictly excluded from Total Pendapatan & Total Belanja
      nonPbProgramCount += 1;
      nonPbSubCount += subs.length;
      nonPbMurniTotal += bd.murniBudget;
      nonPbEffectiveTotal += bd.effectiveBudget;
      nonPbChangeDelta += bd.changeAmount;
      nonPbRealization += real;
      if (bd.stage === 'PERUBAHAN') nonPbPerubahanCount += 1;
      subs.forEach((s) => {
        const subType = resolveSubEntryType(s, p);
        const subAlloc = Number(s.allocatedBudget) || 0;
        const subReal = Number(s.realizationAmount) || 0;
        if (subType === 'PENDAPATAN') {
          nonPbSubPendapatanPlan += subAlloc;
          nonPbSubPendapatanRealized += subReal;
        } else {
          nonPbSubPengeluaranPlan += subAlloc;
          nonPbSubPengeluaranRealized += subReal;
        }
      });
    }

    const cls = resolveRkaAccountingClassification(p, rkaCategories, rkaGroupCategories);
    if (cls.accountingScope === 'NERACA_ARUS_KAS' || entryType === 'NON_PENDAPATAN_BELANJA') {
      nrProgramCount += 1;
      nrSubCount += subs.length;
      const bsKey: RKABalanceSheetGroup = cls.balanceSheetGroup || 'ASET_TETAP';
      byBalanceSheetGroup[bsKey].programCount += 1;
      byBalanceSheetGroup[bsKey].targetOrBudget += bd.effectiveBudget;
      byBalanceSheetGroup[bsKey].realized += real;

      const addNrFlow = (
        isInflow: boolean,
        murniVal: number,
        effVal: number,
        realVal: number
      ) => {
        if (isInflow) {
          nrPenerimaanMurni += murniVal;
          nrPenerimaanEfektif += effVal;
          nrPenerimaanRealized += realVal;
          if (cls.cashFlowGroup === 'Investasi') {
            investasiInflowTarget += effVal;
            investasiInflowRealized += realVal;
          } else if (cls.cashFlowGroup === 'Pendanaan') {
            pendanaanInflowTarget += effVal;
            pendanaanInflowRealized += realVal;
          } else {
            operasionalNonLrInflowRealized += realVal;
          }
        } else {
          nrPengeluaranMurni += murniVal;
          nrPengeluaranEfektif += effVal;
          nrPengeluaranRealized += realVal;
          if (cls.cashFlowGroup === 'Investasi') {
            investasiOutflowPagu += effVal;
            investasiOutflowRealized += realVal;
          } else if (cls.cashFlowGroup === 'Pendanaan') {
            pendanaanOutflowPagu += effVal;
            pendanaanOutflowRealized += realVal;
          } else {
            operasionalNonLrOutflowRealized += realVal;
          }
        }
      };

      if (entryType === 'NON_PENDAPATAN_BELANJA' && subs.length > 0) {
        let sumSubMurni = 0;
        let sumSubEff = 0;
        subs.forEach((s) => {
          const sBd = getSubBudgetBreakdown(s);
          const sType = resolveSubEntryType(s, p);
          sumSubMurni += sBd.murniBudget;
          sumSubEff += sBd.effectiveBudget;
          addNrFlow(
            sType === 'PENDAPATAN',
            sBd.murniBudget,
            sBd.effectiveBudget,
            Number(s.realizationAmount) || 0
          );
        });
        const remMurni = Math.max(0, bd.murniBudget - sumSubMurni);
        const remEff = Math.max(0, bd.effectiveBudget - sumSubEff);
        if (remMurni > 0 || remEff > 0) {
          addNrFlow(bsKey === 'EKUITAS', remMurni, remEff, 0);
        }
      } else {
        const isInflow =
          entryType === 'PENDAPATAN' ||
          (entryType === 'NON_PENDAPATAN_BELANJA' && bsKey === 'EKUITAS');
        addNrFlow(isInflow, bd.murniBudget, bd.effectiveBudget, real);
      }
    } else {
      lrProgramCount += 1;
      lrSubCount += subs.length;
      if (entryType === 'PENDAPATAN') {
        lrPendapatanMurni += bd.murniBudget;
        lrPendapatanEfektif += bd.effectiveBudget;
        lrPendapatanRealized += real;
      } else {
        lrBelanjaMurni += bd.murniBudget;
        lrBelanjaEfektif += bd.effectiveBudget;
        lrBelanjaRealized += real;
      }
    }
  });

  const pkptCov = countLinkedPkptForRka(
    pkptList.filter((pk) => year === 0 || pk.year === year),
    scopedParents.filter((p) => p.status !== 'Ditolak'),
    scopedSubs.filter((s) => parentMap.get(s.parentRkaId)?.status !== 'Ditolak')
  );

  return {
    pendapatan: {
      programCount: revProgramCount,
      subCount: revSubCount,
      murniTarget: revMurniTarget,
      effectiveTarget: revEffectiveTarget,
      changeDelta: revChangeDelta,
      realization: revRealization,
      achievementPct:
        revEffectiveTarget > 0
          ? Math.round((revRealization / revEffectiveTarget) * 1000) / 10
          : 0,
      perubahanCount: revPerubahanCount,
    },
    belanja: {
      programCount: expProgramCount,
      subCount: expSubCount,
      murniBudget: expMurniBudget,
      effectiveBudget: expEffectiveBudget,
      changeDelta: expChangeDelta,
      realization: expRealization,
      remaining: expEffectiveBudget - expRealization,
      absorptionPct:
        expEffectiveBudget > 0
          ? Math.round((expRealization / expEffectiveBudget) * 1000) / 10
          : 0,
      overbudgetCount: expOverbudgetCount,
      perubahanCount: expPerubahanCount,
    },
    nonPendapatanBelanja: {
      programCount: nonPbProgramCount,
      subCount: nonPbSubCount,
      murniTotal: nonPbMurniTotal,
      effectiveTotal: nonPbEffectiveTotal,
      changeDelta: nonPbChangeDelta,
      realization: nonPbRealization,
      subPendapatanPlan: nonPbSubPendapatanPlan,
      subPendapatanRealized: nonPbSubPendapatanRealized,
      subPengeluaranPlan: nonPbSubPengeluaranPlan,
      subPengeluaranRealized: nonPbSubPengeluaranRealized,
      perubahanCount: nonPbPerubahanCount,
    },
    netSurplusDeficit: {
      murniPlan: revMurniTarget - expMurniBudget,
      effectivePlan: revEffectiveTarget - expEffectiveBudget,
      realizedNet: revRealization - expRealization,
    },
    labaRugi: {
      programCount: lrProgramCount,
      subCount: lrSubCount,
      pendapatanMurni: lrPendapatanMurni,
      pendapatanEfektif: lrPendapatanEfektif,
      pendapatanRealized: lrPendapatanRealized,
      belanjaMurni: lrBelanjaMurni,
      belanjaEfektif: lrBelanjaEfektif,
      belanjaRealized: lrBelanjaRealized,
      proyeksiMurni: lrPendapatanMurni - lrBelanjaMurni,
      proyeksiEfektif: lrPendapatanEfektif - lrBelanjaEfektif,
      realizedLabaRugi: lrPendapatanRealized - lrBelanjaRealized,
    },
    neracaArusKas: {
      programCount: nrProgramCount,
      subCount: nrSubCount,
      penerimaanMurni: nrPenerimaanMurni,
      penerimaanEfektif: nrPenerimaanEfektif,
      penerimaanRealized: nrPenerimaanRealized,
      pengeluaranMurni: nrPengeluaranMurni,
      pengeluaranEfektif: nrPengeluaranEfektif,
      pengeluaranRealized: nrPengeluaranRealized,
      netCashImpactPlan: nrPenerimaanEfektif - nrPengeluaranEfektif,
      netCashImpactRealized: nrPenerimaanRealized - nrPengeluaranRealized,
      investasiOutflowPagu,
      investasiOutflowRealized,
      investasiInflowTarget,
      investasiInflowRealized,
      pendanaanInflowTarget,
      pendanaanInflowRealized,
      pendanaanOutflowPagu,
      pendanaanOutflowRealized,
      operasionalNonLrInflowRealized,
      operasionalNonLrOutflowRealized,
      byBalanceSheetGroup,
    },
    pkptCoverage: {
      totalSubPrograms: pkptCov.totalSubCount,
      linkedSubProgramsCount: pkptCov.linkedSubIds.size,
      coveragePct: pkptCov.coveragePct,
    },
    proposals: {
      usulanCount,
      disetujuiCount,
      ditolakCount,
    },
  };
};
