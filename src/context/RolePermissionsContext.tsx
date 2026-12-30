import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuthOptional } from './AuthContext';
import { UserRole } from '../types/audit';
import { APP_FEATURES, AppFeatureId } from '../lib/featureCatalog';

export interface FeaturePermissionEntry {
  view: boolean;
  edit: boolean;
}

export interface RKASpecialPermissions {
  allowAddPendapatan: boolean;
  allowAjukanUsulan: boolean;
}

export interface RolePermissionPolicy {
  features: Partial<Record<AppFeatureId, FeaturePermissionEntry>>;
  rkaSpecial?: Partial<RKASpecialPermissions>;
}

export interface RolePermissionsConfig {
  roles: Partial<Record<UserRole, RolePermissionPolicy>>;
  updatedAt?: string;
  updatedBy?: string;
}

export interface ConfigurableRoleMeta {
  role: UserRole;
  label: string;
  shortDesc: string;
}

/** Superuser-only system administration features that non-superusers cannot self-escalate */
export const SUPERUSER_LOCKED_FEATURES: AppFeatureId[] = ['user_management', 'app_branding'];

export const CONFIGURABLE_ROLES: ConfigurableRoleMeta[] = [
  {
    role: 'AUDITEE',
    label: 'Unit Kerja / Auditee',
    shortDesc: 'Kepala Bidang, Kepala Unit/Cabang & staf operasional auditee.',
  },
  {
    role: 'AUDITOR',
    label: 'Auditor SPI',
    shortDesc: 'Tim auditor internal SPI pelaksana pengawasan & evaluasi.',
  },
  {
    role: 'BIDANG_KEUANGAN',
    label: 'Bidang Keuangan',
    shortDesc: 'Pengelola akuntansi, transaksi keuangan, realisasi RKA & gudang.',
  },
  {
    role: 'DIREKTUR',
    label: 'Direktur',
    shortDesc: 'Pimpinan direksi perusahaan (persetujuan & pemantauan strategis).',
  },
  {
    role: 'DEWAN_PENGAWAS',
    label: 'Dewan Pengawas',
    shortDesc: 'Unsur pengawas eksekutif BUMD (pemantauan & telaah).',
  },
  {
    role: 'AUDITOR_EKSTERNAL',
    label: 'Auditor Eksternal',
    shortDesc: 'KAP / BPKP / BPK untuk input temuan & verifikasi tindak lanjut.',
  },
  {
    role: 'KARYAWAN',
    label: 'Karyawan',
    shortDesc: 'Portal pegawai untuk absensi GPS, temuan pribadi, SOP & produk hukum.',
  },
  {
    role: 'VIEWER',
    label: 'Viewer (Lihat & Cetak)',
    shortDesc: 'Akses pantau & cetak dokumen lintas modul tanpa hak ubah default.',
  },
];

function buildViewerDefaults(): Partial<Record<AppFeatureId, FeaturePermissionEntry>> {
  const map: Partial<Record<AppFeatureId, FeaturePermissionEntry>> = {};
  APP_FEATURES.forEach((f) => {
    if (f.id === 'user_management' || f.id === 'app_branding' || f.id === 'my_findings') {
      map[f.id] = { view: false, edit: false };
    } else {
      map[f.id] = { view: true, edit: false };
    }
  });
  return map;
}

export const DEFAULT_ROLE_POLICIES: Record<UserRole, RolePermissionPolicy> = {
  KEPALA_SPI: {
    features: {},
    rkaSpecial: { allowAddPendapatan: true, allowAjukanUsulan: true },
  },
  ADMIN_SISTEM: {
    features: {},
    rkaSpecial: { allowAddPendapatan: true, allowAjukanUsulan: true },
  },
  AUDITEE: {
    features: {
      dashboard: { view: true, edit: false },
      rka: { view: true, edit: false },
      risk_register: { view: true, edit: true },
      kpi_management: { view: true, edit: true },
      balanced_scorecard: { view: true, edit: false },
      stock_opname: { view: false, edit: false },
      employee_attendance: { view: true, edit: true },
      follow_ups: { view: true, edit: true },
      sop_management: { view: true, edit: false },
      legal_products: { view: true, edit: false },
    },
    rkaSpecial: {
      allowAddPendapatan: false,
      allowAjukanUsulan: false,
    },
  },
  AUDITOR: {
    features: {
      dashboard: { view: true, edit: false },
      rka: { view: true, edit: true },
      risk_register: { view: true, edit: true },
      bpkp_assessment: { view: true, edit: true },
      kpi_management: { view: true, edit: true },
      balanced_scorecard: { view: true, edit: true },
      finance: { view: true, edit: false },
      stock_opname: { view: true, edit: true },
      employee_attendance: { view: true, edit: true },
      financial_performance_audit: { view: true, edit: true },
      follow_ups: { view: true, edit: true },
      employee_clarifications: { view: true, edit: true },
      witness_integrity_docs: { view: true, edit: true },
      sop_management: { view: true, edit: false },
      legal_products: { view: true, edit: false },
    },
    rkaSpecial: {
      allowAddPendapatan: true,
      allowAjukanUsulan: true,
    },
  },
  BIDANG_KEUANGAN: {
    features: {
      dashboard: { view: true, edit: false },
      rka: { view: true, edit: true },
      risk_register: { view: true, edit: false },
      bpkp_assessment: { view: true, edit: false },
      kpi_management: { view: true, edit: true },
      balanced_scorecard: { view: true, edit: true },
      finance: { view: true, edit: true },
      stock_opname: { view: true, edit: true },
      employee_attendance: { view: true, edit: true },
      follow_ups: { view: true, edit: true },
      sop_management: { view: true, edit: false },
      legal_products: { view: true, edit: false },
    },
    rkaSpecial: {
      allowAddPendapatan: true,
      allowAjukanUsulan: true,
    },
  },
  DIREKTUR: {
    features: {
      dashboard: { view: true, edit: false },
      rka: { view: true, edit: true },
      risk_register: { view: true, edit: false },
      bpkp_assessment: { view: true, edit: true },
      kpi_management: { view: true, edit: true },
      balanced_scorecard: { view: true, edit: true },
      finance: { view: true, edit: true },
      stock_opname: { view: true, edit: true },
      employee_attendance: { view: true, edit: true },
      financial_performance_audit: { view: true, edit: false },
      follow_ups: { view: true, edit: false },
      employee_clarifications: { view: true, edit: false },
      witness_integrity_docs: { view: true, edit: true },
      sop_management: { view: true, edit: false },
      legal_products: { view: true, edit: false },
    },
    rkaSpecial: {
      allowAddPendapatan: true,
      allowAjukanUsulan: true,
    },
  },
  DEWAN_PENGAWAS: {
    features: {
      dashboard: { view: true, edit: false },
      rka: { view: true, edit: true },
      risk_register: { view: true, edit: false },
      bpkp_assessment: { view: true, edit: false },
      kpi_management: { view: true, edit: true },
      balanced_scorecard: { view: true, edit: false },
      finance: { view: true, edit: false },
      stock_opname: { view: true, edit: false },
      employee_attendance: { view: true, edit: true },
      financial_performance_audit: { view: true, edit: false },
      follow_ups: { view: true, edit: false },
      employee_clarifications: { view: true, edit: false },
      witness_integrity_docs: { view: true, edit: false },
      sop_management: { view: true, edit: false },
      legal_products: { view: true, edit: false },
    },
    rkaSpecial: {
      allowAddPendapatan: true,
      allowAjukanUsulan: true,
    },
  },
  AUDITOR_EKSTERNAL: {
    features: {
      findings: { view: true, edit: true },
      follow_ups: { view: true, edit: true },
      balanced_scorecard: { view: true, edit: false },
      sop_management: { view: true, edit: false },
      legal_products: { view: true, edit: false },
    },
    rkaSpecial: {
      allowAddPendapatan: false,
      allowAjukanUsulan: false,
    },
  },
  KARYAWAN: {
    features: {
      employee_attendance: { view: true, edit: true },
      my_findings: { view: true, edit: true },
      employee_clarifications: { view: true, edit: false },
      sop_management: { view: true, edit: false },
      legal_products: { view: true, edit: false },
    },
    rkaSpecial: {
      allowAddPendapatan: false,
      allowAjukanUsulan: false,
    },
  },
  VIEWER: {
    features: buildViewerDefaults(),
    rkaSpecial: {
      allowAddPendapatan: false,
      allowAjukanUsulan: false,
    },
  },
};

export function isSuperUserRole(role?: UserRole | null): boolean {
  return role === 'KEPALA_SPI' || role === 'ADMIN_SISTEM';
}

export function resolveFeaturePermission(
  config: RolePermissionsConfig,
  role: UserRole | undefined | null,
  featureId: AppFeatureId
): FeaturePermissionEntry {
  if (!role) return { view: false, edit: false };
  if (isSuperUserRole(role)) return { view: true, edit: true };

  // Safety lock: non-superusers cannot access user_management or app_branding
  if (SUPERUSER_LOCKED_FEATURES.includes(featureId)) {
    return { view: false, edit: false };
  }

  const override = config.roles?.[role]?.features?.[featureId];
  if (override) {
    const view = Boolean(override.view);
    return {
      view,
      edit: view ? Boolean(override.edit) : false,
    };
  }

  const def = DEFAULT_ROLE_POLICIES[role]?.features?.[featureId];
  if (def) {
    const view = Boolean(def.view);
    return {
      view,
      edit: view ? Boolean(def.edit) : false,
    };
  }

  return { view: false, edit: false };
}

export function resolveRkaSpecialPermissions(
  config: RolePermissionsConfig,
  role: UserRole | undefined | null
): RKASpecialPermissions {
  if (!role) return { allowAddPendapatan: false, allowAjukanUsulan: false };
  if (isSuperUserRole(role)) {
    return { allowAddPendapatan: true, allowAjukanUsulan: true };
  }

  const rkaPerm = resolveFeaturePermission(config, role, 'rka');
  if (!rkaPerm.view) {
    return { allowAddPendapatan: false, allowAjukanUsulan: false };
  }

  const def = DEFAULT_ROLE_POLICIES[role]?.rkaSpecial || {
    allowAddPendapatan: false,
    allowAjukanUsulan: false,
  };
  const override = config.roles?.[role]?.rkaSpecial;

  return {
    allowAddPendapatan:
      override?.allowAddPendapatan !== undefined
        ? Boolean(override.allowAddPendapatan)
        : Boolean(def.allowAddPendapatan),
    allowAjukanUsulan:
      override?.allowAjukanUsulan !== undefined
        ? Boolean(override.allowAjukanUsulan)
        : Boolean(def.allowAjukanUsulan),
  };
}

interface RolePermissionsContextType {
  config: RolePermissionsConfig;
  loading: boolean;
  isSuperUser: boolean;
  canViewFeature: (featureId: AppFeatureId, roleOverride?: UserRole) => boolean;
  canEditFeature: (featureId: AppFeatureId, roleOverride?: UserRole) => boolean;
  canUseRkaSpecial: (
    action: keyof RKASpecialPermissions,
    roleOverride?: UserRole
  ) => boolean;
  getEffectivePermission: (role: UserRole, featureId: AppFeatureId) => FeaturePermissionEntry;
  getEffectiveRkaSpecial: (role: UserRole) => RKASpecialPermissions;
  saveRolePermissions: (nextRoles: Partial<Record<UserRole, RolePermissionPolicy>>) => Promise<void>;
  resetRolePolicy: (role: UserRole) => Promise<void>;
  resetAllRolePolicies: () => Promise<void>;
}

const RolePermissionsContext = createContext<RolePermissionsContextType | undefined>(undefined);

const EMPTY_CONFIG: RolePermissionsConfig = { roles: {} };

export const RolePermissionsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const auth = useAuthOptional();
  const userProfile = auth?.userProfile;
  const [config, setConfig] = useState<RolePermissionsConfig>(EMPTY_CONFIG);
  const [loading, setLoading] = useState(true);

  const isSuperUser = isSuperUserRole(userProfile?.role);

  useEffect(() => {
    const docRef = doc(db, 'app_settings', 'role_permissions');
    const unsub = onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<RolePermissionsConfig>;
          setConfig({
            roles: data.roles || {},
            updatedAt: data.updatedAt,
            updatedBy: data.updatedBy,
          });
        } else {
          setConfig(EMPTY_CONFIG);
        }
        setLoading(false);
      },
      (error) => {
        console.error('Error subscribing role_permissions:', error);
        setLoading(false);
      }
    );

    return () => unsub();
  }, []);

  const canViewFeature = useCallback(
    (featureId: AppFeatureId, roleOverride?: UserRole) => {
      const targetRole = roleOverride ?? userProfile?.role;
      return resolveFeaturePermission(config, targetRole, featureId).view;
    },
    [config, userProfile?.role]
  );

  const canEditFeature = useCallback(
    (featureId: AppFeatureId, roleOverride?: UserRole) => {
      const targetRole = roleOverride ?? userProfile?.role;
      return resolveFeaturePermission(config, targetRole, featureId).edit;
    },
    [config, userProfile?.role]
  );

  const canUseRkaSpecial = useCallback(
    (action: keyof RKASpecialPermissions, roleOverride?: UserRole) => {
      const targetRole = roleOverride ?? userProfile?.role;
      return resolveRkaSpecialPermissions(config, targetRole)[action];
    },
    [config, userProfile?.role]
  );

  const getEffectivePermission = useCallback(
    (role: UserRole, featureId: AppFeatureId) =>
      resolveFeaturePermission(config, role, featureId),
    [config]
  );

  const getEffectiveRkaSpecial = useCallback(
    (role: UserRole) => resolveRkaSpecialPermissions(config, role),
    [config]
  );

  const saveRolePermissions = useCallback(
    async (nextRoles: Partial<Record<UserRole, RolePermissionPolicy>>) => {
      if (!isSuperUser) {
        throw new Error('Hanya Super User (Kepala SPI / Admin Sistem) yang dapat mengubah hak akses.');
      }
      const path = 'app_settings/role_permissions';
      try {
        const payload: RolePermissionsConfig = {
          roles: nextRoles,
          updatedAt: new Date().toISOString(),
          updatedBy: userProfile?.displayName || userProfile?.email || 'Super User',
        };
        await setDoc(doc(db, 'app_settings', 'role_permissions'), payload);
        setConfig(payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    },
    [isSuperUser, userProfile?.displayName, userProfile?.email]
  );

  const resetRolePolicy = useCallback(
    async (role: UserRole) => {
      const nextRoles = { ...(config.roles || {}) };
      delete nextRoles[role];
      await saveRolePermissions(nextRoles);
    },
    [config.roles, saveRolePermissions]
  );

  const resetAllRolePolicies = useCallback(async () => {
    await saveRolePermissions({});
  }, [saveRolePermissions]);

  const value = useMemo<RolePermissionsContextType>(
    () => ({
      config,
      loading,
      isSuperUser,
      canViewFeature,
      canEditFeature,
      canUseRkaSpecial,
      getEffectivePermission,
      getEffectiveRkaSpecial,
      saveRolePermissions,
      resetRolePolicy,
      resetAllRolePolicies,
    }),
    [
      config,
      loading,
      isSuperUser,
      canViewFeature,
      canEditFeature,
      canUseRkaSpecial,
      getEffectivePermission,
      getEffectiveRkaSpecial,
      saveRolePermissions,
      resetRolePolicy,
      resetAllRolePolicies,
    ]
  );

  return (
    <RolePermissionsContext.Provider value={value}>
      {children}
    </RolePermissionsContext.Provider>
  );
};

export const useRolePermissions = (): RolePermissionsContextType => {
  const ctx = useContext(RolePermissionsContext);
  if (!ctx) {
    throw new Error('useRolePermissions must be used within a RolePermissionsProvider');
  }
  return ctx;
};
