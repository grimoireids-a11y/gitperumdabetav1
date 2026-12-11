import React, { useMemo } from 'react';
import {
  Wallet,
  Landmark,
  ArrowDownLeft,
  ArrowUpRight,
  TrendingUp,
  TrendingDown,
  Scale,
  FileSpreadsheet,
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  ChevronRight,
  Package,
  Droplets,
} from 'lucide-react';
import {
  RKACategoryItem,
  RKAGroupCategoryItem,
  RKAItem,
  RKASubItem,
} from '../../types/audit';
import {
  FinanceCashBankAccount,
  FinanceGlobalFilter,
  FinanceInventoryItem,
  FinancePdamMonthlySnapshot,
  FinancePurchaseRecord,
  FinanceReceivablePayable,
  FinanceTransaction,
} from '../../types/finance';
import {
  AccountingStatements,
  CashBankComputedAccount,
  FinancialAnalysisResult,
  computeRkaAbsorptionForTarget,
  formatRp,
  matchesGlobalFilter,
  resolveMonthScopedReceivablesPayables,
} from '../../lib/financeEngine';
import {
  RKA_BALANCE_SHEET_SHORT_LABELS,
  RKA_ENTRY_TYPE_SHORT_LABELS,
  getRkaBudgetBreakdown,
  resolveRkaAccountingClassification,
  resolveRkaEntryType,
} from '../../lib/rkaAnalytics';
import { FISCAL_MONTHS } from '../../lib/featureCatalog';

export type FinanceSubTabId =
  | 'dashboard'
  | 'penerimaan'
  | 'pengeluaran'
  | 'kas_bank'
  | 'akuntansi'
  | 'utang_piutang'
  | 'aset'
  | 'pajak'
  | 'persediaan_pembelian'
  | 'stock_opname'
  | 'operasional_pdam'
  | 'laporan'
  | 'analisis'
  | 'audit_trail'
  | 'upload_laporan';

interface FinanceDashboardTabProps {
  filter: FinanceGlobalFilter;
  transactions: FinanceTransaction[];
  allTransactions: FinanceTransaction[];
  cashBankSummary: {
    accounts: CashBankComputedAccount[];
    totalCashBalance: number;
    totalBankBalance: number;
    totalLiquidBalance: number;
  };
  cashBankAccounts: FinanceCashBankAccount[];
  statements: AccountingStatements;
  receivablesPayables: FinanceReceivablePayable[];
  rkaItems: RKAItem[];
  rkaSubItems: RKASubItem[];
  rkaCategories?: RKACategoryItem[];
  rkaGroupCategories?: RKAGroupCategoryItem[];
  analysis: FinancialAnalysisResult;
  pdamSnapshots?: FinancePdamMonthlySnapshot[];
  inventory?: FinanceInventoryItem[];
  purchases?: FinancePurchaseRecord[];
  onNavigateSubTab: (tab: FinanceSubTabId) => void;
}

export const FinanceDashboardTab: React.FC<FinanceDashboardTabProps> = ({
  filter,
  transactions,
  allTransactions,
  cashBankSummary,
  statements,
  receivablesPayables,
  rkaItems,
  rkaSubItems,
  rkaCategories = [],
  rkaGroupCategories = [],
  analysis,
  pdamSnapshots = [],
  inventory = [],
  purchases = [],
  onNavigateSubTab,
}) => {
  const postedFilteredTxs = useMemo(
    () =>
      transactions.filter(
        (t) =>
          t.status === 'Disetujui / Diposting' &&
          t.type !== 'TRANSFER' &&
          matchesGlobalFilter(
            {
              year: t.year,
              month: t.month,
              date: t.transactionDate,
              bidang: t.bidangName,
              unitId: t.unitId,
              coaId: t.coaId,
            },
            filter
          )
      ),
    [transactions, filter]
  );

  const totalPenerimaan = useMemo(
    () =>
      postedFilteredTxs
        .filter((t) => t.type === 'PENERIMAAN')
        .reduce((s, t) => s + (t.amount || 0), 0),
    [postedFilteredTxs]
  );

  const totalPengeluaran = useMemo(
    () =>
      postedFilteredTxs
        .filter((t) => t.type === 'PENGELUARAN')
        .reduce((s, t) => s + (t.amount || 0), 0),
    [postedFilteredTxs]
  );

  const pendingApprovals = useMemo(
    () => transactions.filter((t) => t.status === 'Menunggu Persetujuan').length,
    [transactions]
  );

  const scopedReceivablesPayables = useMemo(
    () =>
      resolveMonthScopedReceivablesPayables(
        receivablesPayables,
        filter.year,
        filter.month
      ),
    [receivablesPayables, filter.year, filter.month]
  );

  const openPiutang = useMemo(
    () =>
      scopedReceivablesPayables
        .filter(
          (rp) =>
            rp.kind === 'PIUTANG' &&
            rp.status !== 'Lunas' &&
            (filter.unitId === 'ALL' || !rp.unitId || rp.unitId === filter.unitId)
        )
        .reduce((s, rp) => s + (rp.remainingAmount || 0), 0),
    [scopedReceivablesPayables, filter.unitId]
  );

  const openUtang = useMemo(
    () =>
      scopedReceivablesPayables
        .filter(
          (rp) =>
            rp.kind === 'UTANG' &&
            rp.status !== 'Lunas' &&
            (filter.unitId === 'ALL' || !rp.unitId || rp.unitId === filter.unitId)
        )
        .reduce((s, rp) => s + (rp.remainingAmount || 0), 0),
    [scopedReceivablesPayables, filter.unitId]
  );

  // RKA Budget vs Realization (respecting global filters, excluding Ditolak)
  const rkaRows = useMemo(() => {
    return rkaItems
      .filter((r) => {
        if (r.status === 'Ditolak') return false;
        if (filter.year !== 0 && r.year !== filter.year) return false;
        if (filter.bidang !== 'ALL' && r.category !== filter.bidang) return false;
        if (filter.unitId !== 'ALL' && r.unitId !== filter.unitId) return false;
        return true;
      })
      .map((r) => {
        const subs = rkaSubItems.filter((s) => s.parentRkaId === r.id);
        const abs = computeRkaAbsorptionForTarget({
          parentRka: r,
          allSubItemsForParent: subs,
          allTransactions,
        });
        const entryType = resolveRkaEntryType(r);
        const breakdown = getRkaBudgetBreakdown(r);
        const classification = resolveRkaAccountingClassification(
          r,
          rkaCategories,
          rkaGroupCategories
        );
        return {
          rka: r,
          subCount: subs.length,
          abs,
          entryType,
          breakdown,
          classification,
        };
      })
      .sort((a, b) => b.abs.budgetAmount - a.abs.budgetAmount);
  }, [
    rkaItems,
    rkaSubItems,
    rkaCategories,
    rkaGroupCategories,
    allTransactions,
    filter.year,
    filter.bidang,
    filter.unitId,
  ]);

  const rkaTotals = useMemo(() => {
    const base = {
      belanja: { pagu: 0, realized: 0, remaining: 0, count: 0 },
      pendapatan: { target: 0, realized: 0, remaining: 0, count: 0 },
      labaRugiPendapatan: 0,
      labaRugiBelanja: 0,
      nonPlCount: 0,
      nonPlBudget: 0,
      nonPlRealized: 0,
    };
    rkaRows.forEach((row) => {
      const isNonPl =
        row.classification.accountingScope === 'NERACA_ARUS_KAS' ||
        row.entryType === 'NON_PENDAPATAN_BELANJA';
      if (row.entryType === 'PENDAPATAN') {
        base.pendapatan.target += row.abs.budgetAmount;
        base.pendapatan.realized += row.abs.totalRealization;
        base.pendapatan.remaining += row.abs.remainingBudget;
        base.pendapatan.count += 1;
        if (!isNonPl) base.labaRugiPendapatan += row.abs.budgetAmount;
      } else if (row.entryType === 'BELANJA') {
        base.belanja.pagu += row.abs.budgetAmount;
        base.belanja.realized += row.abs.totalRealization;
        base.belanja.remaining += row.abs.remainingBudget;
        base.belanja.count += 1;
        if (!isNonPl) base.labaRugiBelanja += row.abs.budgetAmount;
      }
      if (isNonPl) {
        base.nonPlCount += 1;
        base.nonPlBudget += row.abs.budgetAmount;
        base.nonPlRealized += row.abs.totalRealization;
      }
    });
    const belanjaPct =
      base.belanja.pagu > 0
        ? Math.round((base.belanja.realized / base.belanja.pagu) * 1000) / 10
        : 0;
    const pendapatanPct =
      base.pendapatan.target > 0
        ? Math.round((base.pendapatan.realized / base.pendapatan.target) * 1000) / 10
        : 0;
    return {
      ...base,
      belanjaPct,
      pendapatanPct,
      proyeksiNet: base.labaRugiPendapatan - base.labaRugiBelanja,
    };
  }, [rkaRows]);

  // Monthly Cash Flow Chart (Januari - Desember)
  const monthlyCashFlow = useMemo(() => {
    const yearFiltered = transactions.filter(
      (t) =>
        t.status === 'Disetujui / Diposting' &&
        t.type !== 'TRANSFER' &&
        (filter.year === 0 || t.year === filter.year) &&
        (filter.unitId === 'ALL' || t.unitId === filter.unitId) &&
        (filter.bidang === 'ALL' || t.bidangName === filter.bidang) &&
        (filter.coaId === 'ALL' || t.coaId === filter.coaId)
    );

    const rows = FISCAL_MONTHS.map((m) => {
      const inflow = yearFiltered
        .filter((t) => t.month === m && t.type === 'PENERIMAAN')
        .reduce((s, t) => s + (t.amount || 0), 0);
      const outflow = yearFiltered
        .filter((t) => t.month === m && t.type === 'PENGELUARAN')
        .reduce((s, t) => s + (t.amount || 0), 0);
      return {
        month: m,
        short: m.slice(0, 3),
        inflow,
        outflow,
        net: inflow - outflow,
      };
    });

    const maxVal = Math.max(
      1,
      ...rows.map((r) => Math.max(r.inflow, r.outflow))
    );
    return { rows, maxVal };
  }, [transactions, filter.year, filter.unitId, filter.bidang, filter.coaId]);

  const netIncome = statements.incomeStatement.netIncome;

  const activePdamSnapshot = useMemo(() => {
    const candidates = pdamSnapshots.filter(
      (s) =>
        (filter.year === 0 || s.year === filter.year) &&
        (filter.month === 'ALL' || s.month.toLowerCase() === filter.month.toLowerCase())
    );
    const list = candidates.length > 0 ? candidates : pdamSnapshots;
    return [...list].sort((a, b) => {
      if (b.year !== a.year) return b.year - a.year;
      const months = FISCAL_MONTHS as readonly string[];
      return months.indexOf(b.month) - months.indexOf(a.month);
    })[0];
  }, [pdamSnapshots, filter.year, filter.month]);

  const pdamKpis = useMemo(() => {
    const maxInvYear = inventory.reduce((m, i) => Math.max(m, i.year || 0), 0);
    const invYearScope =
      filter.year === 0
        ? maxInvYear
        : inventory.some((i) => i.year === filter.year)
        ? filter.year
        : maxInvYear;
    const invFiltered = inventory.filter(
      (i) =>
        (invYearScope === 0 || i.year === invYearScope) &&
        (filter.unitId === 'ALL' || !i.unitId || i.unitId === filter.unitId)
    );
    const totalInventoryVal = invFiltered.reduce((s, i) => s + (i.endingValue || 0), 0);

    const purFiltered = purchases.filter(
      (p) =>
        (filter.year === 0 || p.year === filter.year) &&
        (filter.month === 'ALL' || p.month.toLowerCase() === filter.month.toLowerCase())
    );
    const totalPurchasesVal = purFiltered.reduce((s, p) => s + (p.amount || 0), 0);

    if (!activePdamSnapshot) {
      return {
        hasSnapshot: false,
        hasBillingEff: false,
        hasProduction: false,
        hasConnections: false,
        periodText: 'Belum Dimuat',
        billingEffTotalPct: 0,
        billingEffCurrentPct: 0,
        nrwPct: 0,
        activeCustomers: 0,
        totalInventoryVal,
        totalPurchasesVal,
      };
    }

    const totPrevBill = activePdamSnapshot.collectionEfficiency.reduce(
      (s, u) => s + (u.prevBilling || 0),
      0
    );
    const totCurColl = activePdamSnapshot.collectionEfficiency.reduce(
      (s, u) => s + (u.currentCollected || 0),
      0
    );
    const totAllColl = activePdamSnapshot.collectionEfficiency.reduce(
      (s, u) => s + (u.totalCollected || 0),
      0
    );
    const billingEffTotalPct = totPrevBill > 0 ? (totAllColl / totPrevBill) * 100 : 0;
    const billingEffCurrentPct = totPrevBill > 0 ? (totCurColl / totPrevBill) * 100 : 0;

    const totDist = activePdamSnapshot.productionDistribution.reduce(
      (s, u) => s + (u.distributedM3Monthly || 0),
      0
    );
    const totNrw = activePdamSnapshot.productionDistribution.reduce(
      (s, u) => s + (u.nrwM3Monthly || 0),
      0
    );
    const nrwPct = totDist > 0 ? (totNrw / totDist) * 100 : 0;

    const activeCustomers = activePdamSnapshot.customerConnections.reduce(
      (s, c) => s + (c.endingActive || 0),
      0
    );

    return {
      hasSnapshot: true,
      hasBillingEff: activePdamSnapshot.collectionEfficiency.length > 0,
      hasProduction: activePdamSnapshot.productionDistribution.length > 0,
      hasConnections: activePdamSnapshot.customerConnections.length > 0,
      periodText: `${activePdamSnapshot.month} ${activePdamSnapshot.year}`,
      billingEffTotalPct,
      billingEffCurrentPct,
      nrwPct,
      activeCustomers,
      totalInventoryVal,
      totalPurchasesVal,
    };
  }, [activePdamSnapshot, inventory, purchases, filter.year, filter.month, filter.unitId]);

  return (
    <div className="space-y-5">
      {/* Early Warning Strip */}
      {analysis.warnings.some((w) => w.severity !== 'INFO') && (
        <div className="bg-amber-50/90 border border-amber-300 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-amber-950">
                Peringatan Dini Keuangan & Pengendalian RKA ({analysis.warnings.filter((w) => w.severity !== 'INFO').length} temuan aktif)
              </p>
              <p className="text-[11px] text-amber-800 mt-0.5">
                {analysis.warnings[0]?.title} — {analysis.warnings[0]?.detail}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSubTab('analisis')}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-amber-950 bg-white hover:bg-amber-100 border border-amber-300 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Lihat Early Warning</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Row 1: Primary Liquidity & Cash Flow KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Saldo Kas (Tunai & Kas Kecil)</span>
            <Wallet className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>
          <p className="mt-2 text-lg font-bold text-slate-900 font-mono tabular-nums">
            {formatRp(cashBankSummary.totalCashBalance)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {cashBankSummary.accounts.filter((a) => a.accountKind !== 'BANK').length} rekening kas aktif
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Saldo Bank</span>
            <Landmark className="w-4 h-4 text-teal-700 shrink-0" />
          </div>
          <p className="mt-2 text-lg font-bold text-slate-900 font-mono tabular-nums">
            {formatRp(cashBankSummary.totalBankBalance)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Likuiditas total: <span className="font-mono font-semibold text-slate-700">{formatRp(cashBankSummary.totalLiquidBalance)}</span>
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Penerimaan (Terposting)</span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <p className="mt-2 text-lg font-bold text-emerald-800 font-mono tabular-nums">
            {formatRp(totalPenerimaan)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {postedFilteredTxs.filter((t) => t.type === 'PENERIMAAN').length} transaksi kas masuk
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Total Pengeluaran (Terposting)</span>
            <ArrowUpRight className="w-4 h-4 text-rose-600 shrink-0" />
          </div>
          <p className="mt-2 text-lg font-bold text-rose-700 font-mono tabular-nums">
            {formatRp(totalPengeluaran)}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {postedFilteredTxs.filter((t) => t.type === 'PENGELUARAN').length} transaksi kas keluar
            {pendingApprovals > 0 ? ` · ${pendingApprovals} menunggu verifikasi` : ''}
          </p>
        </div>
      </div>

      {/* Row 2: Accrual Accounting & AR/AP & RKA Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold">
            <span>Pendapatan (Akuntansi)</span>
            <TrendingUp className="w-3.5 h-3.5 text-emerald-600" />
          </div>
          <p className="mt-1.5 text-base font-bold text-slate-900 font-mono tabular-nums">
            {formatRp(statements.incomeStatement.totalRevenue)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold">
            <span>Biaya / Beban</span>
            <TrendingDown className="w-3.5 h-3.5 text-rose-600" />
          </div>
          <p className="mt-1.5 text-base font-bold text-slate-900 font-mono tabular-nums">
            {formatRp(statements.incomeStatement.totalExpense)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold">
            <span>{netIncome < 0 ? 'Rugi Bersih' : 'Laba Bersih'}</span>
            <Scale className={`w-3.5 h-3.5 ${netIncome < 0 ? 'text-rose-600' : 'text-emerald-600'}`} />
          </div>
          <p
            className={`mt-1.5 text-base font-bold font-mono tabular-nums ${
              netIncome >= 0 ? 'text-emerald-800' : 'text-rose-700'
            }`}
          >
            {formatRp(netIncome)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold">
            <span>Saldo Piutang Usaha</span>
            <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" />
          </div>
          <p className="mt-1.5 text-base font-bold text-slate-900 font-mono tabular-nums">
            {formatRp(openPiutang)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-500 font-semibold">
            <span>Saldo Utang Usaha</span>
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
          </div>
          <p className="mt-1.5 text-base font-bold text-slate-900 font-mono tabular-nums">
            {formatRp(openUtang)}
          </p>
        </div>
      </div>

      {/* Row 2B: Ringkasan Operasional PDAM, Penagihan & Persediaan */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2">
            <Droplets className="w-4 h-4 text-emerald-700 shrink-0" />
            <div>
              <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                Ringkasan Operasional PDAM, Penagihan & Gudang ({pdamKpis.periodText})
              </h3>
              <p className="text-[11px] text-slate-500">
                Indikator kinerja teknik, efisiensi penagihan rekening air, persediaan kimia/pipa, dan nilai buku aktiva tetap
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigateSubTab('persediaan_pembelian')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg cursor-pointer"
            >
              <Package className="w-3.5 h-3.5 text-emerald-700" />
              <span>Persediaan & Pembelian</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSubTab('operasional_pdam')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer"
            >
              <Droplets className="w-3.5 h-3.5 text-emerald-700" />
              <span>{pdamKpis.hasSnapshot ? 'Kelola Data Operasional PDAM' : 'Muat Baseline PDAM Jan 2026'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="p-3 bg-slate-50/80 border border-slate-200/80 rounded-lg">
            <span className="text-[11px] text-slate-500 font-semibold block">
              Efisiensi Penagihan Air
            </span>
            <p
              className={`mt-1 text-base font-bold font-mono tabular-nums ${
                !pdamKpis.hasBillingEff
                  ? 'text-slate-500'
                  : pdamKpis.billingEffTotalPct >= 90
                  ? 'text-emerald-800'
                  : 'text-amber-700'
              }`}
            >
              {pdamKpis.hasBillingEff ? `${pdamKpis.billingEffTotalPct.toFixed(2)}%` : '-'}
            </p>
            <span className="text-[10px] text-slate-500">
              {pdamKpis.hasBillingEff
                ? `Lancar bln berjalan: ${pdamKpis.billingEffCurrentPct.toFixed(2)}%`
                : 'Belum tersedia pada periode ini'}
            </span>
          </div>

          <div className="p-3 bg-slate-50/80 border border-slate-200/80 rounded-lg">
            <span className="text-[11px] text-slate-500 font-semibold block">
              Kehilangan Air (NRW)
            </span>
            <p
              className={`mt-1 text-base font-bold font-mono tabular-nums ${
                !pdamKpis.hasProduction
                  ? 'text-slate-500'
                  : pdamKpis.nrwPct <= 25
                  ? 'text-emerald-800'
                  : 'text-rose-700'
              }`}
            >
              {pdamKpis.hasProduction ? `${pdamKpis.nrwPct.toFixed(2)}%` : '-'}
            </p>
            <span className="text-[10px] text-slate-500">
              {pdamKpis.hasProduction ? 'Ambang batas sehat ≤ 25%' : 'Belum tersedia pada periode ini'}
            </span>
          </div>

          <div className="p-3 bg-slate-50/80 border border-slate-200/80 rounded-lg">
            <span className="text-[11px] text-slate-500 font-semibold block">
              Pelanggan Aktif (SR)
            </span>
            <p className="mt-1 text-base font-bold text-slate-900 font-mono tabular-nums">
              {pdamKpis.hasConnections ? `${pdamKpis.activeCustomers.toLocaleString('id-ID')} SR` : '-'}
            </p>
            <span className="text-[10px] text-slate-500">
              {pdamKpis.hasConnections ? '11 Unit Pelayanan Pasaman' : 'Belum tersedia pada periode ini'}
            </span>
          </div>

          <div className="p-3 bg-slate-50/80 border border-slate-200/80 rounded-lg">
            <span className="text-[11px] text-slate-500 font-semibold block">
              Persediaan Kimia & Instalasi
            </span>
            <p className="mt-1 text-base font-bold text-slate-900 font-mono tabular-nums">
              {formatRp(pdamKpis.totalInventoryVal)}
            </p>
            <span className="text-[10px] text-slate-500">
              Pembelian terfilter: {formatRp(pdamKpis.totalPurchasesVal)}
            </span>
          </div>

          <div className="p-3 bg-slate-50/80 border border-slate-200/80 rounded-lg">
            <span className="text-[11px] text-slate-500 font-semibold block">
              Aktiva Tetap Bersih (NBV)
            </span>
            <p className="mt-1 text-base font-bold text-slate-900 font-mono tabular-nums">
              {formatRp(statements.balanceSheet.netFixedAssets)}
            </p>
            <span className="text-[10px] text-slate-500">
              Setelah akumulasi penyusutan
            </span>
          </div>
        </div>
      </div>

      {/* Row 3: Monthly Cash Flow Chart + RKA Absorption Progress */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Cash Flow Chart */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Grafik Arus Kas Bulanan ({filter.year === 0 ? 'Semua Tahun' : `TA ${filter.year}`})
              </h3>
              <p className="text-[11px] text-slate-500">
                Perbandingan penerimaan kas masuk vs pengeluaran kas keluar terposting
              </p>
            </div>
            <div className="flex items-center gap-4 text-[11px] font-medium text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                Penerimaan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-500 inline-block" />
                Pengeluaran
              </span>
            </div>
          </div>

          <div className="mt-4 flex-1 grid grid-cols-12 gap-1.5 items-end min-h-[210px] pt-4">
            {monthlyCashFlow.rows.map((m) => {
              const inH = Math.max(2, Math.round((m.inflow / monthlyCashFlow.maxVal) * 165));
              const outH = Math.max(2, Math.round((m.outflow / monthlyCashFlow.maxVal) * 165));
              const isSelectedMonth =
                filter.month !== 'ALL' && filter.month.toLowerCase() === m.month.toLowerCase();
              return (
                <div
                  key={m.month}
                  className={`flex flex-col items-center gap-1.5 px-0.5 py-1 rounded-lg ${
                    isSelectedMonth ? 'bg-emerald-50 ring-1 ring-emerald-300' : ''
                  }`}
                  title={`${m.month}: Masuk ${formatRp(m.inflow)} | Keluar ${formatRp(m.outflow)} | Bersih ${formatRp(m.net)}`}
                >
                  <div className="w-full h-[170px] flex items-end justify-center gap-1">
                    <div
                      className="w-2.5 sm:w-3 bg-emerald-600 rounded-t-xs transition-all"
                      style={{ height: `${m.inflow > 0 ? inH : 2}px` }}
                    />
                    <div
                      className="w-2.5 sm:w-3 bg-rose-500 rounded-t-xs transition-all"
                      style={{ height: `${m.outflow > 0 ? outH : 2}px` }}
                    />
                  </div>
                  <span className="text-[10px] font-semibold text-slate-600">{m.short}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* RKA Summary Card */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Realisasi RKA Pendapatan &amp; Belanja
                </h3>
                <p className="text-[11px] text-slate-500">
                  Terintegrasi pos penghasil uang &amp; belanja tanpa penghitungan ganda
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigateSubTab('penerimaan')}
                  className="px-2.5 py-1 text-[11px] font-bold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  + Penerimaan
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateSubTab('pengeluaran')}
                  className="px-2.5 py-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  + Belanja
                </button>
              </div>
            </div>

            <div className="mt-3.5 space-y-3">
              {/* Pendapatan RKA */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-teal-900">Target RKA Pendapatan ({rkaTotals.pendapatan.count} pos)</span>
                  <span className="font-bold text-slate-900 font-mono tabular-nums">
                    {formatRp(rkaTotals.pendapatan.target)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-600">Realisasi Penerimaan RKA</span>
                  <span className="font-bold text-teal-800 font-mono tabular-nums">
                    {formatRp(rkaTotals.pendapatan.realized)} ({rkaTotals.pendapatanPct}%)
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                  <div
                    className="h-full bg-teal-600 transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, rkaTotals.pendapatanPct))}%` }}
                  />
                </div>
              </div>

              {/* Belanja RKA */}
              <div className="pt-2.5 border-t border-slate-100 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">Pagu RKA Belanja ({rkaTotals.belanja.count} pos)</span>
                  <span className="font-bold text-slate-900 font-mono tabular-nums">
                    {formatRp(rkaTotals.belanja.pagu)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-600">Realisasi Serap Belanja</span>
                  <span className="font-bold text-emerald-800 font-mono tabular-nums">
                    {formatRp(rkaTotals.belanja.realized)} ({rkaTotals.belanjaPct}%)
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-600">Sisa Pagu Belanja</span>
                  <span
                    className={`font-bold font-mono tabular-nums ${
                      rkaTotals.belanja.remaining < 0 ? 'text-rose-700' : 'text-slate-900'
                    }`}
                  >
                    {formatRp(rkaTotals.belanja.remaining)}
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                  <div
                    className={`h-full transition-all ${
                      rkaTotals.belanjaPct > 100
                        ? 'bg-rose-600'
                        : rkaTotals.belanjaPct >= 85
                        ? 'bg-amber-500'
                        : 'bg-emerald-600'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(0, rkaTotals.belanjaPct))}%` }}
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-1.5 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600 font-medium">
                    Proyeksi Laba / (Rugi) RKA <span className="text-[10px] text-slate-400">(Khusus Laba Rugi)</span>
                  </span>
                  <span
                    className={`font-bold font-mono tabular-nums ${
                      rkaTotals.proyeksiNet >= 0 ? 'text-emerald-800' : 'text-rose-700'
                    }`}
                  >
                    {formatRp(rkaTotals.proyeksiNet)}
                  </span>
                </div>
                {rkaTotals.nonPlCount > 0 && (
                  <div className="flex items-center justify-between gap-2 px-2 py-1.5 bg-indigo-50/70 border border-indigo-200/80 rounded-lg text-[10px]">
                    <span className="font-semibold text-indigo-950">
                      Non-Laba Rugi → Neraca &amp; Arus Kas ({rkaTotals.nonPlCount} pos)
                    </span>
                    <span className="font-bold font-mono tabular-nums text-indigo-900">
                      {formatRp(rkaTotals.nonPlBudget)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-[11px]">
            <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200/80">
              <span className="text-slate-500 block">Cost Recovery (FCR)</span>
              <span
                className={`text-sm font-bold font-mono tabular-nums ${
                  analysis.fcrPct >= 100 ? 'text-emerald-800' : 'text-rose-700'
                }`}
              >
                {analysis.fcrPct.toFixed(1)}%
              </span>
            </div>
            <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200/80">
              <span className="text-slate-500 block">Operating Ratio</span>
              <span
                className={`text-sm font-bold font-mono tabular-nums ${
                  analysis.operatingRatioPct <= 85 ? 'text-emerald-800' : 'text-amber-700'
                }`}
              >
                {analysis.operatingRatioPct.toFixed(1)}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Row 4: RKA Monitoring Matrix Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">
              Monitoring Target Pendapatan &amp; Penyerapan Belanja RKA Existing
            </h3>
            <p className="text-[11px] text-slate-500">
              Mencakup Program Penghasil Uang (Pendapatan) &amp; Belanja Operasional/Modal · Status Ditolak dikecualikan otomatis
            </p>
          </div>
          <span className="text-[11px] font-semibold text-slate-600">
            {rkaRows.length} Pos RKA Aktif/Usulan
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-3">Kode &amp; Kegiatan RKA</th>
                <th className="py-2.5 px-3">Bidang / Unit</th>
                <th className="py-2.5 px-3 text-right">Target / Pagu Efektif</th>
                <th className="py-2.5 px-3 text-right">Realisasi Sebelumnya</th>
                <th className="py-2.5 px-3 text-right">Transaksi Keuangan</th>
                <th className="py-2.5 px-3 text-right">Total Realisasi</th>
                <th className="py-2.5 px-3 text-right">Sisa / Selisih</th>
                <th className="py-2.5 px-3 text-right">Capaian / Serap</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rkaRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    Tidak ada pos RKA untuk filter tahun/bidang/unit terpilih.
                  </td>
                </tr>
              ) : (
                rkaRows.slice(0, 14).map(({ rka, abs, entryType, breakdown, classification }) => (
                  <tr key={rka.id} className="hover:bg-slate-50/80">
                    <td className="py-2.5 px-3">
                      <div className="font-mono text-[11px] font-bold text-slate-800 flex flex-wrap items-center gap-1">
                        <span
                          className={
                            entryType === 'PENDAPATAN'
                              ? 'text-teal-700'
                              : entryType === 'NON_PENDAPATAN_BELANJA'
                              ? 'text-indigo-700'
                              : 'text-emerald-800'
                          }
                        >
                          {rka.code}
                        </span>
                        <span className="text-slate-400 font-sans font-normal"> · </span>
                        <span className="font-sans font-semibold text-slate-600">
                          {RKA_ENTRY_TYPE_SHORT_LABELS[entryType]}
                        </span>
                        {breakdown.stage === 'PERUBAHAN' && (
                          <>
                            <span className="text-slate-400 font-sans font-normal"> · </span>
                            <span className="font-sans font-semibold text-amber-700">Perubahan</span>
                          </>
                        )}
                        <span className="text-slate-400 font-sans font-normal"> · {rka.status}</span>
                        {classification.accountingScope === 'NERACA_ARUS_KAS' && (
                          <span className="px-1.5 py-0.5 text-[10px] font-sans font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 rounded-xs">
                            Non-LR ·{' '}
                            {classification.balanceSheetGroup
                              ? RKA_BALANCE_SHEET_SHORT_LABELS[classification.balanceSheetGroup]
                              : 'Neraca'}{' '}
                            · Kas {classification.cashFlowGroup}
                          </span>
                        )}
                      </div>
                      <div className="font-medium text-slate-900 line-clamp-1">
                        {rka.programName}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">
                      <div className="font-medium">{rka.category}</div>
                      <div className="text-[11px] text-slate-500">{rka.unitName}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatRp(abs.budgetAmount)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {formatRp(abs.baselineRealization)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-teal-800">
                      {formatRp(abs.postedFinanceRealization)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-slate-900">
                      {formatRp(abs.totalRealization)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums font-bold ${
                        entryType === 'PENDAPATAN'
                          ? abs.remainingBudget <= 0
                            ? 'text-emerald-800'
                            : 'text-slate-700'
                          : abs.remainingBudget < 0
                          ? 'text-rose-700'
                          : 'text-emerald-800'
                      }`}
                    >
                      {formatRp(abs.remainingBudget)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] ${
                          entryType === 'PENDAPATAN'
                            ? abs.absorptionPct >= 90
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : abs.absorptionPct >= 50
                              ? 'bg-teal-50 text-teal-800 border-teal-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                            : abs.isOverBudget
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : abs.absorptionPct >= 85
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        }`}
                      >
                        {abs.absorptionPct >= 100 ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : null}
                        {abs.absorptionPct.toFixed(1)}%
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
