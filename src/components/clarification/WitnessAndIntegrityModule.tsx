import React, { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { FileSignature, ShieldCheck, Users } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useFiscalYear } from '../../context/FiscalYearContext';
import { useRolePermissions } from '../../context/RolePermissionsContext';
import { useAppBranding } from '../../context/AppBrandingContext';
import type {
  AuditAssignment,
  OfficialSignatory,
  WBSAssignment,
} from '../../types/audit';
import type { Employee } from '../../types/hr';
import type { ClarificationCase } from '../../types/clarification';
import type {
  IntegrityConfidentialityDeclaration,
  WitnessRequestItem,
  WitnessRequestLetter,
} from '../../types/witnessIntegrity';
import { WitnessRequestTab } from './WitnessRequestTab';
import {
  IntegrityDeclarationTab,
  type DeclarationPrefillPayload,
} from './IntegrityDeclarationTab';

type ActiveDocTab = 'witness_request' | 'integrity_declaration';

interface WitnessAndIntegrityModuleProps {
  onNavigateToClarifications?: () => void;
}

export const WitnessAndIntegrityModule: React.FC<WitnessAndIntegrityModuleProps> = ({
  onNavigateToClarifications,
}) => {
  const { userProfile } = useAuth();
  const { activeYear } = useFiscalYear();
  const { canEditFeature } = useRolePermissions();
  const { branding } = useAppBranding();

  const canEdit = canEditFeature('witness_integrity_docs');
  const userDisplayName =
    userProfile?.displayName || userProfile?.email || 'Auditor SPI';

  const [activeTab, setActiveTab] = useState<ActiveDocTab>('witness_request');
  const [witnessRequests, setWitnessRequests] = useState<WitnessRequestLetter[]>([]);
  const [declarations, setDeclarations] = useState<IntegrityConfidentialityDeclaration[]>(
    []
  );
  const [loading, setLoading] = useState(true);

  // Reference data
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [signatories, setSignatories] = useState<OfficialSignatory[]>([]);
  const [auditAssignments, setAuditAssignments] = useState<AuditAssignment[]>([]);
  const [wbsAssignments, setWbsAssignments] = useState<WBSAssignment[]>([]);
  const [clarificationCases, setClarificationCases] = useState<ClarificationCase[]>([]);

  // Cross-tab prefill state
  const [pendingDeclPrefill, setPendingDeclPrefill] =
    useState<DeclarationPrefillPayload | null>(null);

  useEffect(() => {
    let loadedWitness = false;
    let loadedDecl = false;
    const markDone = () => {
      if (loadedWitness && loadedDecl) setLoading(false);
    };

    const unsubWitness = onSnapshot(
      collection(db, 'witness_requests'),
      (snap) => {
        setWitnessRequests(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WitnessRequestLetter, 'id'>) }))
        );
        loadedWitness = true;
        markDone();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'witness_requests');
        loadedWitness = true;
        markDone();
      }
    );

    const unsubDecl = onSnapshot(
      collection(db, 'integrity_declarations'),
      (snap) => {
        setDeclarations(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<IntegrityConfidentialityDeclaration, 'id'>),
          }))
        );
        loadedDecl = true;
        markDone();
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, 'integrity_declarations');
        loadedDecl = true;
        markDone();
      }
    );

    const unsubEmp = onSnapshot(
      collection(db, 'hr_employees'),
      (snap) => {
        setEmployees(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Employee, 'id'>) }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'hr_employees')
    );

    const unsubSig = onSnapshot(
      collection(db, 'signatories'),
      (snap) => {
        setSignatories(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<OfficialSignatory, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'signatories')
    );

    const unsubSpt = onSnapshot(
      collection(db, 'audit_assignments'),
      (snap) => {
        setAuditAssignments(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<AuditAssignment, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'audit_assignments')
    );

    const unsubWbs = onSnapshot(
      collection(db, 'wbs_assignments'),
      (snap) => {
        setWbsAssignments(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<WBSAssignment, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'wbs_assignments')
    );

    const unsubClar = onSnapshot(
      collection(db, 'employee_clarifications'),
      (snap) => {
        setClarificationCases(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ClarificationCase, 'id'>),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'employee_clarifications')
    );

    return () => {
      unsubWitness();
      unsubDecl();
      unsubEmp();
      unsubSig();
      unsubSpt();
      unsubWbs();
      unsubClar();
    };
  }, []);

  const handleCreateDeclarationForWitness = (
    letter: WitnessRequestLetter,
    witness: WitnessRequestItem
  ) => {
    setPendingDeclPrefill({
      declarationScope: 'Saksi Pemeriksaan',
      sourceType: 'witness_request',
      linkedAssignmentId: letter.linkedAssignmentId,
      linkedAssignmentNumber: letter.linkedAssignmentNumber,
      linkedClarificationId: letter.linkedClarificationId,
      linkedWitnessRequestId: letter.id,
      examinationTitle: letter.examinationTopic || letter.subject,
      examinationUnitName: witness.unitName || '',
      declarantEmployeeId: witness.employeeId,
      declarantName: witness.name,
      declarantNip: witness.nip,
      declarantPosition: witness.position,
      declarantUnit: witness.unitName,
      roleInExamination: witness.witnessRole || 'Saksi Pemeriksaan',
    });
    setActiveTab('integrity_declaration');
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-gradient-to-r from-[#0a2f1c] via-[#0e3f27] to-[#114f31] rounded-2xl p-6 text-white shadow-md">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-emerald-300">
              <ShieldCheck className="w-4 h-4" />
              Administrasi & Tata Kelola Pemeriksaan SPI
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              Permintaan Saksi &amp; Pernyataan Kerahasiaan Pemeriksaan
            </h1>
            <p className="text-sm text-emerald-100/90 max-w-3xl">
              Penerbitan resmi Surat Permintaan Saksi kepada Direktur serta Surat Pernyataan Tidak
              Ada Benturan Kepentingan &amp; Menjaga Kerahasiaan Pemeriksaan (NDA) yang terhubung
              dengan Surat Perintah Tugas, WBS, dan Register Klarifikasi.
            </p>
          </div>

          {onNavigateToClarifications && (
            <button
              type="button"
              onClick={onNavigateToClarifications}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold shrink-0 transition-colors"
            >
              <FileSignature className="w-4 h-4" />
              Buka Pemanggilan &amp; BAK Klarifikasi
            </button>
          )}
        </div>

        {/* Tab Switcher */}
        <div className="mt-5 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('witness_request')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all ${
              activeTab === 'witness_request'
                ? 'bg-white text-emerald-950 shadow-sm'
                : 'bg-white/10 text-emerald-100 hover:bg-white/15'
            }`}
          >
            <Users className="w-4 h-4" />
            Surat Permintaan Saksi ke Direktur
            <span
              className={`px-2 py-0.5 rounded-md text-xs font-bold ${
                activeTab === 'witness_request'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-white/15 text-white'
              }`}
            >
              {witnessRequests.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('integrity_declaration')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold transition-all ${
              activeTab === 'integrity_declaration'
                ? 'bg-white text-emerald-950 shadow-sm'
                : 'bg-white/10 text-emerald-100 hover:bg-white/15'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            Pernyataan Benturan Kepentingan &amp; Kerahasiaan
            <span
              className={`px-2 py-0.5 rounded-md text-xs font-bold ${
                activeTab === 'integrity_declaration'
                  ? 'bg-emerald-100 text-emerald-800'
                  : 'bg-white/15 text-white'
              }`}
            >
              {declarations.length}
            </span>
          </button>
        </div>
      </div>

      {/* Main Content */}
      {loading ? (
        <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-sm text-slate-500">
          Memuat arsip surat permintaan saksi dan pernyataan kerahasiaan...
        </div>
      ) : activeTab === 'witness_request' ? (
        <WitnessRequestTab
          letters={witnessRequests}
          activeYear={activeYear}
          canEdit={canEdit}
          userDisplayName={userDisplayName}
          branding={branding}
          employees={employees}
          signatories={signatories}
          auditAssignments={auditAssignments}
          wbsAssignments={wbsAssignments}
          clarificationCases={clarificationCases}
          onCreateDeclarationForWitness={handleCreateDeclarationForWitness}
        />
      ) : (
        <IntegrityDeclarationTab
          declarations={declarations}
          activeYear={activeYear}
          canEdit={canEdit}
          userDisplayName={userDisplayName}
          branding={branding}
          employees={employees}
          signatories={signatories}
          auditAssignments={auditAssignments}
          wbsAssignments={wbsAssignments}
          clarificationCases={clarificationCases}
          witnessRequests={witnessRequests}
          pendingPrefill={pendingDeclPrefill}
          onConsumePrefill={() => setPendingDeclPrefill(null)}
        />
      )}
    </div>
  );
};
