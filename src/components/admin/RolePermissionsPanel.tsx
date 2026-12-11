import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Edit3,
  Lock,
  RotateCcw,
  Save,
  Search,
  Shield,
  Sliders,
  Wallet,
  AlertTriangle,
  Loader2,
} from 'lucide-react';
import { UserRole } from '../../types/audit';
import { APP_FEATURES, APP_SECTIONS, AppFeatureId } from '../../lib/featureCatalog';
import {
  CONFIGURABLE_ROLES,
  DEFAULT_ROLE_POLICIES,
  FeaturePermissionEntry,
  RKASpecialPermissions,
  RolePermissionPolicy,
  SUPERUSER_LOCKED_FEATURES,
  useRolePermissions,
} from '../../context/RolePermissionsContext';
import { useAppBranding } from '../../context/AppBrandingContext';

interface DraftRoleState {
  features: Record<AppFeatureId, FeaturePermissionEntry>;
  rkaSpecial: RKASpecialPermissions;
}

function buildFullDraftForRole(
  role: UserRole,
  getEffectivePermission: (r: UserRole, f: AppFeatureId) => FeaturePermissionEntry,
  getEffectiveRkaSpecial: (r: UserRole) => RKASpecialPermissions
): DraftRoleState {
  const features = {} as Record<AppFeatureId, FeaturePermissionEntry>;
  APP_FEATURES.forEach((f) => {
    features[f.id] = { ...getEffectivePermission(role, f.id) };
  });
  return {
    features,
    rkaSpecial: { ...getEffectiveRkaSpecial(role) },
  };
}

export const RolePermissionsPanel: React.FC = () => {
  const {
    config,
    isSuperUser,
    getEffectivePermission,
    getEffectiveRkaSpecial,
    saveRolePermissions,
    resetRolePolicy,
  } = useRolePermissions();
  const { getFeatureLabel, getSectionTitle } = useAppBranding();

  const [selectedRole, setSelectedRole] = useState<UserRole>('AUDITEE');
  const [searchTerm, setSearchTerm] = useState('');
  const [drafts, setDrafts] = useState<Record<UserRole, DraftRoleState>>(() => {
    const initial = {} as Record<UserRole, DraftRoleState>;
    CONFIGURABLE_ROLES.forEach((r) => {
      initial[r.role] = buildFullDraftForRole(
        r.role,
        getEffectivePermission,
        getEffectiveRkaSpecial
      );
    });
    return initial;
  });
  const [dirtyRoles, setDirtyRoles] = useState<Record<string, boolean>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Sync incoming Firestore updates for roles that are not currently dirty
  useEffect(() => {
    setDrafts((prev) => {
      const next = { ...prev };
      CONFIGURABLE_ROLES.forEach((r) => {
        if (!dirtyRoles[r.role]) {
          next[r.role] = buildFullDraftForRole(
            r.role,
            getEffectivePermission,
            getEffectiveRkaSpecial
          );
        }
      });
      return next;
    });
  }, [config, dirtyRoles, getEffectivePermission, getEffectiveRkaSpecial]);

  const activeRoleMeta =
    CONFIGURABLE_ROLES.find((r) => r.role === selectedRole) || CONFIGURABLE_ROLES[0];
  const currentDraft = drafts[selectedRole];
  const hasAnyDirty = Object.values(dirtyRoles).some(Boolean);

  const configurableFeatures = useMemo(
    () => APP_FEATURES.filter((f) => !SUPERUSER_LOCKED_FEATURES.includes(f.id)),
    []
  );

  const filteredSections = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return APP_SECTIONS.map((sec) => {
      const items = configurableFeatures.filter((f) => {
        if (f.sectionKey !== sec.key) return false;
        if (!q) return true;
        const resolvedLabel = getFeatureLabel(f.id, f.defaultLabel).toLowerCase();
        return (
          resolvedLabel.includes(q) ||
          f.defaultLabel.toLowerCase().includes(q) ||
          f.description.toLowerCase().includes(q)
        );
      });
      return { ...sec, items };
    }).filter((sec) => sec.items.length > 0);
  }, [configurableFeatures, searchTerm, getFeatureLabel]);

  const roleStatsMap = useMemo(() => {
    const map = new Map<UserRole, { viewCount: number; editCount: number }>();
    CONFIGURABLE_ROLES.forEach((r) => {
      const d = drafts[r.role];
      let viewCount = 0;
      let editCount = 0;
      configurableFeatures.forEach((f) => {
        const perm = d?.features?.[f.id];
        if (perm?.view) viewCount += 1;
        if (perm?.edit) editCount += 1;
      });
      map.set(r.role, { viewCount, editCount });
    });
    return map;
  }, [drafts, configurableFeatures]);

  const updateFeaturePerm = (
    role: UserRole,
    featureId: AppFeatureId,
    field: 'view' | 'edit',
    value: boolean
  ) => {
    setDrafts((prev) => {
      const roleDraft = prev[role];
      const curr = roleDraft.features[featureId] || { view: false, edit: false };
      let nextPerm: FeaturePermissionEntry;
      if (field === 'view') {
        nextPerm = {
          view: value,
          edit: value ? curr.edit : false,
        };
      } else {
        nextPerm = {
          view: value ? true : curr.view,
          edit: value,
        };
      }
      const nextRkaSpecial =
        featureId === 'rka' && !nextPerm.view
          ? { allowAddPendapatan: false, allowAjukanUsulan: false }
          : roleDraft.rkaSpecial;

      return {
        ...prev,
        [role]: {
          ...roleDraft,
          features: {
            ...roleDraft.features,
            [featureId]: nextPerm,
          },
          rkaSpecial: nextRkaSpecial,
        },
      };
    });
    setDirtyRoles((prev) => ({ ...prev, [role]: true }));
    setNotice(null);
  };

  const updateRkaSpecial = (
    role: UserRole,
    field: keyof RKASpecialPermissions,
    value: boolean
  ) => {
    setDrafts((prev) => {
      const roleDraft = prev[role];
      const nextFeatures = { ...roleDraft.features };
      // If enabling an RKA action, ensure RKA view is enabled
      if (value && !nextFeatures.rka?.view) {
        nextFeatures.rka = { view: true, edit: nextFeatures.rka?.edit ?? false };
      }
      return {
        ...prev,
        [role]: {
          ...roleDraft,
          features: nextFeatures,
          rkaSpecial: {
            ...roleDraft.rkaSpecial,
            [field]: value,
          },
        },
      };
    });
    setDirtyRoles((prev) => ({ ...prev, [role]: true }));
    setNotice(null);
  };

  const handleBulkAction = (mode: 'view_all' | 'edit_visible' | 'readonly_all') => {
    setDrafts((prev) => {
      const roleDraft = prev[selectedRole];
      const nextFeatures = { ...roleDraft.features };
      configurableFeatures.forEach((f) => {
        const curr = nextFeatures[f.id] || { view: false, edit: false };
        if (mode === 'view_all') {
          nextFeatures[f.id] = { view: true, edit: curr.edit };
        } else if (mode === 'edit_visible') {
          nextFeatures[f.id] = { view: curr.view, edit: curr.view };
        } else if (mode === 'readonly_all') {
          nextFeatures[f.id] = { view: curr.view, edit: false };
        }
      });
      return {
        ...prev,
        [selectedRole]: {
          ...roleDraft,
          features: nextFeatures,
        },
      };
    });
    setDirtyRoles((prev) => ({ ...prev, [selectedRole]: true }));
    setNotice(null);
  };

  const handleSaveAll = async () => {
    if (!isSuperUser || isSaving) return;
    setIsSaving(true);
    setNotice(null);
    try {
      const nextRoles: Partial<Record<UserRole, RolePermissionPolicy>> = {
        ...(config.roles || {}),
      };
      CONFIGURABLE_ROLES.forEach((r) => {
        const d = drafts[r.role];
        if (!d) return;
        const cleanFeatures: Partial<Record<AppFeatureId, FeaturePermissionEntry>> = {};
        configurableFeatures.forEach((f) => {
          const p = d.features[f.id] || { view: false, edit: false };
          cleanFeatures[f.id] = {
            view: Boolean(p.view),
            edit: p.view ? Boolean(p.edit) : false,
          };
        });
        nextRoles[r.role] = {
          features: cleanFeatures,
          rkaSpecial: {
            allowAddPendapatan: Boolean(d.rkaSpecial.allowAddPendapatan),
            allowAjukanUsulan: Boolean(d.rkaSpecial.allowAjukanUsulan),
          },
        };
      });

      await saveRolePermissions(nextRoles);
      setDirtyRoles({});
      setNotice({
        type: 'success',
        text: 'Pengaturan hak akses Lihat & Edit untuk seluruh role berhasil disimpan dan langsung aktif.',
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal menyimpan pengaturan hak akses.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetSelectedRole = async () => {
    if (!isSuperUser || isResetting) return;
    setIsResetting(true);
    setNotice(null);
    try {
      await resetRolePolicy(selectedRole);
      const defPolicy = DEFAULT_ROLE_POLICIES[selectedRole];
      const restoredFeatures = {} as Record<AppFeatureId, FeaturePermissionEntry>;
      APP_FEATURES.forEach((f) => {
        const def = defPolicy?.features?.[f.id];
        restoredFeatures[f.id] = def
          ? { view: Boolean(def.view), edit: Boolean(def.edit) }
          : { view: false, edit: false };
      });
      setDrafts((prev) => ({
        ...prev,
        [selectedRole]: {
          features: restoredFeatures,
          rkaSpecial: {
            allowAddPendapatan: Boolean(defPolicy?.rkaSpecial?.allowAddPendapatan),
            allowAjukanUsulan: Boolean(defPolicy?.rkaSpecial?.allowAjukanUsulan),
          },
        },
      }));
      setDirtyRoles((prev) => ({ ...prev, [selectedRole]: false }));
      setNotice({
        type: 'success',
        text: `Hak akses role "${activeRoleMeta.label}" berhasil dikembalikan ke setelan standar sistem.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Gagal mereset hak akses role.',
      });
    } finally {
      setIsResetting(false);
    }
  };

  if (!isSuperUser) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
        <Lock className="w-8 h-8 text-slate-400 mx-auto" />
        <p className="text-sm font-bold text-slate-800">Akses Khusus Super User</p>
        <p className="text-xs text-slate-500">
          Hanya Kepala SPI atau Admin Sistem yang dapat mengatur matriks hak akses fitur antar role.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header & Save Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 uppercase tracking-wider">
            <Sliders className="w-4 h-4" />
            Kontrol Matriks Hak Akses Fitur (Super User)
          </div>
          <h3 className="text-base font-extrabold text-slate-900">
            Tentukan Fitur yang Dapat Dilihat &amp; Diedit oleh Setiap Role
          </h3>
          <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
            Pilih role di bawah ini untuk mengaktifkan atau menonaktifkan izin <strong>Lihat (Menu &amp; Akses)</strong> dan{' '}
            <strong>Edit (Tambah / Ubah / Hapus)</strong> pada setiap fitur. Perubahan langsung berlaku secara real-time untuk seluruh akun dengan role tersebut.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetSelectedRole}
            disabled={isResetting || isSaving}
            className="px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            {isResetting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RotateCcw className="w-3.5 h-3.5" />
            )}
            <span>Reset Standar Role Ini</span>
          </button>

          <button
            type="button"
            onClick={handleSaveAll}
            disabled={isSaving}
            className={`px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors disabled:opacity-60 ${
              hasAnyDirty
                ? 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-sm'
                : 'bg-slate-900 hover:bg-slate-800 text-white'
            }`}
          >
            {isSaving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>
              {hasAnyDirty ? 'Simpan Perubahan Hak Akses' : 'Simpan Pengaturan'}
            </span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs underline shrink-0 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Role Selector Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {CONFIGURABLE_ROLES.map((item) => {
          const isSelected = selectedRole === item.role;
          const stats = roleStatsMap.get(item.role) || { viewCount: 0, editCount: 0 };
          const isDirty = Boolean(dirtyRoles[item.role]);
          return (
            <button
              key={item.role}
              type="button"
              onClick={() => setSelectedRole(item.role)}
              className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                isSelected
                  ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                  : 'bg-white border-slate-200 hover:border-emerald-300 text-slate-900'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-extrabold truncate">{item.label}</span>
                {isDirty && (
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isSelected ? 'bg-amber-300' : 'bg-amber-500'
                    }`}
                    title="Ada perubahan belum disimpan"
                  />
                )}
              </div>
              <div
                className={`mt-1 text-[10px] leading-snug line-clamp-1 ${
                  isSelected ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                {item.shortDesc}
              </div>
              <div className="mt-2 flex items-center gap-2 text-[10px] font-semibold">
                <span
                  className={
                    isSelected ? 'text-emerald-300' : 'text-emerald-700'
                  }
                >
                  {stats.viewCount} Lihat
                </span>
                <span className={isSelected ? 'text-slate-500' : 'text-slate-300'}>·</span>
                <span className={isSelected ? 'text-amber-300' : 'text-amber-700'}>
                  {stats.editCount} Edit
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Special RKA Controls Card for Selected Role */}
      <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-amber-100 text-amber-800">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-extrabold text-amber-950">
                Izin Khusus Pengajuan RKA — {activeRoleMeta.label}
              </h4>
              <p className="text-[11px] text-amber-900/80">
                Kontrol khusus tombol <strong>+ Program Pendapatan</strong> dan{' '}
                <strong>Ajukan Usulan Unit</strong> pada modul RKA Manual. Dapat dinonaktifkan sementara lalu dibuka kembali kapan saja oleh Super User.
              </p>
            </div>
          </div>
          {!currentDraft.features.rka?.view && (
            <span className="text-[11px] font-semibold text-rose-700">
              Fitur RKA saat ini disembunyikan untuk role ini
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="flex items-center justify-between gap-3 p-3 bg-white border border-amber-200/80 rounded-lg cursor-pointer hover:border-amber-400 transition-colors">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900">
                Tambah Program Pendapatan (+ Program Pendapatan)
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {currentDraft.rkaSpecial.allowAddPendapatan
                  ? 'Aktif — Role ini dapat menambahkan program penghasil uang di RKA.'
                  : 'Dinonaktifkan Sementara — Tombol disembunyikan sampai diizinkan Super User.'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(currentDraft.rkaSpecial.allowAddPendapatan)}
              onChange={(e) =>
                updateRkaSpecial(selectedRole, 'allowAddPendapatan', e.target.checked)
              }
              className="w-4 h-4 accent-emerald-700 rounded cursor-pointer shrink-0"
            />
          </label>

          <label className="flex items-center justify-between gap-3 p-3 bg-white border border-amber-200/80 rounded-lg cursor-pointer hover:border-amber-400 transition-colors">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900">
                Ajukan Usulan Unit (Program Kerja / Belanja RKA)
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {currentDraft.rkaSpecial.allowAjukanUsulan
                  ? 'Aktif — Role ini dapat mengajukan usulan program kerja unit di RKA.'
                  : 'Dinonaktifkan Sementara — Tombol disembunyikan sampai diizinkan Super User.'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(currentDraft.rkaSpecial.allowAjukanUsulan)}
              onChange={(e) =>
                updateRkaSpecial(selectedRole, 'allowAjukanUsulan', e.target.checked)
              }
              className="w-4 h-4 accent-emerald-700 rounded cursor-pointer shrink-0"
            />
          </label>
        </div>
      </div>

      {/* Feature Matrix Filter & Bulk Actions */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={`Cari nama fitur untuk ${activeRoleMeta.label}...`}
              className="w-full pl-9 pr-3 py-2 border border-slate-300 bg-white rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleBulkAction('view_all')}
              className="px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg cursor-pointer"
            >
              Lihat Semua
            </button>
            <button
              type="button"
              onClick={() => handleBulkAction('edit_visible')}
              className="px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg cursor-pointer"
            >
              Edit Semua yg Terlihat
            </button>
            <button
              type="button"
              onClick={() => handleBulkAction('readonly_all')}
              className="px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg cursor-pointer"
            >
              Lihat Saja Semua
            </button>
          </div>
        </div>

        {/* Grouped Feature Permission Table */}
        <div className="divide-y divide-slate-200">
          {filteredSections.map((section) => (
            <div key={section.key}>
              <div className="px-4 py-2 bg-slate-100/80 border-b border-slate-200 flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-700">
                  {getSectionTitle(section.key, section.defaultTitle)}
                </span>
                <div className="flex items-center gap-8 pr-2 text-[10px] font-bold uppercase text-slate-500">
                  <span className="w-16 text-center inline-flex items-center justify-center gap-1">
                    <Eye className="w-3 h-3" /> Lihat
                  </span>
                  <span className="w-16 text-center inline-flex items-center justify-center gap-1">
                    <Edit3 className="w-3 h-3" /> Edit
                  </span>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {section.items.map((feature) => {
                  const perm = currentDraft.features[feature.id] || {
                    view: false,
                    edit: false,
                  };
                  const label = getFeatureLabel(feature.id, feature.defaultLabel);
                  return (
                    <div
                      key={feature.id}
                      className={`px-4 py-2.5 flex items-center justify-between gap-4 transition-colors ${
                        perm.view ? 'bg-white hover:bg-slate-50/70' : 'bg-slate-50/40 hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs font-bold ${
                              perm.view ? 'text-slate-900' : 'text-slate-400'
                            }`}
                          >
                            {label}
                          </span>
                          {!perm.view && (
                            <span className="text-[10px] font-semibold text-rose-600">
                              Disembunyikan
                            </span>
                          )}
                          {perm.view && !perm.edit && (
                            <span className="text-[10px] font-semibold text-slate-500">
                              Lihat Saja
                            </span>
                          )}
                          {perm.view && perm.edit && (
                            <span className="text-[10px] font-semibold text-emerald-700">
                              Lihat &amp; Edit
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 truncate mt-0.5">
                          {feature.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-8 pr-2 shrink-0">
                        <label className="w-16 flex items-center justify-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={perm.view}
                            onChange={(e) =>
                              updateFeaturePerm(
                                selectedRole,
                                feature.id,
                                'view',
                                e.target.checked
                              )
                            }
                            aria-label={`Izinkan ${activeRoleMeta.label} melihat ${label}`}
                            className="w-4 h-4 accent-emerald-700 rounded cursor-pointer"
                          />
                        </label>
                        <label className="w-16 flex items-center justify-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={perm.edit}
                            onChange={(e) =>
                              updateFeaturePerm(
                                selectedRole,
                                feature.id,
                                'edit',
                                e.target.checked
                              )
                            }
                            aria-label={`Izinkan ${activeRoleMeta.label} mengedit ${label}`}
                            className="w-4 h-4 accent-amber-600 rounded cursor-pointer"
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Superuser Lock Footnote */}
        <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <div className="flex items-center gap-1.5">
            <Shield className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>
              Peran <strong>Kepala SPI</strong> &amp; <strong>Admin Sistem</strong> selalu memiliki akses penuh. Fitur <em>Manajemen Pengguna</em> dan <em>Logo &amp; Identitas</em> tetap dikunci khusus Super User.
            </span>
          </div>
          {config.updatedAt && (
            <span className="text-[10px] font-medium text-slate-400">
              Terakhir diperbarui: {new Date(config.updatedAt).toLocaleString('id-ID')}
              {config.updatedBy ? ` oleh ${config.updatedBy}` : ''}
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
