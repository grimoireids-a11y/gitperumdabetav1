import {
  PKPT,
  RKABudgetStage,
  RKAEntryType,
  RKAItem,
  RKASubItem,
} from '../types/audit';
import { FinanceTransaction } from '../types/finance';

export const resolveRkaEntryType = (
  item?: Partial<Pick<RKAItem, 'entryType' | 'code' | 'parentCategory' | 'category' | 'programName'>> | null
): RKAEntryType => {
  if (item?.entryType === 'PENDAPATAN' || item?.entryType === 'BELANJA') {
    return item.entryType;
  }
  return 'BELANJA';
};

export const resolveSubEntryType = (
  sub?: Partial<Pick<RKASubItem, 'entryType'>> | null,
  parent?: Partial<Pick<RKAItem, 'entryType' | 'code' | 'parentCategory' | 'category' | 'programName'>> | null
): RKAEntryType => {
  if (sub?.entryType === 'PENDAPATAN' || sub?.entryType === 'BELANJA') {
    return sub.entryType;
  }
  return resolveRkaEntryType(parent);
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
  netSurplusDeficit: {
    murniPlan: number;
    effectivePlan: number;
    realizedNet: number;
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
  transactions?: FinanceTransaction[];
  year?: number;
  unitId?: string;
}): RKASeparatedTotals => {
  const { rkaItems, rkaSubItems, pkptList, year = 0, unitId = 'ALL' } = params;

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
    } else {
      expProgramCount += 1;
      expSubCount += subs.length;
      expMurniBudget += bd.murniBudget;
      expEffectiveBudget += bd.effectiveBudget;
      expChangeDelta += bd.changeAmount;
      expRealization += real;
      if (bd.effectiveBudget > 0 && real > bd.effectiveBudget) expOverbudgetCount += 1;
      if (bd.stage === 'PERUBAHAN') expPerubahanCount += 1;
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
    netSurplusDeficit: {
      murniPlan: revMurniTarget - expMurniBudget,
      effectivePlan: revEffectiveTarget - expEffectiveBudget,
      realizedNet: revRealization - expRealization,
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
