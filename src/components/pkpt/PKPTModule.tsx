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
  CalendarCheck,
  Plus,
  Edit2,
  Trash2,
  Download,
  Printer,
  Wallet,
  Sparkles,
  CheckCircle2,
  Compass,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { db } from '../../lib/firebase';
import {
  PKPT,
  Unit,
  RiskRegister,
  RKAItem,
  RKASubItem,
  AuditUniverseItem,
} from '../../types/audit';
import { useAuth } from '../../context/AuthContext';
import { useFiscalYear } from '../../context/FiscalYearContext';
import { useRolePermissions } from '../../context/RolePermissionsContext';
import { AUDIT_TYPES } from '../../data/initialData';
import { DocumentPrintPreviewModal } from '../common/DocumentPrintPreviewModal';
import { calculateRkaWeightScore } from './RKAModule';
import {
  RKA_ENTRY_TYPE_SHORT_LABELS,
  resolveRkaEntryType,
  resolveSubEntryType,
  sanitizeFirestoreObj,
} from '../../lib/rkaAnalytics';
import {
  FISCAL_MONTHS,
  formatPkptExecutionSchedule,
  getDefaultMonthForQuarter,
  getQuarterFromMonth,
  resolveExecutionMonth,
} from '../../lib/featureCatalog';
import {
  isEntityScheduledInPkpt,
  mapCompositeToUnitRiskScore25,
} from '../../lib/auditUniverseAnalytics';

interface PKPTModuleProps {
  onNavigateToAssignment?: (pkptItem: PKPT) => void;
  initialPrefillFromRkaSub?: { subItem: RKASubItem; parentItem: RKAItem } | null;
  onClearPrefillRkaSub?: () => void;
  initialPrefillFromUniverse?: AuditUniverseItem | null;
  onClearPrefillUniverse?: () => void;
}

const computeCompositePriorityScore = (riskScore: number, rkaWeightScore?: number): number => {
  const safeRisk = Math.min(25, Math.max(1, riskScore || 12));
  const riskComponent = Math.round((safeRisk / 25) * 60); // Bobot 60% dari Risk Score
  if (typeof rkaWeightScore === 'number' && rkaWeightScore > 0) {
    const rkaComponent = Math.round((Math.min(100, rkaWeightScore) / 100) * 40); // Bobot 40% dari RKA
    return Math.min(100, Math.max(1, riskComponent + rkaComponent));
  }
  return Math.min(100, Math.round((safeRisk / 25) * 100));
};

export const PKPTModule: React.FC<PKPTModuleProps> = ({
  onNavigateToAssignment,
  initialPrefillFromRkaSub,
  onClearPrefillRkaSub,
  initialPrefillFromUniverse,
  onClearPrefillUniverse,
}) => {
  const { userProfile, hasRole } = useAuth();
  const { activeYear, availableYears, addCustomYear } = useFiscalYear();

  const [pkptList, setPkptList] = useState<PKPT[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [risks, setRisks] = useState<RiskRegister[]>([]);
  const [rkaList, setRkaList] = useState<RKAItem[]>([]);
  const [rkaSubList, setRkaSubList] = useState<RKASubItem[]>([]);
  const [universeItems, setUniverseItems] = useState<AuditUniverseItem[]>([]);

  const [selectedYear, setSelectedYear] = useState<number>(activeYear);
  const [selectedQuarter, setSelectedQuarter] = useState<string>('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [editingPkpt, setEditingPkpt] = useState<PKPT | null>(null);
  const [isGeneratingFromRka, setIsGeneratingFromRka] = useState(false);

  // Sync with global activeYear selector
  useEffect(() => {
    setSelectedYear(activeYear);
  }, [activeYear]);

  // Form states
  const [formYear, setFormYear] = useState<number>(activeYear);
  const [formTitle, setFormTitle] = useState('');
  const [formUnitId, setFormUnitId] = useState('');
  const [formBusinessProcess, setFormBusinessProcess] = useState('');
  const [formAuditType, setFormAuditType] = useState('Audit Operasional');
  const [formObjective, setFormObjective] = useState('');
  const [formScope, setFormScope] = useState('');
  const [formEstimatedDays, setFormEstimatedDays] = useState<number>(10);
  const [formExecutionMonth, setFormExecutionMonth] = useState<string>('Januari');
  const [formQuarter, setFormQuarter] = useState<'Q1' | 'Q2' | 'Q3' | 'Q4'>('Q1');
  const [formStatus, setFormStatus] = useState<'Rencana' | 'Berlangsung' | 'Selesai'>('Rencana');
  const [formApprovalStatus, setFormApprovalStatus] = useState<'Draft' | 'Disetujui' | 'Ditolak'>('Draft');
  const [formRiskScore, setFormRiskScore] = useState<number>(12);
  const [formPriorityScore, setFormPriorityScore] = useState<number>(85);
  const [formManualOverrideReason, setFormManualOverrideReason] = useState('');
  const [formRkaId, setFormRkaId] = useState<string>('');
  const [formRkaSubId, setFormRkaSubId] = useState<string>('');
  const [formAuditUniverseId, setFormAuditUniverseId] = useState<string>('');

  const { canEditFeature } = useRolePermissions();
  const canEditPkpt = canEditFeature('pkpt');
  const isKepalaSPI = hasRole(['KEPALA_SPI', 'ADMIN_SISTEM']);
  const isViewer = !canEditPkpt;

  useEffect(() => {
    const unsubPkpt = onSnapshot(collection(db, 'pkpt'), (snap) => {
      setPkptList(snap.docs.map((d) => ({ id: d.id, ...d.data() } as PKPT)));
    });

    const unsubUnits = onSnapshot(collection(db, 'units'), (snap) => {
      setUnits(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Unit)));
    });

    const unsubRisks = onSnapshot(collection(db, 'risk_registers'), (snap) => {
      setRisks(snap.docs.map((d) => ({ id: d.id, ...d.data() } as RiskRegister)));
    });

    const unsubRka = onSnapshot(collection(db, 'rka_items'), (snap) => {
      setRkaList(snap.docs.map((d) => ({ id: d.id, ...d.data() } as RKAItem)));
    });

    const unsubRkaSub = onSnapshot(collection(db, 'rka_sub_items'), (snap) => {
      setRkaSubList(snap.docs.map((d) => ({ id: d.id, ...d.data() } as RKASubItem)));
    });

    const unsubUniverse = onSnapshot(collection(db, 'audit_universe'), (snap) => {
      setUniverseItems(snap.docs.map((d) => ({ id: d.id, ...d.data() } as AuditUniverseItem)));
    });

    return () => {
      unsubPkpt();
      unsubUnits();
      unsubRisks();
      unsubRka();
      unsubRkaSub();
      unsubUniverse();
    };
  }, []);

  // Highest residual/inherent risk score for a unit & year
  const getUnitMaxRiskScore = (unitId: string, year: number): number => {
    const matching = risks.filter((r) => r.unitId === unitId && (r.year === year || !year));
    const pool = matching.length > 0 ? matching : risks.filter((r) => r.unitId === unitId);
    if (pool.length === 0) return 12;
    return Math.max(...pool.map((r) => r.residualScore || r.inherentScore || 12));
  };

  // Prefill when navigated directly from RKA Sub-Program ("Tarik ke PKPT")
  useEffect(() => {
    if (initialPrefillFromRkaSub) {
      const { subItem, parentItem } = initialPrefillFromRkaSub;
      const budgetVal = subItem.allocatedBudget || parentItem.budgetAmount || 0;
      const rkaWeight = calculateRkaWeightScore(budgetVal, parentItem.strategicPriority);
      const targetUnitId = subItem.locationUnitId || parentItem.unitId || units[0]?.id || '';
      const targetUnitName = subItem.locationUnitName || parentItem.unitName || 'Unit Kerja';
      const maxRisk = getUnitMaxRiskScore(targetUnitId, subItem.year || parentItem.year);
      const compositeScore = computeCompositePriorityScore(maxRisk, rkaWeight);
      const subFlowType = resolveSubEntryType(subItem, parentItem);
      const budgetNoun = subFlowType === 'PENDAPATAN' ? 'Target Pendapatan' : 'Anggaran Pengeluaran';

      setEditingPkpt(null);
      setSelectedYear(subItem.year || parentItem.year || activeYear);
      setFormYear(subItem.year || parentItem.year || activeYear);
      setFormRkaSubId(subItem.id);
      setFormRkaId(parentItem.id);
      setFormAuditUniverseId('');
      setFormTitle(`Audit Sub-Program RKA: ${subItem.programName}`);
      setFormUnitId(targetUnitId);
      setFormBusinessProcess(parentItem.category || 'Operasional & Anggaran RKA');
      setFormAuditType(
        subFlowType === 'PENDAPATAN'
          ? 'Audit Keuangan'
          : parentItem.category === 'Investasi & Infrastruktur'
          ? 'Audit Kepatuhan'
          : 'Audit Operasional'
      );
      setFormObjective(
        `Memastikan ketepatan realisasi ${budgetNoun} Rp ${budgetVal.toLocaleString('id-ID')} dan efektivitas sub-program ${subItem.programName} (${subItem.subCode} · Induk ${parentItem.code})`
      );
      setFormScope(
        `Pengujian pertanggungjawaban sub-program RKA ${subItem.subCode} (Pos Induk ${parentItem.code} - ${parentItem.programName}), pencapaian output unit ${targetUnitName}, serta kepatuhan SOP & bukti keuangan.`
      );
      setFormEstimatedDays(parentItem.strategicPriority === 'Tinggi' ? 14 : 10);
      const prefillMonth =
        subItem.executionMonth && FISCAL_MONTHS.includes(subItem.executionMonth as any)
          ? subItem.executionMonth
          : resolveExecutionMonth(parentItem);
      setFormExecutionMonth(prefillMonth);
      setFormQuarter(getQuarterFromMonth(prefillMonth, parentItem.targetQuarter || 'Q1'));
      setFormStatus('Rencana');
      setFormApprovalStatus(isKepalaSPI ? 'Disetujui' : 'Draft');
      setFormRiskScore(maxRisk);
      setFormPriorityScore(compositeScore);
      setFormManualOverrideReason('');
      setIsModalOpen(true);

      if (onClearPrefillRkaSub) {
        onClearPrefillRkaSub();
      }
    }
  }, [initialPrefillFromRkaSub, units, risks]);

  // Prefill when navigated directly from Audit Universe Module ("Susun PKPT")
  useEffect(() => {
    if (initialPrefillFromUniverse) {
      const au = initialPrefillFromUniverse;
      const targetYr = au.year || activeYear;
      setEditingPkpt(null);
      setSelectedYear(targetYr);
      setFormYear(targetYr);
      setFormRkaSubId('');
      setFormRkaId('');
      setFormAuditUniverseId(au.id);
      setFormTitle(au.entityName);
      setFormUnitId(au.unitId || units[0]?.id || '');
      setFormBusinessProcess(au.businessProcess || au.category);
      setFormAuditType(au.defaultAuditType || 'Audit Operasional');
      setFormObjective(au.auditObjectiveTemplate || '');
      setFormScope(au.auditScopeTemplate || '');
      setFormEstimatedDays(au.estimatedDays || 12);
      setFormExecutionMonth(getDefaultMonthForQuarter(au.recommendedQuarter || 'Q1'));
      setFormQuarter(au.recommendedQuarter || 'Q1');
      setFormStatus('Rencana');
      setFormApprovalStatus(isKepalaSPI ? 'Disetujui' : 'Draft');
      setFormRiskScore(mapCompositeToUnitRiskScore25(au.compositeScore));
      setFormPriorityScore(au.compositeScore);
      setFormManualOverrideReason('');
      setIsModalOpen(true);

      if (onClearPrefillUniverse) {
        onClearPrefillUniverse();
      }
    }
  }, [initialPrefillFromUniverse, units]);

  const yearOptions = useMemo(() => {
    const docYears = pkptList.map((p) => p.year).filter((y) => typeof y === 'number' && y > 0);
    return Array.from(new Set([...availableYears, ...docYears])).sort((a, b) => b - a);
  }, [availableYears, pkptList]);

  const rkaParentMap = useMemo(
    () => new Map(rkaList.map((r) => [r.id, r])),
    [rkaList]
  );

  const selectedRkaSubObj = useMemo(
    () => rkaSubList.find((s) => s.id === formRkaSubId) || null,
    [rkaSubList, formRkaSubId]
  );

  const selectedRkaObj = useMemo(() => {
    if (selectedRkaSubObj) {
      return rkaParentMap.get(selectedRkaSubObj.parentRkaId) || null;
    }
    return rkaParentMap.get(formRkaId) || null;
  }, [rkaParentMap, selectedRkaSubObj, formRkaId]);

  const selectedRkaBudgetValue = selectedRkaSubObj
    ? selectedRkaSubObj.allocatedBudget || 0
    : selectedRkaObj?.budgetAmount || 0;

  const selectedRkaWeight = selectedRkaObj
    ? calculateRkaWeightScore(selectedRkaBudgetValue, selectedRkaObj.strategicPriority)
    : 0;

  const yearForStats = selectedYear === 0 ? activeYear : selectedYear;
  const rkaForActiveYear = useMemo(
    () =>
      rkaList.filter(
        (r) =>
          (selectedYear === 0 || r.year === yearForStats) &&
          r.status !== 'Ditolak'
      ),
    [rkaList, selectedYear, yearForStats]
  );
  const rkaSubForActiveYear = useMemo(() => {
    const activeParentIds = new Set(rkaForActiveYear.map((r) => r.id));
    return rkaSubList.filter(
      (s) =>
        (selectedYear === 0 || s.year === yearForStats) &&
        activeParentIds.has(s.parentRkaId) &&
        s.status !== 'Ditolak'
    );
  }, [rkaSubList, rkaForActiveYear, selectedYear, yearForStats]);

  const linkedSubRkaIds = useMemo(
    () => new Set(pkptList.map((p) => p.rkaSubId).filter(Boolean) as string[]),
    [pkptList]
  );

  const unscheduledPrioritySubRka = useMemo(
    () =>
      rkaSubForActiveYear.filter((sub) => {
        if (linkedSubRkaIds.has(sub.id)) return false;
        const parent = rkaParentMap.get(sub.parentRkaId);
        return (
          parent?.strategicPriority === 'Tinggi' ||
          (sub.allocatedBudget || 0) >= 50_000_000 ||
          (parent?.budgetAmount || 0) >= 100_000_000
        );
      }),
    [rkaSubForActiveYear, linkedSubRkaIds, rkaParentMap]
  );

  const totalRkaBelanjaYear = useMemo(
    () =>
      rkaForActiveYear
        .filter((r) => resolveRkaEntryType(r) === 'BELANJA')
        .reduce((s, r) => s + (r.budgetAmount || 0), 0),
    [rkaForActiveYear]
  );
  const totalRkaPendapatanYear = useMemo(
    () =>
      rkaForActiveYear
        .filter((r) => resolveRkaEntryType(r) === 'PENDAPATAN')
        .reduce((s, r) => s + (r.budgetAmount || 0), 0),
    [rkaForActiveYear]
  );

  const selectedUniverseObj = useMemo(
    () => universeItems.find((u) => u.id === formAuditUniverseId) || null,
    [universeItems, formAuditUniverseId]
  );

  const universeForActiveYear = useMemo(
    () => universeItems.filter((u) => u.isActive !== false && (selectedYear === 0 || u.year === yearForStats)),
    [universeItems, selectedYear, yearForStats]
  );

  const unscheduledP1Universe = useMemo(
    () =>
      universeForActiveYear.filter(
        (u) =>
          (u.riskTier === 'Sangat Tinggi (P1)' || u.riskTier === 'Tinggi (P2)') &&
          !isEntityScheduledInPkpt(u, pkptList, u.year || yearForStats)
      ),
    [universeForActiveYear, pkptList, yearForStats]
  );

  const openAddModal = () => {
    const targetYr = selectedYear === 0 ? activeYear : selectedYear;
    const defaultUnitId = units[0]?.id || '';
    const maxRisk = getUnitMaxRiskScore(defaultUnitId, targetYr);
    setEditingPkpt(null);
    setFormYear(targetYr);
    setFormRkaSubId('');
    setFormRkaId('');
    setFormAuditUniverseId('');
    setFormTitle('Audit Operasional Penurunan Tingkat Kehilangan Air (NRW)');
    setFormUnitId(defaultUnitId);
    setFormBusinessProcess('Transmisi, Distribusi & Pemeliharaan Jaringan');
    setFormAuditType('Audit Operasional');
    setFormObjective('Memberikan assurance atas kepatuhan SOP perbaikan pipa dan akurasi meter induk');
    setFormScope('Jaringan distribusi unit pelayanan Pasaman dan pencatatan volume produksi');
    setFormEstimatedDays(12);
    setFormExecutionMonth('Januari');
    setFormQuarter('Q1');
    setFormStatus('Rencana');
    setFormApprovalStatus(isKepalaSPI ? 'Disetujui' : 'Draft');
    setFormRiskScore(maxRisk);
    setFormPriorityScore(computeCompositePriorityScore(maxRisk));
    setFormManualOverrideReason('');
    setIsModalOpen(true);
  };

  const openEditModal = (p: PKPT) => {
    setEditingPkpt(p);
    setFormYear(p.year);
    setFormRkaSubId(p.rkaSubId || '');
    setFormRkaId(p.rkaId || '');
    setFormAuditUniverseId(p.auditUniverseId || '');
    setFormTitle(p.title);
    setFormUnitId(p.unitId);
    setFormBusinessProcess(p.businessProcess);
    setFormAuditType(p.auditType);
    setFormObjective(p.objective);
    setFormScope(p.scope);
    setFormEstimatedDays(p.estimatedDays);
    setFormExecutionMonth(resolveExecutionMonth(p));
    setFormQuarter(p.quarter);
    setFormStatus(p.status);
    setFormApprovalStatus(p.approvalStatus);
    setFormRiskScore(p.riskScore);
    setFormPriorityScore(p.priorityScore);
    setFormManualOverrideReason(p.manualOverrideReason || '');
    setIsModalOpen(true);
  };

  const handleSelectUniverseInModal = (auId: string) => {
    setFormAuditUniverseId(auId);
    if (!auId) return;
    const au = universeItems.find((u) => u.id === auId);
    if (!au) return;

    const mappedRisk = mapCompositeToUnitRiskScore25(au.compositeScore);
    setFormRiskScore(mappedRisk);
    setFormPriorityScore(
      selectedRkaObj
        ? computeCompositePriorityScore(mappedRisk, selectedRkaWeight)
        : au.compositeScore
    );

    if (!editingPkpt) {
      setFormTitle(au.entityName);
      setFormUnitId(au.unitId || formUnitId);
      setFormBusinessProcess(au.businessProcess || au.category);
      setFormAuditType(au.defaultAuditType || formAuditType);
      setFormObjective(au.auditObjectiveTemplate || formObjective);
      setFormScope(au.auditScopeTemplate || formScope);
      setFormEstimatedDays(au.estimatedDays || 12);
      setFormExecutionMonth(getDefaultMonthForQuarter(au.recommendedQuarter || formQuarter));
      setFormQuarter(au.recommendedQuarter || formQuarter);
    }
  };

  const handleSelectRkaSubInModal = (rkaSubId: string) => {
    setFormRkaSubId(rkaSubId);
    if (!rkaSubId) {
      setFormRkaId('');
      setFormPriorityScore(computeCompositePriorityScore(formRiskScore));
      return;
    }
    const sub = rkaSubList.find((s) => s.id === rkaSubId);
    if (!sub) return;
    const parent = rkaParentMap.get(sub.parentRkaId);
    setFormRkaId(parent?.id || sub.parentRkaId);

    const budgetVal = sub.allocatedBudget || parent?.budgetAmount || 0;
    const rkaWeight = calculateRkaWeightScore(
      budgetVal,
      parent?.strategicPriority || 'Sedang'
    );
    const targetUnitId = sub.locationUnitId || parent?.unitId || formUnitId;
    const unitRisk = getUnitMaxRiskScore(targetUnitId, sub.year || formYear);
    setFormRiskScore(unitRisk);
    setFormPriorityScore(computeCompositePriorityScore(unitRisk, rkaWeight));

    if (!editingPkpt) {
      const subFlowType = resolveSubEntryType(sub, parent);
      const budgetNoun = subFlowType === 'PENDAPATAN' ? 'Target Pendapatan' : 'Anggaran Pengeluaran';
      const targetUnitName = sub.locationUnitName || parent?.unitName || 'Unit Kerja';
      setFormUnitId(targetUnitId);
      const subMonth =
        sub.executionMonth && FISCAL_MONTHS.includes(sub.executionMonth as any)
          ? sub.executionMonth
          : parent
          ? resolveExecutionMonth(parent)
          : formExecutionMonth;
      setFormExecutionMonth(subMonth);
      setFormQuarter(getQuarterFromMonth(subMonth, parent?.targetQuarter || formQuarter));
      setFormBusinessProcess(parent?.category || formBusinessProcess);
      setFormAuditType(subFlowType === 'PENDAPATAN' ? 'Audit Keuangan' : formAuditType);
      setFormTitle(`Audit Sub-Program RKA: ${sub.programName}`);
      setFormObjective(
        `Memastikan ketepatan realisasi ${budgetNoun} Rp ${budgetVal.toLocaleString('id-ID')} dan efektivitas sub-program ${sub.programName} (${sub.subCode}${parent ? ` · Induk ${parent.code}` : ''})`
      );
      setFormScope(
        `Pemeriksaan dokumen pelaksanaan sub-program RKA ${sub.subCode}${parent ? ` (${parent.code} - ${parent.programName})` : ''}, kepatuhan SOP, dan ketercapaian output pada ${targetUnitName}.`
      );
    }
  };

  const handleGeneratePkptFromRka = async () => {
    if (unscheduledPrioritySubRka.length === 0) return;
    if (
      !window.confirm(
        `Tambahkan ${unscheduledPrioritySubRka.length} Sub-Program Kerja RKA prioritas/material yang belum terjadwal ke dalam daftar PKPT tahun ${yearForStats}?`
      )
    ) {
      return;
    }

    setIsGeneratingFromRka(true);
    try {
      for (let idx = 0; idx < unscheduledPrioritySubRka.length; idx++) {
        const sub = unscheduledPrioritySubRka[idx];
        const parent = rkaParentMap.get(sub.parentRkaId);
        const budgetVal = sub.allocatedBudget || parent?.budgetAmount || 0;
        const rkaWeight = calculateRkaWeightScore(
          budgetVal,
          parent?.strategicPriority || 'Sedang'
        );
        const targetUnitId = sub.locationUnitId || parent?.unitId || '';
        const targetUnitName = sub.locationUnitName || parent?.unitName || 'Unit Kerja';
        const unitRisk = getUnitMaxRiskScore(targetUnitId, sub.year);
        const priorityScore = computeCompositePriorityScore(unitRisk, rkaWeight);
        const subFlowType = resolveSubEntryType(sub, parent);
        const budgetNoun = subFlowType === 'PENDAPATAN' ? 'target pendapatan' : 'anggaran pengeluaran';
        const id = `pkpt-rka-sub-${Date.now()}-${idx}`;
        const subMonth =
          sub.executionMonth && FISCAL_MONTHS.includes(sub.executionMonth as any)
            ? sub.executionMonth
            : parent
            ? resolveExecutionMonth(parent)
            : 'Januari';
        const pkptDoc: PKPT = sanitizeFirestoreObj<PKPT>({
          id,
          year: sub.year || yearForStats,
          title: `Audit Sub-Program RKA: ${sub.programName}`,
          unitId: targetUnitId,
          unitName: targetUnitName,
          businessProcess: parent?.category || 'Operasional & Anggaran RKA',
          riskScore: unitRisk,
          priorityScore,
          priorityRank:
            priorityScore >= 80
              ? 'Prioritas 1 (Krusial)'
              : priorityScore >= 60
              ? 'Prioritas 2'
              : 'Prioritas 3',
          auditType:
            subFlowType === 'PENDAPATAN'
              ? 'Audit Keuangan'
              : parent?.category === 'Investasi & Infrastruktur'
              ? 'Audit Kepatuhan'
              : 'Audit Operasional',
          objective: `Evaluasi realisasi ${budgetNoun} Rp ${budgetVal.toLocaleString('id-ID')} dan kepatuhan pelaksanaan sub-program ${sub.programName} (${sub.subCode}${parent ? ` · Induk ${parent.code}` : ''}).`,
          scope: `Pertanggungjawaban sub-program RKA ${sub.subCode} (Induk ${parent?.code || sub.parentRkaCode}), efisiensi/kepatuhan proses, dan ketercapaian output pada ${targetUnitName}.`,
          estimatedDays: parent?.strategicPriority === 'Tinggi' ? 14 : 10,
          executionMonth: subMonth,
          quarter: getQuarterFromMonth(subMonth, parent?.targetQuarter || 'Q1'),
          status: 'Rencana' as const,
          approvalStatus: isKepalaSPI ? ('Disetujui' as const) : ('Draft' as const),
          approvedBy: isKepalaSPI ? userProfile?.displayName || 'Kepala SPI' : undefined,
          approvedAt: isKepalaSPI ? new Date().toISOString().slice(0, 10) : undefined,
          rkaId: parent?.id || sub.parentRkaId,
          rkaCode: parent?.code || sub.parentRkaCode,
          rkaProgramName: parent?.programName || '',
          rkaSubId: sub.id,
          rkaSubCode: sub.subCode,
          rkaSubProgramName: sub.programName,
          rkaBudget: budgetVal,
          rkaWeightScore: rkaWeight,
        });
        await setDoc(doc(db, 'pkpt', id), pkptDoc);
      }
    } catch (err) {
      console.error('Error generating PKPT from Sub-Program RKA:', err);
    } finally {
      setIsGeneratingFromRka(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const selUnit = units.find((u) => u.id === formUnitId);
    const unitName = selUnit ? selUnit.name : 'Unit Kerja';
    const validYear = isNaN(formYear) ? activeYear : formYear;
    addCustomYear(validYear);

    const pkptData: Omit<PKPT, 'id'> = {
      year: validYear,
      title: formTitle,
      unitId: formUnitId,
      unitName,
      businessProcess: formBusinessProcess,
      auditType: formAuditType,
      objective: formObjective,
      scope: formScope,
      estimatedDays: formEstimatedDays,
      executionMonth: formExecutionMonth,
      quarter: getQuarterFromMonth(formExecutionMonth, formQuarter),
      status: formStatus,
      approvalStatus: formApprovalStatus,
      riskScore: formRiskScore,
      priorityScore: formPriorityScore,
      priorityRank:
        formPriorityScore >= 80
          ? 'Prioritas 1 (Krusial)'
          : formPriorityScore >= 60
          ? 'Prioritas 2'
          : 'Prioritas 3',
      manualOverrideReason: formManualOverrideReason,
      ...(formApprovalStatus === 'Disetujui'
        ? {
            approvedBy: userProfile?.displayName || 'Kepala SPI',
            approvedAt: new Date().toISOString().slice(0, 10),
          }
        : {}),
      ...(selectedRkaSubObj && selectedRkaObj
        ? {
            rkaId: selectedRkaObj.id,
            rkaCode: selectedRkaObj.code,
            rkaProgramName: selectedRkaObj.programName,
            rkaSubId: selectedRkaSubObj.id,
            rkaSubCode: selectedRkaSubObj.subCode,
            rkaSubProgramName: selectedRkaSubObj.programName,
            rkaBudget: selectedRkaSubObj.allocatedBudget || selectedRkaObj.budgetAmount,
            rkaWeightScore: selectedRkaWeight,
          }
        : selectedRkaObj
        ? {
            rkaId: selectedRkaObj.id,
            rkaCode: selectedRkaObj.code,
            rkaProgramName: selectedRkaObj.programName,
            rkaSubId: '',
            rkaSubCode: '',
            rkaSubProgramName: '',
            rkaBudget: selectedRkaObj.budgetAmount,
            rkaWeightScore: selectedRkaWeight,
          }
        : {
            rkaId: '',
            rkaCode: '',
            rkaProgramName: '',
            rkaSubId: '',
            rkaSubCode: '',
            rkaSubProgramName: '',
            rkaBudget: 0,
            rkaWeightScore: 0,
          }),
      ...(selectedUniverseObj
        ? {
            auditUniverseId: selectedUniverseObj.id,
            auditUniverseCode: selectedUniverseObj.code,
            auditUniverseName: selectedUniverseObj.entityName,
          }
        : {
            auditUniverseId: '',
            auditUniverseCode: '',
            auditUniverseName: '',
          }),
    };

    try {
      if (editingPkpt) {
        await updateDoc(doc(db, 'pkpt', editingPkpt.id), pkptData);
      } else {
        const id = 'pkpt-' + Date.now();
        await setDoc(doc(db, 'pkpt', id), { id, ...pkptData });
      }
      setIsModalOpen(false);
    } catch (err) {
      console.error('Error saving PKPT:', err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Hapus item rencana audit PKPT ini?')) return;
    try {
      await deleteDoc(doc(db, 'pkpt', id));
    } catch (err) {
      console.error('Error deleting PKPT:', err);
    }
  };

  const exportToExcel = () => {
    const dataToExport = filteredPkpt.map((p, idx) => ({
      No: idx + 1,
      Tahun: p.year,
      'Judul Pengawasan': p.title,
      'Unit Kerja / Pemilik Risiko': p.unitName,
      'Proses Bisnis': p.businessProcess,
      'Jenis Audit': p.auditType,
      'Referensi Audit Universe': p.auditUniverseCode
        ? `${p.auditUniverseCode} - ${p.auditUniverseName}`
        : '-',
      'Sub-Program RKA': p.rkaSubCode
        ? `${p.rkaSubCode} - ${p.rkaSubProgramName}`
        : '-',
      'Pos Induk RKA': p.rkaCode ? `${p.rkaCode} - ${p.rkaProgramName}` : '-',
      'Nilai Sub-Program / RKA (Rp)': p.rkaBudget || 0,
      'Skor Prioritas': p.priorityScore,
      Peringkat: p.priorityRank || '-',
      'Waktu Pelaksanaan (Bulan Berjalan)': formatPkptExecutionSchedule(p),
      'Estimasi Hari Kerja': p.estimatedDays,
      'Status Pelaksanaan': p.status,
      'Status Persetujuan': p.approvalStatus,
      'Disetujui Oleh': p.approvedBy || '-',
    }));

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'PKPT');
    XLSX.writeFile(wb, `PKPT_Tirta_Saiyo_${selectedYear === 0 ? 'Semua' : selectedYear}.xlsx`);
  };

  // Filter & sort by priorityScore descending
  const filteredPkpt = pkptList
    .filter((p) => {
      const matchesYear = selectedYear === 0 || p.year === selectedYear;
      if (selectedQuarter === 'ALL') return matchesYear;
      if (FISCAL_MONTHS.includes(selectedQuarter as any)) {
        return matchesYear && resolveExecutionMonth(p) === selectedQuarter;
      }
      return matchesYear && p.quarter === selectedQuarter;
    })
    .sort((a, b) => (b.priorityScore || 0) - (a.priorityScore || 0));

  const modalRkaSubGrouped = useMemo(() => {
    const subs = rkaSubList.filter((s) => {
      const parent = rkaParentMap.get(s.parentRkaId);
      if (parent?.status === 'Ditolak') return false;
      return s.year === formYear || s.id === formRkaSubId;
    });
    const groups = new Map<string, { parent: RKAItem | undefined; subs: RKASubItem[] }>();
    subs.forEach((s) => {
      const key = s.parentRkaId;
      const current = groups.get(key) || { parent: rkaParentMap.get(key), subs: [] };
      current.subs.push(s);
      groups.set(key, current);
    });
    return Array.from(groups.values()).map((g) => ({
      parent: g.parent,
      subs: g.subs.sort((a, b) => (a.subCode || '').localeCompare(b.subCode || '')),
    }));
  }, [rkaSubList, rkaParentMap, formYear, formRkaSubId]);

  const modalUniverseOptions = useMemo(() => {
    return universeItems
      .filter((u) => (u.year === formYear || u.id === formAuditUniverseId) && u.isActive !== false)
      .sort((a, b) => (b.compositeScore || 0) - (a.compositeScore || 0));
  }, [universeItems, formYear, formAuditUniverseId]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <CalendarCheck className="w-5 h-5 text-emerald-700" />
            Program Kerja Pengawasan Tahunan (PKPT Berbasis Risiko & RKA)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Penetapan prioritas pengawasan tahunan berbasis register risiko, input manual RKA, dan mitigasi korporat
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsPrintModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors shadow-2xs"
            title="Tinjau dan cetak dokumen PKPT resmi dengan pengesahan jabatan"
          >
            <Printer className="w-3.5 h-3.5 text-emerald-700" />
            <span>Cetak Dokumen PKPT</span>
          </button>

          <button
            onClick={exportToExcel}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-emerald-700" />
            <span>Ekspor Excel</span>
          </button>

          {isKepalaSPI && (
            <button
              onClick={openAddModal}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-sm transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Susun Rencana PKPT</span>
            </button>
          )}
        </div>
      </div>

      {/* RKA Influence Summary & Generator Banner (Sub-Program Basis) */}
      <div className="p-4 bg-gradient-to-r from-emerald-50 via-teal-50/60 to-white border border-emerald-200 rounded-xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Wallet className="w-4 h-4 text-emerald-700" />
            <span className="text-xs font-extrabold text-emerald-950">
              Integrasi Sub-Program RKA ({selectedYear === 0 ? 'Semua Tahun' : `TA ${yearForStats}`})
            </span>
            <span className="px-2 py-0.5 text-[10px] font-bold bg-white text-emerald-800 border border-emerald-200 rounded-md font-mono">
              Belanja: Rp {totalRkaBelanjaYear.toLocaleString('id-ID')}
            </span>
            {totalRkaPendapatanYear > 0 && (
              <span className="px-2 py-0.5 text-[10px] font-bold bg-white text-sky-800 border border-sky-200 rounded-md font-mono">
                Target Pendapatan: Rp {totalRkaPendapatanYear.toLocaleString('id-ID')}
              </span>
            )}
            {universeForActiveYear.length > 0 && (
              <span className="px-2 py-0.5 text-[10px] font-bold bg-white text-slate-800 border border-slate-200 rounded-md inline-flex items-center gap-1">
                <Compass className="w-3 h-3 text-emerald-700" />
                Audit Universe: {universeForActiveYear.length} Objek
                {unscheduledP1Universe.length > 0
                  ? ` (${unscheduledP1Universe.length} P1/P2 belum masuk PKPT)`
                  : ' (P1/P2 tercover)'}
              </span>
            )}
          </div>
          <p className="text-[11px] text-emerald-900">
            {rkaSubForActiveYear.length === 0 ? (
              <>Belum ada Sub-Program Kerja RKA yang diinput untuk tahun ini. PKPT menarik sub-program kerja RKA agar jadwal &amp; ruang lingkup audit spesifik per kegiatan.</>
            ) : unscheduledPrioritySubRka.length > 0 ? (
              <>
                Terdapat <strong>{unscheduledPrioritySubRka.length} sub-program RKA prioritas/material</strong> yang belum dijadwalkan dalam PKPT (dari total {rkaSubForActiveYear.length} sub-program RKA).
              </>
            ) : (
              <span className="inline-flex items-center gap-1 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                Seluruh sub-program RKA prioritas/material ({rkaSubForActiveYear.length} sub-program) telah terakomodasi dalam penyusunan PKPT.
              </span>
            )}
          </p>
        </div>

        {isKepalaSPI && unscheduledPrioritySubRka.length > 0 && (
          <button
            onClick={handleGeneratePkptFromRka}
            disabled={isGeneratingFromRka}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-800 hover:bg-emerald-900 rounded-lg shadow-xs transition-colors shrink-0 disabled:opacity-60 whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>
              {isGeneratingFromRka
                ? 'Menyusun PKPT...'
                : `Tarik ${unscheduledPrioritySubRka.length} Sub-Program RKA ke PKPT`}
            </span>
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
            className="px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-800"
          >
            {yearOptions.map((yr) => (
              <option key={yr} value={yr}>
                Tahun {yr}
              </option>
            ))}
            <option value={0}>Semua Tahun</option>
          </select>

          <select
            value={selectedQuarter}
            onChange={(e) => setSelectedQuarter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
          >
            <option value="ALL">Semua Bulan Berjalan</option>
            {FISCAL_MONTHS.map((m) => (
              <option key={m} value={m}>
                Bulan Berjalan: {m}
              </option>
            ))}
          </select>
        </div>

        <div className="text-xs text-slate-500 font-medium">
          Total Objek Pengawasan: <span className="font-bold text-slate-900 tabular-nums">{filteredPkpt.length}</span>
        </div>
      </div>

      {/* PKPT Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                <th className="py-3 px-4 w-16 text-center">Prioritas</th>
                <th className="py-3 px-4">Judul Objek Pengawasan & Pengaruh RKA</th>
                <th className="py-3 px-4">Pemilik Risiko / Auditee</th>
                <th className="py-3 px-4">Jenis Audit</th>
                <th className="py-3 px-4 text-center">Jadwal & Durasi</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Pengesahan</th>
                <th className="py-3 px-4 text-center w-40">Tindak Lanjut & Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800">
              {filteredPkpt.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    Belum ada program kerja audit PKPT pada tahun ini.
                  </td>
                </tr>
              ) : (
                filteredPkpt.map((p, idx) => (
                  <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4 text-center">
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 font-black text-xs font-mono">
                        {idx + 1}
                      </span>
                      <p className="text-[10px] font-mono font-bold text-slate-500 mt-0.5">
                        {p.priorityScore}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-bold text-slate-900">{p.title}</p>
                      <p className="text-[11px] text-slate-500">
                        TA {p.year} · Proses: {p.businessProcess}
                      </p>
                      <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                        {p.auditUniverseCode && (
                          <div className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-semibold bg-sky-50 text-sky-900 border border-sky-200 rounded-md">
                            <Compass className="w-3 h-3 text-sky-700" />
                            <span>AU: {p.auditUniverseCode}</span>
                          </div>
                        )}
                        {(p.rkaSubCode || p.rkaCode) && (
                          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md">
                            <Wallet className="w-3 h-3 text-emerald-700" />
                            <span>
                              {p.rkaSubCode
                                ? `Sub-RKA ${p.rkaSubCode}${p.rkaCode ? ` (Induk ${p.rkaCode})` : ''}`
                                : `RKA ${p.rkaCode} (Legacy)`}
                              {p.rkaBudget ? ` · Rp ${p.rkaBudget.toLocaleString('id-ID')}` : ''}
                            </span>
                          </div>
                        )}
                      </div>
                      {p.manualOverrideReason && (
                        <p className="text-[10px] text-amber-700 italic mt-0.5">
                          * Override Kepala SPI: {p.manualOverrideReason}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-800">{p.unitName}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 text-[10px] font-semibold text-slate-700 bg-slate-100 rounded-md">
                        {p.auditType}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="font-bold text-slate-900">{formatPkptExecutionSchedule(p)}</span>
                      <p className="text-[11px] text-slate-400 tabular-nums">{p.estimatedDays} hari kerja</p>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-semibold rounded-md ${
                          p.status === 'Selesai'
                            ? 'bg-emerald-100 text-emerald-800'
                            : p.status === 'Berlangsung'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold rounded-md ${
                          p.approvalStatus === 'Disetujui'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-yellow-100 text-yellow-800'
                        }`}
                      >
                        {p.approvalStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5 flex-wrap">
                        {!isViewer && onNavigateToAssignment && (
                          <button
                            onClick={() => onNavigateToAssignment(p)}
                            className="flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md border border-emerald-300 transition-colors"
                            title="Terbitkan Surat Perintah Tugas (SPT) dari PKPT ini"
                          >
                            <CalendarCheck className="w-3 h-3 text-emerald-700" />
                            <span>Terbitkan SPT</span>
                          </button>
                        )}
                        {isKepalaSPI && (
                          <>
                            <button
                              onClick={() => openEditModal(p)}
                              className="p-1 text-slate-500 hover:text-emerald-700 rounded-md transition-colors"
                              title="Edit PKPT"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDelete(p.id)}
                              className="p-1 text-slate-500 hover:text-rose-600 rounded-md transition-colors"
                              title="Hapus PKPT"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Add / Edit PKPT */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-[#0d3824] to-[#105234] text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {editingPkpt ? 'Ubah Rencana Kerja PKPT' : 'Penyusunan Rencana Audit Tahunan (PKPT)'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-emerald-200 hover:text-white">✕</button>
            </div>

            <form onSubmit={handleSave} className="p-6 space-y-4 text-xs overflow-y-auto flex-1">
              {/* Referensi Objek Audit Universe (GIAS 2024 & BPKP) */}
              <div className="p-3.5 bg-sky-50/80 border border-sky-200 rounded-xl space-y-2">
                <label className="block font-bold text-sky-950 flex items-center gap-1.5">
                  <Compass className="w-4 h-4 text-sky-700" />
                  <span>Referensi Objek Audit Universe (GIAS 2024 &amp; Pedoman BPKP)</span>
                </label>
                <select
                  value={formAuditUniverseId}
                  onChange={(e) => handleSelectUniverseInModal(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-sky-300 rounded-lg font-medium text-slate-800"
                >
                  <option value="">-- Pilih Objek Audit Universe (Opsional, Praisi Otomatis) --</option>
                  {modalUniverseOptions.map((au) => (
                    <option key={au.id} value={au.id}>
                      [{au.code}] {au.entityName} — Skor {au.compositeScore}/100 ({au.riskTier})
                    </option>
                  ))}
                </select>
                {selectedUniverseObj && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-sky-950 pt-0.5">
                    <span className="font-bold">{selectedUniverseObj.riskTier}</span>
                    <span>·</span>
                    <span>Siklus: {selectedUniverseObj.recommendedFrequency}</span>
                    <span>·</span>
                    <span>Dasar: {selectedUniverseObj.regulatoryBasis}</span>
                  </div>
                )}
              </div>

              {/* Referensi Sub-Program Kerja RKA (Mempengaruhi Skor Prioritas) */}
              <div className="p-3.5 bg-emerald-50/80 border border-emerald-200 rounded-xl space-y-2">
                <label className="block font-bold text-emerald-950 flex items-center gap-1.5">
                  <Wallet className="w-4 h-4 text-emerald-700" />
                  <span>Referensi Sub-Program Kerja RKA (Ditarik dari Sub-Program, Bukan Pos Induk)</span>
                </label>
                <select
                  value={formRkaSubId}
                  onChange={(e) => handleSelectRkaSubInModal(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-lg font-medium text-slate-800"
                >
                  <option value="">-- Tidak Terkait Sub-Program RKA Spesifik (Hanya Basis Risiko) --</option>
                  {modalRkaSubGrouped.map((group) => {
                    const p = group.parent;
                    const entryLabel = RKA_ENTRY_TYPE_SHORT_LABELS[resolveRkaEntryType(p)].toUpperCase();
                    const groupLabel = p
                      ? `[${entryLabel}] ${p.code} — ${p.programName}`
                      : `Pos Induk ${group.subs[0]?.parentRkaCode || ''}`;
                    return (
                      <optgroup key={groupLabel} label={groupLabel}>
                        {group.subs.map((sub) => {
                          const subFlow = resolveSubEntryType(sub, p) === 'PENDAPATAN' ? 'Pendapatan' : 'Pengeluaran';
                          return (
                            <option key={sub.id} value={sub.id}>
                              [{sub.subCode}] [{subFlow}] {sub.programName} — Rp {(sub.allocatedBudget || 0).toLocaleString('id-ID')} ({sub.executionMonth})
                            </option>
                          );
                        })}
                      </optgroup>
                    );
                  })}
                </select>
                {!selectedRkaSubObj && editingPkpt?.rkaCode && (
                  <p className="text-[11px] text-amber-800 font-medium">
                    Catatan: Entri PKPT lama ini masih terhubung ke Pos Induk {editingPkpt.rkaCode}. Pilih Sub-Program Kerja di atas untuk memperbarui referensi.
                  </p>
                )}
                {selectedRkaSubObj && selectedRkaObj && (
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-emerald-900 pt-1">
                    <span>
                      Pos Induk: <strong>{selectedRkaObj.code} ({RKA_ENTRY_TYPE_SHORT_LABELS[resolveRkaEntryType(selectedRkaObj)]})</strong>
                    </span>
                    <span>·</span>
                    <span>
                      Sub: <strong>{resolveSubEntryType(selectedRkaSubObj, selectedRkaObj) === 'PENDAPATAN' ? 'Pendapatan' : 'Pengeluaran'}</strong>
                    </span>
                    <span>·</span>
                    <span>
                      Jadwal Sub: <strong>{selectedRkaSubObj.executionMonth}</strong>
                    </span>
                    <span>·</span>
                    <span>
                      Alokasi Sub: <strong className="font-mono">Rp {selectedRkaBudgetValue.toLocaleString('id-ID')}</strong>
                    </span>
                    <span>·</span>
                    <span>
                      Bobot RKA (40%): <strong className="font-mono">{selectedRkaWeight}/100</strong>
                    </span>
                    <span>·</span>
                    <span>
                      Skor Risiko Unit (60%): <strong className="font-mono">{formRiskScore}/25</strong>
                    </span>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Judul Kegiatan / Objek Audit</label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-emerald-600 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Pemilik Risiko / Auditee</label>
                  <select
                    value={formUnitId}
                    onChange={(e) => {
                      const uid = e.target.value;
                      setFormUnitId(uid);
                      const unitRisk = getUnitMaxRiskScore(uid, formYear);
                      setFormRiskScore(unitRisk);
                      setFormPriorityScore(
                        computeCompositePriorityScore(unitRisk, selectedRkaObj ? selectedRkaWeight : undefined)
                      );
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} ({u.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jenis Pemeriksaan</label>
                  <select
                    value={formAuditType}
                    onChange={(e) => setFormAuditType(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    {AUDIT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Proses Bisnis Terkait</label>
                <input
                  type="text"
                  required
                  value={formBusinessProcess}
                  onChange={(e) => setFormBusinessProcess(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tujuan Pemeriksaan</label>
                <textarea
                  rows={2}
                  required
                  value={formObjective}
                  onChange={(e) => setFormObjective(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ruang Lingkup Pemeriksaan</label>
                <textarea
                  rows={2}
                  required
                  value={formScope}
                  onChange={(e) => setFormScope(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tahun</label>
                  <input
                    type="number"
                    min={2020}
                    max={2100}
                    value={formYear}
                    onChange={(e) => setFormYear(parseInt(e.target.value, 10) || activeYear)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bulan Berjalan</label>
                  <select
                    value={formExecutionMonth}
                    onChange={(e) => {
                      const nextMonth = e.target.value;
                      setFormExecutionMonth(nextMonth);
                      setFormQuarter(getQuarterFromMonth(nextMonth, 'Q1'));
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                  >
                    {FISCAL_MONTHS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Estimasi Hari</label>
                  <input
                    type="number"
                    value={formEstimatedDays}
                    onChange={(e) => setFormEstimatedDays(parseInt(e.target.value, 10) || 0)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Skor Risiko (1-25)</label>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={formRiskScore}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10) || 1;
                      setFormRiskScore(val);
                      setFormPriorityScore(
                        computeCompositePriorityScore(val, selectedRkaObj ? selectedRkaWeight : undefined)
                      );
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Skor Prioritas</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={formPriorityScore}
                    onChange={(e) => setFormPriorityScore(parseInt(e.target.value, 10) || 0)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold text-emerald-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status Pelaksanaan</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                  >
                    <option value="Rencana">Rencana</option>
                    <option value="Berlangsung">Sedang Berlangsung</option>
                    <option value="Selesai">Selesai</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status Pengesahan Kepala SPI</label>
                  <select
                    value={formApprovalStatus}
                    onChange={(e) => setFormApprovalStatus(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                  >
                    <option value="Draft">Draft Usulan</option>
                    <option value="Disetujui">Disetujui Kepala SPI</option>
                    <option value="Ditolak">Ditolak</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Alasan Penyesuaian / Override Manual (Jika Ada)</label>
                <input
                  type="text"
                  value={formManualOverrideReason}
                  onChange={(e) => setFormManualOverrideReason(e.target.value)}
                  placeholder="Instruksi khusus Direktur / perubahan regulasi mendadak..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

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
                  className="px-4 py-2 font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg shadow-sm"
                >
                  Simpan Rencana PKPT
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Official Print Modal with Fitur Jabatan */}
      {isPrintModalOpen && (
        <DocumentPrintPreviewModal
          isOpen={isPrintModalOpen}
          onClose={() => setIsPrintModalOpen(false)}
          documentTitle="PROGRAM KERJA PENGAWASAN TAHUNAN (PKPT) BERBASIS RISIKO & RKA"
          documentSubtitle={`Tahun Anggaran ${selectedYear === 0 ? 'Multi Tahun' : selectedYear}`}
          documentNumber={`PKPT/SPI-PTS/${selectedYear === 0 ? activeYear : selectedYear}`}
          initialSignatory1Role="Kepala Satuan Pengawasan Intern"
          initialSignatory2Role="Direktur Perumda Air Minum Tirta Saiyo"
          defaultShowSignatory2={true}
        >
          {() => (
            <div className="space-y-5 text-xs font-serif leading-relaxed">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 grid grid-cols-3 gap-3 font-sans text-xs">
                <div>
                  <p className="text-slate-500">Tahun Anggaran:</p>
                  <p className="font-bold text-slate-900">{selectedYear === 0 ? 'Semua Tahun' : selectedYear}</p>
                </div>
                <div>
                  <p className="text-slate-500">Jumlah Penugasan Pengawasan:</p>
                  <p className="font-bold text-emerald-800">{filteredPkpt.length} Objek Pengawasan</p>
                </div>
                <div>
                  <p className="text-slate-500">Total Hari Kerja Pemeriksaan:</p>
                  <p className="font-bold text-slate-800">{filteredPkpt.reduce((a, b) => a + (b.estimatedDays || 0), 0)} Hari Pemeriksaan</p>
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="font-bold text-slate-900 font-sans uppercase tracking-wider text-xs border-b border-slate-300 pb-1">
                  Matriks Rencana Pengawasan Intern Berbasis Risiko & RKA:
                </h4>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px] border-collapse border border-slate-300 font-sans">
                    <thead>
                      <tr className="bg-slate-100 font-bold text-slate-800 border-b border-slate-300">
                        <th className="p-2 border border-slate-300 w-8 text-center">No</th>
                        <th className="p-2 border border-slate-300">Pemilik Risiko, Objek Pengawasan & Ref. RKA</th>
                        <th className="p-2 border border-slate-300 w-28">Jenis Audit</th>
                        <th className="p-2 border border-slate-300 w-16 text-center">Jadwal</th>
                        <th className="p-2 border border-slate-300 w-16 text-center">Durasi</th>
                        <th className="p-2 border border-slate-300 w-20 text-center">Skor Prioritas</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {filteredPkpt.map((p, idx) => (
                        <tr key={p.id}>
                          <td className="p-2 border border-slate-300 text-center font-bold">{idx + 1}</td>
                          <td className="p-2 border border-slate-300">
                            <p className="font-bold text-slate-900">{p.title}</p>
                            <p className="text-[10px] text-slate-600">
                              Unit: {p.unitName} · Proses: {p.businessProcess}
                            </p>
                            {p.auditUniverseCode && (
                              <p className="text-[10px] text-sky-900 font-semibold">
                                Ref Audit Universe: {p.auditUniverseCode}
                              </p>
                            )}
                            {(p.rkaSubCode || p.rkaCode) && (
                              <p className="text-[10px] text-emerald-800 font-semibold">
                                {p.rkaSubCode
                                  ? `Ref Sub-Program RKA: ${p.rkaSubCode}${p.rkaCode ? ` (Induk ${p.rkaCode})` : ''}`
                                  : `Ref RKA: ${p.rkaCode}`}{' '}
                                (Rp {(p.rkaBudget || 0).toLocaleString('id-ID')})
                              </p>
                            )}
                          </td>
                          <td className="p-2 border border-slate-300">{p.auditType}</td>
                          <td className="p-2 border border-slate-300 text-center font-bold text-emerald-800">{formatPkptExecutionSchedule(p)}</td>
                          <td className="p-2 border border-slate-300 text-center">{p.estimatedDays} Hari</td>
                          <td className="p-2 border border-slate-300 text-center font-mono font-bold text-slate-800">
                            {p.priorityScore}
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
