import React from 'react';
import {
  Shield,
  LayoutDashboard,
  AlertTriangle,
  CalendarCheck,
  ClipboardList,
  ClipboardCheck,
  FileCheck2,
  Lock,
  BookOpen,
  Users,
  Settings,
  ChevronRight,
  LogOut,
  Building2,
  Award,
  FileText,
  Palette,
  Wallet,
  Download,
  Upload,
  ShieldAlert,
  FileBarChart2,
  Compass,
  Target,
  PanelLeftClose,
  X,
  Landmark,
  Scale,
  MapPin,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAppBranding } from '../../context/AppBrandingContext';
import { UserRole } from '../../types/audit';

export type ActiveTab =
  | 'dashboard'
  | 'risk_universe'
  | 'audit_universe'
  | 'risk_register'
  | 'risk_profile'
  | 'risk_annual_report'
  | 'rcsa'
  | 'bpkp_assessment'
  | 'kpi_management'
  | 'rka'
  | 'finance'
  | 'stock_opname'
  | 'employee_attendance'
  | 'pkpt'
  | 'spi_programs'
  | 'audit_assignments'
  | 'audit_program'
  | 'work_papers'
  | 'audit_reports'
  | 'spi_periodic_reports'
  | 'financial_performance_audit'
  | 'findings'
  | 'my_findings'
  | 'follow_ups'
  | 'wbs_management'
  | 'investigations'
  | 'sop_management'
  | 'legal_products'
  | 'regulations'
  | 'user_management'
  | 'master_units'
  | 'signatories'
  | 'app_branding';

interface SidebarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  isDesktopHidden?: boolean;
  onToggleDesktopHidden?: () => void;
  onOpenManualBook?: () => void;
  onOpenDatabaseBackup?: (mode: 'export' | 'import') => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  setActiveTab,
  isOpen,
  setIsOpen,
  isDesktopHidden = false,
  onToggleDesktopHidden,
  onOpenManualBook,
  onOpenDatabaseBackup,
}) => {
  const { userProfile, logout } = useAuth();
  const { branding, getFeatureLabel, getSectionTitle } = useAppBranding();

  const getRoleBadgeLabel = (role?: UserRole) => {
    switch (role) {
      case 'KEPALA_SPI':
        return 'Kepala SPI';
      case 'AUDITOR':
        return 'Auditor SPI';
      case 'AUDITOR_EKSTERNAL':
        return 'Auditor Eksternal';
      case 'BIDANG_KEUANGAN':
        return 'Bidang Keuangan';
      case 'DIREKTUR':
        return 'Direktur';
      case 'DEWAN_PENGAWAS':
        return 'Dewan Pengawas';
      case 'AUDITEE':
        return 'Unit Kerja / Auditee';
      case 'KARYAWAN':
        return 'Karyawan';
      case 'ADMIN_SISTEM':
        return 'Admin Sistem';
      case 'VIEWER':
        return 'Viewer (Lihat & Cetak)';
      default:
        return 'Pengguna';
    }
  };

  interface NavItem {
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    hideFor?: UserRole[];
    roles?: UserRole[];
  }

  interface NavSection {
    sectionKey: string;
    title: string;
    items: NavItem[];
  }

  const isFullAccess = userProfile?.role === 'KEPALA_SPI' || userProfile?.role === 'ADMIN_SISTEM';
  const isViewer = userProfile?.role === 'VIEWER';
  const isExternalAuditor = userProfile?.role === 'AUDITOR_EKSTERNAL';
  const isBidangKeuangan = userProfile?.role === 'BIDANG_KEUANGAN';
  const isEmployeeOnly = userProfile?.role === 'KARYAWAN';
  const canViewAllModules = isFullAccess || isViewer;

  const navSections: NavSection[] = canViewAllModules
    ? [
        {
          sectionKey: 'pusat_komando',
          title: 'Pusat Komando',
          items: [
            { id: 'dashboard', label: 'Dashboard Pengawasan', icon: LayoutDashboard },
          ],
        },
        {
          sectionKey: 'perencanaan_risiko',
          title: 'Perencanaan Berbasis Risiko',
          items: [
            { id: 'risk_universe', label: 'Pemilik Risiko', icon: Building2 },
            { id: 'risk_register', label: 'Register Risiko 5x5', icon: AlertTriangle },
            {
              id: 'risk_profile',
              label: 'Profil Risiko Korporat',
              icon: ShieldAlert,
              roles: ['KEPALA_SPI', 'ADMIN_SISTEM', 'VIEWER'],
            },
            {
              id: 'risk_annual_report',
              label: 'Laporan Tahunan Risiko',
              icon: FileBarChart2,
              roles: ['KEPALA_SPI', 'ADMIN_SISTEM', 'VIEWER'],
            },
            { id: 'rcsa', label: 'Penilaian RCSA Unit', icon: ClipboardList },
            { id: 'bpkp_assessment', label: 'Self Assessment SPIP', icon: Award },
            { id: 'kpi_management', label: 'KPI & Cascading Kinerja', icon: Target },
            { id: 'rka', label: 'Input RKA Manual', icon: Wallet },
            {
              id: 'audit_universe',
              label: 'Audit Universe (Peta Objek)',
              icon: Compass,
              roles: ['KEPALA_SPI', 'ADMIN_SISTEM', 'VIEWER'],
            },
            { id: 'pkpt', label: 'Penyusunan PKPT', icon: CalendarCheck },
            { id: 'spi_programs', label: 'Program Tahunan SPI', icon: BookOpen },
          ],
        },
        {
          sectionKey: 'manajemen_keuangan',
          title: 'Manajemen Keuangan',
          items: [
            { id: 'finance', label: 'Manajemen Keuangan', icon: Landmark },
            { id: 'stock_opname', label: 'Stock Opname Gudang', icon: ClipboardCheck },
          ],
        },
        {
          sectionKey: 'sdm_absensi',
          title: 'SDM & Absensi GPS',
          items: [
            { id: 'employee_attendance', label: 'Karyawan & Absensi GPS', icon: MapPin },
          ],
        },
        {
          sectionKey: 'pelaksanaan_audit',
          title: 'Pelaksanaan Audit',
          items: [
            { id: 'audit_assignments', label: 'Surat Tugas & Tim', icon: FileCheck2 },
            { id: 'audit_program', label: 'Program Audit (PKA)', icon: ClipboardList },
            { id: 'work_papers', label: 'Kertas Kerja Audit (KKA)', icon: BookOpen, hideFor: ['AUDITEE'] },
            { id: 'audit_reports', label: 'Laporan Hasil Audit (LHA)', icon: FileText },
            { id: 'spi_periodic_reports', label: 'Laporan SPI (Bulanan/Tahunan)', icon: FileBarChart2 },
            { id: 'financial_performance_audit', label: 'Audit Kinerja Keuangan', icon: Scale },
          ],
        },
        {
          sectionKey: 'temuan_tl',
          title: 'Temuan & Tindak Lanjut',
          items: [
            { id: 'findings', label: 'Temuan Audit (5C)', icon: AlertTriangle },
            { id: 'follow_ups', label: 'Tindak Lanjut Rekomendasi', icon: FileCheck2 },
          ],
        },
        {
          sectionKey: 'investigasi_regulasi',
          title: 'Investigasi & Regulasi',
          items: [
            {
              id: 'wbs_management',
              label: 'Manajemen WBS (Whistleblowing)',
              icon: ShieldAlert,
              roles: ['KEPALA_SPI', 'ADMIN_SISTEM', 'VIEWER'],
            },
            {
              id: 'investigations',
              label: 'Audit Investigatif & Fraud',
              icon: Lock,
              roles: ['KEPALA_SPI', 'AUDITOR', 'ADMIN_SISTEM', 'DIREKTUR', 'VIEWER'],
            },
            { id: 'sop_management', label: 'SOP PermenPAN-RB 35/2012', icon: FileText },
            { id: 'legal_products', label: 'Produk Hukum (Perdir & SK)', icon: Scale },
            { id: 'regulations', label: 'Review Produk Hukum', icon: BookOpen },
          ],
        },
        {
          sectionKey: 'tata_kelola',
          title: 'Tata Kelola Sistem',
          items: [
            {
              id: 'app_branding',
              label: 'Logo, Nama Fitur & Identitas',
              icon: Palette,
              roles: ['KEPALA_SPI', 'ADMIN_SISTEM'],
            },
            {
              id: 'user_management',
              label: 'Manajemen Pengguna',
              icon: Users,
              roles: ['KEPALA_SPI', 'ADMIN_SISTEM'],
            },
            {
              id: 'master_units',
              label: 'Master Unit & Wilayah',
              icon: Settings,
              roles: ['KEPALA_SPI', 'ADMIN_SISTEM', 'VIEWER'],
            },
            {
              id: 'signatories',
              label: 'Fitur Jabatan & TTD',
              icon: Award,
            },
          ],
        },
      ]
    : isEmployeeOnly
    ? [
        {
          sectionKey: 'sdm_absensi',
          title: 'Portal Karyawan',
          items: [
            { id: 'employee_attendance', label: 'Absensi Karyawan GPS', icon: MapPin },
            { id: 'my_findings', label: 'Temuan untuk Saya', icon: AlertTriangle },
            { id: 'sop_management', label: 'SOP Perusahaan (6 Kelompok)', icon: FileText },
            { id: 'legal_products', label: 'Produk Hukum (Perdir & SK)', icon: Scale },
          ],
        },
      ]
    : isExternalAuditor
    ? [
        {
          sectionKey: 'temuan_tl',
          title: 'Audit Eksternal & Verifikasi TLR',
          items: [
            { id: 'findings', label: 'Input & Matriks Temuan 5C', icon: AlertTriangle },
            { id: 'follow_ups', label: 'Verifikasi Tindak Lanjut Unit', icon: FileCheck2 },
            { id: 'sop_management', label: 'SOP Perusahaan (6 Kelompok)', icon: FileText },
            { id: 'legal_products', label: 'Produk Hukum (Perdir & SK)', icon: Scale },
          ],
        },
      ]
    : isBidangKeuangan
    ? [
        {
          sectionKey: 'pusat_komando',
          title: 'Pusat Kendali Pengawasan',
          items: [
            { id: 'dashboard', label: 'Dashboard Pengawasan', icon: LayoutDashboard },
          ],
        },
        {
          sectionKey: 'perencanaan_risiko',
          title: 'Anggaran & Realisasi RKA',
          items: [
            { id: 'rka', label: 'RKA Manual & Usulan Unit', icon: Wallet },
            { id: 'risk_register', label: 'Register Risiko 5x5', icon: AlertTriangle },
            { id: 'bpkp_assessment', label: 'Self Assessment SPIP', icon: Award },
            { id: 'kpi_management', label: 'KPI & Cascading Kinerja', icon: Target },
          ],
        },
        {
          sectionKey: 'manajemen_keuangan',
          title: 'Manajemen Keuangan',
          items: [
            { id: 'finance', label: 'Manajemen Keuangan', icon: Landmark },
            { id: 'stock_opname', label: 'Stock Opname Gudang', icon: ClipboardCheck },
          ],
        },
        {
          sectionKey: 'sdm_absensi',
          title: 'SDM & Absensi GPS',
          items: [
            { id: 'employee_attendance', label: 'Karyawan & Absensi GPS', icon: MapPin },
          ],
        },
        {
          sectionKey: 'temuan_tl',
          title: 'Pemantauan & Tindak Lanjut',
          items: [
            { id: 'follow_ups', label: 'Tindak Lanjut Rekomendasi (Unit Kerja)', icon: FileCheck2 },
          ],
        },
        {
          sectionKey: 'investigasi_regulasi',
          title: 'SOP & Produk Hukum',
          items: [
            { id: 'sop_management', label: 'SOP PermenPAN-RB 35/2012', icon: FileText },
            { id: 'legal_products', label: 'Produk Hukum (Perdir & SK)', icon: Scale },
          ],
        },
      ]
    : [
        {
          sectionKey: 'pusat_komando',
          title: 'Pusat Kendali Pengawasan',
          items: [
            { id: 'dashboard', label: 'Peta Risiko Korporat (5x5 Heat Map)', icon: LayoutDashboard },
          ],
        },
        {
          sectionKey: 'perencanaan_risiko',
          title: 'Perencanaan RKA, Risiko & KPI',
          items: [
            { id: 'rka', label: 'RKA Manual & Usulan Unit', icon: Wallet },
            { id: 'risk_register', label: 'Register Risiko Korporat (5x5)', icon: AlertTriangle },
            {
              id: 'bpkp_assessment',
              label: 'Self Assessment SPIP',
              icon: Award,
              roles: ['AUDITOR', 'DIREKTUR', 'DEWAN_PENGAWAS'],
            },
            { id: 'kpi_management', label: 'KPI & Cascading Kinerja', icon: Target },
          ],
        },
        {
          sectionKey: 'manajemen_keuangan',
          title: 'Manajemen Keuangan',
          items: [
            {
              id: 'finance',
              label: 'Manajemen Keuangan',
              icon: Landmark,
              roles: ['DIREKTUR', 'DEWAN_PENGAWAS', 'AUDITOR'],
            },
            {
              id: 'stock_opname',
              label: 'Stock Opname Gudang',
              icon: ClipboardCheck,
              roles: ['DIREKTUR', 'DEWAN_PENGAWAS', 'AUDITOR', 'AUDITEE'],
            },
          ],
        },
        {
          sectionKey: 'sdm_absensi',
          title: 'SDM & Absensi GPS',
          items: [
            { id: 'employee_attendance', label: 'Karyawan & Absensi GPS', icon: MapPin },
          ],
        },
        {
          sectionKey: 'pelaksanaan_audit',
          title: 'Pelaksanaan Audit',
          items: [
            {
              id: 'financial_performance_audit',
              label: 'Audit Kinerja Keuangan',
              icon: Scale,
              roles: ['AUDITOR', 'DIREKTUR', 'DEWAN_PENGAWAS'],
            },
          ],
        },
        {
          sectionKey: 'temuan_tl',
          title: 'Pemantauan & Tindak Lanjut',
          items: [
            { id: 'follow_ups', label: 'Tindak Lanjut Rekomendasi (Unit Kerja)', icon: FileCheck2 },
          ],
        },
        {
          sectionKey: 'investigasi_regulasi',
          title: 'SOP & Produk Hukum',
          items: [
            { id: 'sop_management', label: 'SOP PermenPAN-RB 35/2012', icon: FileText },
            { id: 'legal_products', label: 'Produk Hukum (Perdir & SK)', icon: Scale },
          ],
        },
      ];

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-xs lg:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}

      <aside
        className={`fixed top-0 bottom-0 left-0 z-50 flex flex-col w-72 bg-gradient-to-b from-[#0a2f1c] via-[#0d3824] to-[#082416] text-slate-100 transition-transform duration-300 ease-in-out border-r border-emerald-950/40 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        } ${isDesktopHidden ? 'lg:-translate-x-full' : 'lg:translate-x-0'}`}
      >
        {/* Brand Header with Dynamic Logo, Name & Hide Toggle */}
        <div className="flex items-center justify-between gap-2.5 px-4 py-4 border-b border-emerald-900/40">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div
              className="flex items-center justify-center w-10 h-10 rounded-xl shadow-md shadow-emerald-950/60 ring-2 ring-emerald-400/20 overflow-hidden shrink-0"
              style={{
                backgroundColor: branding.logoType === 'image' && branding.logoUrl ? '#ffffff' : (branding.logoThemeColor || '#10b981'),
              }}
            >
              {branding.logoType === 'image' && branding.logoUrl ? (
                <img
                  src={branding.logoUrl}
                  alt="Logo Kantor"
                  className="w-full h-full object-contain p-1 rounded-xl"
                />
              ) : (
                <Shield className="w-5 h-5 text-white" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="text-base font-bold tracking-tight text-white truncate">
                  {branding.appName || 'SPI SMART'}
                </span>
                {branding.appTagline && (
                  <span className="px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-amber-300 uppercase bg-amber-950/60 border border-amber-600/30 rounded-xs shrink-0">
                    {branding.appTagline}
                  </span>
                )}
              </div>
              <p className="text-xs font-medium text-emerald-300 truncate" title={branding.shortInstitutionName || branding.institutionName}>
                {branding.shortInstitutionName || 'Perumda Tirta Saiyo Pasaman'}
              </p>
            </div>
          </div>

          {onToggleDesktopHidden && (
            <button
              type="button"
              onClick={onToggleDesktopHidden}
              className="hidden lg:inline-flex items-center justify-center p-1.5 rounded-lg text-emerald-300 hover:text-white hover:bg-emerald-800/60 border border-emerald-700/40 transition-colors shrink-0 cursor-pointer"
              title="Sembunyikan Sidebar"
              aria-label="Sembunyikan Sidebar"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="lg:hidden inline-flex items-center justify-center p-1.5 rounded-lg text-emerald-300 hover:text-white hover:bg-emerald-800/60 border border-emerald-700/40 transition-colors shrink-0 cursor-pointer"
            title="Tutup Menu"
            aria-label="Tutup Menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* User Identity Preview */}
        <div className="px-5 py-3.5 bg-emerald-950/40 border-b border-emerald-900/30 flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white truncate">
              {userProfile?.displayName || 'Pengguna SPI'}
            </p>
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-300/80">
              <span className="truncate">{getRoleBadgeLabel(userProfile?.role)}</span>
              {userProfile?.unitName && (
                <>
                  <span>·</span>
                  <span className="truncate max-w-[100px]">{userProfile.unitName}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Navigation List */}
        <div className="flex-1 px-3 py-4 space-y-6 overflow-y-auto custom-scrollbar">
          {navSections.map((sec) => {
            const filteredItems = sec.items.filter((item) => {
              if (item.hideFor && userProfile?.role && item.hideFor.includes(userProfile.role)) {
                return false;
              }
              if (item.roles && (!userProfile?.role || !item.roles.includes(userProfile.role))) {
                return false;
              }
              return true;
            });

            if (filteredItems.length === 0) return null;

            return (
              <div key={sec.sectionKey + sec.title} className="space-y-1">
                <h3 className="px-3 text-[11px] font-semibold tracking-wider text-emerald-400/70 uppercase">
                  {getSectionTitle(sec.sectionKey, sec.title)}
                </h3>
                {filteredItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  const resolvedLabel = getFeatureLabel(item.id, item.label);
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab(item.id);
                        setIsOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg transition-all ${
                        isActive
                          ? 'bg-gradient-to-r from-emerald-600 to-emerald-700 text-white shadow-sm shadow-emerald-950/40 font-semibold'
                          : 'text-emerald-100/80 hover:bg-emerald-900/40 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 truncate">
                        <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-amber-300' : 'text-emerald-400/80'}`} />
                        <span className="truncate" title={resolvedLabel}>{resolvedLabel}</span>
                      </div>
                      {isActive && <ChevronRight className="w-3.5 h-3.5 text-emerald-200" />}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Footer Logout & Settings */}
        <div className="p-3 border-t border-emerald-900/40 bg-[#072114] space-y-1.5">
          {isFullAccess && onOpenDatabaseBackup && (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onOpenDatabaseBackup('export');
                  setIsOpen(false);
                }}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-bold text-emerald-100 bg-emerald-800/50 hover:bg-emerald-700/60 border border-emerald-600/40 rounded-lg transition-colors cursor-pointer"
                title="Ekspor Database (Super User)"
              >
                <Download className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span className="truncate">Ekspor DB</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onOpenDatabaseBackup('import');
                  setIsOpen(false);
                }}
                className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-bold text-emerald-100 bg-teal-900/50 hover:bg-teal-800/60 border border-teal-600/40 rounded-lg transition-colors cursor-pointer"
                title="Impor Database (Super User)"
              >
                <Upload className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                <span className="truncate">Impor DB</span>
              </button>
            </div>
          )}
          {onOpenManualBook && (
            <button
              onClick={() => {
                onOpenManualBook();
                setIsOpen(false);
              }}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-amber-200 bg-amber-950/40 hover:bg-amber-900/50 border border-amber-700/40 rounded-lg transition-colors cursor-pointer"
              title="Buka Panduan Lengkap Aplikasi & Unduh PDF"
            >
              <BookOpen className="w-3.5 h-3.5 text-amber-300" />
              <span>Manual Book (PDF)</span>
            </button>
          )}
          {isFullAccess && (
            <button
              onClick={() => {
                if (setActiveTab) setActiveTab('user_management');
                setIsOpen(false);
              }}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-emerald-200 bg-emerald-900/30 hover:bg-emerald-800/40 border border-emerald-800/40 rounded-lg transition-colors"
            >
              <Settings className="w-3.5 h-3.5 text-emerald-400" />
              <span>Pengaturan Akun & Profil</span>
            </button>
          )}
          <button
            onClick={logout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-rose-300 bg-rose-950/30 hover:bg-rose-900/40 border border-rose-900/40 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar Sistem</span>
          </button>
        </div>
      </aside>
    </>
  );
};
