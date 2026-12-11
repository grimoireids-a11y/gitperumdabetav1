import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Download,
  Edit2,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  LocateFixed,
  MapPin,
  Navigation,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
  AlertTriangle,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useRolePermissions } from '../../context/RolePermissionsContext';
import { useAppBranding } from '../../context/AppBrandingContext';
import { useFiscalYear } from '../../context/FiscalYearContext';
import { INITIAL_UNITS } from '../../data/initialData';
import { Unit, UserProfile } from '../../types/audit';
import {
  AttendanceDayStatus,
  AttendanceLocation,
  AttendanceLocationType,
  AttendanceRecord,
  AttendanceSettings,
  Employee,
  EmployeeEmploymentStatus,
} from '../../types/hr';
import {
  buildDefaultUsername,
  buildMonthlyAttendanceSummary,
  calculateHaversineDistanceMeters,
  commitEmployeeImport,
  createOrLinkEmployeeLoginAccount,
  DEFAULT_ATTENDANCE_SETTINGS,
  deleteAttendanceLocation,
  deleteEmployee,
  downloadEmployeeImportTemplate,
  exportMonthlyAttendanceExcel,
  formatDurationMinutes,
  getAttendanceShortCode,
  getAttendanceStatusLabel,
  getCurrentLocalHHmmss,
  getDaysInMonth,
  getTodayLocalIso,
  parseCoordinateString,
  parseEmployeeExcelFile,
  ParsedEmployeeImportRow,
  recordEmployeeCheckIn,
  recordEmployeeCheckOut,
  saveAttendanceLocation,
  saveAttendanceSettings,
  saveEmployee,
  saveManualAttendanceRecord,
  seedDefaultAttendanceLocations,
} from '../../lib/attendanceEngine';
import { FISCAL_MONTHS } from '../../lib/featureCatalog';
import { AttendanceLocationMap } from './AttendanceLocationMap';
import { DocumentPrintPreviewModal } from '../common/DocumentPrintPreviewModal';

type ModuleTab = 'checkin' | 'employees' | 'settings' | 'reports';
type ReportViewMode = 'recap' | 'matrix' | 'logs';

const WORKING_DAY_OPTIONS = [
  { day: 1, label: 'Sen' },
  { day: 2, label: 'Sel' },
  { day: 3, label: 'Rab' },
  { day: 4, label: 'Kam' },
  { day: 5, label: 'Jum' },
  { day: 6, label: 'Sab' },
  { day: 0, label: 'Min' },
];

export const EmployeeAttendanceModule: React.FC = () => {
  const { userProfile } = useAuth();
  const { canEditFeature } = useRolePermissions();
  const { branding } = useAppBranding();
  const { activeYear, availableYears } = useFiscalYear();

  const canEditAttendance = canEditFeature('employee_attendance');
  const isSuperUser =
    userProfile?.role === 'KEPALA_SPI' || userProfile?.role === 'ADMIN_SISTEM';
  const isEmployeeOnly = userProfile?.role === 'KARYAWAN';
  const canViewReports =
    !isEmployeeOnly &&
    (isSuperUser ||
      ['DIREKTUR', 'DEWAN_PENGAWAS', 'AUDITOR', 'VIEWER', 'BIDANG_KEUANGAN'].includes(
        userProfile?.role || ''
      ));
  const canViewDirectory =
    !isEmployeeOnly &&
    (isSuperUser ||
      ['DIREKTUR', 'DEWAN_PENGAWAS', 'AUDITOR', 'VIEWER'].includes(
        userProfile?.role || ''
      ));

  const [activeTab, setActiveTab] = useState<ModuleTab>('checkin');

  // Firestore synced collections
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [locations, setLocations] = useState<AttendanceLocation[]>([]);
  const [settings, setSettings] = useState<AttendanceSettings>(DEFAULT_ATTENDANCE_SETTINGS);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);

  // Live clock
  const [nowClock, setNowClock] = useState<string>(getCurrentLocalHHmmss());
  const [todayIso, setTodayIso] = useState<string>(getTodayLocalIso());

  // Global notice banner
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 6000);
  };

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowClock(getCurrentLocalHHmmss());
      setTodayIso(getTodayLocalIso());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (isEmployeeOnly && activeTab !== 'checkin') {
      setActiveTab('checkin');
    }
  }, [isEmployeeOnly, activeTab]);

  useEffect(() => {
    const unsubEmp = onSnapshot(collection(db, 'hr_employees'), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Employee));
      list.sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'));
      setEmployees(list);
    });

    const unsubLoc = onSnapshot(collection(db, 'hr_attendance_locations'), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AttendanceLocation));
      list.sort((a, b) => {
        if (a.locationType === 'KANTOR_PUSAT' && b.locationType !== 'KANTOR_PUSAT') return -1;
        if (b.locationType === 'KANTOR_PUSAT' && a.locationType !== 'KANTOR_PUSAT') return 1;
        return a.name.localeCompare(b.name, 'id');
      });
      setLocations(list);
    });

    const unsubSet = onSnapshot(doc(db, 'hr_attendance_settings', 'global'), (snap) => {
      if (snap.exists()) {
        setSettings({ ...DEFAULT_ATTENDANCE_SETTINGS, ...(snap.data() as AttendanceSettings) });
      } else {
        setSettings(DEFAULT_ATTENDANCE_SETTINGS);
      }
    });

    const unsubRec = onSnapshot(collection(db, 'hr_attendance_records'), (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() } as AttendanceRecord));
      list.sort((a, b) => b.date.localeCompare(a.date));
      setRecords(list);
    });

    const unsubUnits = onSnapshot(collection(db, 'units'), (snap) => {
      const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Unit));
      if (docs.length > 0) {
        setUnits(docs);
      } else {
        setUnits(INITIAL_UNITS.map((u, i) => ({ id: `init-unit-${i + 1}`, ...u })));
      }
    });

    const unsubUsers = onSnapshot(collection(db, 'users'), (snap) => {
      setUsers(snap.docs.map((d) => ({ uid: d.id, ...d.data() } as UserProfile)));
    });

    return () => {
      unsubEmp();
      unsubLoc();
      unsubSet();
      unsubRec();
      unsubUnits();
      unsubUsers();
    };
  }, []);

  // =========================================================================
  // TAB 1: DAILY CHECK-IN & GPS STATE
  // =========================================================================

  const linkedEmployee = useMemo(() => {
    if (!userProfile) return undefined;
    return (
      employees.find((e) => userProfile.employeeId && e.id === userProfile.employeeId) ||
      employees.find((e) => e.linkedUserUid && e.linkedUserUid === userProfile.uid) ||
      employees.find(
        (e) =>
          userProfile.username &&
          e.linkedUsername?.toLowerCase() === userProfile.username.toLowerCase()
      ) ||
      employees.find(
        (e) => userProfile.email && e.email?.toLowerCase() === userProfile.email.toLowerCase()
      ) ||
      employees.find((e) => userProfile.nip && e.nip === userProfile.nip)
    );
  }, [employees, userProfile]);

  const [superSelectedEmployeeId, setSuperSelectedEmployeeId] = useState<string>('');
  const activeEmployeeForCheckIn = useMemo(() => {
    if (isEmployeeOnly) return linkedEmployee;
    if (isSuperUser && superSelectedEmployeeId) {
      return employees.find((e) => e.id === superSelectedEmployeeId) || linkedEmployee;
    }
    return linkedEmployee || (!isEmployeeOnly && isSuperUser ? employees[0] : undefined);
  }, [isEmployeeOnly, isSuperUser, superSelectedEmployeeId, employees, linkedEmployee]);

  const activeLocations = useMemo(() => locations.filter((l) => l.isActive), [locations]);

  const [selectedCheckInLocationId, setSelectedCheckInLocationId] = useState<string>('');

  const availableLocationsForCheckIn = useMemo(() => {
    if (isSuperUser || settings.allowCrossUnitCheckIn || !activeEmployeeForCheckIn) {
      return activeLocations;
    }
    const matching = activeLocations.filter(
      (l) =>
        l.id === activeEmployeeForCheckIn.assignedLocationId ||
        (activeEmployeeForCheckIn.unitId && l.unitId === activeEmployeeForCheckIn.unitId)
    );
    return matching.length > 0 ? matching : activeLocations;
  }, [isSuperUser, settings.allowCrossUnitCheckIn, activeEmployeeForCheckIn, activeLocations]);

  useEffect(() => {
    if (availableLocationsForCheckIn.length === 0) {
      setSelectedCheckInLocationId('');
      return;
    }
    const stillValid = availableLocationsForCheckIn.some(
      (l) => l.id === selectedCheckInLocationId
    );
    if (stillValid) return;

    const preferred =
      availableLocationsForCheckIn.find(
        (l) => l.id === activeEmployeeForCheckIn?.assignedLocationId
      ) ||
      availableLocationsForCheckIn.find(
        (l) => activeEmployeeForCheckIn?.unitId && l.unitId === activeEmployeeForCheckIn.unitId
      ) ||
      availableLocationsForCheckIn[0];

    setSelectedCheckInLocationId(preferred?.id || '');
  }, [availableLocationsForCheckIn, selectedCheckInLocationId, activeEmployeeForCheckIn]);

  const selectedTargetLocation = useMemo(
    () =>
      availableLocationsForCheckIn.find((l) => l.id === selectedCheckInLocationId) ||
      availableLocationsForCheckIn[0],
    [availableLocationsForCheckIn, selectedCheckInLocationId]
  );

  // Live GPS coordinates
  const [gpsLat, setGpsLat] = useState<number | null>(null);
  const [gpsLng, setGpsLng] = useState<number | null>(null);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');
  const [checkInNotes, setCheckInNotes] = useState('');
  const [isSubmittingAttendance, setIsSubmittingAttendance] = useState(false);

  const acquireGpsPosition = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Perangkat atau browser ini tidak mendukung sensor lokasi GPS.');
      return;
    }
    setGpsLoading(true);
    setGpsError('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLat(Math.round(pos.coords.latitude * 1000000) / 1000000);
        setGpsLng(Math.round(pos.coords.longitude * 1000000) / 1000000);
        setGpsAccuracy(Math.round(pos.coords.accuracy));
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Izin akses lokasi ditolak browser. Aktifkan izin Lokasi (GPS) agar dapat mengambil absensi.'
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsError('Sinyal lokasi GPS tidak tersedia saat ini. Pastikan GPS perangkat aktif.');
        } else {
          setGpsError('Waktu pencarian sinyal GPS habis. Coba klik Perbarui Lokasi GPS lagi.');
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  useEffect(() => {
    if (activeTab === 'checkin') {
      acquireGpsPosition();
    }
  }, [activeTab]);

  const distanceToTarget = useMemo(() => {
    if (
      gpsLat === null ||
      gpsLng === null ||
      !selectedTargetLocation
    ) {
      return null;
    }
    return calculateHaversineDistanceMeters(
      gpsLat,
      gpsLng,
      selectedTargetLocation.latitude,
      selectedTargetLocation.longitude
    );
  }, [gpsLat, gpsLng, selectedTargetLocation]);

  const activeRadiusLimit =
    selectedTargetLocation?.radiusMeters || settings.defaultRadiusMeters || 30;
  const isWithinRadius =
    distanceToTarget !== null ? distanceToTarget <= activeRadiusLimit : false;

  const todayRecordForActiveEmployee = useMemo(() => {
    if (!activeEmployeeForCheckIn) return undefined;
    return records.find(
      (r) => r.employeeId === activeEmployeeForCheckIn.id && r.date === todayIso
    );
  }, [records, activeEmployeeForCheckIn, todayIso]);

  const personalMonthlyRecords = useMemo(() => {
    if (!activeEmployeeForCheckIn) return [];
    const [yStr, mStr] = todayIso.split('-');
    const yr = parseInt(yStr, 10);
    const mo = parseInt(mStr, 10);
    return records
      .filter(
        (r) =>
          r.employeeId === activeEmployeeForCheckIn.id &&
          r.year === yr &&
          r.month === mo
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [records, activeEmployeeForCheckIn, todayIso]);

  const handleDoCheckIn = async () => {
    if (!canEditAttendance) {
      showNotice('error', 'Role Anda saat ini hanya memiliki akses Lihat pada modul Absensi.');
      return;
    }
    if (!activeEmployeeForCheckIn) {
      showNotice('error', 'Profil karyawan belum tertaut dengan akun Anda.');
      return;
    }
    if (!selectedTargetLocation) {
      showNotice(
        'error',
        'Belum ada titik koordinat lokasi kantor yang ditetapkan oleh Super User.'
      );
      return;
    }
    if (gpsLat === null || gpsLng === null || distanceToTarget === null) {
      showNotice('error', 'Koordinat GPS Anda belum terbaca. Klik "Perbarui GPS" terlebih dahulu.');
      return;
    }
    if (settings.strictGeofence && !isWithinRadius) {
      showNotice(
        'error',
        `Absen masuk ditolak: jarak Anda ${distanceToTarget} m masih melebihi batas toleransi ${activeRadiusLimit} m dari titik ${selectedTargetLocation.name}.`
      );
      return;
    }

    setIsSubmittingAttendance(true);
    try {
      await recordEmployeeCheckIn({
        employee: activeEmployeeForCheckIn,
        location: selectedTargetLocation,
        settings,
        latitude: gpsLat,
        longitude: gpsLng,
        accuracyMeters: gpsAccuracy || 0,
        distanceMeters: distanceToTarget,
        withinRadius: isWithinRadius,
        notes: checkInNotes,
        userUid: userProfile?.uid,
        existingTodayRecord: todayRecordForActiveEmployee,
      });
      setCheckInNotes('');
      showNotice(
        'success',
        `Absen masuk ${activeEmployeeForCheckIn.fullName} berhasil dicatat pada ${nowClock} (jarak ${distanceToTarget} m).`
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Gagal menyimpan absen masuk.');
    } finally {
      setIsSubmittingAttendance(false);
    }
  };

  const handleDoCheckOut = async () => {
    if (!canEditAttendance) {
      showNotice('error', 'Role Anda saat ini hanya memiliki akses Lihat pada modul Absensi.');
      return;
    }
    if (!activeEmployeeForCheckIn || !todayRecordForActiveEmployee) {
      showNotice('error', 'Anda belum melakukan absen masuk hari ini.');
      return;
    }
    if (!selectedTargetLocation) {
      showNotice('error', 'Titik koordinat lokasi belum tersedia.');
      return;
    }
    if (gpsLat === null || gpsLng === null || distanceToTarget === null) {
      showNotice('error', 'Koordinat GPS Anda belum terbaca. Klik "Perbarui GPS" terlebih dahulu.');
      return;
    }
    if (settings.strictGeofence && !isWithinRadius) {
      showNotice(
        'error',
        `Absen pulang ditolak: jarak Anda ${distanceToTarget} m masih di luar radius ${activeRadiusLimit} m.`
      );
      return;
    }

    setIsSubmittingAttendance(true);
    try {
      await recordEmployeeCheckOut({
        existingRecord: todayRecordForActiveEmployee,
        location: selectedTargetLocation,
        settings,
        latitude: gpsLat,
        longitude: gpsLng,
        accuracyMeters: gpsAccuracy || 0,
        distanceMeters: distanceToTarget,
        withinRadius: isWithinRadius,
        notes: checkInNotes,
      });
      setCheckInNotes('');
      showNotice(
        'success',
        `Absen pulang ${activeEmployeeForCheckIn.fullName} berhasil dicatat pada ${nowClock}.`
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Gagal menyimpan absen pulang.');
    } finally {
      setIsSubmittingAttendance(false);
    }
  };

  // =========================================================================
  // TAB 2: EMPLOYEE DIRECTORY & EXCEL IMPORT
  // =========================================================================

  const [empSearch, setEmpSearch] = useState('');
  const [empUnitFilter, setEmpUnitFilter] = useState('ALL');
  const [isEmpModalOpen, setIsEmpModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);

  const [empNip, setEmpNip] = useState('');
  const [empName, setEmpName] = useState('');
  const [empPos, setEmpPos] = useState('');
  const [empUnitId, setEmpUnitId] = useState('');
  const [empStatus, setEmpStatus] = useState<EmployeeEmploymentStatus>('Pegawai Tetap');
  const [empEmail, setEmpEmail] = useState('');
  const [empPhone, setEmpPhone] = useState('');
  const [empUsername, setEmpUsername] = useState('');
  const [empPassword, setEmpPassword] = useState('');
  const [empCreateAccount, setEmpCreateAccount] = useState(true);
  const [showEmpPassword, setShowEmpPassword] = useState(false);
  const [isSavingEmployee, setIsSavingEmployee] = useState(false);
  const [empLocId, setEmpLocId] = useState('');
  const [empActive, setEmpActive] = useState(true);

  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [accountTargetEmp, setAccountTargetEmp] = useState<Employee | null>(null);
  const [accountUsername, setAccountUsername] = useState('');
  const [accountEmail, setAccountEmail] = useState('');
  const [accountPassword, setAccountPassword] = useState('');
  const [showAccountPassword, setShowAccountPassword] = useState(false);
  const [isSavingAccount, setIsSavingAccount] = useState(false);

  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importRows, setImportRows] = useState<ParsedEmployeeImportRow[]>([]);
  const [importFileName, setImportFileName] = useState('');
  const [skipDuplicates, setSkipDuplicates] = useState(false);
  const [createLoginAccounts, setCreateLoginAccounts] = useState(true);
  const [importDefaultPassword, setImportDefaultPassword] = useState('pegawai123');
  const [isImporting, setIsImporting] = useState(false);

  const openAddEmployeeModal = () => {
    setEditingEmp(null);
    setEmpNip('');
    setEmpName('');
    setEmpPos('Staf Operasional');
    const firstUnit = units[0];
    setEmpUnitId(firstUnit?.id || '');
    setEmpStatus('Pegawai Tetap');
    setEmpEmail('');
    setEmpPhone('');
    setEmpUsername('');
    setEmpPassword('');
    setEmpCreateAccount(true);
    setShowEmpPassword(false);
    const matchedLoc =
      locations.find((l) => l.unitId === firstUnit?.id) || locations[0];
    setEmpLocId(matchedLoc?.id || '');
    setEmpActive(true);
    setIsEmpModalOpen(true);
  };

  const openEditEmployeeModal = (emp: Employee) => {
    const existingLinkedUser = users.find(
      (u) => u.uid === emp.linkedUserUid || u.employeeId === emp.id
    );
    setEditingEmp(emp);
    setEmpNip(emp.nip);
    setEmpName(emp.fullName);
    setEmpPos(emp.position);
    setEmpUnitId(emp.unitId);
    setEmpStatus(emp.employmentStatus);
    setEmpEmail(emp.email);
    setEmpPhone(emp.phone);
    setEmpUsername(emp.linkedUsername || existingLinkedUser?.username || '');
    setEmpPassword('');
    setEmpCreateAccount(Boolean(emp.linkedUserUid || existingLinkedUser));
    setShowEmpPassword(false);
    setEmpLocId(emp.assignedLocationId || '');
    setEmpActive(emp.isActive);
    setIsEmpModalOpen(true);
  };

  const handleSaveEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperUser) return;

    const existingLinkedUser = editingEmp
      ? users.find((u) => u.uid === editingEmp.linkedUserUid || u.employeeId === editingEmp.id)
      : undefined;
    const hasExistingAccount = Boolean(editingEmp?.linkedUserUid || existingLinkedUser);
    const trimmedPassword = empPassword.trim();

    if (empCreateAccount) {
      if (!hasExistingAccount && trimmedPassword.length < 6) {
        showNotice(
          'error',
          'Kata sandi karyawan wajib diisi minimal 6 karakter agar karyawan dapat login.'
        );
        return;
      }
      if (hasExistingAccount && trimmedPassword.length > 0 && trimmedPassword.length < 6) {
        showNotice('error', 'Kata sandi baru minimal 6 karakter.');
        return;
      }
    }

    const selUnit = units.find((u) => u.id === empUnitId);
    const selLoc =
      locations.find((l) => l.id === empLocId) ||
      locations.find((l) => l.unitId === empUnitId);
    const nowIso = new Date().toISOString();
    const id = editingEmp?.id || `emp-${Date.now()}`;
    const cleanUsernameInput = empUsername.trim().toLowerCase().replace(/\s+/g, '');
    const resolvedUsername = cleanUsernameInput || editingEmp?.linkedUsername || '';
    const resolvedLinkedUid = editingEmp?.linkedUserUid || existingLinkedUser?.uid || '';

    const empObj: Employee = {
      id,
      nip: empNip.trim(),
      fullName: empName.trim(),
      position: empPos.trim() || 'Staf Operasional',
      unitId: selUnit?.id || empUnitId,
      unitName: selUnit?.name || 'Kantor Pusat',
      employmentStatus: empStatus,
      email: empEmail.trim().toLowerCase(),
      phone: empPhone.trim(),
      assignedLocationId: selLoc?.id || '',
      assignedLocationName: selLoc?.name || '',
      ...(resolvedLinkedUid ? { linkedUserUid: resolvedLinkedUid } : {}),
      ...(resolvedUsername ? { linkedUsername: resolvedUsername } : {}),
      isActive: empActive,
      createdBy: editingEmp?.createdBy || userProfile?.displayName || 'Superuser',
      createdAt: editingEmp?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    setIsSavingEmployee(true);
    try {
      await saveEmployee(empObj);
      if (empCreateAccount) {
        const accountRes = await createOrLinkEmployeeLoginAccount(
          empObj,
          trimmedPassword || undefined,
          cleanUsernameInput || undefined
        );
        setIsEmpModalOpen(false);
        if (trimmedPassword) {
          showNotice(
            'success',
            `Data karyawan "${empObj.fullName}" & akun login tersimpan. Username: ${accountRes.username} | Kata Sandi: ${accountRes.passwordUsed}`
          );
        } else {
          showNotice(
            'success',
            `Data karyawan "${empObj.fullName}" & akun @${accountRes.username} berhasil diperbarui.`
          );
        }
      } else {
        setIsEmpModalOpen(false);
        showNotice('success', `Data karyawan "${empObj.fullName}" berhasil disimpan.`);
      }
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Gagal menyimpan data karyawan.');
    } finally {
      setIsSavingEmployee(false);
    }
  };

  const handleDeleteEmployeeClick = async (emp: Employee) => {
    if (!isSuperUser) return;
    if (!window.confirm(`Hapus data karyawan "${emp.fullName}" (${emp.nip})?`)) return;
    try {
      await deleteEmployee(emp.id);
      showNotice('success', `Karyawan "${emp.fullName}" berhasil dihapus.`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Gagal menghapus karyawan.');
    }
  };

  const openAccountModal = (emp: Employee, linkedUser?: UserProfile) => {
    if (!isSuperUser) return;
    const defaultUser =
      linkedUser?.username || emp.linkedUsername || buildDefaultUsername(emp);
    const defaultEmail =
      linkedUser?.email || emp.email || `${defaultUser}@tirtasaiyo.co.id`;
    setAccountTargetEmp(emp);
    setAccountUsername(defaultUser);
    setAccountEmail(defaultEmail);
    setAccountPassword('');
    setShowAccountPassword(false);
    setIsAccountModalOpen(true);
  };

  const handleSaveEmployeeAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperUser || !accountTargetEmp) return;

    const cleanPass = accountPassword.trim();
    if (cleanPass.length < 6) {
      showNotice('error', 'Kata sandi karyawan minimal 6 karakter.');
      return;
    }

    setIsSavingAccount(true);
    try {
      const updatedEmp: Employee = {
        ...accountTargetEmp,
        email: accountEmail.trim().toLowerCase() || accountTargetEmp.email,
        linkedUsername:
          accountUsername.trim().toLowerCase().replace(/\s+/g, '') ||
          accountTargetEmp.linkedUsername,
      };
      const res = await createOrLinkEmployeeLoginAccount(
        updatedEmp,
        cleanPass,
        accountUsername.trim()
      );
      setIsAccountModalOpen(false);
      showNotice(
        'success',
        `Akun login KARYAWAN untuk ${accountTargetEmp.fullName} berhasil disimpan -> Username: ${res.username} | Kata Sandi: ${res.passwordUsed}`
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Gagal menyimpan akun login karyawan.');
    } finally {
      setIsSavingAccount(false);
    }
  };

  const handleImportFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    try {
      const parsed = await parseEmployeeExcelFile(file, units, employees);
      setImportRows(parsed);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Gagal membaca file Excel.');
      setImportRows([]);
    }
  };

  const handleCommitImport = async () => {
    if (!isSuperUser || importRows.length === 0) return;
    setIsImporting(true);
    try {
      const res = await commitEmployeeImport({
        rows: importRows,
        locations,
        skipDuplicates,
        createLoginAccounts,
        defaultPassword: importDefaultPassword,
        actorName: userProfile?.displayName || 'Superuser',
      });
      setIsImportModalOpen(false);
      setImportRows([]);
      setImportFileName('');
      showNotice(
        'success',
        `Import Excel selesai: ${res.createdCount} karyawan baru, ${res.updatedCount} diperbarui, ${res.accountsCreated} akun login dibuat (sandi awal: ${importDefaultPassword}).`
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Gagal mengimpor data karyawan.');
    } finally {
      setIsImporting(false);
    }
  };

  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return employees.filter((e) => {
      if (empUnitFilter !== 'ALL' && e.unitId !== empUnitFilter) return false;
      if (!q) return true;
      return (
        e.fullName.toLowerCase().includes(q) ||
        e.nip.toLowerCase().includes(q) ||
        e.position.toLowerCase().includes(q) ||
        e.unitName.toLowerCase().includes(q)
      );
    });
  }, [employees, empSearch, empUnitFilter]);

  // =========================================================================
  // TAB 3: SUPERUSER SETTINGS (TIME TOLERANCE & COORDINATE PINNING)
  // =========================================================================

  const [settingsForm, setSettingsForm] = useState<AttendanceSettings>(DEFAULT_ATTENDANCE_SETTINGS);
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

  const handleToggleWorkingDay = (day: number) => {
    setSettingsForm((prev) => {
      const exists = prev.workingDays.includes(day);
      return {
        ...prev,
        workingDays: exists
          ? prev.workingDays.filter((d) => d !== day)
          : [...prev.workingDays, day],
      };
    });
  };

  const handleSaveSettingsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperUser) return;
    setIsSavingSettings(true);
    try {
      await saveAttendanceSettings({
        ...settingsForm,
        id: 'global',
        updatedBy: userProfile?.displayName || 'Superuser',
        updatedAt: new Date().toISOString(),
      });
      showNotice('success', 'Pengaturan jam kerja, toleransi keterlambatan, dan geofence tersimpan.');
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setIsSavingSettings(false);
    }
  };

  // Coordinate Picker State
  const [selectedLocId, setSelectedLocId] = useState<string>('');
  const [locCode, setLocCode] = useState('KP-PUSAT');
  const [locName, setLocName] = useState('Kantor Pusat Perumda Air Minum Tirta Saiyo');
  const [locType, setLocType] = useState<AttendanceLocationType>('KANTOR_PUSAT');
  const [locUnitId, setLocUnitId] = useState('');
  const [locAddress, setLocAddress] = useState('Lubuk Sikaping, Kab. Pasaman');
  const [locLat, setLocLat] = useState<number>(0.1305);
  const [locLng, setLocLng] = useState<number>(100.167);
  const [locRadius, setLocRadius] = useState<number>(30);
  const [locActive, setLocActive] = useState(true);
  const [coordPasteInput, setCoordPasteInput] = useState('');
  const [isSavingLocation, setIsSavingLocation] = useState(false);
  const [isSeedingLocations, setIsSeedingLocations] = useState(false);

  const loadLocationToForm = (loc: AttendanceLocation) => {
    setSelectedLocId(loc.id);
    setLocCode(loc.code);
    setLocName(loc.name);
    setLocType(loc.locationType);
    setLocUnitId(loc.unitId || '');
    setLocAddress(loc.address || '');
    setLocLat(loc.latitude);
    setLocLng(loc.longitude);
    setLocRadius(loc.radiusMeters || 30);
    setLocActive(loc.isActive);
  };

  useEffect(() => {
    if (locations.length > 0 && !selectedLocId) {
      loadLocationToForm(locations[0]);
    }
  }, [locations, selectedLocId]);

  const handleNewLocationForm = () => {
    setSelectedLocId('__new__');
    setLocCode(`TITIK-${locations.length + 1}`);
    setLocName('');
    setLocType('UNIT_PELAYANAN');
    setLocUnitId('');
    setLocAddress('Kabupaten Pasaman');
    setLocLat(0.1305);
    setLocLng(100.167);
    setLocRadius(settings.defaultRadiusMeters || 30);
    setLocActive(true);
  };

  const handleSeedPasamanLocations = async () => {
    if (!isSuperUser) return;
    setIsSeedingLocations(true);
    try {
      const count = await seedDefaultAttendanceLocations(
        units,
        userProfile?.displayName || 'Superuser'
      );
      showNotice(
        'success',
        `${count} titik koordinat awal (Kantor Pusat + 12 Unit Pelayanan Pasaman) berhasil dimuat. Sesuaikan pin peta masing-masing.`
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Gagal memuat default lokasi.');
    } finally {
      setIsSeedingLocations(false);
    }
  };

  const handleUseDeviceGpsForPin = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      showNotice('error', 'Browser tidak mendukung pengambilan GPS perangkat.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocLat(Math.round(pos.coords.latitude * 1000000) / 1000000);
        setLocLng(Math.round(pos.coords.longitude * 1000000) / 1000000);
        showNotice(
          'success',
          `Titik koordinat diperbarui dari GPS perangkat (akurasi ±${Math.round(pos.coords.accuracy)} m).`
        );
      },
      () => {
        showNotice('error', 'Gagal membaca GPS perangkat. Izinkan akses lokasi di browser.');
      },
      { enableHighAccuracy: true, timeout: 12000 }
    );
  };

  const handleParseCoordPaste = () => {
    const parsed = parseCoordinateString(coordPasteInput);
    if (!parsed) {
      showNotice(
        'error',
        'Format tidak dikenali. Contoh valid: "0.130512, 100.167025" atau URL Google Maps.'
      );
      return;
    }
    setLocLat(Math.round(parsed.lat * 1000000) / 1000000);
    setLocLng(Math.round(parsed.lng * 1000000) / 1000000);
    setCoordPasteInput('');
    showNotice('success', `Koordinat diterapkan ke peta: ${parsed.lat}, ${parsed.lng}`);
  };

  const handleSaveLocationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperUser) return;
    setIsSavingLocation(true);
    try {
      const id =
        selectedLocId && selectedLocId !== '__new__'
          ? selectedLocId
          : `loc-${locCode.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now().toString().slice(-4)}`;
      const locPayload: AttendanceLocation = {
        id,
        unitId: locUnitId,
        code: locCode.trim().toUpperCase(),
        name: locName.trim(),
        locationType: locType,
        address: locAddress.trim(),
        latitude: Number(locLat),
        longitude: Number(locLng),
        radiusMeters: Math.max(5, Number(locRadius) || 30),
        isActive: locActive,
        updatedBy: userProfile?.displayName || 'Superuser',
        updatedAt: new Date().toISOString(),
      };
      await saveAttendanceLocation(locPayload);
      setSelectedLocId(id);
      showNotice(
        'success',
        `Koordinat "${locPayload.name}" (radius ${locPayload.radiusMeters} m) berhasil disimpan.`
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Gagal menyimpan titik lokasi.');
    } finally {
      setIsSavingLocation(false);
    }
  };

  const handleDeleteLocationClick = async (locId: string, locTitle: string) => {
    if (!isSuperUser) return;
    if (!window.confirm(`Hapus titik koordinat "${locTitle}"?`)) return;
    try {
      await deleteAttendanceLocation(locId);
      setSelectedLocId('');
      showNotice('success', `Titik lokasi "${locTitle}" dihapus.`);
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Gagal menghapus titik lokasi.');
    }
  };

  // =========================================================================
  // TAB 4: MONTHLY ATTENDANCE REPORT & MANUAL OVERRIDE
  // =========================================================================

  const currentMonthDefault = parseInt(todayIso.split('-')[1] || '1', 10);
  const currentYearDefault = parseInt(todayIso.split('-')[0] || String(activeYear), 10);

  const [reportMonth, setReportMonth] = useState<number>(currentMonthDefault);
  const [reportYear, setReportYear] = useState<number>(currentYearDefault || activeYear);
  const [reportUnitFilter, setReportUnitFilter] = useState<string>('ALL');
  const [reportSearch, setReportSearch] = useState<string>('');
  const [reportViewMode, setReportViewMode] = useState<ReportViewMode>('recap');
  const [isPrintReportOpen, setIsPrintReportOpen] = useState(false);

  // Manual attendance override modal
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualEmpId, setManualEmpId] = useState('');
  const [manualDate, setManualDate] = useState(todayIso);
  const [manualStatus, setManualStatus] = useState<AttendanceDayStatus>('HADIR');
  const [manualInTime, setManualInTime] = useState(settings.checkInTime);
  const [manualOutTime, setManualOutTime] = useState(settings.checkOutTime);
  const [manualReason, setManualReason] = useState('');

  const openManualModal = (empId?: string, dateStr?: string, existingStatus?: AttendanceDayStatus) => {
    if (!isSuperUser) return;
    setManualEmpId(empId || employees[0]?.id || '');
    setManualDate(dateStr || todayIso);
    setManualStatus(existingStatus || 'HADIR');
    setManualInTime(settings.checkInTime);
    setManualOutTime(settings.checkOutTime);
    setManualReason('');
    setIsManualModalOpen(true);
  };

  const handleSaveManualRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((item) => item.id === manualEmpId);
    if (!emp) return;
    try {
      await saveManualAttendanceRecord({
        employee: emp,
        date: manualDate,
        status: manualStatus,
        checkInTime: manualInTime,
        checkOutTime: manualOutTime,
        reason: manualReason || 'Penyesuaian resmi oleh Superuser / Kepegawaian',
        actorName: userProfile?.displayName || 'Superuser',
        settings,
      });
      setIsManualModalOpen(false);
      showNotice(
        'success',
        `Status absensi ${emp.fullName} tanggal ${manualDate} (${getAttendanceStatusLabel(manualStatus)}) tersimpan.`
      );
    } catch (err) {
      showNotice('error', err instanceof Error ? err.message : 'Gagal menyimpan penyesuaian.');
    }
  };

  const filteredEmployeesForReport = useMemo(() => {
    const q = reportSearch.trim().toLowerCase();
    return employees.filter((e) => {
      if (reportUnitFilter !== 'ALL' && e.unitId !== reportUnitFilter) return false;
      if (!q) return true;
      return (
        e.fullName.toLowerCase().includes(q) ||
        e.nip.toLowerCase().includes(q) ||
        e.unitName.toLowerCase().includes(q)
      );
    });
  }, [employees, reportUnitFilter, reportSearch]);

  const monthlySummaries = useMemo(
    () =>
      buildMonthlyAttendanceSummary(
        filteredEmployeesForReport,
        records,
        reportYear,
        reportMonth,
        settings.workingDays,
        todayIso
      ),
    [filteredEmployeesForReport, records, reportYear, reportMonth, settings.workingDays, todayIso]
  );

  const reportKpis = useMemo(() => {
    const count = monthlySummaries.length;
    const avgPct =
      count > 0
        ? Math.round(
            (monthlySummaries.reduce((acc, s) => acc + s.disciplinePct, 0) / count) * 10
          ) / 10
        : 0;
    const totalLateEvents = monthlySummaries.reduce((acc, s) => acc + s.lateCount, 0);
    const totalOutRadius = monthlySummaries.reduce((acc, s) => acc + s.outOfRadiusCount, 0);
    return { count, avgPct, totalLateEvents, totalOutRadius };
  }, [monthlySummaries]);

  const monthlyCoordinateLogs = useMemo(() => {
    const allowedEmpIds = new Set(filteredEmployeesForReport.map((e) => e.id));
    return records
      .filter(
        (r) =>
          r.year === reportYear &&
          r.month === reportMonth &&
          allowedEmpIds.has(r.employeeId)
      )
      .sort((a, b) => b.date.localeCompare(a.date) || a.employeeName.localeCompare(b.employeeName));
  }, [records, reportYear, reportMonth, filteredEmployeesForReport]);

  const daysInReportMonth = useMemo(
    () => getDaysInMonth(reportYear, reportMonth),
    [reportYear, reportMonth]
  );

  const reportYearOptions = useMemo(() => {
    const recYears = records.map((r) => r.year).filter((y) => typeof y === 'number' && y > 0);
    return Array.from(new Set([...availableYears, ...recYears, currentYearDefault])).sort(
      (a, b) => b - a
    );
  }, [availableYears, records, currentYearDefault]);

  const monthTitleName = FISCAL_MONTHS[reportMonth - 1] || String(reportMonth);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-emerald-700 shrink-0" />
              <span>
                {isEmployeeOnly
                  ? 'Absensi Karyawan Berbasis Koordinat GPS'
                  : 'Absensi Karyawan GPS, Master Pegawai & Laporan Bulanan'}
              </span>
            </h2>
            <span className="px-2 py-0.5 text-[11px] font-bold font-mono bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-md tabular-nums">
              Radius Maks {settings.defaultRadiusMeters} m
            </span>
          </div>
          <p className="text-xs text-slate-600">
            {isEmployeeOnly
              ? 'Ambil absen masuk dan pulang secara akurat dalam radius koordinat unit kerja yang ditetapkan Super User.'
              : 'Kelola database karyawan via Excel, titik koordinat Kantor Pusat & 12 Unit Pelayanan Pasaman, toleransi waktu, serta terbitkan laporan absensi bulanan resmi.'}
          </p>
        </div>

        {/* Navigation Tabs (Hidden completely for KARYAWAN except checkin) */}
        {!isEmployeeOnly && (
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('checkin')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'checkin'
                  ? 'bg-emerald-700 text-white shadow-2xs'
                  : 'text-slate-700 hover:bg-white'
              }`}
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Absen Harian &amp; GPS</span>
            </button>

            {canViewDirectory && (
              <button
                type="button"
                onClick={() => setActiveTab('employees')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'employees'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Data Karyawan ({employees.length})</span>
              </button>
            )}

            {isSuperUser && (
              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'settings'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Koordinat &amp; Toleransi</span>
              </button>
            )}

            {canViewReports && (
              <button
                type="button"
                onClick={() => setActiveTab('reports')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === 'reports'
                    ? 'bg-emerald-700 text-white shadow-2xs'
                    : 'text-slate-700 hover:bg-white'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Laporan Bulanan</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {notice && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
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
            className="text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 1: DAILY COORDINATE ATTENDANCE CHECK-IN / CHECK-OUT             */}
      {/* =================================================================== */}
      {activeTab === 'checkin' && (
        <div className="space-y-5">
          {/* Live Clock & Schedule Bar */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Waktu Sistem Sekarang
              </p>
              <p className="text-2xl font-black text-slate-900 font-mono tabular-nums mt-1">
                {nowClock}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                {new Intl.DateTimeFormat('id-ID', {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                }).format(new Date())}
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Jadwal &amp; Toleransi Waktu
              </p>
              <p className="text-base font-extrabold text-slate-900 font-mono tabular-nums mt-1">
                {settings.checkInTime} – {settings.checkOutTime}
              </p>
              <p className="text-xs text-slate-600 mt-1">
                Toleransi masuk: <strong className="text-emerald-800">{settings.lateToleranceMinutes} menit</strong> ·
                Pulang: <strong className="text-emerald-800">{settings.earlyLeaveToleranceMinutes} menit</strong>
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Jarak GPS ke Titik Kantor
              </p>
              <p
                className={`text-2xl font-black font-mono tabular-nums mt-1 ${
                  distanceToTarget === null
                    ? 'text-slate-400'
                    : isWithinRadius
                    ? 'text-emerald-700'
                    : 'text-rose-700'
                }`}
              >
                {distanceToTarget === null ? '—' : `${distanceToTarget} m`}
              </p>
              <p className="text-xs text-slate-600 mt-0.5">
                {distanceToTarget === null
                  ? 'Mengambil posisi GPS...'
                  : isWithinRadius
                  ? `Valid dalam radius <= ${activeRadiusLimit} m`
                  : `Di luar batas toleransi ${activeRadiusLimit} m`}
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Status Absensi Hari Ini
              </p>
              {todayRecordForActiveEmployee ? (
                <>
                  <p className="text-sm font-extrabold text-emerald-800 mt-1">
                    {getAttendanceStatusLabel(todayRecordForActiveEmployee.status)}
                  </p>
                  <p className="text-xs font-mono tabular-nums text-slate-600 mt-1">
                    Masuk: <strong>{todayRecordForActiveEmployee.checkInTime || '-'}</strong> · Pulang:{' '}
                    <strong>{todayRecordForActiveEmployee.checkOutTime || '-'}</strong>
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-extrabold text-amber-700 mt-1">Belum Absen Masuk</p>
                  <p className="text-xs text-slate-500 mt-1">Silakan lakukan absen masuk di bawah.</p>
                </>
              )}
            </div>
          </div>

          {!activeEmployeeForCheckIn ? (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-6 text-center space-y-2">
              <AlertTriangle className="w-8 h-8 text-amber-600 mx-auto" />
              <h3 className="text-sm font-bold text-amber-950">
                Data Karyawan Belum Terhubung ke Akun Anda
              </h3>
              <p className="text-xs text-amber-900 max-w-xl mx-auto leading-relaxed">
                {isSuperUser
                  ? 'Belum ada data karyawan di Master Data Karyawan. Tambahkan karyawan secara manual atau impor Excel melalui tab "Data Karyawan" terlebih dahulu.'
                  : 'Akun Anda belum tertaut dengan profil kepegawaian. Hubungi Kepala SPI / Admin Sistem untuk menghubungkan akun Anda di Data Karyawan.'}
              </p>
              {isSuperUser && (
                <button
                  type="button"
                  onClick={() => setActiveTab('employees')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer mt-2"
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Buka Data Karyawan</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left Column: Employee Identity, Target Unit & Check-In/Out Action */}
              <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
                <div className="pb-3 border-b border-slate-100 flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider">
                      Identitas Pegawai
                    </p>
                    <h3 className="text-sm font-extrabold text-slate-900 mt-0.5">
                      {activeEmployeeForCheckIn.fullName}
                    </h3>
                    <p className="text-xs text-slate-600">
                      NIP. <span className="font-mono font-semibold">{activeEmployeeForCheckIn.nip}</span> ·{' '}
                      {activeEmployeeForCheckIn.position}
                    </p>
                    <p className="text-xs font-semibold text-slate-700 mt-0.5 flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-emerald-700" />
                      <span>{activeEmployeeForCheckIn.unitName}</span>
                    </p>
                  </div>
                </div>

                {isSuperUser && employees.length > 0 && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Mode Superuser — Pilih Karyawan (Uji / Input Atas Nama):
                    </label>
                    <select
                      value={activeEmployeeForCheckIn.id}
                      onChange={(e) => setSuperSelectedEmployeeId(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg font-semibold text-slate-800"
                    >
                      {employees.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.fullName} ({e.unitName})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Titik Koordinat Lokasi Absensi
                  </label>
                  {availableLocationsForCheckIn.length === 0 ? (
                    <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
                      Belum ada titik koordinat lokasi yang aktif. Super User wajib menetapkan titik koordinat terlebih dahulu.
                    </div>
                  ) : (
                    <select
                      value={selectedTargetLocation?.id || ''}
                      onChange={(e) => setSelectedCheckInLocationId(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                    >
                      {availableLocationsForCheckIn.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.name} (Radius {loc.radiusMeters} m)
                        </option>
                      ))}
                    </select>
                  )}
                  {selectedTargetLocation && (
                    <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-1">
                      Titik Acuan: {selectedTargetLocation.latitude.toFixed(6)},{' '}
                      {selectedTargetLocation.longitude.toFixed(6)}
                    </p>
                  )}
                </div>

                {/* Live GPS Box */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <LocateFixed className="w-4 h-4 text-emerald-700" />
                      <span>Posisi GPS Perangkat Anda</span>
                    </span>
                    <button
                      type="button"
                      onClick={acquireGpsPosition}
                      disabled={gpsLoading}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold bg-white hover:bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RefreshCw className={`w-3 h-3 ${gpsLoading ? 'animate-spin' : ''}`} />
                      <span>{gpsLoading ? 'Mencari...' : 'Perbarui GPS'}</span>
                    </button>
                  </div>

                  {gpsError ? (
                    <p className="text-rose-700 font-medium leading-relaxed">{gpsError}</p>
                  ) : gpsLat !== null && gpsLng !== null ? (
                    <div className="space-y-1 font-mono tabular-nums text-[11px] text-slate-700">
                      <p>
                        Koordinat Anda:{' '}
                        <strong>
                          {gpsLat.toFixed(6)}, {gpsLng.toFixed(6)}
                        </strong>
                      </p>
                      <p>
                        Akurasi Sinyal GPS: <strong>±{gpsAccuracy ?? 0} meter</strong>
                      </p>
                      {distanceToTarget !== null && (
                        <p
                          className={`font-sans font-bold text-xs pt-1 ${
                            isWithinRadius ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {isWithinRadius
                            ? `Anda berada ${distanceToTarget} m dari titik kantor (Memenuhi batas <= ${activeRadiusLimit} m)`
                            : `Anda berjarak ${distanceToTarget} m — silakan mendekat ${(distanceToTarget - activeRadiusLimit).toFixed(1)} m lagi ke area kantor`}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-slate-500">Menunggu pembacaan koordinat GPS...</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Catatan Kehadiran <span className="text-slate-400 font-normal">(Opsional)</span>
                  </label>
                  <input
                    type="text"
                    value={checkInNotes}
                    onChange={(e) => setCheckInNotes(e.target.value)}
                    placeholder="Misal: Tugas piket pagi / persiapan operasional..."
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>

                {/* Action Buttons */}
                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleDoCheckIn}
                    disabled={
                      !canEditAttendance ||
                      isSubmittingAttendance ||
                      !selectedTargetLocation ||
                      gpsLat === null ||
                      Boolean(todayRecordForActiveEmployee?.checkInTime) ||
                      (settings.strictGeofence && !isWithinRadius)
                    }
                    className="flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-extrabold text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:text-slate-500 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      {todayRecordForActiveEmployee?.checkInTime
                        ? `Sudah Masuk (${todayRecordForActiveEmployee.checkInTime.slice(0, 5)})`
                        : 'Absen Masuk'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDoCheckOut}
                    disabled={
                      !canEditAttendance ||
                      isSubmittingAttendance ||
                      !selectedTargetLocation ||
                      gpsLat === null ||
                      !todayRecordForActiveEmployee?.checkInTime ||
                      Boolean(todayRecordForActiveEmployee?.checkOutTime) ||
                      (settings.strictGeofence && !isWithinRadius)
                    }
                    className="flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-extrabold text-white bg-slate-800 hover:bg-slate-900 disabled:bg-slate-200 disabled:text-slate-400 rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Clock className="w-4 h-4 shrink-0" />
                    <span>
                      {todayRecordForActiveEmployee?.checkOutTime
                        ? `Sudah Pulang (${todayRecordForActiveEmployee.checkOutTime.slice(0, 5)})`
                        : 'Absen Pulang'}
                    </span>
                  </button>
                </div>

                {settings.strictGeofence && distanceToTarget !== null && !isWithinRadius && (
                  <p className="text-[11px] text-rose-700 font-medium bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                    Kunci Radius 30 Meter Aktif: tombol absen otomatis terkunci apabila posisi GPS berada di luar lingkaran hijau/toleransi.
                  </p>
                )}
              </div>

              {/* Right Column: Live Geofence Map */}
              <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <Compass className="w-4 h-4 text-emerald-700" />
                      <span>Peta Verifikasi Radius Koordinat ({activeRadiusLimit} Meter)</span>
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Titik KP/U adalah posisi kantor yang ditetapkan Super User; titik biru/merah adalah posisi GPS Anda.
                    </p>
                  </div>
                </div>

                {selectedTargetLocation ? (
                  <AttendanceLocationMap
                    mode="checkin"
                    targetLatitude={selectedTargetLocation.latitude}
                    targetLongitude={selectedTargetLocation.longitude}
                    radiusMeters={activeRadiusLimit}
                    targetLabel={selectedTargetLocation.name}
                    userLatitude={gpsLat}
                    userLongitude={gpsLng}
                    withinRadius={isWithinRadius}
                    heightClassName="h-[360px]"
                  />
                ) : (
                  <div className="h-[360px] rounded-xl border border-dashed border-slate-300 flex items-center justify-center text-xs text-slate-500">
                    Titik lokasi belum dikonfigurasi.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Personal Attendance History This Month */}
          {activeEmployeeForCheckIn && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                  Riwayat Absensi Bulan {FISCAL_MONTHS[parseInt(todayIso.split('-')[1], 10) - 1]} {todayIso.split('-')[0]} —{' '}
                  {activeEmployeeForCheckIn.fullName}
                </h3>
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {personalMonthlyRecords.length} Hari Tercatat
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-4">Tanggal</th>
                      <th className="py-2.5 px-4">Lokasi Absen</th>
                      <th className="py-2.5 px-4">Jam Masuk</th>
                      <th className="py-2.5 px-4 text-right">Jarak Masuk</th>
                      <th className="py-2.5 px-4">Jam Pulang</th>
                      <th className="py-2.5 px-4 text-right">Telat</th>
                      <th className="py-2.5 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {personalMonthlyRecords.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-6 text-center text-slate-400">
                          Belum ada riwayat absensi pada bulan ini.
                        </td>
                      </tr>
                    ) : (
                      personalMonthlyRecords.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-mono tabular-nums font-semibold text-slate-800">
                            {r.date}
                          </td>
                          <td className="py-2.5 px-4 text-slate-700">{r.locationName}</td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-800">
                            {r.checkInTime || '—'}
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-700">
                            {typeof r.checkInDistanceMeters === 'number'
                              ? `${r.checkInDistanceMeters} m`
                              : 'Manual'}
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-800">
                            {r.checkOutTime || '—'}
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-right">
                            {r.lateMinutes > 0 ? (
                              <span className="text-amber-700 font-bold">{r.lateMinutes} mnt</span>
                            ) : (
                              '0'
                            )}
                          </td>
                          <td className="py-2.5 px-4">
                            <span
                              className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded ${
                                r.status === 'HADIR'
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : r.status === 'TERLAMBAT' || r.status === 'TERLAMBAT_PULANG_CEPAT'
                                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                  : r.status === 'ALFA'
                                  ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                  : 'bg-blue-50 text-blue-800 border border-blue-200'
                              }`}
                            >
                              {getAttendanceStatusLabel(r.status)}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: EMPLOYEE DIRECTORY & EXCEL TEMPLATE + IMPORTER               */}
      {/* =================================================================== */}
      {activeTab === 'employees' && canViewDirectory && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={empSearch}
                  onChange={(e) => setEmpSearch(e.target.value)}
                  placeholder="Cari NIP, nama, jabatan, atau unit..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <select
                value={empUnitFilter}
                onChange={(e) => setEmpUnitFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-medium text-slate-800"
              >
                <option value="ALL">Semua Unit Kerja</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => downloadEmployeeImportTemplate(units)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-emerald-700" />
                <span>Unduh Template Excel</span>
              </button>

              {isSuperUser && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setImportRows([]);
                      setImportFileName('');
                      setIsImportModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Upload className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Import dari Excel</span>
                  </button>

                  <button
                    type="button"
                    onClick={openAddEmployeeModal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>+ Tambah Karyawan</span>
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-3 px-4 w-10 text-center">No</th>
                    <th className="py-3 px-4">NIP &amp; Nama Karyawan</th>
                    <th className="py-3 px-4">Jabatan</th>
                    <th className="py-3 px-4">Unit Kerja &amp; Titik Absen</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Akun Login Karyawan</th>
                    {isSuperUser && <th className="py-3 px-4 text-center">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEmployees.length === 0 ? (
                    <tr>
                      <td colSpan={isSuperUser ? 7 : 6} className="py-10 text-center text-slate-400">
                        Belum ada data karyawan. Unduh Template Excel lalu impor atau tambah karyawan secara manual.
                      </td>
                    </tr>
                  ) : (
                    filteredEmployees.map((emp, idx) => {
                      const linkedUser = users.find(
                        (u) => u.uid === emp.linkedUserUid || u.employeeId === emp.id
                      );
                      return (
                        <tr key={emp.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 text-center text-slate-400 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-bold text-slate-900">{emp.fullName}</p>
                            <p className="text-[11px] text-slate-500 font-mono">
                              NIP. {emp.nip} {emp.email ? `· ${emp.email}` : ''}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-slate-700 font-medium">{emp.position}</td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-800">{emp.unitName}</p>
                            <p className="text-[11px] text-slate-500">
                              Titik: {emp.assignedLocationName || 'Sesuai unit kerja'}
                            </p>
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-block px-2 py-0.5 text-[10px] font-bold rounded bg-slate-100 text-slate-700 border border-slate-200">
                              {emp.employmentStatus}
                            </span>
                            {!emp.isActive && (
                              <span className="ml-1 inline-block px-1.5 py-0.5 text-[10px] font-bold rounded bg-rose-50 text-rose-700">
                                Nonaktif
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            {linkedUser ? (
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800">
                                    <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>@{linkedUser.username || linkedUser.email}</span>
                                  </span>
                                  {isSuperUser && (
                                    <button
                                      type="button"
                                      onClick={() => openAccountModal(emp, linkedUser)}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold text-slate-700 bg-slate-100 hover:bg-emerald-50 hover:text-emerald-800 border border-slate-300 rounded cursor-pointer whitespace-nowrap"
                                      title="Atur Username atau Kata Sandi Karyawan"
                                    >
                                      <KeyRound className="w-2.5 h-2.5" />
                                      <span>Atur Sandi</span>
                                    </button>
                                  )}
                                </div>
                                <p className="text-[10px] text-slate-500 font-mono">
                                  Peran: {linkedUser.role}
                                </p>
                              </div>
                            ) : isSuperUser ? (
                              <button
                                type="button"
                                onClick={() => openAccountModal(emp)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-md cursor-pointer whitespace-nowrap"
                              >
                                <KeyRound className="w-3 h-3" />
                                <span>Buat Akun &amp; Sandi</span>
                              </button>
                            ) : (
                              <span className="text-slate-400">Belum ada akun</span>
                            )}
                          </td>
                          {isSuperUser && (
                            <td className="py-3 px-4 text-center">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openEditEmployeeModal(emp)}
                                  className="p-1.5 text-slate-500 hover:text-emerald-700 hover:bg-slate-100 rounded cursor-pointer"
                                  title="Ubah Data Karyawan"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteEmployeeClick(emp)}
                                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                                  title="Hapus Karyawan"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: SUPERUSER SETTINGS (TIME TOLERANCE & COORDINATE PINNER)      */}
      {/* =================================================================== */}
      {activeTab === 'settings' && isSuperUser && (
        <div className="space-y-6">
          {/* 3A. Time Tolerance & Geofence Policy */}
          <form
            onSubmit={handleSaveSettingsSubmit}
            className="bg-white rounded-xl border border-slate-200 p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Settings className="w-4 h-4 text-emerald-700" />
                  <span>Pengaturan Jam Kerja, Toleransi Waktu &amp; Aturan Radius</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Toleransi waktu keterlambatan, pulang cepat, dan batas jarak koordinat diatur penuh oleh Super User.
                </p>
              </div>
              <button
                type="submit"
                disabled={isSavingSettings}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSavingSettings ? 'Menyimpan...' : 'Simpan Pengaturan Toleransi'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Jam Masuk Resmi</label>
                <input
                  type="time"
                  required
                  value={settingsForm.checkInTime}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({ ...prev, checkInTime: e.target.value }))
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Toleransi Terlambat (Menit)
                </label>
                <input
                  type="number"
                  min={0}
                  max={240}
                  required
                  value={settingsForm.lateToleranceMinutes}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({
                      ...prev,
                      lateToleranceMinutes: Math.max(0, parseInt(e.target.value || '0', 10)),
                    }))
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Jam Pulang Resmi</label>
                <input
                  type="time"
                  required
                  value={settingsForm.checkOutTime}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({ ...prev, checkOutTime: e.target.value }))
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Toleransi Pulang Cepat (Mnt)
                </label>
                <input
                  type="number"
                  min={0}
                  max={180}
                  required
                  value={settingsForm.earlyLeaveToleranceMinutes}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({
                      ...prev,
                      earlyLeaveToleranceMinutes: Math.max(0, parseInt(e.target.value || '0', 10)),
                    }))
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Toleransi Jarak Standar (m)
                </label>
                <input
                  type="number"
                  min={5}
                  max={1000}
                  required
                  value={settingsForm.defaultRadiusMeters}
                  onChange={(e) =>
                    setSettingsForm((prev) => ({
                      ...prev,
                      defaultRadiusMeters: Math.max(5, parseInt(e.target.value || '30', 10)),
                    }))
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold text-emerald-800"
                />
              </div>
            </div>

            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2 border-t border-slate-100 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-700">Hari Kerja Efektif:</span>
                {WORKING_DAY_OPTIONS.map((opt) => {
                  const checked = settingsForm.workingDays.includes(opt.day);
                  return (
                    <button
                      key={opt.day}
                      type="button"
                      onClick={() => handleToggleWorkingDay(opt.day)}
                      className={`px-2.5 py-1 rounded-lg font-bold border transition-colors cursor-pointer ${
                        checked
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-slate-50 text-slate-600 border-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.strictGeofence}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({ ...prev, strictGeofence: e.target.checked }))
                    }
                    className="rounded text-emerald-700"
                  />
                  <span>Wajib Dalam Radius Koordinat ({settingsForm.defaultRadiusMeters} m)</span>
                </label>

                <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settingsForm.allowCrossUnitCheckIn}
                    onChange={(e) =>
                      setSettingsForm((prev) => ({
                        ...prev,
                        allowCrossUnitCheckIn: e.target.checked,
                      }))
                    }
                    className="rounded text-emerald-700"
                  />
                  <span>Izinkan Absen Lintas Unit Pelayanan</span>
                </label>
              </div>
            </div>
          </form>

          {/* 3B. Superuser Location Coordinate Pinner */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-emerald-700" />
                  <span>Penentuan Titik Koordinat Kantor Pusat &amp; Unit Pelayanan</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih titik dari daftar lalu klik peta / seret pin untuk menitikkan koordinat gedung kantor pusat maupun setiap unit pelayanan.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSeedPasamanLocations}
                  disabled={isSeedingLocations}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Building2 className="w-3.5 h-3.5 text-emerald-700" />
                  <span>
                    {isSeedingLocations
                      ? 'Memuat...'
                      : 'Muat Default Kantor Pusat & 12 Unit Pasaman'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleNewLocationForm}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Titik Baru</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Location Selector List */}
              <div className="lg:col-span-4 space-y-2 max-h-[540px] overflow-y-auto pr-1">
                {locations.length === 0 ? (
                  <div className="p-6 bg-slate-50 border border-dashed border-slate-300 rounded-xl text-center text-xs text-slate-500">
                    Belum ada titik lokasi terdaftar. Klik &ldquo;Muat Default Kantor Pusat &amp; 12 Unit Pasaman&rdquo; untuk mengisi cepat.
                  </div>
                ) : (
                  locations.map((loc) => {
                    const active = selectedLocId === loc.id;
                    return (
                      <div
                        key={loc.id}
                        onClick={() => loadLocationToForm(loc)}
                        className={`p-3 rounded-xl border transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-50 border-emerald-600'
                            : 'bg-white border-slate-200 hover:border-emerald-400'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                {loc.code}
                              </span>
                              <span className="text-[10px] font-bold text-emerald-800">
                                {loc.locationType === 'KANTOR_PUSAT'
                                  ? 'Kantor Pusat'
                                  : loc.locationType === 'UNIT_PELAYANAN'
                                  ? 'Unit Pelayanan'
                                  : 'Instalasi'}
                              </span>
                            </div>
                            <p className="text-xs font-bold text-slate-900 mt-1 truncate">
                              {loc.name}
                            </p>
                            <p className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                              {loc.latitude.toFixed(6)}, {loc.longitude.toFixed(6)} · {loc.radiusMeters} m
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              handleDeleteLocationClick(loc.id, loc.name);
                            }}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer shrink-0"
                            title="Hapus titik"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Location Coordinate Form & Map */}
              <form onSubmit={handleSaveLocationSubmit} className="lg:col-span-8 space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Kode Lokasi</label>
                    <input
                      type="text"
                      required
                      value={locCode}
                      onChange={(e) => setLocCode(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nama Kantor / Unit Pelayanan
                    </label>
                    <input
                      type="text"
                      required
                      value={locName}
                      onChange={(e) => setLocName(e.target.value)}
                      placeholder="Contoh: Unit Pelayanan Bonjol"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-bold"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Jenis Lokasi</label>
                    <select
                      value={locType}
                      onChange={(e) => setLocType(e.target.value as AttendanceLocationType)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                    >
                      <option value="KANTOR_PUSAT">Kantor Pusat</option>
                      <option value="UNIT_PELAYANAN">Unit Pelayanan</option>
                      <option value="INSTALASI_LAIN">Instalasi / IPA / Gudang</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tautkan ke Master Unit Kerja
                    </label>
                    <select
                      value={locUnitId}
                      onChange={(e) => setLocUnitId(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                    >
                      <option value="">-- Tidak terikat unit spesifik --</option>
                      {units.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name} ({u.code})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Quick Paste Google Maps URL or GPS */}
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-800">
                      Ambil Koordinat Akurat (GPS Perangkat atau Link Google Maps)
                    </span>
                    <button
                      type="button"
                      onClick={handleUseDeviceGpsForPin}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold text-emerald-900 bg-white hover:bg-emerald-50 border border-emerald-300 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <LocateFixed className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Ambil GPS Saya Sekarang</span>
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={coordPasteInput}
                      onChange={(e) => setCoordPasteInput(e.target.value)}
                      placeholder='Tempel koordinat "0.130512, 100.167025" atau URL Google Maps...'
                      className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg font-mono text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleParseCoordPaste}
                      className="px-3 py-1.5 font-bold bg-slate-800 hover:bg-slate-900 text-white rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Terapkan ke Peta
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Latitude</label>
                    <input
                      type="number"
                      step="0.000001"
                      required
                      value={locLat}
                      onChange={(e) => setLocLat(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono tabular-nums font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Longitude</label>
                    <input
                      type="number"
                      step="0.000001"
                      required
                      value={locLng}
                      onChange={(e) => setLocLng(parseFloat(e.target.value) || 0)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono tabular-nums font-bold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Batas Toleransi Radius (m)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={1000}
                      required
                      value={locRadius}
                      onChange={(e) => setLocRadius(Math.max(5, parseInt(e.target.value || '30', 10)))}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono tabular-nums font-bold text-emerald-800"
                    />
                  </div>
                </div>

                {/* Interactive Map Picker */}
                <AttendanceLocationMap
                  mode="picker"
                  targetLatitude={locLat}
                  targetLongitude={locLng}
                  radiusMeters={locRadius}
                  targetLabel={locName || locCode || 'Titik Kantor'}
                  allLocations={locations}
                  selectedLocationId={selectedLocId}
                  onSelectLocation={(locId) => {
                    const found = locations.find((l) => l.id === locId);
                    if (found) loadLocationToForm(found);
                  }}
                  onChangeCoordinates={(lat, lng) => {
                    setLocLat(lat);
                    setLocLng(lng);
                  }}
                  heightClassName="h-[310px]"
                />

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={locActive}
                      onChange={(e) => setLocActive(e.target.checked)}
                      className="rounded text-emerald-700"
                    />
                    <span>Titik Lokasi Aktif untuk Absensi</span>
                  </label>

                  <button
                    type="submit"
                    disabled={isSavingLocation}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{isSavingLocation ? 'Menyimpan...' : 'Simpan Titik Koordinat'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: MONTHLY ATTENDANCE REPORTS & SUPERUSER MANUAL ADJUSTMENTS    */}
      {/* =================================================================== */}
      {activeTab === 'reports' && canViewReports && (
        <div className="space-y-4">
          {/* Controls */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs">
                <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                <select
                  value={reportMonth}
                  onChange={(e) => setReportMonth(parseInt(e.target.value, 10))}
                  className="bg-transparent font-bold text-slate-900 focus:outline-hidden cursor-pointer"
                >
                  {FISCAL_MONTHS.map((mName, idx) => (
                    <option key={mName} value={idx + 1}>
                      {mName}
                    </option>
                  ))}
                </select>
                <select
                  value={reportYear}
                  onChange={(e) => setReportYear(parseInt(e.target.value, 10))}
                  className="bg-transparent font-bold text-slate-900 focus:outline-hidden cursor-pointer"
                >
                  {reportYearOptions.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>

              <select
                value={reportUnitFilter}
                onChange={(e) => setReportUnitFilter(e.target.value)}
                className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-medium"
              >
                <option value="ALL">Semua Unit Kerja</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>

              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={reportSearch}
                  onChange={(e) => setReportSearch(e.target.value)}
                  placeholder="Cari NIP atau nama karyawan..."
                  className="pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isSuperUser && (
                <button
                  type="button"
                  onClick={() => openManualModal()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Edit2 className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Input / Koreksi Manual</span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  exportMonthlyAttendanceExcel({
                    summaries: monthlySummaries,
                    records: monthlyCoordinateLogs,
                    year: reportYear,
                    month: reportMonth,
                    institutionName:
                      branding.institutionName || 'Perumda Air Minum Tirta Saiyo',
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-emerald-900 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-emerald-700" />
                <span>Ekspor Excel Bulanan</span>
              </button>

              <button
                type="button"
                onClick={() => setIsPrintReportOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Terbitkan / Cetak Laporan Bulanan</span>
              </button>
            </div>
          </div>

          {/* KPI Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Karyawan Aktif Tercakup
              </p>
              <p className="text-xl font-black text-slate-900 font-mono tabular-nums mt-1">
                {reportKpis.count}
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Rata-Rata Kehadiran
              </p>
              <p className="text-xl font-black text-emerald-700 font-mono tabular-nums mt-1">
                {reportKpis.avgPct}%
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Total Keterlambatan
              </p>
              <p className="text-xl font-black text-amber-700 font-mono tabular-nums mt-1">
                {reportKpis.totalLateEvents}x
              </p>
            </div>
            <div className="bg-white rounded-xl border border-slate-200 p-4">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Absen Di Luar Radius
              </p>
              <p className="text-xl font-black text-rose-700 font-mono tabular-nums mt-1">
                {reportKpis.totalOutRadius}x
              </p>
            </div>
          </div>

          {/* View Mode Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 text-xs font-bold">
              <button
                type="button"
                onClick={() => setReportViewMode('recap')}
                className={`px-3 py-1.5 rounded-md cursor-pointer ${
                  reportViewMode === 'recap' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                Rekapitulasi Bulanan
              </button>
              <button
                type="button"
                onClick={() => setReportViewMode('matrix')}
                className={`px-3 py-1.5 rounded-md cursor-pointer ${
                  reportViewMode === 'matrix' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                Matriks Harian (Tgl 1–{daysInReportMonth})
              </button>
              <button
                type="button"
                onClick={() => setReportViewMode('logs')}
                className={`px-3 py-1.5 rounded-md cursor-pointer ${
                  reportViewMode === 'logs' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                Log Koordinat GPS ({monthlyCoordinateLogs.length})
              </button>
            </div>
            <span className="text-[11px] text-slate-500">
              Kode Matriks: H=Hadir · T=Terlambat · PC=Pulang Cepat · I=Izin · S=Sakit · C=Cuti · DL=Dinas Luar · A=Alfa
            </span>
          </div>

          {/* View 1: Monthly Recap Table */}
          {reportViewMode === 'recap' && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-3 px-3 text-center">No</th>
                      <th className="py-3 px-3">Karyawan &amp; Unit</th>
                      <th className="py-3 px-3 text-right">Hari Kerja</th>
                      <th className="py-3 px-3 text-right">Tepat Waktu</th>
                      <th className="py-3 px-3 text-right">Telat</th>
                      <th className="py-3 px-3 text-right">Izin/Sakit/Cuti</th>
                      <th className="py-3 px-3 text-right">Dinas Luar</th>
                      <th className="py-3 px-3 text-right">Alfa</th>
                      <th className="py-3 px-3 text-right">Total Telat</th>
                      <th className="py-3 px-3 text-right">Jam Kerja</th>
                      <th className="py-3 px-3 text-right">Rata Jarak</th>
                      <th className="py-3 px-3 text-right">Kehadiran</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {monthlySummaries.length === 0 ? (
                      <tr>
                        <td colSpan={12} className="py-8 text-center text-slate-400">
                          Tidak ada data karyawan aktif pada filter ini.
                        </td>
                      </tr>
                    ) : (
                      monthlySummaries.map((s, idx) => (
                        <tr key={s.employeeId} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 text-center text-slate-400 tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="font-bold text-slate-900">{s.fullName}</p>
                            <p className="text-[11px] text-slate-500">
                              <span className="font-mono">{s.nip}</span> · {s.unitName}
                            </p>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {s.totalWorkingDays}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-700 font-bold">
                            {s.onTimeCount}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-700 font-bold">
                            {s.lateCount}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {s.izinCount + s.sakitCount + s.cutiCount}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {s.dinasLuarCount}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-700 font-bold">
                            {s.alfaCount}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {s.totalLateMinutes} mnt
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {formatDurationMinutes(s.totalWorkMinutes)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            {s.avgDistanceMeters} m
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-black text-emerald-800">
                            {s.disciplinePct}%
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* View 2: Daily Matrix (1..31) */}
          {reportViewMode === 'matrix' && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2 px-2.5 sticky left-0 bg-slate-50 z-10 min-w-[170px]">
                        Nama Karyawan
                      </th>
                      {Array.from({ length: daysInReportMonth }, (_, i) => i + 1).map((d) => (
                        <th key={d} className="py-2 px-1 text-center font-mono tabular-nums min-w-[26px]">
                          {d}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {monthlySummaries.map((s) => (
                      <tr key={s.employeeId} className="hover:bg-slate-50">
                        <td className="py-2 px-2.5 sticky left-0 bg-white border-r border-slate-100 font-semibold text-slate-900 truncate max-w-[190px]">
                          {s.fullName}
                        </td>
                        {Array.from({ length: daysInReportMonth }, (_, i) => i + 1).map((d) => {
                          const rec = s.dailyMap[d];
                          const code = getAttendanceShortCode(rec?.status);
                          const cellDate = `${reportYear}-${String(reportMonth).padStart(
                            2,
                            '0'
                          )}-${String(d).padStart(2, '0')}`;
                          const colorClass =
                            code === 'H'
                              ? 'bg-emerald-50 text-emerald-800'
                              : code === 'T' || code === 'TP'
                              ? 'bg-amber-50 text-amber-800'
                              : code === 'A'
                              ? 'bg-rose-50 text-rose-800'
                              : code !== '·'
                              ? 'bg-blue-50 text-blue-800'
                              : 'text-slate-300';
                          return (
                            <td
                              key={d}
                              onClick={() =>
                                isSuperUser &&
                                openManualModal(s.employeeId, cellDate, rec?.status)
                              }
                              title={
                                rec
                                  ? `${cellDate}: ${getAttendanceStatusLabel(rec.status)} (${rec.checkInTime || '-'})`
                                  : isSuperUser
                                  ? `Klik untuk isi manual tgl ${cellDate}`
                                  : cellDate
                              }
                              className={`py-2 px-1 text-center font-mono font-bold ${colorClass} ${
                                isSuperUser ? 'cursor-pointer hover:ring-1 hover:ring-emerald-600' : ''
                              }`}
                            >
                              {code}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* View 3: GPS Coordinate Audit Logs */}
          {reportViewMode === 'logs' && (
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2.5 px-3">Tanggal</th>
                      <th className="py-2.5 px-3">Nama Karyawan</th>
                      <th className="py-2.5 px-3">Titik Absen</th>
                      <th className="py-2.5 px-3">Jam Masuk / Pulang</th>
                      <th className="py-2.5 px-3">Koordinat GPS Masuk</th>
                      <th className="py-2.5 px-3 text-right">Jarak Masuk</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {monthlyCoordinateLogs.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400">
                          Belum ada log koordinat pada periode {monthTitleName} {reportYear}.
                        </td>
                      </tr>
                    ) : (
                      monthlyCoordinateLogs.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-mono tabular-nums">{r.date}</td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            {r.employeeName}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{r.locationName}</td>
                          <td className="py-2.5 px-3 font-mono tabular-nums">
                            {r.checkInTime || '-'} / {r.checkOutTime || '-'}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-[11px] text-slate-600">
                            {r.checkInLatitude !== undefined && r.checkInLongitude !== undefined
                              ? `${r.checkInLatitude.toFixed(6)}, ${r.checkInLongitude.toFixed(6)}`
                              : 'Input Manual'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold">
                            {typeof r.checkInDistanceMeters === 'number'
                              ? `${r.checkInDistanceMeters} m / ${r.radiusLimitMeters} m`
                              : '—'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-slate-100 text-slate-800 border border-slate-200">
                              {getAttendanceStatusLabel(r.status)}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: ADD / EDIT EMPLOYEE                                          */}
      {/* =================================================================== */}
      {isEmpModalOpen && isSuperUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {editingEmp ? 'Ubah Data Karyawan' : 'Tambah Data Karyawan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setIsEmpModalOpen(false)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEmployee} className="p-6 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">NIP / Kode *</label>
                  <input
                    type="text"
                    required
                    value={empNip}
                    onChange={(e) => setEmpNip(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Status Kepegawaian
                  </label>
                  <select
                    value={empStatus}
                    onChange={(e) => setEmpStatus(e.target.value as EmployeeEmploymentStatus)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                  >
                    <option value="Pegawai Tetap">Pegawai Tetap</option>
                    <option value="Kontrak / Honorer">Kontrak / Honorer</option>
                    <option value="Capeg">Capeg</option>
                    <option value="Magang">Magang</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Nama Lengkap *</label>
                <input
                  type="text"
                  required
                  value={empName}
                  onChange={(e) => setEmpName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-bold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Jabatan *</label>
                  <input
                    type="text"
                    required
                    value={empPos}
                    onChange={(e) => setEmpPos(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Unit Kerja *</label>
                  <select
                    value={empUnitId}
                    onChange={(e) => {
                      setEmpUnitId(e.target.value);
                      const autoLoc = locations.find((l) => l.unitId === e.target.value);
                      if (autoLoc) setEmpLocId(autoLoc.id);
                    }}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-semibold"
                  >
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Titik Koordinat Absensi Utama
                </label>
                <select
                  value={empLocId}
                  onChange={(e) => setEmpLocId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                >
                  <option value="">-- Sesuai unit kerja / pilih otomatis --</option>
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.radiusMeters} m)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Email</label>
                  <input
                    type="email"
                    value={empEmail}
                    onChange={(e) => setEmpEmail(e.target.value)}
                    placeholder="nama@tirtasaiyo.co.id"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">No. HP / WA</label>
                  <input
                    type="text"
                    value={empPhone}
                    onChange={(e) => setEmpPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-3">
                <label className="flex items-center gap-2 font-bold text-emerald-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={empCreateAccount}
                    onChange={(e) => setEmpCreateAccount(e.target.checked)}
                    className="rounded text-emerald-700"
                  />
                  <KeyRound className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Buatkan / Aktifkan Akun Login Karyawan (Peran: KARYAWAN)</span>
                </label>

                {empCreateAccount && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Username Login
                      </label>
                      <input
                        type="text"
                        value={empUsername}
                        onChange={(e) => setEmpUsername(e.target.value)}
                        placeholder="Otomatis dari NIP jika kosong"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Kata Sandi Karyawan{' '}
                        {editingEmp?.linkedUserUid ? '(Opsional saat ubah)' : '*'}
                      </label>
                      <div className="relative">
                        <input
                          type={showEmpPassword ? 'text' : 'password'}
                          value={empPassword}
                          onChange={(e) => setEmpPassword(e.target.value)}
                          placeholder={
                            editingEmp?.linkedUserUid
                              ? 'Kosongkan jika tidak diubah'
                              : 'Minimal 6 karakter...'
                          }
                          minLength={empPassword.trim() ? 6 : undefined}
                          className="w-full pl-3 pr-9 py-2 bg-white border border-slate-300 rounded-lg font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setShowEmpPassword((v) => !v)}
                          className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                          title={showEmpPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                        >
                          {showEmpPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-1">
                        Minimal 6 karakter. Karyawan memakai username &amp; sandi ini untuk absen.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={empActive}
                  onChange={(e) => setEmpActive(e.target.checked)}
                  className="rounded text-emerald-700"
                />
                <span>Status Pegawai Aktif</span>
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsEmpModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingEmployee}
                  className="px-4 py-2 font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {isSavingEmployee ? 'Menyimpan...' : 'Simpan Karyawan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: SET / RESET EMPLOYEE LOGIN ACCOUNT & PASSWORD                */}
      {/* =================================================================== */}
      {isAccountModalOpen && isSuperUser && accountTargetEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-emerald-400" />
                  <span>Atur Akun &amp; Kata Sandi Karyawan</span>
                </h3>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  {accountTargetEmp.fullName} · NIP. {accountTargetEmp.nip}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAccountModalOpen(false)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEmployeeAccount} className="p-6 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Username Login *</label>
                <input
                  type="text"
                  required
                  value={accountUsername}
                  onChange={(e) => setAccountUsername(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email Login *</label>
                <input
                  type="email"
                  required
                  value={accountEmail}
                  onChange={(e) => setAccountEmail(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Kata Sandi Baru * (Minimal 6 karakter)
                </label>
                <div className="relative">
                  <input
                    type={showAccountPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={accountPassword}
                    onChange={(e) => setAccountPassword(e.target.value)}
                    placeholder="Masukkan kata sandi karyawan..."
                    className="w-full pl-3 pr-9 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono font-bold"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAccountPassword((v) => !v)}
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    title={showAccountPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                  >
                    {showAccountPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-900 leading-relaxed">
                Akun otomatis aktif (<strong>APPROVED</strong>) dengan peran{' '}
                <strong>KARYAWAN</strong>, sehingga hanya dapat mengambil absen GPS &amp; melihat
                temuan audit yang diarahkan kepadanya.
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsAccountModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingAccount}
                  className="px-4 py-2 font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {isSavingAccount ? 'Menyimpan...' : 'Simpan Akun & Sandi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: EXCEL EMPLOYEE IMPORT                                        */}
      {/* =================================================================== */}
      {isImportModalOpen && isSuperUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
          <div className="w-full max-w-4xl max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden my-auto">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                  <span>Import Data Karyawan dari Excel</span>
                </h3>
                <p className="text-[11px] text-slate-300">
                  Gunakan template resmi agar kolom NIP, Nama, Jabatan, dan Unit Pelayanan terbaca akurat.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs overflow-y-auto flex-1">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="font-bold text-slate-800">Langkah 1 — Unduh &amp; Isi Template</p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    File template sudah dilengkapi daftar lengkap Kode Unit Pelayanan Pasaman.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadEmployeeImportTemplate(units)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Unduh Template</span>
                  </button>

                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{importFileName ? 'Ganti File Excel' : 'Pilih File Excel (.xlsx)'}</span>
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleImportFileSelect}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {importRows.length > 0 && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl">
                    <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={skipDuplicates}
                        onChange={(e) => setSkipDuplicates(e.target.checked)}
                        className="rounded text-emerald-700"
                      />
                      <span>Lewati NIP yang sudah terdaftar</span>
                    </label>

                    <label className="flex items-center gap-2 font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={createLoginAccounts}
                        onChange={(e) => setCreateLoginAccounts(e.target.checked)}
                        className="rounded text-emerald-700"
                      />
                      <span>Buatkan Akun Login Karyawan (KARYAWAN)</span>
                    </label>

                    {createLoginAccounts && (
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-700 shrink-0">Sandi Default:</span>
                        <input
                          type="text"
                          value={importDefaultPassword}
                          onChange={(e) => setImportDefaultPassword(e.target.value)}
                          className="w-full px-2.5 py-1 bg-white border border-emerald-300 rounded font-mono font-bold"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-[11px] font-bold">
                    <span className="text-slate-600">File: {importFileName}</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                      Baru: {importRows.filter((r) => r.action === 'NEW').length}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                      Perbarui: {importRows.filter((r) => r.action === 'UPDATE').length}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200">
                      Error: {importRows.filter((r) => r.action === 'ERROR').length}
                    </span>
                  </div>

                  <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-72 overflow-y-auto">
                    <table className="w-full text-left text-[11px] border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold sticky top-0">
                          <th className="py-2 px-3">Baris</th>
                          <th className="py-2 px-3">NIP</th>
                          <th className="py-2 px-3">Nama Lengkap</th>
                          <th className="py-2 px-3">Jabatan</th>
                          <th className="py-2 px-3">Unit Kerja</th>
                          <th className="py-2 px-3">Hasil Validasi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {importRows.map((row) => (
                          <tr key={row.rowNumber}>
                            <td className="py-2 px-3 font-mono">{row.rowNumber}</td>
                            <td className="py-2 px-3 font-mono font-bold">{row.nip || '—'}</td>
                            <td className="py-2 px-3 font-semibold">{row.fullName || '—'}</td>
                            <td className="py-2 px-3">{row.position}</td>
                            <td className="py-2 px-3">{row.unitName}</td>
                            <td className="py-2 px-3">
                              {row.action === 'ERROR' ? (
                                <span className="text-rose-700 font-bold">{row.errorMessage}</span>
                              ) : row.action === 'UPDATE' ? (
                                <span className="text-blue-700 font-bold">
                                  {skipDuplicates ? 'Dilewati' : 'Perbarui Data'}
                                </span>
                              ) : (
                                <span className="text-emerald-700 font-bold">Siap Diimpor</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={
                  isImporting ||
                  importRows.filter(
                    (r) => r.action === 'NEW' || (r.action === 'UPDATE' && !skipDuplicates)
                  ).length === 0
                }
                onClick={handleCommitImport}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg cursor-pointer"
              >
                {isImporting ? 'Mengimpor...' : 'Proses & Simpan Data Karyawan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: SUPERUSER MANUAL ATTENDANCE / LEAVE ENTRY                    */}
      {/* =================================================================== */}
      {isManualModalOpen && isSuperUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">Input / Koreksi Absensi Manual</h3>
              <button
                type="button"
                onClick={() => setIsManualModalOpen(false)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveManualRecord} className="p-6 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Karyawan</label>
                <select
                  value={manualEmpId}
                  onChange={(e) => setManualEmpId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-bold"
                >
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName} ({e.nip})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status Hari</label>
                  <select
                    value={manualStatus}
                    onChange={(e) => setManualStatus(e.target.value as AttendanceDayStatus)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-bold"
                  >
                    <option value="HADIR">Hadir (Tepat Waktu)</option>
                    <option value="TERLAMBAT">Terlambat</option>
                    <option value="IZIN">Izin</option>
                    <option value="SAKIT">Sakit</option>
                    <option value="CUTI">Cuti</option>
                    <option value="DINAS_LUAR">Dinas Luar</option>
                    <option value="ALFA">Alfa / Tanpa Keterangan</option>
                  </select>
                </div>
              </div>

              {(manualStatus === 'HADIR' || manualStatus === 'TERLAMBAT') && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Jam Masuk</label>
                    <input
                      type="time"
                      value={manualInTime}
                      onChange={(e) => setManualInTime(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Jam Pulang</label>
                    <input
                      type="time"
                      value={manualOutTime}
                      onChange={(e) => setManualOutTime(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Alasan / Keterangan</label>
                <input
                  type="text"
                  required
                  value={manualReason}
                  onChange={(e) => setManualReason(e.target.value)}
                  placeholder="Misal: Surat tugas dinas luar / surat dokter..."
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsManualModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                >
                  Simpan Penyesuaian
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* OFFICIAL PRINT MODAL: MONTHLY ATTENDANCE REPORT                     */}
      {/* =================================================================== */}
      {isPrintReportOpen && (
        <DocumentPrintPreviewModal
          isOpen={isPrintReportOpen}
          onClose={() => setIsPrintReportOpen(false)}
          documentTitle={`LAPORAN REKAPITULASI ABSENSI KARYAWAN`}
          documentSubtitle={`Periode Bulan ${monthTitleName} ${reportYear} — ${
            reportUnitFilter === 'ALL'
              ? 'Seluruh Unit Kerja'
              : units.find((u) => u.id === reportUnitFilter)?.name || 'Unit Kerja'
          }`}
          documentNumber={`ABS/SDM-PTS/${String(reportMonth).padStart(2, '0')}/${reportYear}`}
          initialSignatory1Role="Kepala Satuan Pengawasan Intern"
          initialSignatory2Role="Direktur Perumda Air Minum Tirta Saiyo"
          defaultShowSignatory2={true}
        >
          {() => (
            <div className="space-y-5 text-xs font-sans">
              <div className="grid grid-cols-4 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200">
                <div>
                  <p className="text-[10px] text-slate-500 uppercase">Jumlah Karyawan</p>
                  <p className="font-bold text-slate-900 font-mono">{reportKpis.count} Orang</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500 uppercase">Rata Kehadiran</p>
                  <p className="font-bold text-emerald-800 font-mono">{reportKpis.avgPct}%</p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500 uppercase">Ketentuan Jadwal</p>
                  <p className="font-bold text-slate-900 font-mono">
                    {settings.checkInTime} – {settings.checkOutTime} (Tol {settings.lateToleranceMinutes}m)
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500 uppercase">Batas Geofence</p>
                  <p className="font-bold text-slate-900 font-mono">
                    {settings.defaultRadiusMeters} Meter
                  </p>
                </div>
              </div>

              <table className="w-full text-left text-[10.5px] border-collapse border border-slate-400">
                <thead>
                  <tr className="bg-slate-100 font-bold text-slate-900">
                    <th className="p-1.5 border border-slate-400 text-center">No</th>
                    <th className="p-1.5 border border-slate-400">NIP</th>
                    <th className="p-1.5 border border-slate-400">Nama Lengkap &amp; Jabatan</th>
                    <th className="p-1.5 border border-slate-400">Unit Kerja</th>
                    <th className="p-1.5 border border-slate-400 text-center">HK</th>
                    <th className="p-1.5 border border-slate-400 text-center">Hadir</th>
                    <th className="p-1.5 border border-slate-400 text-center">Telat</th>
                    <th className="p-1.5 border border-slate-400 text-center">I/S/C</th>
                    <th className="p-1.5 border border-slate-400 text-center">DL</th>
                    <th className="p-1.5 border border-slate-400 text-center">Alfa</th>
                    <th className="p-1.5 border border-slate-400 text-right">%</th>
                  </tr>
                </thead>
                <tbody>
                  {monthlySummaries.map((s, idx) => (
                    <tr key={s.employeeId}>
                      <td className="p-1.5 border border-slate-300 text-center">{idx + 1}</td>
                      <td className="p-1.5 border border-slate-300 font-mono">{s.nip}</td>
                      <td className="p-1.5 border border-slate-300">
                        <span className="font-bold">{s.fullName}</span>
                        <br />
                        <span className="text-[9.5px] text-slate-600">{s.position}</span>
                      </td>
                      <td className="p-1.5 border border-slate-300">{s.unitName}</td>
                      <td className="p-1.5 border border-slate-300 text-center font-mono">
                        {s.totalWorkingDays}
                      </td>
                      <td className="p-1.5 border border-slate-300 text-center font-mono font-bold">
                        {s.presentCount}
                      </td>
                      <td className="p-1.5 border border-slate-300 text-center font-mono">
                        {s.lateCount}
                      </td>
                      <td className="p-1.5 border border-slate-300 text-center font-mono">
                        {s.izinCount + s.sakitCount + s.cutiCount}
                      </td>
                      <td className="p-1.5 border border-slate-300 text-center font-mono">
                        {s.dinasLuarCount}
                      </td>
                      <td className="p-1.5 border border-slate-300 text-center font-mono">
                        {s.alfaCount}
                      </td>
                      <td className="p-1.5 border border-slate-300 text-right font-mono font-bold">
                        {s.disciplinePct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <p className="text-[10px] text-slate-500">
                Keterangan: HK = Hari Kerja Berjalan; I/S/C = Izin/Sakit/Cuti; DL = Dinas Luar. Laporan diterbitkan otomatis dari log absensi koordinat GPS.
              </p>
            </div>
          )}
        </DocumentPrintPreviewModal>
      )}
    </div>
  );
};
