import React, { useMemo, useState, useEffect } from 'react';
import {
  doc,
  setDoc,
  deleteDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  Users,
  UserCheck,
  Plus,
  Search,
  Sparkles,
  Printer,
  Edit2,
  Trash2,
  ChevronLeft,
  Calendar,
  ClipboardCheck,
  Award,
  Sliders,
  CheckCircle2,
  AlertTriangle,
  FileText,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import {
  EmployeeKPICategory,
  KPIAccumulationType,
  KPIApprovalStatus,
  KPICascadeMethod,
  KPIEmployeeBehavioralScores,
  KPIEmployeeReview,
  KPIFrequency,
  KPIItem,
  KPIMeasurement,
  KPIPerspective,
  KPIPolarity,
  KPISettings,
  RKAItem,
  RiskRegister,
} from '../../types/audit';
import { AttendanceRecord, Employee } from '../../types/hr';
import { KPI_PERSPECTIVE_META } from '../../data/kpiStandards';
import {
  buildMonthlyScheduleFromAnnual,
  EMPLOYEE_KPI_ROLE_PACKS,
  EmployeeKPIRolePack,
  instantiateRolePackForEmployee,
  suggestRolePackForEmployee,
} from '../../data/employeeKpiTemplates';
import {
  calculateKPIAchievement,
  computeBehavioralAverage,
  DEFAULT_BEHAVIORAL_SCORES,
  EmployeeScorecardSummary,
  getLevelLabel,
  getPeriodLabel,
  getPolarityLabel,
  MONTH_SHORT_LABELS,
  resolveKpiPeriodTargets,
  roundNumber,
} from '../../lib/kpiAnalytics';

interface EmployeeKPIWorkspaceProps {
  selectedYear: number;
  periodType: 'Bulanan' | 'Triwulanan' | 'Tahunan';
  periodIndex: number;
  employees: Employee[];
  yearKpis: KPIItem[];
  measurements: KPIMeasurement[];
  employeeReviews: KPIEmployeeReview[];
  attendanceRecords: AttendanceRecord[];
  employeeScorecards: EmployeeScorecardSummary[];
  currentSettings: KPISettings;
  rkaItems: RKAItem[];
  risks: RiskRegister[];
  canManageStructure: boolean;
  canSubmitMeasurement: boolean;
  canVerifySpi: boolean;
  isEmployeeSelfOnly: boolean;
  currentUserName: string;
  currentUserRoleLabel: string;
  onShowToast: (msg: string) => void;
  onOpenPrintEmployeeReport: (employeeId: string) => void;
  onOpenPrintEmployeeContract: (employeeId: string) => void;
  onOpenVerifyMeasurement: (kpi: KPIItem, measurement: KPIMeasurement) => void;
}

type EmployeeDetailTab = 'indicators' | 'monthly_matrix' | 'behavior_coaching';

export const EmployeeKPIWorkspace: React.FC<EmployeeKPIWorkspaceProps> = ({
  selectedYear,
  periodType,
  periodIndex,
  employees,
  yearKpis,
  measurements,
  attendanceRecords,
  employeeScorecards,
  currentSettings,
  rkaItems,
  risks,
  canManageStructure,
  canSubmitMeasurement,
  canVerifySpi,
  isEmployeeSelfOnly,
  currentUserName,
  currentUserRoleLabel,
  onShowToast,
  onOpenPrintEmployeeReport,
  onOpenPrintEmployeeContract,
  onOpenVerifyMeasurement,
}) => {
  // Roster Filters
  const [searchEmp, setSearchEmp] = useState('');
  const [filterEmpUnit, setFilterEmpUnit] = useState('ALL');
  const [filterEmpStatus, setFilterEmpStatus] = useState<'ALL' | 'HAS_KPI' | 'NO_KPI' | 'WEIGHT_INVALID'>('ALL');
  const [filterEmpPredicate, setFilterEmpPredicate] = useState<string>('ALL');

  // Selected Employee Detail View
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<EmployeeDetailTab>('indicators');
  const [expandedKpiId, setExpandedKpiId] = useState<string | null>(null);

  // Modals
  const [isEmpKpiModalOpen, setIsEmpKpiModalOpen] = useState(false);
  const [editingEmpKpi, setEditingEmpKpi] = useState<KPIItem | null>(null);
  const [isPackModalOpen, setIsPackModalOpen] = useState(false);
  const [selectedPackId, setSelectedPackId] = useState<string>('');
  const [packReplaceExisting, setPackReplaceExisting] = useState(false);
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [batchUnitFilter, setBatchUnitFilter] = useState('ALL');
  const [isBusy, setIsBusy] = useState(false);
  const [confirmDeleteKpi, setConfirmDeleteKpi] = useState<KPIItem | null>(null);

  // Monthly / Period Quick Measurement Modal
  const [measureTarget, setMeasureTarget] = useState<{
    kpi: KPIItem;
    mPeriodType: 'Bulanan' | 'Triwulanan' | 'Tahunan';
    mPeriodIndex: number;
    existing?: KPIMeasurement;
  } | null>(null);
  const [mRealVal, setMRealVal] = useState<number>(0);
  const [mNote, setMNote] = useState('');
  const [mUrl, setMUrl] = useState('');

  // Form states for Individual Employee KPI
  const [fCode, setFCode] = useState('');
  const [fCategory, setFCategory] = useState<EmployeeKPICategory>('Cascading Korporat');
  const [fPerspective, setFPerspective] = useState<KPIPerspective>('Operasional');
  const [fParentId, setFParentId] = useState('');
  const [fCascadeMethod, setFCascadeMethod] = useState<KPICascadeMethod>('Contributory (Kontribusi)');
  const [fObjective, setFObjective] = useState('');
  const [fName, setFName] = useState('');
  const [fIndicatorType, setFIndicatorType] = useState<'Lagging (Hasil)' | 'Leading (Penggerak)'>('Leading (Penggerak)');
  const [fPolarity, setFPolarity] = useState<KPIPolarity>('MAXIMIZE');
  const [fAccumulation, setFAccumulation] = useState<KPIAccumulationType>('AVERAGE');
  const [fUnitMeasure, setFUnitMeasure] = useState('%');
  const [fBaseline, setFBaseline] = useState<number>(80);
  const [fTarget, setFTarget] = useState<number>(95);
  const [fRangeMin, setFRangeMin] = useState<number>(6.5);
  const [fRangeMax, setFRangeMax] = useState<number>(8.5);
  const [fZeroPenalty, setFZeroPenalty] = useState<number>(25);
  const [fWeight, setFWeight] = useState<number>(20);
  const [fCapMax, setFCapMax] = useState<number>(currentSettings.defaultCapMaxPct || 120);
  const [fFloorMin, setFFloorMin] = useState<number>(currentSettings.defaultFloorMinPct || 0);
  const [fIsGating, setFIsGating] = useState<boolean>(false);
  const [fGatingThreshold, setFGatingThreshold] = useState<number>(95);
  const [fDefinition, setFDefinition] = useState('');
  const [fFormula, setFFormula] = useState('');
  const [fDataSource, setFDataSource] = useState('');
  const [fFrequency, setFFrequency] = useState<KPIFrequency>('Bulanan');
  const [fEvidenceRequired, setFEvidenceRequired] = useState('');
  const [fEvaluatorName, setFEvaluatorName] = useState('');
  const [fLinkedRka, setFLinkedRka] = useState('');
  const [fLinkedRisk, setFLinkedRisk] = useState('');
  const [fApprovalStatus, setFApprovalStatus] = useState<KPIApprovalStatus>('Disahkan Kontrak Kinerja');
  const [fUseMonthlySchedule, setFUseMonthlySchedule] = useState<boolean>(true);
  const [fMonthlyTargets, setFMonthlyTargets] = useState<Record<number, number>>(() =>
    buildMonthlyScheduleFromAnnual(95, 'AVERAGE')
  );

  // Behavior & Coaching Review Form State
  const [bScores, setBScores] = useState<KPIEmployeeBehavioralScores>(DEFAULT_BEHAVIORAL_SCORES);
  const [bEvaluatorName, setBEvaluatorName] = useState('');
  const [bEvaluatorRole, setBEvaluatorRole] = useState('');
  const [bCoachingNote, setBCoachingNote] = useState('');
  const [bDevPlan, setBDevPlan] = useState('');
  const [bReflection, setBReflection] = useState('');
  const [bStatus, setBStatus] = useState<KPIEmployeeReview['reviewStatus']>('Dinilai Atasan');

  // Auto-select sole employee for KARYAWAN self-service mode
  useEffect(() => {
    if (isEmployeeSelfOnly && employeeScorecards.length === 1 && !selectedEmployeeId) {
      setSelectedEmployeeId(employeeScorecards[0].employee.id);
    }
  }, [isEmployeeSelfOnly, employeeScorecards, selectedEmployeeId]);

  const selectedScorecard = useMemo(
    () => employeeScorecards.find((s) => s.employee.id === selectedEmployeeId) || null,
    [employeeScorecards, selectedEmployeeId]
  );

  // Sync Behavioral Review form when selected employee or period changes
  useEffect(() => {
    if (!selectedScorecard) return;
    const rev = selectedScorecard.review;
    if (rev) {
      setBScores(rev.behavioralScores);
      setBEvaluatorName(rev.evaluatorName || currentUserName);
      setBEvaluatorRole(rev.evaluatorRole || currentUserRoleLabel);
      setBCoachingNote(rev.supervisorCoachingNote || '');
      setBDevPlan(rev.employeeDevelopmentPlan || '');
      setBReflection(rev.employeeReflection || '');
      setBStatus(rev.reviewStatus || 'Dinilai Atasan');
    } else {
      setBScores({
        ...DEFAULT_BEHAVIORAL_SCORES,
        disiplinKehadiran:
          selectedScorecard.attendanceDisciplinePct !== undefined
            ? roundNumber(selectedScorecard.attendanceDisciplinePct, 0)
            : DEFAULT_BEHAVIORAL_SCORES.disiplinKehadiran,
      });
      setBEvaluatorName(currentUserName);
      setBEvaluatorRole(currentUserRoleLabel);
      setBCoachingNote('');
      setBDevPlan('');
      setBReflection('');
      setBStatus('Draft');
    }
  }, [selectedScorecard?.employee.id, selectedScorecard?.review?.id, periodType, periodIndex, selectedYear]);

  // Distinct unit options
  const unitOptions = useMemo(() => {
    const set = new Set<string>();
    employees.forEach((e) => {
      if (e.unitName) set.add(e.unitName);
    });
    return Array.from(set).sort();
  }, [employees]);

  // Summary KPIs across all employees
  const rosterAnalytics = useMemo(() => {
    const totalEmployees = employeeScorecards.length;
    const withKpi = employeeScorecards.filter((s) => s.kpiCount > 0);
    const validWeight = employeeScorecards.filter((s) => s.weightStatus === 'VALID');
    const invalidWeight = employeeScorecards.filter(
      (s) => s.weightStatus === 'KURANG' || s.weightStatus === 'LEBIH'
    );
    const scored = employeeScorecards.filter((s) => s.measuredCount > 0);
    const avgScore =
      scored.length > 0
        ? roundNumber(scored.reduce((acc, s) => acc + s.finalScore, 0) / scored.length, 2)
        : 0;

    const totalIndKpis = employeeScorecards.reduce((s, e) => s + e.kpiCount, 0);
    const totalIndMeasured = employeeScorecards.reduce((s, e) => s + e.measuredCount, 0);
    const totalIndVerified = employeeScorecards.reduce((s, e) => s + e.verifiedCount, 0);

    const predicateCounts = { 'A+': 0, A: 0, B: 0, C: 0, D: 0 };
    scored.forEach((s) => {
      predicateCounts[s.predicate.code] += 1;
    });

    return {
      totalEmployees,
      withKpiCount: withKpi.length,
      withoutKpiCount: totalEmployees - withKpi.length,
      coveragePct: totalEmployees > 0 ? Math.round((withKpi.length / totalEmployees) * 100) : 0,
      validWeightCount: validWeight.length,
      invalidWeightCount: invalidWeight.length,
      avgScore,
      scoredCount: scored.length,
      totalIndKpis,
      totalIndMeasured,
      totalIndVerified,
      predicateCounts,
    };
  }, [employeeScorecards]);

  const filteredScorecards = useMemo(() => {
    const q = searchEmp.trim().toLowerCase();
    return employeeScorecards.filter((s) => {
      const matchesQ =
        !q ||
        s.employee.fullName.toLowerCase().includes(q) ||
        (s.employee.nip || '').toLowerCase().includes(q) ||
        (s.employee.position || '').toLowerCase().includes(q) ||
        (s.employee.unitName || '').toLowerCase().includes(q);
      const matchesUnit = filterEmpUnit === 'ALL' || s.employee.unitName === filterEmpUnit;
      const matchesStatus =
        filterEmpStatus === 'ALL' ||
        (filterEmpStatus === 'HAS_KPI' && s.kpiCount > 0) ||
        (filterEmpStatus === 'NO_KPI' && s.kpiCount === 0) ||
        (filterEmpStatus === 'WEIGHT_INVALID' &&
          (s.weightStatus === 'KURANG' || s.weightStatus === 'LEBIH'));
      const matchesPred =
        filterEmpPredicate === 'ALL' ||
        (s.measuredCount > 0 && s.predicate.code === filterEmpPredicate);
      return matchesQ && matchesUnit && matchesStatus && matchesPred;
    });
  }, [employeeScorecards, searchEmp, filterEmpUnit, filterEmpStatus, filterEmpPredicate]);

  // Parent cascade options (L1 - L4)
  const cascadeParents = useMemo(
    () =>
      yearKpis
        .filter((k) => k.level <= 4)
        .sort((a, b) => a.level - b.level || a.code.localeCompare(b.code)),
    [yearKpis]
  );

  const canManageEmployeeKpis = canManageStructure || (!isEmployeeSelfOnly && canSubmitMeasurement);

  // Handlers
  const openAddEmployeeKpi = (emp: Employee) => {
    const existingKpis = yearKpis.filter((k) => k.employeeId === emp.id);
    const currentWeight = existingKpis.reduce((s, k) => s + (k.weight || 0), 0);
    const remainingWeight = Math.max(5, roundNumber(100 - currentWeight, 2));
    const nipSlug =
      (emp.nip || emp.id)
        .replace(/[^a-zA-Z0-9]/g, '')
        .slice(-4)
        .toUpperCase() || 'EMP';

    setEditingEmpKpi(null);
    setFCode(`KPI-${nipSlug}-${String(existingKpis.length + 1).padStart(2, '0')}`);
    setFCategory('Cascading Korporat');
    setFPerspective('Operasional');
    setFParentId('');
    setFCascadeMethod('Contributory (Kontribusi)');
    setFObjective('');
    setFName('');
    setFIndicatorType('Leading (Penggerak)');
    setFPolarity('MAXIMIZE');
    setFAccumulation('AVERAGE');
    setFUnitMeasure('%');
    setFBaseline(80);
    setFTarget(95);
    setFRangeMin(6.5);
    setFRangeMax(8.5);
    setFZeroPenalty(25);
    setFWeight(remainingWeight > 100 ? 20 : remainingWeight);
    setFCapMax(currentSettings.defaultCapMaxPct || 120);
    setFFloorMin(currentSettings.defaultFloorMinPct || 0);
    setFIsGating(false);
    setFGatingThreshold(95);
    setFDefinition('');
    setFFormula('(Realisasi Aktual / Target Periode) × 100%');
    setFDataSource('');
    setFFrequency('Bulanan');
    setFEvidenceRequired('');
    setFEvaluatorName(currentUserName);
    setFLinkedRka('');
    setFLinkedRisk('');
    setFApprovalStatus('Disahkan Kontrak Kinerja');
    setFUseMonthlySchedule(true);
    setFMonthlyTargets(buildMonthlyScheduleFromAnnual(95, 'AVERAGE'));
    setIsEmpKpiModalOpen(true);
  };

  const openEditEmployeeKpi = (k: KPIItem) => {
    setEditingEmpKpi(k);
    setFCode(k.code);
    setFCategory(k.employeeCategory || 'Tugas Pokok Jabatan');
    setFPerspective(k.perspective);
    setFParentId(k.parentKpiId || '');
    setFCascadeMethod(k.cascadeMethod);
    setFObjective(k.strategicObjective);
    setFName(k.name);
    setFIndicatorType(k.indicatorType);
    setFPolarity(k.polarity);
    setFAccumulation(k.accumulationType);
    setFUnitMeasure(k.unitMeasurement);
    setFBaseline(k.baselineValue);
    setFTarget(k.targetValue);
    setFRangeMin(k.rangeMin ?? 6.5);
    setFRangeMax(k.rangeMax ?? 8.5);
    setFZeroPenalty(k.zeroPenaltyStep ?? 25);
    setFWeight(k.weight);
    setFCapMax(k.capMaxPct || currentSettings.defaultCapMaxPct || 120);
    setFFloorMin(k.floorMinPct ?? currentSettings.defaultFloorMinPct ?? 0);
    setFIsGating(Boolean(k.isGating));
    setFGatingThreshold(k.gatingThresholdPct ?? 95);
    setFDefinition(k.operationalDefinition);
    setFFormula(k.formula);
    setFDataSource(k.dataSource);
    setFFrequency(k.frequency);
    setFEvidenceRequired(k.evidenceRequired);
    setFEvaluatorName(k.evaluatorName || currentUserName);
    setFLinkedRka(k.linkedRkaCode || '');
    setFLinkedRisk(k.linkedRiskCode || '');
    setFApprovalStatus(k.approvalStatus);
    const hasMT = Boolean(k.monthlyTargets && Object.keys(k.monthlyTargets).length > 0);
    setFUseMonthlySchedule(hasMT);
    setFMonthlyTargets(
      hasMT && k.monthlyTargets
        ? { ...k.monthlyTargets }
        : buildMonthlyScheduleFromAnnual(k.targetValue, k.accumulationType)
    );
    setIsEmpKpiModalOpen(true);
  };

  const handleSaveEmployeeKpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedScorecard || !canManageEmployeeKpis) return;
    const emp = selectedScorecard.employee;
    const parentObj = cascadeParents.find((p) => p.id === fParentId);
    const now = new Date().toISOString();
    const id = editingEmpKpi?.id || `kpi-${selectedYear}-emp-${emp.id}-${Date.now()}`;

    const sanitizedMonthly: Record<number, number> = {};
    if (fUseMonthlySchedule) {
      for (let m = 1; m <= 12; m++) {
        sanitizedMonthly[m] = Number(fMonthlyTargets[m]) || 0;
      }
    }

    const payload: KPIItem = {
      id,
      code: fCode.trim(),
      year: selectedYear,
      perspective: fPerspective,
      strategicObjective: fObjective.trim(),
      name: fName.trim(),
      indicatorType: fIndicatorType,
      level: 5,
      ...(parentObj ? { parentKpiId: parentObj.id, parentKpiCode: parentObj.code } : {}),
      cascadeMethod: fCascadeMethod,
      unitId: emp.unitId,
      unitName: emp.unitName || 'Umum',
      ownerRole: emp.position || 'Pegawai',
      picName: emp.fullName,
      employeeId: emp.id,
      employeeNip: emp.nip,
      employeeName: emp.fullName,
      employeePosition: emp.position,
      employeeCategory: fCategory,
      evaluatorName: fEvaluatorName.trim() || currentUserName,
      ...(fUseMonthlySchedule ? { monthlyTargets: sanitizedMonthly } : {}),
      operationalDefinition: fDefinition.trim(),
      formula: fFormula.trim(),
      unitMeasurement: fUnitMeasure.trim() || '%',
      polarity: fPolarity,
      accumulationType: fAccumulation,
      baselineValue: Number(fBaseline) || 0,
      targetValue: Number(fTarget) || 0,
      ...(fPolarity === 'STABILIZE'
        ? { rangeMin: Number(fRangeMin) || 0, rangeMax: Number(fRangeMax) || 0 }
        : {}),
      ...(fPolarity === 'ZERO_TARGET'
        ? { zeroPenaltyStep: Number(fZeroPenalty) || 25 }
        : {}),
      weight: Number(fWeight) || 0,
      capMaxPct: Number(fCapMax) || 120,
      floorMinPct: Number(fFloorMin) || 0,
      isGating: fIsGating,
      ...(fIsGating ? { gatingThresholdPct: Number(fGatingThreshold) || 95 } : {}),
      dataSource: fDataSource.trim(),
      frequency: fFrequency,
      evidenceRequired: fEvidenceRequired.trim(),
      targetBasisNote: `KPI Individu ${emp.fullName} (${emp.position})`,
      linkedRkaCode: fLinkedRka.trim(),
      linkedRiskCode: fLinkedRisk.trim(),
      approvalStatus: fApprovalStatus,
      ...(fApprovalStatus === 'Disahkan Kontrak Kinerja'
        ? {
            approvedBy: editingEmpKpi?.approvedBy || fEvaluatorName.trim() || currentUserName,
            approvedAt: editingEmpKpi?.approvedAt || now,
          }
        : {}),
      createdBy: editingEmpKpi?.createdBy || currentUserName,
      createdAt: editingEmpKpi?.createdAt || now,
      updatedAt: now,
    };

    try {
      await setDoc(doc(db, 'kpi_items', id), payload);
      setIsEmpKpiModalOpen(false);
      onShowToast(
        editingEmpKpi
          ? `KPI Individu ${payload.code} untuk ${emp.fullName} berhasil diperbarui.`
          : `KPI Individu ${payload.code} untuk ${emp.fullName} berhasil ditambahkan.`
      );
    } catch (err) {
      console.error('Error saving employee KPI:', err);
      onShowToast('Gagal menyimpan KPI Individu karyawan. Periksa koneksi Firestore.');
    }
  };

  const handleConfirmDeleteKpi = async () => {
    if (!confirmDeleteKpi || !canManageEmployeeKpis) return;
    try {
      await deleteDoc(doc(db, 'kpi_items', confirmDeleteKpi.id));
      onShowToast(`KPI ${confirmDeleteKpi.code} berhasil dihapus.`);
      setConfirmDeleteKpi(null);
    } catch (err) {
      console.error('Error deleting employee KPI:', err);
      onShowToast('Gagal menghapus indikator KPI.');
    }
  };

  const handleNormalizeEmployeeWeights = async () => {
    if (!selectedScorecard || !canManageEmployeeKpis) return;
    const list = selectedScorecard.kpis.map((x) => x.kpi);
    if (list.length === 0) return;
    const total = list.reduce((s, k) => s + (k.weight || 0), 0);
    if (total <= 0) return;

    setIsBusy(true);
    try {
      const batch = writeBatch(db);
      let running = 0;
      const now = new Date().toISOString();
      list.forEach((k, idx) => {
        const newWeight =
          idx < list.length - 1
            ? roundNumber(((k.weight || 0) / total) * 100, 2)
            : roundNumber(100 - running, 2);
        running += newWeight;
        batch.update(doc(db, 'kpi_items', k.id), {
          weight: newWeight,
          updatedAt: now,
        });
      });
      await batch.commit();
      onShowToast(`Bobot ${list.length} KPI milik ${selectedScorecard.employee.fullName} dinormalisasi tepat menjadi 100%.`);
    } catch (err) {
      console.error('Error normalizing weights:', err);
      onShowToast('Gagal menormalisasi bobot KPI.');
    } finally {
      setIsBusy(false);
    }
  };

  const openPackModalForEmployee = (emp: Employee) => {
    const suggested = suggestRolePackForEmployee(emp);
    setSelectedPackId(suggested.id);
    setPackReplaceExisting(false);
    setIsPackModalOpen(true);
  };

  const handleApplyPackToSelectedEmployee = async () => {
    if (!selectedScorecard || !canManageEmployeeKpis) return;
    const pack = EMPLOYEE_KPI_ROLE_PACKS.find((p) => p.id === selectedPackId);
    if (!pack) return;
    const emp = selectedScorecard.employee;

    setIsBusy(true);
    try {
      const batch = writeBatch(db);
      if (packReplaceExisting) {
        selectedScorecard.kpis.forEach((item) => {
          batch.delete(doc(db, 'kpi_items', item.kpi.id));
        });
      }
      const generated = instantiateRolePackForEmployee({
        employee: emp,
        pack,
        year: selectedYear,
        existingYearKpis: yearKpis,
        evaluatorName: currentUserName,
        createdBy: currentUserName,
        defaultCapMaxPct: currentSettings.defaultCapMaxPct,
        defaultFloorMinPct: currentSettings.defaultFloorMinPct,
      });
      generated.forEach((item) => {
        batch.set(doc(db, 'kpi_items', item.id), item);
      });
      await batch.commit();
      setIsPackModalOpen(false);
      onShowToast(
        `${generated.length} indikator KPI (${pack.title}, total bobot 100%) berhasil diterapkan untuk ${emp.fullName}.`
      );
    } catch (err) {
      console.error('Error applying employee KPI pack:', err);
      onShowToast('Gagal menerapkan template KPI jabatan.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleBatchGenerateMissingKpis = async () => {
    if (!canManageEmployeeKpis) return;
    const targets = employeeScorecards
      .filter((s) => s.kpiCount === 0)
      .filter((s) => batchUnitFilter === 'ALL' || s.employee.unitName === batchUnitFilter);

    if (targets.length === 0) {
      onShowToast('Semua karyawan pada cakupan terpilih sudah memiliki KPI individu.');
      setIsBatchModalOpen(false);
      return;
    }

    setIsBusy(true);
    try {
      // Chunk writes in batches of <= 400 operations (Firestore limit 500/batch)
      const allToWrite: KPIItem[] = [];
      targets.forEach((s) => {
        const pack: EmployeeKPIRolePack = suggestRolePackForEmployee(s.employee);
        const items = instantiateRolePackForEmployee({
          employee: s.employee,
          pack,
          year: selectedYear,
          existingYearKpis: yearKpis,
          evaluatorName: currentUserName,
          createdBy: currentUserName,
          defaultCapMaxPct: currentSettings.defaultCapMaxPct,
          defaultFloorMinPct: currentSettings.defaultFloorMinPct,
        });
        allToWrite.push(...items);
      });

      for (let i = 0; i < allToWrite.length; i += 400) {
        const chunk = allToWrite.slice(i, i + 400);
        const batch = writeBatch(db);
        chunk.forEach((item) => {
          batch.set(doc(db, 'kpi_items', item.id), item);
        });
        await batch.commit();
      }

      setIsBatchModalOpen(false);
      onShowToast(
        `Berhasil menyusun ${allToWrite.length} indikator KPI individu (100% berbobot) untuk ${targets.length} karyawan.`
      );
    } catch (err) {
      console.error('Error batch generating employee KPIs:', err);
      onShowToast('Gagal melakukan generate massal KPI karyawan.');
    } finally {
      setIsBusy(false);
    }
  };

  // Measurement modal handlers
  const openQuickMeasurement = (
    kpi: KPIItem,
    mPeriodType: 'Bulanan' | 'Triwulanan' | 'Tahunan',
    mPeriodIndex: number
  ) => {
    const existing = measurements.find(
      (m) =>
        m.kpiId === kpi.id &&
        m.year === selectedYear &&
        m.periodType === mPeriodType &&
        m.periodIndex === mPeriodIndex
    );
    const { periodTarget } = resolveKpiPeriodTargets(kpi, mPeriodType, mPeriodIndex, currentSettings);
    setMeasureTarget({ kpi, mPeriodType, mPeriodIndex, existing });
    setMRealVal(existing?.realizationValue ?? periodTarget);
    setMNote(existing?.evidenceNote || '');
    setMUrl(existing?.evidenceUrl || '');
  };

  const handleSaveQuickMeasurement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!measureTarget || !canSubmitMeasurement) return;
    const { kpi, mPeriodType, mPeriodIndex, existing } = measureTarget;
    const { periodTarget } = resolveKpiPeriodTargets(kpi, mPeriodType, mPeriodIndex, currentSettings);
    const calc = calculateKPIAchievement(kpi, Number(mRealVal), currentSettings, periodTarget);
    const measId = existing?.id || `meas-${kpi.id}-${mPeriodType}-${mPeriodIndex}`;
    const now = new Date().toISOString();

    let formattedUrl = mUrl.trim();
    if (formattedUrl && !formattedUrl.startsWith('http://') && !formattedUrl.startsWith('https://')) {
      formattedUrl = 'https://' + formattedUrl;
    }

    const payload: KPIMeasurement = {
      ...(existing || {}),
      id: measId,
      kpiId: kpi.id,
      kpiCode: kpi.code,
      ...(kpi.employeeId ? { employeeId: kpi.employeeId } : {}),
      year: selectedYear,
      periodType: mPeriodType,
      periodIndex: mPeriodIndex,
      periodLabel: getPeriodLabel(mPeriodType, mPeriodIndex, selectedYear),
      realizationValue: Number(mRealVal),
      periodTargetValue: periodTarget,
      rawAchievementPct: calc.rawAchievementPct,
      cappedAchievementPct: calc.cappedAchievementPct,
      weightedScore: calc.weightedScore,
      trafficLight: calc.trafficLight,
      evidenceNote: mNote.trim(),
      ...(formattedUrl ? { evidenceUrl: formattedUrl } : {}),
      submittedBy: currentUserName,
      submittedAt: now,
      spiVerificationStatus: existing?.spiVerificationStatus || 'Belum Diverifikasi',
      updatedAt: now,
    };

    try {
      await setDoc(doc(db, 'kpi_measurements', measId), payload);
      setMeasureTarget(null);
      onShowToast(`Realisasi ${kpi.code} (${payload.periodLabel}) berhasil disimpan.`);
    } catch (err) {
      console.error('Error saving employee measurement:', err);
      onShowToast('Gagal menyimpan realisasi KPI.');
    }
  };

  // Sync Attendance Discipline from hr_attendance_records
  const handleSyncAttendanceScore = () => {
    if (!selectedScorecard) return;
    const emp = selectedScorecard.employee;
    const empAtt = attendanceRecords.filter((r) => {
      if (r.employeeId !== emp.id || r.year !== selectedYear) return false;
      if (periodType === 'Bulanan') return r.month <= periodIndex;
      if (periodType === 'Triwulanan') return r.month <= periodIndex * 3;
      return true;
    });

    if (empAtt.length === 0) {
      onShowToast(`Belum ada rekaman absensi GPS untuk ${emp.fullName} pada periode ini.`);
      return;
    }

    const onTimeOrDl = empAtt.filter((r) => r.status === 'HADIR' || r.status === 'DINAS_LUAR').length;
    const lateCount = empAtt.filter(
      (r) =>
        r.status === 'TERLAMBAT' ||
        r.status === 'PULANG_CEPAT' ||
        r.status === 'TERLAMBAT_PULANG_CEPAT'
    ).length;
    const alfaCount = empAtt.filter((r) => r.status === 'ALFA').length;
    const weightedPoints = onTimeOrDl * 1 + lateCount * 0.8 + (empAtt.length - onTimeOrDl - lateCount - alfaCount) * 0.9;
    const pct = roundNumber(Math.max(0, Math.min(100, (weightedPoints / empAtt.length) * 100)), 1);

    setBScores((prev) => ({ ...prev, disiplinKehadiran: pct }));
    onShowToast(
      `Disiplin Absensi ${emp.fullName} disinkronkan: ${pct}% (dari ${empAtt.length} hari tercatat).`
    );
  };

  const handleSaveBehavioralReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedScorecard) return;
    const emp = selectedScorecard.employee;
    const avg = computeBehavioralAverage(bScores);
    const id = `emp-rev-${emp.id}-${selectedYear}-${periodType}-${periodIndex}`;
    const now = new Date().toISOString();

    const payload: KPIEmployeeReview = {
      id,
      employeeId: emp.id,
      employeeNip: emp.nip,
      employeeName: emp.fullName,
      employeePosition: emp.position,
      unitId: emp.unitId,
      unitName: emp.unitName,
      year: selectedYear,
      periodType,
      periodIndex,
      periodLabel: getPeriodLabel(periodType, periodIndex, selectedYear),
      behavioralScores: bScores,
      behavioralAvgScore: avg,
      ...(selectedScorecard.attendanceDisciplinePct !== undefined
        ? { attendanceSyncedPct: selectedScorecard.attendanceDisciplinePct }
        : {}),
      evaluatorName: bEvaluatorName.trim() || currentUserName,
      evaluatorRole: bEvaluatorRole.trim() || currentUserRoleLabel,
      supervisorCoachingNote: bCoachingNote.trim(),
      employeeDevelopmentPlan: bDevPlan.trim(),
      employeeReflection: bReflection.trim(),
      reviewStatus: bStatus,
      ...(bStatus === 'Disetujui Pegawai & Final' ? { approvedAt: now } : {}),
      updatedBy: currentUserName,
      updatedAt: now,
    };

    try {
      await setDoc(doc(db, 'kpi_employee_reviews', id), payload);
      onShowToast(
        `Evaluasi Perilaku BerAKHLAK & Coaching untuk ${emp.fullName} (Skor ${avg.toFixed(2)}) berhasil disimpan.`
      );
    } catch (err) {
      console.error('Error saving employee behavioral review:', err);
      onShowToast('Gagal menyimpan evaluasi perilaku karyawan.');
    }
  };

  const renderTrafficBadgeText = (tl?: 'HIJAU' | 'KUNING' | 'MERAH') => {
    if (!tl) return <span className="text-slate-400">Belum Diukur</span>;
    if (tl === 'HIJAU') return <span className="font-semibold text-emerald-700">Hijau · Tercapai</span>;
    if (tl === 'KUNING') return <span className="font-semibold text-amber-700">Kuning · Perhatian</span>;
    return <span className="font-semibold text-rose-700">Merah · Kritis</span>;
  };

  const renderPredicateText = (code: string, label: string, measured: boolean) => {
    if (!measured) return <span className="text-slate-400">Belum Dinilai</span>;
    const color =
      code === 'A+' || code === 'A'
        ? 'text-emerald-700'
        : code === 'B'
        ? 'text-sky-700'
        : code === 'C'
        ? 'text-amber-700'
        : 'text-rose-700';
    return (
      <span className={`font-bold ${color}`}>
        {code} · {label}
      </span>
    );
  };

  // =========================================================================
  // RENDER: DETAIL KARTU KINERJA KARYAWAN TERPILIH
  // =========================================================================
  if (selectedScorecard) {
    const emp = selectedScorecard.employee;
    const monthlyMeasurementMap = new Map<string, KPIMeasurement>();
    measurements
      .filter((m) => m.year === selectedYear && m.periodType === 'Bulanan')
      .forEach((m) => {
        monthlyMeasurementMap.set(`${m.kpiId}_${m.periodIndex}`, m);
      });

    // Monthly composite score totals (Jan - Des)
    const monthlyTotals = Array.from({ length: 12 }, (_, idx) => {
      const mNum = idx + 1;
      let weightedSum = 0;
      let count = 0;
      selectedScorecard.kpis.forEach(({ kpi }) => {
        const mm = monthlyMeasurementMap.get(`${kpi.id}_${mNum}`);
        if (mm) {
          const { periodTarget } = resolveKpiPeriodTargets(kpi, 'Bulanan', mNum, currentSettings);
          const c = calculateKPIAchievement(kpi, mm.realizationValue, currentSettings, periodTarget);
          weightedSum += c.weightedScore;
          count += 1;
        }
      });
      return { month: mNum, score: roundNumber(weightedSum, 2), count };
    });

    const liveBehaviorAvg = computeBehavioralAverage(bScores);

    return (
      <div className="space-y-5">
        {/* Top Breadcrumb & Quick Employee Switcher */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {!isEmployeeSelfOnly && (
              <button
                type="button"
                onClick={() => setSelectedEmployeeId(null)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Daftar Karyawan</span>
              </button>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-mono font-semibold text-slate-800">{emp.nip || 'Tanpa NIP'}</span>
                <span aria-hidden="true">·</span>
                <span>{emp.position}</span>
                <span aria-hidden="true">·</span>
                <span>{emp.unitName}</span>
                <span aria-hidden="true">·</span>
                <span>{emp.employmentStatus}</span>
              </div>
              <h3 className="text-base font-bold text-slate-900 mt-0.5">{emp.fullName}</h3>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!isEmployeeSelfOnly && employeeScorecards.length > 1 && (
              <select
                value={emp.id}
                onChange={(e) => setSelectedEmployeeId(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-medium bg-slate-50 border border-slate-300 rounded-lg text-slate-800 max-w-[220px]"
                aria-label="Pindah cepat karyawan"
              >
                {employeeScorecards.map((sc) => (
                  <option key={sc.employee.id} value={sc.employee.id}>
                    {sc.employee.fullName} ({sc.kpiCount} KPI)
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => onOpenPrintEmployeeContract(emp.id)}
              disabled={selectedScorecard.kpiCount === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-emerald-700" />
              <span>Cetak Kontrak KPI</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenPrintEmployeeReport(emp.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak Rapor Lengkap</span>
            </button>
          </div>
        </div>

        {/* 4-Column Composite Score Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
            <p className="text-xs font-medium text-slate-500">
              Skor Akhir Kinerja ({getPeriodLabel(periodType, periodIndex, selectedYear)})
            </p>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                {selectedScorecard.measuredCount > 0 || selectedScorecard.review
                  ? selectedScorecard.finalScore.toFixed(2)
                  : '0.00'}
              </span>
              <span className="text-xs">
                {renderPredicateText(
                  selectedScorecard.predicate.code,
                  selectedScorecard.predicate.label,
                  selectedScorecard.measuredCount > 0 || Boolean(selectedScorecard.review)
                )}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Indeks Kinerja (IK):{' '}
              <strong className="font-mono tabular-nums text-slate-800">
                {selectedScorecard.measuredCount > 0 ? selectedScorecard.predicate.performanceIndex.toFixed(2) : '—'}
              </strong>{' '}
              · Mode:{' '}
              {selectedScorecard.scoringMode === 'COMPOSITE_STANDARD' ? 'Komposit Baku' : 'Murni 100% IKU'}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
            <p className="text-xs font-medium text-slate-500">
              Komponen 1 · KPI Individu ({selectedScorecard.weightsUsed.individualPct}%)
            </p>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                {selectedScorecard.individualEffectiveScore.toFixed(2)}
              </span>
              <span
                className={`text-xs font-semibold ${
                  selectedScorecard.weightStatus === 'VALID'
                    ? 'text-emerald-700'
                    : 'text-amber-700'
                }`}
              >
                Bobot {selectedScorecard.totalConfiguredWeight}%
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              {selectedScorecard.measuredCount}/{selectedScorecard.kpiCount} KPI terukur ·{' '}
              <span className="text-emerald-700 font-semibold">{selectedScorecard.greenCount} Hijau</span> /{' '}
              <span className="text-amber-600 font-semibold">{selectedScorecard.yellowCount} Kuning</span> /{' '}
              <span className="text-rose-700 font-semibold">{selectedScorecard.redCount} Merah</span>
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
            <p className="text-xs font-medium text-slate-500">
              Komponen 2 · Alignment Korporat/Unit ({selectedScorecard.weightsUsed.alignmentPct}%)
            </p>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                {selectedScorecard.alignmentScore.toFixed(2)}
              </span>
              <span className="text-xs text-slate-600 font-medium">
                Kontribusi:{' '}
                <strong className="font-mono tabular-nums text-emerald-800">
                  +{roundNumber((selectedScorecard.alignmentScore * selectedScorecard.weightsUsed.alignmentPct) / 100, 2).toFixed(2)}
                </strong>
              </span>
            </div>
            <p className="text-[11px] text-slate-500 truncate">{selectedScorecard.alignmentSourceLabel}</p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
            <p className="text-xs font-medium text-slate-500">
              Komponen 3 · Perilaku & Disiplin ({selectedScorecard.weightsUsed.behaviorPct}%)
            </p>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                {selectedScorecard.behaviorScore.toFixed(2)}
              </span>
              <span className="text-xs text-slate-600 font-medium">
                Kontribusi:{' '}
                <strong className="font-mono tabular-nums text-emerald-800">
                  +{roundNumber((selectedScorecard.behaviorScore * selectedScorecard.weightsUsed.behaviorPct) / 100, 2).toFixed(2)}
                </strong>
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              {selectedScorecard.review
                ? `Status: ${selectedScorecard.review.reviewStatus}`
                : 'Belum dinilai atasan (gunakan tab Perilaku)'}
            </p>
          </div>
        </div>

        {/* Weight Validation / Gating Alerts */}
        {selectedScorecard.weightStatus !== 'VALID' && selectedScorecard.kpiCount > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  Total Bobot KPI Individu Saat Ini {selectedScorecard.totalConfiguredWeight}% (Standar Wajib Tepat 100%)
                </p>
                <p className="text-amber-800 mt-0.5">
                  Sesuaikan bobot masing-masing indikator atau klik tombol normalisasi otomatis agar total bobot karyawan tepat 100%.
                </p>
              </div>
            </div>
            {canManageEmployeeKpis && (
              <button
                type="button"
                disabled={isBusy}
                onClick={handleNormalizeEmployeeWeights}
                className="px-3 py-1.5 text-xs font-bold text-amber-950 bg-white hover:bg-amber-100 border border-amber-300 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                Normalisasi ke 100%
              </button>
            )}
          </div>
        )}

        {selectedScorecard.predicate.wasCappedByGating && (
          <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 text-xs text-rose-900">
            <p className="font-bold">Aturan Gating (Knock-Out) Aktif pada Karyawan Ini:</p>
            <p className="mt-0.5">
              Skor awal <strong className="font-mono tabular-nums">{selectedScorecard.compositeRawScore.toFixed(2)}</strong> ditahan menjadi{' '}
              <strong className="font-mono tabular-nums">{selectedScorecard.finalScore.toFixed(2)}</strong> karena indikator wajib tidak terpenuhi:{' '}
              {selectedScorecard.predicate.failedGatingKpis.join('; ')}.
            </p>
          </div>
        )}

        {/* Inner Workspace Navigation & Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'indicators', label: `Rincian KPI & Target (${selectedScorecard.kpiCount})`, icon: ClipboardCheck },
                { id: 'monthly_matrix', label: 'Matriks Bulanan Jan–Des', icon: Calendar },
                { id: 'behavior_coaching', label: 'Perilaku BerAKHLAK & Coaching', icon: Award },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = detailTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setDetailTab(t.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? 'text-emerald-700' : 'text-slate-500'}`} />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {canManageEmployeeKpis && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => openPackModalForEmployee(emp)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Terapkan Template Jabatan</span>
              </button>
              <button
                type="button"
                onClick={() => openAddEmployeeKpi(emp)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah KPI Karyawan</span>
              </button>
            </div>
          )}
        </div>

        {/* DETAIL TAB A: RINCIAN KPI & TARGET INDIVIDU */}
        {detailTab === 'indicators' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {selectedScorecard.kpiCount === 0 ? (
              <div className="p-10 text-center space-y-3">
                <UserCheck className="w-9 h-9 text-slate-400 mx-auto" />
                <div className="space-y-1">
                  <h4 className="text-sm font-bold text-slate-900">
                    Belum Ada Target KPI Individu untuk {emp.fullName}
                  </h4>
                  <p className="text-xs text-slate-500 max-w-lg mx-auto">
                    Tetapkan indikator KPI spesifik yang wajib dipenuhi karyawan ini sepanjang tahun {selectedYear} menggunakan template baku jabatan (bobot otomatis 100%) atau input manual satu per satu.
                  </p>
                </div>
                {canManageEmployeeKpis && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => openPackModalForEmployee(emp)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Terapkan Paket KPI Standar Jabatan</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openAddEmployeeKpi(emp)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 rounded-lg cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Buat KPI Manual</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-3 px-4">Indikator KPI Individu & Cascading</th>
                      <th className="py-3 px-3 text-right">Target Tahunan / YTD</th>
                      <th className="py-3 px-3 text-right">Realisasi Periode / YTD</th>
                      <th className="py-3 px-3 text-right">Capaian (Cap)</th>
                      <th className="py-3 px-3 text-right">Bobot</th>
                      <th className="py-3 px-3 text-right">Skor</th>
                      <th className="py-3 px-3">Status & Verifikasi</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedScorecard.kpis.map(({ kpi, resolved }) => {
                      const isExpanded = expandedKpiId === kpi.id;
                      const exact = resolved.exactMeasurement;
                      const calc = resolved.ytdCalc;
                      return (
                        <React.Fragment key={kpi.id}>
                          <tr className="hover:bg-slate-50/70 align-top">
                            <td className="py-3 px-4">
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                <span className="font-mono font-bold text-slate-800">{kpi.code}</span>
                                <span aria-hidden="true">·</span>
                                <span>{kpi.perspective}</span>
                                <span aria-hidden="true">·</span>
                                <span>{kpi.employeeCategory || 'Tugas Pokok Jabatan'}</span>
                                {kpi.parentKpiCode && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono text-emerald-800">Induk: {kpi.parentKpiCode}</span>
                                  </>
                                )}
                                {kpi.isGating && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-bold text-rose-700">Wajib (Gating)</span>
                                  </>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => setExpandedKpiId(isExpanded ? null : kpi.id)}
                                className="text-left font-bold text-slate-900 hover:text-emerald-800 mt-0.5 flex items-center gap-1 cursor-pointer"
                              >
                                <span>{kpi.name}</span>
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                )}
                              </button>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {getPolarityLabel(kpi.polarity)} · Akumulasi {kpi.accumulationType}
                              </div>
                            </td>

                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              <div className="font-bold text-slate-900">
                                {kpi.polarity === 'STABILIZE'
                                  ? `${kpi.rangeMin}–${kpi.rangeMax}`
                                  : kpi.targetValue}{' '}
                                {kpi.unitMeasurement}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                YTD: {resolved.ytdTargetValue} {kpi.unitMeasurement}
                              </div>
                            </td>

                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              {exact ? (
                                <>
                                  <div className="font-bold text-slate-900">
                                    {exact.realizationValue} {kpi.unitMeasurement}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    YTD: {resolved.ytdRealizationValue} {kpi.unitMeasurement}
                                  </div>
                                </>
                              ) : resolved.ytdRealizationValue !== undefined ? (
                                <div className="text-slate-700 font-semibold">
                                  YTD: {resolved.ytdRealizationValue} {kpi.unitMeasurement}
                                </div>
                              ) : (
                                <span className="text-slate-400">Belum diinput</span>
                              )}
                            </td>

                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              {calc ? (
                                <>
                                  <div className="font-bold text-slate-900">{calc.cappedAchievementPct}%</div>
                                  {calc.rawAchievementPct !== calc.cappedAchievementPct && (
                                    <div className="text-[10px] text-slate-400">
                                      Mentah: {calc.rawAchievementPct}%
                                    </div>
                                  )}
                                </>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>

                            <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-800">
                              {kpi.weight}%
                            </td>

                            <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-emerald-800">
                              {calc ? calc.weightedScore.toFixed(2) : '—'}
                            </td>

                            <td className="py-3 px-3">
                              <div>{renderTrafficBadgeText(calc?.trafficLight)}</div>
                              {exact && (
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  Verifikasi:{' '}
                                  <span
                                    className={
                                      exact.spiVerificationStatus === 'Terverifikasi SPI'
                                        ? 'font-semibold text-emerald-700'
                                        : exact.spiVerificationStatus === 'Perlu Klarifikasi'
                                        ? 'font-semibold text-rose-700'
                                        : 'text-slate-600'
                                    }
                                  >
                                    {exact.spiVerificationStatus}
                                  </span>
                                </div>
                              )}
                              {exact?.evidenceUrl && (
                                <a
                                  href={exact.evidenceUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:underline mt-0.5"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>Bukti</span>
                                </a>
                              )}
                            </td>

                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                {canSubmitMeasurement && (
                                  <button
                                    type="button"
                                    onClick={() => openQuickMeasurement(kpi, periodType, periodIndex)}
                                    className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                                  >
                                    {exact ? 'Ubah Realisasi' : 'Input Realisasi'}
                                  </button>
                                )}
                                {canVerifySpi && exact && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenVerifyMeasurement(kpi, exact)}
                                    className="px-2 py-1.5 text-[11px] font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                                  >
                                    Verifikasi
                                  </button>
                                )}
                                {canManageEmployeeKpis && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openEditEmployeeKpi(kpi)}
                                      className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                                      title="Ubah indikator & target bulanan"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteKpi(kpi)}
                                      className="p-1.5 text-slate-400 hover:text-rose-700 hover:bg-rose-50 rounded-md cursor-pointer"
                                      title="Hapus indikator"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-slate-50/80">
                              <td colSpan={8} className="px-5 py-4 border-t border-slate-200">
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                                  <div className="space-y-1">
                                    <p className="font-bold text-slate-700">Sasaran & Definisi Operasional</p>
                                    <p className="text-slate-800 font-medium">{kpi.strategicObjective}</p>
                                    <p className="text-slate-600 leading-relaxed">{kpi.operationalDefinition}</p>
                                  </div>
                                  <div className="space-y-1">
                                    <p className="font-bold text-slate-700">Rumus & Kalkulasi Aktual</p>
                                    <p className="font-mono text-[11px] text-slate-800">{kpi.formula}</p>
                                    <p className="text-[11px] text-slate-600">
                                      Basis Target: <strong>{resolved.targetBasisLabel}</strong>
                                    </p>
                                    {calc && (
                                      <p className="text-[11px] font-mono text-emerald-800">
                                        Hitung: {calc.formulaNote}
                                      </p>
                                    )}
                                  </div>
                                  <div className="space-y-1">
                                    <p className="font-bold text-slate-700">Sumber Data, Bukti & Tautan</p>
                                    <p className="text-slate-700">Sumber: {kpi.dataSource}</p>
                                    <p className="text-slate-700">Bukti Wajib: {kpi.evidenceRequired}</p>
                                    <p className="text-slate-500 text-[11px]">
                                      Baseline: {kpi.baselineValue} {kpi.unitMeasurement} · Cap: {kpi.capMaxPct}% · Floor:{' '}
                                      {kpi.floorMinPct}% · RKA: {kpi.linkedRkaCode || '-'} · Risiko: {kpi.linkedRiskCode || '-'}
                                    </p>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 border-t-2 border-slate-200 font-bold text-xs">
                      <td colSpan={4} className="py-3 px-4 text-slate-800">
                        TOTAL SKOR TERTIMBANG KPI INDIVIDU ({selectedScorecard.measuredCount}/{selectedScorecard.kpiCount} Indikator Terukur)
                      </td>
                      <td
                        className={`py-3 px-3 text-right font-mono tabular-nums ${
                          selectedScorecard.weightStatus === 'VALID' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {selectedScorecard.totalConfiguredWeight}%
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-800 text-sm">
                        {selectedScorecard.rawIndividualWeightedScore.toFixed(2)}
                      </td>
                      <td colSpan={2} className="py-3 px-4 text-[11px] font-normal text-slate-600">
                        Skor Proporsional Terukur:{' '}
                        <strong className="font-mono tabular-nums text-slate-900">
                          {selectedScorecard.normalizedIndividualScore.toFixed(2)}
                        </strong>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        )}

        {/* DETAIL TAB B: MATRIKS PELACAKAN 12 BULAN (JAN - DES) */}
        {detailTab === 'monthly_matrix' && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Matriks Pelacakan Target & Realisasi Bulanan Tahun {selectedYear} — {emp.fullName}
                </h4>
                <p className="text-xs text-slate-500">
                  Klik sel bulan mana pun untuk menginput atau memperbarui realisasi bulanan karyawan secara langsung.
                </p>
              </div>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {selectedScorecard.kpiCount} Indikator · 12 Bulan
              </span>
            </div>

            {selectedScorecard.kpiCount === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                Belum ada indikator KPI untuk ditampilkan pada matriks 12 bulan.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-3 min-w-[200px] sticky left-0 bg-slate-50 z-10 border-r border-slate-200">
                        KPI & Bobot
                      </th>
                      {MONTH_SHORT_LABELS.map((ml, idx) => (
                        <th key={ml} className="py-2.5 px-2 text-center min-w-[72px]">
                          {ml}
                          <div className="text-[10px] font-normal text-slate-400">Bln {idx + 1}</div>
                        </th>
                      ))}
                      <th className="py-2.5 px-3 text-right min-w-[84px] border-l border-slate-200">
                        YTD Cap
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedScorecard.kpis.map(({ kpi, resolved }) => (
                      <tr key={kpi.id} className="hover:bg-slate-50/50">
                        <td className="py-2.5 px-3 sticky left-0 bg-white z-10 border-r border-slate-200">
                          <div className="font-mono font-bold text-slate-800 text-[10px]">
                            {kpi.code} · {kpi.weight}%
                          </div>
                          <div className="font-semibold text-slate-900 line-clamp-2 leading-tight mt-0.5">
                            {kpi.name}
                          </div>
                        </td>
                        {Array.from({ length: 12 }, (_, mIdx) => {
                          const mNum = mIdx + 1;
                          const mm = monthlyMeasurementMap.get(`${kpi.id}_${mNum}`);
                          const { periodTarget } = resolveKpiPeriodTargets(
                            kpi,
                            'Bulanan',
                            mNum,
                            currentSettings
                          );
                          const mCalc = mm
                            ? calculateKPIAchievement(kpi, mm.realizationValue, currentSettings, periodTarget)
                            : null;
                          const colorCls = !mCalc
                            ? 'text-slate-400 hover:bg-slate-100'
                            : mCalc.trafficLight === 'HIJAU'
                            ? 'text-emerald-800 bg-emerald-50/60 hover:bg-emerald-100/70'
                            : mCalc.trafficLight === 'KUNING'
                            ? 'text-amber-800 bg-amber-50/60 hover:bg-amber-100/70'
                            : 'text-rose-800 bg-rose-50/60 hover:bg-rose-100/70';

                          return (
                            <td key={mNum} className="p-1 text-center font-mono tabular-nums">
                              <button
                                type="button"
                                disabled={!canSubmitMeasurement}
                                onClick={() => openQuickMeasurement(kpi, 'Bulanan', mNum)}
                                className={`w-full py-1.5 px-1 rounded-md transition-colors cursor-pointer disabled:cursor-default ${colorCls}`}
                                title={`Target ${MONTH_SHORT_LABELS[mIdx]}: ${periodTarget} ${kpi.unitMeasurement}`}
                              >
                                <div className="font-bold leading-tight">
                                  {mm ? mm.realizationValue : '—'}
                                </div>
                                <div className="text-[9px] text-slate-500 leading-tight">
                                  T:{periodTarget}
                                </div>
                                {mCalc && (
                                  <div className="text-[9px] font-bold leading-tight mt-0.5">
                                    {mCalc.cappedAchievementPct}%
                                  </div>
                                )}
                              </button>
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums border-l border-slate-200">
                          <div className="font-bold text-slate-900">
                            {resolved.ytdCalc ? `${resolved.ytdCalc.cappedAchievementPct}%` : '—'}
                          </div>
                          <div className="text-[10px] text-emerald-800 font-semibold">
                            {resolved.ytdCalc ? `${resolved.ytdCalc.weightedScore.toFixed(2)} pt` : ''}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-50 border-t-2 border-slate-200 font-mono tabular-nums font-bold">
                      <td className="py-2.5 px-3 font-sans text-slate-800 sticky left-0 bg-slate-50 z-10 border-r border-slate-200">
                        Total Skor Bulanan IKU
                      </td>
                      {monthlyTotals.map((mt) => (
                        <td key={mt.month} className="py-2.5 px-2 text-center text-slate-900">
                          {mt.count > 0 ? mt.score.toFixed(1) : '—'}
                        </td>
                      ))}
                      <td className="py-2.5 px-3 text-right text-emerald-800 border-l border-slate-200">
                        {selectedScorecard.rawIndividualWeightedScore.toFixed(2)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        )}

        {/* DETAIL TAB C: PERILAKU KERJA (BerAKHLAK), DISIPLIN & COACHING */}
        {detailTab === 'behavior_coaching' && (
          <form
            onSubmit={handleSaveBehavioralReview}
            className="bg-white border border-slate-200 rounded-xl p-5 space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Penilaian Perilaku Kerja (Core Values BerAKHLAK), Disiplin & Coaching — {getPeriodLabel(periodType, periodIndex, selectedYear)}
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Menyumbang {selectedScorecard.weightsUsed.behaviorPct}% pada Skor Akhir Komposit Karyawan (skala penilaian 0 – 100 per aspek).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleSyncAttendanceScore}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Tarik Disiplin dari Absensi GPS</span>
                </button>
                <div className="text-right font-mono tabular-nums px-3 py-1 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-[10px] font-sans text-slate-500">Rata-Rata Perilaku</div>
                  <div className="text-sm font-extrabold text-emerald-800">{liveBehaviorAvg.toFixed(2)}</div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              {(
                [
                  {
                    key: 'integritas',
                    label: '1. Integritas & Kepatuhan SOP',
                    hint: 'Kejujuran, kepatuhan aturan internal, anti-fraud & etika profesi.',
                  },
                  {
                    key: 'pelayanan',
                    label: '2. Orientasi Pelayanan',
                    hint: 'Responsivitas terhadap kebutuhan pelanggan & unit kerja terkait.',
                  },
                  {
                    key: 'akuntabilitas',
                    label: '3. Akuntabilitas & Ketepatan Kerja',
                    hint: 'Tanggung jawab atas target, mutu output, dan akurasi bukti kerja.',
                  },
                  {
                    key: 'kolaborasi',
                    label: '4. Kolaborasi & Sinergi Tim',
                    hint: 'Kerja sama lintas bagian/cabang dan komunikasi operasional efektif.',
                  },
                  {
                    key: 'inovasi',
                    label: '5. Inisiatif, Adaptif & Perbaikan',
                    hint: 'Kemauan belajar, perbaikan proses kerja, dan adaptasi sistem digital.',
                  },
                  {
                    key: 'disiplinKehadiran',
                    label: '6. Disiplin Kerja & Kehadiran',
                    hint: 'Ketepatan jam hadir/pulang (dapat disinkronkan dari Absensi GPS).',
                  },
                ] as const
              ).map((item) => (
                <div key={item.key} className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="font-bold text-slate-900">{item.label}</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      disabled={isEmployeeSelfOnly}
                      value={bScores[item.key]}
                      onChange={(e) =>
                        setBScores({
                          ...bScores,
                          [item.key]: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-20 px-2 py-1 text-right bg-white border border-slate-300 rounded-md font-mono tabular-nums font-bold text-slate-900"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 leading-snug">{item.hint}</p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs pt-2 border-t border-slate-200">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Pejabat Penilai (Atasan Langsung)</label>
                <input
                  type="text"
                  disabled={isEmployeeSelfOnly}
                  value={bEvaluatorName}
                  onChange={(e) => setBEvaluatorName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Jabatan Pejabat Penilai</label>
                <input
                  type="text"
                  disabled={isEmployeeSelfOnly}
                  value={bEvaluatorRole}
                  onChange={(e) => setBEvaluatorRole(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Status Penilaian Periode</label>
                <select
                  disabled={isEmployeeSelfOnly}
                  value={bStatus}
                  onChange={(e) => setBStatus(e.target.value as KPIEmployeeReview['reviewStatus'])}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                >
                  <option value="Draft">Draft</option>
                  <option value="Dinilai Atasan">Dinilai Atasan</option>
                  <option value="Disetujui Pegawai & Final">Disetujui Pegawai & Final</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Catatan Coaching & Umpan Balik Atasan
                </label>
                <textarea
                  rows={3}
                  disabled={isEmployeeSelfOnly}
                  value={bCoachingNote}
                  onChange={(e) => setBCoachingNote(e.target.value)}
                  placeholder="Apresiasi kekuatan utama, hambatan kinerja, dan arahan perbaikan periode berikutnya..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Rencana Pengembangan Individu (IDP / Pelatihan)
                </label>
                <textarea
                  rows={3}
                  disabled={isEmployeeSelfOnly}
                  value={bDevPlan}
                  onChange={(e) => setBDevPlan(e.target.value)}
                  placeholder="Bimtek teknis, sertifikasi, mentoring, atau penugasan peningkatan kompetensi..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Refleksi / Komitmen Pegawai
                </label>
                <textarea
                  rows={3}
                  value={bReflection}
                  onChange={(e) => setBReflection(e.target.value)}
                  placeholder="Tanggapan pegawai terhadap hasil evaluasi dan komitmen pemenuhan target..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              <p className="text-xs text-slate-600">
                Rekomendasi Sistem: <strong>{selectedScorecard.predicate.hrRecommendation}</strong>
              </p>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                Simpan Evaluasi Perilaku & Coaching
              </button>
            </div>
          </form>
        )}

        {/* MODAL: ADD / EDIT INDIVIDUAL EMPLOYEE KPI */}
        {isEmpKpiModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="w-full max-w-4xl max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
              <div className="px-6 py-4 bg-gradient-to-r from-[#0d3824] to-[#105234] text-white flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold">
                    {editingEmpKpi ? `Ubah KPI Individu (${editingEmpKpi.code})` : `Tambah KPI Individu Baru — ${emp.fullName}`}
                  </h3>
                  <p className="text-[11px] text-emerald-100">
                    {emp.nip} · {emp.position} · {emp.unitName} (Bobot terpakai: {selectedScorecard.totalConfiguredWeight}%)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsEmpKpiModalOpen(false)}
                  className="text-emerald-200 hover:text-white font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveEmployeeKpi} className="p-6 space-y-4 text-xs overflow-y-auto flex-1">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Kode KPI Individu</label>
                    <input
                      type="text"
                      required
                      value={fCode}
                      onChange={(e) => setFCode(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Kategori KPI Karyawan</label>
                    <select
                      value={fCategory}
                      onChange={(e) => setFCategory(e.target.value as EmployeeKPICategory)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                    >
                      <option value="Cascading Korporat">Cascading Korporat</option>
                      <option value="Cascading Unit / Bidang">Cascading Unit / Bidang</option>
                      <option value="Tugas Pokok Jabatan">Tugas Pokok Jabatan</option>
                      <option value="Inisiatif & Pengembangan">Inisiatif & Pengembangan</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Perspektif Balanced Scorecard</label>
                    <select
                      value={fPerspective}
                      onChange={(e) => setFPerspective(e.target.value as KPIPerspective)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                    >
                      {KPI_PERSPECTIVE_META.map((m) => (
                        <option key={m.key} value={m.key}>
                          {m.key}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tautan KPI Induk Korporat / Unit (Cascading)
                    </label>
                    <select
                      value={fParentId}
                      onChange={(e) => setFParentId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    >
                      <option value="">-- Tanpa Induk / KPI Fungsional Jabatan --</option>
                      {cascadeParents.map((p) => (
                        <option key={p.id} value={p.id}>
                          [L{p.level}] {p.code} — {p.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Metode Penurunan (Cascade)</label>
                    <select
                      value={fCascadeMethod}
                      onChange={(e) => setFCascadeMethod(e.target.value as KPICascadeMethod)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    >
                      <option value="Direct (Identik)">Direct (Identik)</option>
                      <option value="Contributory (Kontribusi)">Contributory (Kontribusi)</option>
                      <option value="Driver (Pengungkit / Leading)">Driver (Pengungkit / Leading)</option>
                      <option value="Specific (Fungsional Unit)">Specific (Fungsional Unit)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Sasaran Kinerja Individu</label>
                    <input
                      type="text"
                      required
                      value={fObjective}
                      onChange={(e) => setFObjective(e.target.value)}
                      placeholder="Contoh: Mempercepat perbaikan kebocoran pipa wilayah binaan..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Nama Indikator KPI Wajib Dipenuhi</label>
                    <input
                      type="text"
                      required
                      value={fName}
                      onChange={(e) => setFName(e.target.value)}
                      placeholder="Indikator kinerja spesifik & terukur..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Polaritas Rumus</label>
                    <select
                      value={fPolarity}
                      onChange={(e) => setFPolarity(e.target.value as KPIPolarity)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                    >
                      <option value="MAXIMIZE">Semakin Tinggi Semakin Baik</option>
                      <option value="MINIMIZE">Semakin Rendah Semakin Baik</option>
                      <option value="STABILIZE">Rentang Optimal (Band)</option>
                      <option value="ZERO_TARGET">Target Nol (Zero Defect)</option>
                      <option value="MILESTONE">Kualitatif / Milestone</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Akumulasi YTD</label>
                    <select
                      value={fAccumulation}
                      onChange={(e) => {
                        const nextAcc = e.target.value as KPIAccumulationType;
                        setFAccumulation(nextAcc);
                        setFMonthlyTargets(buildMonthlyScheduleFromAnnual(fTarget, nextAcc));
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    >
                      <option value="AVERAGE">AVERAGE (Rata-Rata)</option>
                      <option value="CUMULATIVE">CUMULATIVE (Penjumlahan)</option>
                      <option value="LAST_VALUE">LAST_VALUE (Posisi Terakhir)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Tipe Indikator</label>
                    <select
                      value={fIndicatorType}
                      onChange={(e) =>
                        setFIndicatorType(e.target.value as 'Lagging (Hasil)' | 'Leading (Penggerak)')
                      }
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    >
                      <option value="Leading (Penggerak)">Leading (Penggerak)</option>
                      <option value="Lagging (Hasil)">Lagging (Hasil)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Satuan</label>
                    <input
                      type="text"
                      required
                      value={fUnitMeasure}
                      onChange={(e) => setFUnitMeasure(e.target.value)}
                      placeholder="%, Unit, SR, Jam, Kasus, JP..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Baseline</label>
                    <input
                      type="number"
                      step="any"
                      value={fBaseline}
                      onChange={(e) => setFBaseline(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Target Tahunan</label>
                    <input
                      type="number"
                      step="any"
                      required
                      value={fTarget}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setFTarget(val);
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono tabular-nums font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Bobot Individu (%)</label>
                    <input
                      type="number"
                      step="any"
                      min={1}
                      max={100}
                      required
                      value={fWeight}
                      onChange={(e) => setFWeight(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono tabular-nums font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Cap Maks (%)</label>
                    <input
                      type="number"
                      value={fCapMax}
                      onChange={(e) => setFCapMax(Number(e.target.value))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono tabular-nums"
                    />
                  </div>
                </div>

                {fPolarity === 'STABILIZE' && (
                  <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Batas Bawah Optimal</label>
                      <input
                        type="number"
                        step="any"
                        value={fRangeMin}
                        onChange={(e) => setFRangeMin(Number(e.target.value))}
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Batas Atas Optimal</label>
                      <input
                        type="number"
                        step="any"
                        value={fRangeMax}
                        onChange={(e) => setFRangeMax(Number(e.target.value))}
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                  </div>
                )}

                {fPolarity === 'ZERO_TARGET' && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Pengurangan Skor (%) Per 1 Kejadian Pelanggaran
                    </label>
                    <input
                      type="number"
                      value={fZeroPenalty}
                      onChange={(e) => setFZeroPenalty(Number(e.target.value))}
                      className="w-40 px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                )}

                {/* Jadwal Target Bulanan Jan - Des */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={fUseMonthlySchedule}
                        onChange={(e) => setFUseMonthlySchedule(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-700"
                      />
                      <span>Tetapkan Rincian Target Bulanan (Jan – Des {selectedYear})</span>
                    </label>
                    {fUseMonthlySchedule && (
                      <button
                        type="button"
                        onClick={() =>
                          setFMonthlyTargets(buildMonthlyScheduleFromAnnual(fTarget, fAccumulation))
                        }
                        className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-white hover:bg-emerald-50 border border-emerald-200 rounded-md cursor-pointer"
                      >
                        {fAccumulation === 'CUMULATIVE'
                          ? 'Bagi Merata 12 Bulan'
                          : 'Salin Target Tahunan ke 12 Bulan'}
                      </button>
                    )}
                  </div>

                  {fUseMonthlySchedule && (
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                      {MONTH_SHORT_LABELS.map((ml, idx) => {
                        const mNum = idx + 1;
                        return (
                          <div key={ml}>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              {ml}
                            </label>
                            <input
                              type="number"
                              step="any"
                              value={fMonthlyTargets[mNum] ?? 0}
                              onChange={(e) =>
                                setFMonthlyTargets((prev) => ({
                                  ...prev,
                                  [mNum]: Number(e.target.value),
                                }))
                              }
                              className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-right font-mono tabular-nums text-[11px]"
                            />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Definisi Operasional</label>
                    <textarea
                      rows={2}
                      required
                      value={fDefinition}
                      onChange={(e) => setFDefinition(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Formula Perhitungan</label>
                    <textarea
                      rows={2}
                      required
                      value={fFormula}
                      onChange={(e) => setFFormula(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono text-[11px]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Sumber Data</label>
                    <input
                      type="text"
                      required
                      value={fDataSource}
                      onChange={(e) => setFDataSource(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Frekuensi Evaluasi</label>
                    <select
                      value={fFrequency}
                      onChange={(e) => setFFrequency(e.target.value as KPIFrequency)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    >
                      <option value="Bulanan">Bulanan</option>
                      <option value="Triwulanan">Triwulanan</option>
                      <option value="Semesteran">Semesteran</option>
                      <option value="Tahunan">Tahunan</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Bukti Capaian Wajib</label>
                    <input
                      type="text"
                      required
                      value={fEvidenceRequired}
                      onChange={(e) => setFEvidenceRequired(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Atasan Penilai</label>
                    <input
                      type="text"
                      value={fEvaluatorName}
                      onChange={(e) => setFEvaluatorName(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Referensi RKA (Opsional)</label>
                    <input
                      type="text"
                      list="emp-kpi-rka-list"
                      value={fLinkedRka}
                      onChange={(e) => setFLinkedRka(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                    />
                    <datalist id="emp-kpi-rka-list">
                      {rkaItems
                        .filter((r) => r.year === selectedYear && r.status !== 'Ditolak')
                        .map((r) => (
                          <option key={r.id} value={r.code}>
                            {r.programName}
                          </option>
                        ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Referensi Risiko SPI (Opsional)</label>
                    <input
                      type="text"
                      list="emp-kpi-risk-list"
                      value={fLinkedRisk}
                      onChange={(e) => setFLinkedRisk(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                    />
                    <datalist id="emp-kpi-risk-list">
                      {risks
                        .filter((rk) => rk.year === selectedYear)
                        .map((rk) => (
                          <option key={rk.id} value={rk.code}>
                            {rk.event}
                          </option>
                        ))}
                    </datalist>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={fIsGating}
                      onChange={(e) => setFIsGating(e.target.checked)}
                      className="rounded border-slate-300 text-rose-600"
                    />
                    <span>Jadikan Indikator Gating Wajib (Knock-Out jika tidak tercapai)</span>
                  </label>
                  {fIsGating && (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-slate-600">Ambang Minimal (%):</span>
                      <input
                        type="number"
                        value={fGatingThreshold}
                        onChange={(e) => setFGatingThreshold(Number(e.target.value))}
                        className="w-20 px-2 py-1 bg-white border border-slate-300 rounded font-mono"
                      />
                    </div>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setIsEmpKpiModalOpen(false)}
                    className="px-4 py-2 font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                  >
                    Simpan KPI Individu
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: APPLY ROLE PACK TO THIS EMPLOYEE */}
        {isPackModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 bg-gradient-to-r from-[#0d3824] to-[#105234] text-white flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold">Terapkan Paket KPI Standar Jabatan — {emp.fullName}</h3>
                  <p className="text-[11px] text-emerald-100">
                    Membuat 5 indikator KPI terukur (Total Bobot 100%) lengkap dengan target bulanan & cascading.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPackModalOpen(false)}
                  className="text-emerald-200 hover:text-white font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="p-6 space-y-4 text-xs">
                <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                  {EMPLOYEE_KPI_ROLE_PACKS.map((pack) => {
                    const active = selectedPackId === pack.id;
                    return (
                      <label
                        key={pack.id}
                        className={`block p-3.5 rounded-xl border cursor-pointer transition-colors ${
                          active
                            ? 'bg-emerald-50/70 border-emerald-500'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-start gap-2.5">
                          <input
                            type="radio"
                            name="empRolePack"
                            checked={active}
                            onChange={() => setSelectedPackId(pack.id)}
                            className="mt-0.5 text-emerald-700"
                          />
                          <div className="space-y-1 flex-1">
                            <div className="font-bold text-slate-900">{pack.title}</div>
                            <p className="text-[11px] text-slate-600">{pack.description}</p>
                            <div className="text-[11px] text-slate-500 pt-1">
                              {pack.items.map((it) => `${it.name.slice(0, 42)}… (${it.weight}%)`).join(' · ')}
                            </div>
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>

                {selectedScorecard.kpiCount > 0 && (
                  <label className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-950 font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={packReplaceExisting}
                      onChange={(e) => setPackReplaceExisting(e.target.checked)}
                      className="rounded border-amber-400"
                    />
                    <span>
                      Gantikan {selectedScorecard.kpiCount} KPI lama milik {emp.fullName} agar total bobot langsung 100%
                    </span>
                  </label>
                )}

                <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setIsPackModalOpen(false)}
                    className="px-4 py-2 font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || !selectedPackId}
                    onClick={handleApplyPackToSelectedEmployee}
                    className="px-4 py-2 font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-50 cursor-pointer"
                  >
                    {isBusy ? 'Menerapkan...' : 'Terapkan Paket KPI (100%)'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MODAL: QUICK REALIZATION INPUT (WITH LIVE STANDARD FORMULA PREVIEW) */}
        {measureTarget && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
              <div className="px-6 py-4 bg-gradient-to-r from-[#0d3824] to-[#105234] text-white flex items-center justify-between">
                <h3 className="text-sm font-bold">
                  Input Realisasi KPI · {getPeriodLabel(measureTarget.mPeriodType, measureTarget.mPeriodIndex, selectedYear)}
                </h3>
                <button
                  type="button"
                  onClick={() => setMeasureTarget(null)}
                  className="text-emerald-200 hover:text-white font-bold cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSaveQuickMeasurement} className="p-6 space-y-4 text-xs">
                {(() => {
                  const { periodTarget, basisLabel } = resolveKpiPeriodTargets(
                    measureTarget.kpi,
                    measureTarget.mPeriodType,
                    measureTarget.mPeriodIndex,
                    currentSettings
                  );
                  const preview = calculateKPIAchievement(
                    measureTarget.kpi,
                    Number(mRealVal) || 0,
                    currentSettings,
                    periodTarget
                  );
                  return (
                    <>
                      <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
                        <div className="font-mono font-bold text-slate-800">
                          {measureTarget.kpi.code} · {emp.fullName}
                        </div>
                        <div className="font-bold text-slate-900">{measureTarget.kpi.name}</div>
                        <div className="text-[11px] text-slate-600">
                          Target Periode: <strong className="font-mono">{periodTarget} {measureTarget.kpi.unitMeasurement}</strong> ·{' '}
                          {basisLabel} · Polaritas: {getPolarityLabel(measureTarget.kpi.polarity)}
                        </div>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Nilai Realisasi Aktual ({measureTarget.kpi.unitMeasurement})
                        </label>
                        <input
                          type="number"
                          step="any"
                          required
                          value={mRealVal}
                          onChange={(e) => setMRealVal(Number(e.target.value))}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono tabular-nums font-bold text-sm"
                        />
                      </div>

                      <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg space-y-1">
                        <div className="flex items-center justify-between font-mono tabular-nums">
                          <span className="font-sans text-slate-600">Simulasi Capaian & Skor:</span>
                          <span className="font-bold text-emerald-900">
                            {preview.cappedAchievementPct}% → {preview.weightedScore.toFixed(2)} poin
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-slate-700">{preview.formulaNote}</div>
                        <div className="text-[11px]">{renderTrafficBadgeText(preview.trafficLight)}</div>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Keterangan / Rincian Bukti Capaian ({measureTarget.kpi.evidenceRequired})
                        </label>
                        <textarea
                          rows={2}
                          value={mNote}
                          onChange={(e) => setMNote(e.target.value)}
                          placeholder="Nomor BA, rekap SPK, laporan uji lab, atau keterangan capaian..."
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Tautan Dokumen Bukti (Opsional)
                        </label>
                        <input
                          type="text"
                          value={mUrl}
                          onChange={(e) => setMUrl(e.target.value)}
                          placeholder="https://drive.google.com/..."
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                        />
                      </div>

                      <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                        <button
                          type="button"
                          onClick={() => setMeasureTarget(null)}
                          className="px-4 py-2 font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                        >
                          Batal
                        </button>
                        <button
                          type="submit"
                          className="px-4 py-2 font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                        >
                          Simpan Realisasi
                        </button>
                      </div>
                    </>
                  );
                })()}
              </form>
            </div>
          </div>
        )}

        {/* MODAL: INLINE DELETE CONFIRMATION */}
        {confirmDeleteKpi && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4 text-xs">
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-slate-900">Hapus Indikator KPI Individu?</h4>
                <p className="text-slate-600 leading-relaxed">
                  Anda akan menghapus indikator <strong>{confirmDeleteKpi.code} — {confirmDeleteKpi.name}</strong> milik{' '}
                  <strong>{emp.fullName}</strong>. Pastikan bobot indikator tersisa disesuaikan kembali menjadi 100%.
                </p>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteKpi(null)}
                  className="px-3.5 py-2 font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteKpi}
                  className="px-3.5 py-2 font-bold text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer"
                >
                  Ya, Hapus KPI
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // RENDER: DAFTAR & PERINGKAT SCORECARD SELURUH KARYAWAN (MASTER ROSTER)
  // =========================================================================
  return (
    <div className="space-y-5">
      {/* 4-Column Employee KPI Overview Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Cakupan Kontrak KPI Karyawan</p>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900">
              {rosterAnalytics.withKpiCount}/{rosterAnalytics.totalEmployees}
            </span>
            <span className="text-xs font-bold text-emerald-700 font-mono tabular-nums">
              {rosterAnalytics.coveragePct}%
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            {rosterAnalytics.withoutKpiCount} karyawan belum memiliki target KPI {selectedYear}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Rata-Rata Skor Kinerja Karyawan</p>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900">
              {rosterAnalytics.avgScore.toFixed(2)}
            </span>
            <span className="text-xs text-slate-600 font-medium">
              ({rosterAnalytics.scoredCount} pegawai terukur)
            </span>
          </div>
          <p className="text-[11px] font-mono tabular-nums text-slate-500">
            A+:{rosterAnalytics.predicateCounts['A+']} · A:{rosterAnalytics.predicateCounts.A} · B:
            {rosterAnalytics.predicateCounts.B} · C:{rosterAnalytics.predicateCounts.C} · D:
            {rosterAnalytics.predicateCounts.D}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Validasi Bobot Kontrak 100%</p>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold font-mono tabular-nums text-emerald-700">
              {rosterAnalytics.validWeightCount}
            </span>
            <span className="text-xs font-semibold text-slate-600">Valid 100%</span>
          </div>
          <p className="text-[11px] text-slate-500">
            {rosterAnalytics.invalidWeightCount > 0 ? (
              <span className="text-amber-700 font-semibold">
                {rosterAnalytics.invalidWeightCount} karyawan perlu penyesuaian bobot
              </span>
            ) : (
              'Seluruh kontrak KPI aktif telah tepat 100%'
            )}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-500">Total Indikator KPI Individu</p>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900">
              {rosterAnalytics.totalIndKpis}
            </span>
            <span className="text-xs font-semibold text-slate-600">
              ({rosterAnalytics.totalIndMeasured} terukur)
            </span>
          </div>
          <p className="text-[11px] text-slate-500">
            Komposit Baku:{' '}
            {currentSettings.employeeScoringMode === 'PURE_INDIVIDUAL_KPI'
              ? '100% IKU Individu'
              : `${currentSettings.employeeCompositeWeights?.individualKpiPct ?? 70}/${
                  currentSettings.employeeCompositeWeights?.corporateUnitAlignmentPct ?? 15
                }/${currentSettings.employeeCompositeWeights?.behaviorDisciplinePct ?? 15}`}
          </p>
        </div>
      </div>

      {/* Filter & Batch Generation Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative min-w-[220px] flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchEmp}
              onChange={(e) => setSearchEmp(e.target.value)}
              placeholder="Cari nama karyawan, NIP, atau jabatan..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-hidden focus:ring-1 focus:ring-emerald-600"
            />
          </div>

          <select
            value={filterEmpUnit}
            onChange={(e) => setFilterEmpUnit(e.target.value)}
            className="px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
          >
            <option value="ALL">Semua Unit Kerja</option>
            {unitOptions.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>

          <select
            value={filterEmpStatus}
            onChange={(e) => setFilterEmpStatus(e.target.value as typeof filterEmpStatus)}
            className="px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
          >
            <option value="ALL">Semua Status KPI</option>
            <option value="HAS_KPI">Sudah Punya KPI</option>
            <option value="NO_KPI">Belum Ada KPI</option>
            <option value="WEIGHT_INVALID">Bobot Belum 100%</option>
          </select>

          <select
            value={filterEmpPredicate}
            onChange={(e) => setFilterEmpPredicate(e.target.value)}
            className="px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800"
          >
            <option value="ALL">Semua Predikat</option>
            <option value="A+">A+ (Istimewa)</option>
            <option value="A">A (Sangat Baik)</option>
            <option value="B">B (Baik)</option>
            <option value="C">C (Cukup)</option>
            <option value="D">D (Kurang)</option>
          </select>
        </div>

        {canManageEmployeeKpis && rosterAnalytics.withoutKpiCount > 0 && (
          <button
            type="button"
            onClick={() => {
              setBatchUnitFilter(filterEmpUnit);
              setIsBatchModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Buat Otomatis KPI Karyawan ({rosterAnalytics.withoutKpiCount})</span>
          </button>
        )}
      </div>

      {/* Employee Scorecard Master Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {employees.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Users className="w-9 h-9 text-slate-400 mx-auto" />
            <h4 className="text-sm font-bold text-slate-900">Belum Ada Data Master Karyawan</h4>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Silakan tambahkan data pegawai terlebih dahulu pada menu <strong>Absensi & Data Pegawai (HR)</strong> agar setiap karyawan otomatis muncul dan dapat dibuatkan Kontrak KPI Individunya di sini.
            </p>
          </div>
        ) : filteredScorecards.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Tidak ditemukan karyawan yang sesuai dengan filter pencarian.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Karyawan & Jabatan</th>
                  <th className="py-3 px-3 text-right">Indikator & Bobot</th>
                  <th className="py-3 px-3 text-right">IKU Individu</th>
                  <th className="py-3 px-3 text-right">Alignment Unit</th>
                  <th className="py-3 px-3 text-right">Perilaku</th>
                  <th className="py-3 px-3 text-right">Skor Akhir</th>
                  <th className="py-3 px-3">Predikat & Kinerja</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredScorecards.map((sc) => {
                  const emp = sc.employee;
                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{emp.fullName}</div>
                        <div className="text-[11px] text-slate-500">
                          <span className="font-mono">{emp.nip || '-'}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{emp.position}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{emp.unitName}</span>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <div className="font-bold text-slate-900">{sc.kpiCount} KPI</div>
                        <div
                          className={`text-[11px] font-sans font-semibold ${
                            sc.weightStatus === 'VALID'
                              ? 'text-emerald-700'
                              : sc.weightStatus === 'KOSONG'
                              ? 'text-slate-400'
                              : 'text-amber-700'
                          }`}
                        >
                          {sc.weightStatus === 'KOSONG'
                            ? 'Belum ditetapkan'
                            : `Bobot ${sc.totalConfiguredWeight}%`}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <div className="font-semibold text-slate-900">
                          {sc.measuredCount > 0 ? sc.individualEffectiveScore.toFixed(2) : '—'}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {sc.measuredCount}/{sc.kpiCount} diukur
                        </div>
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {sc.alignmentScore.toFixed(2)}
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {sc.behaviorScore > 0 ? sc.behaviorScore.toFixed(2) : '—'}
                      </td>

                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <span className="text-sm font-extrabold text-slate-900">
                          {sc.measuredCount > 0 || sc.review ? sc.finalScore.toFixed(2) : '—'}
                        </span>
                      </td>

                      <td className="py-3 px-3">
                        <div>
                          {renderPredicateText(
                            sc.predicate.code,
                            sc.predicate.label,
                            sc.measuredCount > 0 || Boolean(sc.review)
                          )}
                        </div>
                        {sc.kpiCount > 0 && (
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                            {sc.greenCount}H / {sc.yellowCount}K / {sc.redCount}M
                            {sc.predicate.wasCappedByGating && (
                              <span className="text-rose-700 font-sans font-semibold ml-1">· Gating</span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEmployeeId(emp.id);
                              setDetailTab('indicators');
                            }}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                          >
                            {sc.kpiCount > 0 ? 'Kelola KPI & Realisasi' : 'Buat KPI Karyawan'}
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenPrintEmployeeReport(emp.id)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer"
                            title="Cetak Rapor Kinerja Individu"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL: BATCH AUTO-GENERATE ROLE-BASED KPI FOR EMPLOYEES WITHOUT KPI */}
      {isBatchModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-gradient-to-r from-[#0d3824] to-[#105234] text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">Pembuatan Otomatis Paket KPI Individu Karyawan</h3>
              <button
                type="button"
                onClick={() => setIsBatchModalOpen(false)}
                className="text-emerald-200 hover:text-white font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-6 space-y-4 text-xs">
              <p className="text-slate-700 leading-relaxed">
                Sistem akan mencocokkan jabatan dan unit kerja setiap karyawan yang belum memiliki KPI tahun{' '}
                <strong>{selectedYear}</strong> ke paket indikator baku BUMD Air Minum (5 indikator per karyawan, total bobot tepat <strong>100%</strong>, jadwal target 12 bulan, dan terhubung otomatis ke KPI Induk Korporat/Unit). Anda tetap dapat mengubah setiap indikator setelah dibuat.
              </p>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Cakupan Unit Kerja</label>
                <select
                  value={batchUnitFilter}
                  onChange={(e) => setBatchUnitFilter(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                >
                  <option value="ALL">
                    Seluruh Unit Kerja ({rosterAnalytics.withoutKpiCount} karyawan belum punya KPI)
                  </option>
                  {unitOptions.map((u) => {
                    const cnt = employeeScorecards.filter(
                      (s) => s.kpiCount === 0 && s.employee.unitName === u
                    ).length;
                    return (
                      <option key={u} value={u}>
                        {u} ({cnt} karyawan belum punya KPI)
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsBatchModalOpen(false)}
                  className="px-4 py-2 font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={handleBatchGenerateMissingKpis}
                  className="px-4 py-2 font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {isBusy ? 'Menyusun KPI Karyawan...' : 'Buat KPI Karyawan Sekarang'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
