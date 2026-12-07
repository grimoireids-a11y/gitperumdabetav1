import * as XLSX from 'xlsx';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { Unit, UserProfile } from '../types/audit';
import {
  AttendanceDayStatus,
  AttendanceLocation,
  AttendanceLocationType,
  AttendanceRecord,
  AttendanceSettings,
  Employee,
  EmployeeEmploymentStatus,
  MonthlyEmployeeAttendanceSummary,
} from '../types/hr';
import { FISCAL_MONTHS } from './featureCatalog';

export const DEFAULT_ATTENDANCE_SETTINGS: AttendanceSettings = {
  id: 'global',
  checkInTime: '07:30',
  lateToleranceMinutes: 15,
  checkOutTime: '16:00',
  earlyLeaveToleranceMinutes: 0,
  defaultRadiusMeters: 30,
  strictGeofence: true,
  allowCrossUnitCheckIn: false,
  workingDays: [1, 2, 3, 4, 5],
  updatedBy: 'Sistem',
  updatedAt: new Date().toISOString(),
};

export interface PasamanPresetLocation {
  code: string;
  name: string;
  locationType: AttendanceLocationType;
  address: string;
  latitude: number;
  longitude: number;
  matchUnitCode?: string;
}

export const PASAMAN_DEFAULT_LOCATIONS: PasamanPresetLocation[] = [
  {
    code: 'KP-PUSAT',
    name: 'Kantor Pusat Perumda Air Minum Tirta Saiyo',
    locationType: 'KANTOR_PUSAT',
    address: 'Jl. Prof. Dr. Hamka / Lubuk Sikaping, Kab. Pasaman',
    latitude: 0.1305,
    longitude: 100.167,
  },
  {
    code: 'UP-LBS',
    name: 'Unit Pelayanan Lubuk Sikaping',
    locationType: 'UNIT_PELAYANAN',
    address: 'Kec. Lubuk Sikaping, Kab. Pasaman',
    latitude: 0.1342,
    longitude: 100.1715,
    matchUnitCode: 'UP-LBS',
  },
  {
    code: 'UP-TGN',
    name: 'Unit Pelayanan Tigo Nagari',
    locationType: 'UNIT_PELAYANAN',
    address: 'Kec. Tigo Nagari, Kab. Pasaman',
    latitude: -0.0258,
    longitude: 100.0145,
    matchUnitCode: 'UP-TGN',
  },
  {
    code: 'UP-MLP',
    name: 'Unit Pelayanan Malampah',
    locationType: 'UNIT_PELAYANAN',
    address: 'Kenagarian Malampah, Kec. Tigo Nagari, Kab. Pasaman',
    latitude: 0.0415,
    longitude: 100.0982,
    matchUnitCode: 'UP-MLP',
  },
  {
    code: 'UP-SMP',
    name: 'Unit Pelayanan Simpati',
    locationType: 'UNIT_PELAYANAN',
    address: 'Kec. Simpang Alahan Mati (Simpati), Kab. Pasaman',
    latitude: -0.0085,
    longitude: 100.1312,
    matchUnitCode: 'UP-SMP',
  },
  {
    code: 'UP-KPL',
    name: 'Unit Pelayanan Kumpulan',
    locationType: 'UNIT_PELAYANAN',
    address: 'Kenagarian Kumpulan, Kec. Bonjol, Kab. Pasaman',
    latitude: -0.0482,
    longitude: 100.2055,
    matchUnitCode: 'UP-KPL',
  },
  {
    code: 'UP-BNJ',
    name: 'Unit Pelayanan Bonjol',
    locationType: 'UNIT_PELAYANAN',
    address: 'Kec. Bonjol, Kab. Pasaman',
    latitude: -0.0005,
    longitude: 100.2218,
    matchUnitCode: 'UP-BNJ',
  },
  {
    code: 'UP-PTK',
    name: 'Unit Pelayanan Petok',
    locationType: 'UNIT_PELAYANAN',
    address: 'Petok, Kec. Panti, Kab. Pasaman',
    latitude: 0.2584,
    longitude: 100.0884,
    matchUnitCode: 'UP-PTK',
  },
  {
    code: 'UP-PNT',
    name: 'Unit Pelayanan Panti',
    locationType: 'UNIT_PELAYANAN',
    address: 'Kec. Panti, Kab. Pasaman',
    latitude: 0.3412,
    longitude: 100.0568,
    matchUnitCode: 'UP-PNT',
  },
  {
    code: 'UP-CBD',
    name: 'Unit Pelayanan Cubadak',
    locationType: 'UNIT_PELAYANAN',
    address: 'Cubadak, Kec. Duo Koto, Kab. Pasaman',
    latitude: 0.2895,
    longitude: 99.9612,
    matchUnitCode: 'UP-CBD',
  },
  {
    code: 'UP-STG',
    name: 'Unit Pelayanan Sontang',
    locationType: 'UNIT_PELAYANAN',
    address: 'Sontang, Kec. Padang Gelugur, Kab. Pasaman',
    latitude: 0.3915,
    longitude: 100.0324,
    matchUnitCode: 'UP-STG',
  },
  {
    code: 'UP-RAO',
    name: 'Unit Pelayanan Rao',
    locationType: 'UNIT_PELAYANAN',
    address: 'Kec. Rao, Kab. Pasaman',
    latitude: 0.5482,
    longitude: 99.9921,
    matchUnitCode: 'UP-RAO',
  },
  {
    code: 'UP-DKT',
    name: 'Unit Pelayanan Duo Koto',
    locationType: 'UNIT_PELAYANAN',
    address: 'Kec. Duo Koto, Kab. Pasaman',
    latitude: 0.3465,
    longitude: 99.9214,
    matchUnitCode: 'UP-DKT',
  },
];

// =========================================================================
// GEOSPATIAL & HAVERSINE HELPERS
// =========================================================================

export function calculateHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // Earth radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function parseCoordinateString(
  rawInput: string
): { lat: number; lng: number } | null {
  const input = rawInput.trim();
  if (!input) return null;

  // Match @lat,lng (Google Maps URL)
  const atMatch = input.match(/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    const lat = parseFloat(atMatch[1]);
    const lng = parseFloat(atMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  // Match q=lat,lng or ll=lat,lng
  const queryMatch = input.match(/[?&](?:q|ll)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/);
  if (queryMatch) {
    const lat = parseFloat(queryMatch[1]);
    const lng = parseFloat(queryMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  // Match plain "lat, lng" or "lat lng"
  const plainMatch = input.match(/(-?\d+(?:\.\d+)?)[,\s]+(-?\d+(?:\.\d+)?)/);
  if (plainMatch) {
    const lat = parseFloat(plainMatch[1]);
    const lng = parseFloat(plainMatch[2]);
    if (isValidLatLng(lat, lng)) return { lat, lng };
  }

  return null;
}

export function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

// =========================================================================
// TIME & STATUS CALCULATIONS
// =========================================================================

export function getTodayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentLocalHHmmss(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function parseHHmmToMinutes(timeStr: string): number {
  const parts = String(timeStr || '00:00').split(':');
  const h = parseInt(parts[0] || '0', 10);
  const m = parseInt(parts[1] || '0', 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function computeLateMinutes(
  actualCheckInTime: string,
  scheduledCheckInTime: string,
  toleranceMinutes: number
): number {
  const actualMins = parseHHmmToMinutes(actualCheckInTime);
  const cutoffMins = parseHHmmToMinutes(scheduledCheckInTime) + Math.max(0, toleranceMinutes);
  return actualMins > cutoffMins ? actualMins - cutoffMins : 0;
}

export function computeEarlyLeaveMinutes(
  actualCheckOutTime: string,
  scheduledCheckOutTime: string,
  earlyLeaveToleranceMinutes: number
): number {
  const actualMins = parseHHmmToMinutes(actualCheckOutTime);
  const minAllowedOutMins =
    parseHHmmToMinutes(scheduledCheckOutTime) - Math.max(0, earlyLeaveToleranceMinutes);
  return actualMins < minAllowedOutMins ? minAllowedOutMins - actualMins : 0;
}

export function computeWorkDurationMinutes(
  checkInTime?: string,
  checkOutTime?: string
): number {
  if (!checkInTime || !checkOutTime) return 0;
  const start = parseHHmmToMinutes(checkInTime);
  const end = parseHHmmToMinutes(checkOutTime);
  return end > start ? end - start : 0;
}

export function resolveAttendanceDayStatus(
  lateMinutes: number,
  earlyLeaveMinutes: number
): AttendanceDayStatus {
  if (lateMinutes > 0 && earlyLeaveMinutes > 0) return 'TERLAMBAT_PULANG_CEPAT';
  if (lateMinutes > 0) return 'TERLAMBAT';
  if (earlyLeaveMinutes > 0) return 'PULANG_CEPAT';
  return 'HADIR';
}

export function formatDurationMinutes(minutes: number): string {
  if (!minutes || minutes <= 0) return '0j 0m';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}j ${m}m`;
}

export function getAttendanceStatusLabel(status: AttendanceDayStatus): string {
  switch (status) {
    case 'HADIR':
      return 'Hadir (Tepat Waktu)';
    case 'TERLAMBAT':
      return 'Terlambat';
    case 'PULANG_CEPAT':
      return 'Pulang Cepat';
    case 'TERLAMBAT_PULANG_CEPAT':
      return 'Terlambat & Pulang Cepat';
    case 'IZIN':
      return 'Izin';
    case 'SAKIT':
      return 'Sakit';
    case 'CUTI':
      return 'Cuti';
    case 'DINAS_LUAR':
      return 'Dinas Luar';
    case 'ALFA':
      return 'Alfa / Tanpa Keterangan';
  }
}

export function getAttendanceShortCode(status?: AttendanceDayStatus): string {
  switch (status) {
    case 'HADIR':
      return 'H';
    case 'TERLAMBAT':
      return 'T';
    case 'PULANG_CEPAT':
      return 'PC';
    case 'TERLAMBAT_PULANG_CEPAT':
      return 'TP';
    case 'IZIN':
      return 'I';
    case 'SAKIT':
      return 'S';
    case 'CUTI':
      return 'C';
    case 'DINAS_LUAR':
      return 'DL';
    case 'ALFA':
      return 'A';
    default:
      return '·';
  }
}

export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export function getWorkingDatesInMonth(
  year: number,
  month: number,
  workingDays: number[],
  maxDateIso?: string
): string[] {
  const totalDays = getDaysInMonth(year, month);
  const result: string[] = [];
  for (let d = 1; d <= totalDays; d++) {
    const dt = new Date(year, month - 1, d);
    const dayOfWeek = dt.getDay();
    if (!workingDays.includes(dayOfWeek)) continue;
    const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (maxDateIso && iso > maxDateIso) continue;
    result.push(iso);
  }
  return result;
}

// =========================================================================
// FIRESTORE PERSISTENCE HELPERS
// =========================================================================

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      cleaned[key] = value;
    }
  }
  return cleaned as T;
}

export async function saveAttendanceSettings(
  settings: AttendanceSettings
): Promise<void> {
  const path = `hr_attendance_settings/${settings.id}`;
  try {
    await setDoc(
      doc(db, 'hr_attendance_settings', settings.id),
      stripUndefined(settings as unknown as Record<string, unknown>)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveAttendanceLocation(
  location: AttendanceLocation
): Promise<void> {
  const path = `hr_attendance_locations/${location.id}`;
  try {
    await setDoc(
      doc(db, 'hr_attendance_locations', location.id),
      stripUndefined(location as unknown as Record<string, unknown>)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteAttendanceLocation(locationId: string): Promise<void> {
  const path = `hr_attendance_locations/${locationId}`;
  try {
    await deleteDoc(doc(db, 'hr_attendance_locations', locationId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function seedDefaultAttendanceLocations(
  units: Unit[],
  actorName: string
): Promise<number> {
  const now = new Date().toISOString();
  const batch = writeBatch(db);
  let count = 0;

  for (const preset of PASAMAN_DEFAULT_LOCATIONS) {
    const matchedUnit = preset.matchUnitCode
      ? units.find(
          (u) =>
            u.code.toUpperCase() === preset.matchUnitCode!.toUpperCase() ||
            u.name.toLowerCase().includes(preset.name.toLowerCase())
        )
      : units.find((u) => u.code === 'DIR' || u.location === 'Kantor Pusat');

    const id = `loc-${preset.code.toLowerCase()}`;
    const locObj: AttendanceLocation = {
      id,
      unitId: matchedUnit?.id || '',
      code: preset.code,
      name: preset.name,
      locationType: preset.locationType,
      address: preset.address,
      latitude: preset.latitude,
      longitude: preset.longitude,
      radiusMeters: 30,
      isActive: true,
      updatedBy: actorName,
      updatedAt: now,
    };
    batch.set(
      doc(db, 'hr_attendance_locations', id),
      stripUndefined(locObj as unknown as Record<string, unknown>),
      { merge: true }
    );
    count++;
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'hr_attendance_locations');
  }

  return count;
}

export async function saveEmployee(employee: Employee): Promise<void> {
  const path = `hr_employees/${employee.id}`;
  try {
    await setDoc(
      doc(db, 'hr_employees', employee.id),
      stripUndefined(employee as unknown as Record<string, unknown>)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteEmployee(employeeId: string): Promise<void> {
  const path = `hr_employees/${employeeId}`;
  try {
    await deleteDoc(doc(db, 'hr_employees', employeeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function buildDefaultUsername(emp: Pick<Employee, 'nip' | 'fullName'>): string {
  const cleanNip = emp.nip.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  if (cleanNip.length >= 4) return cleanNip;
  const slug = emp.fullName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 12);
  return `${slug}${Math.floor(100 + Math.random() * 899)}`;
}

export async function createOrLinkEmployeeLoginAccount(
  emp: Employee,
  customPassword?: string,
  customUsername?: string
): Promise<{ uid: string; username: string; email: string; passwordUsed: string; passwordUpdated: boolean }> {
  const rawUsername = customUsername?.trim() || emp.linkedUsername?.trim() || buildDefaultUsername(emp);
  const cleanUsername = rawUsername.toLowerCase().replace(/\s+/g, '');
  const cleanEmail = (
    emp.email?.trim() || `${cleanUsername}@tirtasaiyo.co.id`
  ).toLowerCase();

  const providedPassword = customPassword?.trim() || '';
  if (providedPassword && providedPassword.length < 6) {
    throw new Error('Kata sandi akun karyawan minimal 6 karakter.');
  }

  // Check if user already exists by linkedUserUid, employeeId, username, or email
  const usersRef = collection(db, 'users');
  let targetUid = emp.linkedUserUid?.trim() || '';
  let existingUserProfile: Partial<UserProfile> | null = null;

  if (targetUid) {
    const existingSnap = await getDoc(doc(db, 'users', targetUid));
    if (existingSnap.exists()) {
      existingUserProfile = existingSnap.data() as UserProfile;
    }
  }

  if (!existingUserProfile) {
    const [qEmp, qEmail, qUser] = await Promise.all([
      getDocs(query(usersRef, where('employeeId', '==', emp.id))),
      getDocs(query(usersRef, where('email', '==', cleanEmail))),
      getDocs(query(usersRef, where('username', '==', cleanUsername))),
    ]);
    if (!qEmp.empty) {
      targetUid = qEmp.docs[0].id;
      existingUserProfile = qEmp.docs[0].data() as UserProfile;
    } else if (!qEmail.empty) {
      targetUid = qEmail.docs[0].id;
      existingUserProfile = qEmail.docs[0].data() as UserProfile;
    } else if (!qUser.empty) {
      targetUid = qUser.docs[0].id;
      existingUserProfile = qUser.docs[0].data() as UserProfile;
    } else {
      targetUid = targetUid || `usr_emp_${emp.id}`;
    }
  }

  const passwordUpdated = Boolean(providedPassword) || !existingUserProfile?.password;
  const passwordUsed = providedPassword || existingUserProfile?.password || 'pegawai123';
  const nowIso = new Date().toISOString();

  const userProfile: UserProfile = {
    uid: targetUid,
    username: cleanUsername,
    email: cleanEmail,
    password: passwordUsed,
    displayName: emp.fullName,
    role: 'KARYAWAN',
    unitId: emp.unitId,
    unitName: emp.unitName,
    employeeId: emp.id,
    position: emp.position,
    nip: emp.nip,
    phone: emp.phone || '',
    isActive: emp.isActive,
    approvalStatus: 'APPROVED',
    createdAt: existingUserProfile?.createdAt || nowIso,
  };

  try {
    await setDoc(
      doc(db, 'users', targetUid),
      stripUndefined(userProfile as unknown as Record<string, unknown>),
      { merge: true }
    );
    await setDoc(
      doc(db, 'hr_employees', emp.id),
      stripUndefined({
        linkedUserUid: targetUid,
        linkedUsername: cleanUsername,
        email: cleanEmail,
        updatedAt: nowIso,
      }),
      { merge: true }
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${targetUid}`);
  }

  return { uid: targetUid, username: cleanUsername, email: cleanEmail, passwordUsed, passwordUpdated };
}

export async function recordEmployeeCheckIn(params: {
  employee: Employee;
  location: AttendanceLocation;
  settings: AttendanceSettings;
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  distanceMeters: number;
  withinRadius: boolean;
  notes?: string;
  userUid?: string;
  existingTodayRecord?: AttendanceRecord;
}): Promise<AttendanceRecord> {
  const {
    employee,
    location,
    settings,
    latitude,
    longitude,
    accuracyMeters,
    distanceMeters,
    withinRadius,
    notes,
    userUid,
    existingTodayRecord,
  } = params;

  const todayIso = getTodayLocalIso();
  const [yStr, mStr] = todayIso.split('-');
  const year = parseInt(yStr, 10);
  const month = parseInt(mStr, 10);
  const monthName = FISCAL_MONTHS[month - 1] || 'Januari';
  const nowHHmmss = getCurrentLocalHHmmss();
  const nowIso = new Date().toISOString();

  const lateMinutes = computeLateMinutes(
    nowHHmmss,
    settings.checkInTime,
    settings.lateToleranceMinutes
  );

  const earlyLeaveMinutes = existingTodayRecord?.earlyLeaveMinutes || 0;
  const status = resolveAttendanceDayStatus(lateMinutes, earlyLeaveMinutes);
  const recordId = existingTodayRecord?.id || `${employee.id}_${todayIso}`;

  const record: AttendanceRecord = {
    id: recordId,
    employeeId: employee.id,
    employeeNip: employee.nip,
    employeeName: employee.fullName,
    employeePosition: employee.position,
    userUid: userUid || employee.linkedUserUid || '',
    unitId: employee.unitId,
    unitName: employee.unitName,
    date: todayIso,
    year,
    month,
    monthName,
    locationId: location.id,
    locationName: location.name,
    targetLatitude: location.latitude,
    targetLongitude: location.longitude,
    radiusLimitMeters: location.radiusMeters || settings.defaultRadiusMeters || 30,
    checkInTime: nowHHmmss,
    checkInIso: nowIso,
    checkInLatitude: latitude,
    checkInLongitude: longitude,
    checkInAccuracyMeters: Math.round(accuracyMeters),
    checkInDistanceMeters: distanceMeters,
    checkInWithinRadius: withinRadius,
    checkInNotes: notes?.trim() || '',
    checkOutTime: existingTodayRecord?.checkOutTime,
    checkOutIso: existingTodayRecord?.checkOutIso,
    checkOutLatitude: existingTodayRecord?.checkOutLatitude,
    checkOutLongitude: existingTodayRecord?.checkOutLongitude,
    checkOutAccuracyMeters: existingTodayRecord?.checkOutAccuracyMeters,
    checkOutDistanceMeters: existingTodayRecord?.checkOutDistanceMeters,
    checkOutWithinRadius: existingTodayRecord?.checkOutWithinRadius,
    checkOutNotes: existingTodayRecord?.checkOutNotes,
    lateMinutes,
    earlyLeaveMinutes,
    workDurationMinutes: computeWorkDurationMinutes(
      nowHHmmss,
      existingTodayRecord?.checkOutTime
    ),
    status,
    isManualOverride: false,
    createdAt: existingTodayRecord?.createdAt || nowIso,
    updatedAt: nowIso,
  };

  try {
    await setDoc(
      doc(db, 'hr_attendance_records', recordId),
      stripUndefined(record as unknown as Record<string, unknown>)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `hr_attendance_records/${recordId}`);
  }

  return record;
}

export async function recordEmployeeCheckOut(params: {
  existingRecord: AttendanceRecord;
  location: AttendanceLocation;
  settings: AttendanceSettings;
  latitude: number;
  longitude: number;
  accuracyMeters: number;
  distanceMeters: number;
  withinRadius: boolean;
  notes?: string;
}): Promise<AttendanceRecord> {
  const {
    existingRecord,
    settings,
    latitude,
    longitude,
    accuracyMeters,
    distanceMeters,
    withinRadius,
    notes,
  } = params;

  const nowHHmmss = getCurrentLocalHHmmss();
  const nowIso = new Date().toISOString();

  const earlyLeaveMinutes = computeEarlyLeaveMinutes(
    nowHHmmss,
    settings.checkOutTime,
    settings.earlyLeaveToleranceMinutes
  );

  const workDurationMinutes = computeWorkDurationMinutes(
    existingRecord.checkInTime,
    nowHHmmss
  );
  const status = resolveAttendanceDayStatus(
    existingRecord.lateMinutes || 0,
    earlyLeaveMinutes
  );

  const updated: AttendanceRecord = {
    ...existingRecord,
    checkOutTime: nowHHmmss,
    checkOutIso: nowIso,
    checkOutLatitude: latitude,
    checkOutLongitude: longitude,
    checkOutAccuracyMeters: Math.round(accuracyMeters),
    checkOutDistanceMeters: distanceMeters,
    checkOutWithinRadius: withinRadius,
    checkOutNotes: notes?.trim() || '',
    earlyLeaveMinutes,
    workDurationMinutes,
    status,
    updatedAt: nowIso,
  };

  try {
    await setDoc(
      doc(db, 'hr_attendance_records', existingRecord.id),
      stripUndefined(updated as unknown as Record<string, unknown>)
    );
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `hr_attendance_records/${existingRecord.id}`
    );
  }

  return updated;
}

export async function saveManualAttendanceRecord(params: {
  employee: Employee;
  date: string;
  status: AttendanceDayStatus;
  checkInTime?: string;
  checkOutTime?: string;
  reason: string;
  actorName: string;
  settings: AttendanceSettings;
}): Promise<AttendanceRecord> {
  const { employee, date, status, checkInTime, checkOutTime, reason, actorName, settings } =
    params;
  const [yStr, mStr] = date.split('-');
  const year = parseInt(yStr, 10);
  const month = parseInt(mStr, 10);
  const monthName = FISCAL_MONTHS[month - 1] || 'Januari';
  const nowIso = new Date().toISOString();
  const recordId = `${employee.id}_${date}`;

  const isWorkStatus =
    status === 'HADIR' ||
    status === 'TERLAMBAT' ||
    status === 'PULANG_CEPAT' ||
    status === 'TERLAMBAT_PULANG_CEPAT';

  const resolvedIn = isWorkStatus ? checkInTime || settings.checkInTime : undefined;
  const resolvedOut = isWorkStatus ? checkOutTime || settings.checkOutTime : undefined;
  const lateMinutes =
    isWorkStatus && resolvedIn
      ? computeLateMinutes(resolvedIn, settings.checkInTime, settings.lateToleranceMinutes)
      : 0;
  const earlyLeaveMinutes =
    isWorkStatus && resolvedOut
      ? computeEarlyLeaveMinutes(
          resolvedOut,
          settings.checkOutTime,
          settings.earlyLeaveToleranceMinutes
        )
      : 0;

  const record: AttendanceRecord = {
    id: recordId,
    employeeId: employee.id,
    employeeNip: employee.nip,
    employeeName: employee.fullName,
    employeePosition: employee.position,
    userUid: employee.linkedUserUid || '',
    unitId: employee.unitId,
    unitName: employee.unitName,
    date,
    year,
    month,
    monthName,
    locationId: employee.assignedLocationId || 'manual',
    locationName: employee.assignedLocationName || employee.unitName,
    targetLatitude: 0,
    targetLongitude: 0,
    radiusLimitMeters: settings.defaultRadiusMeters || 30,
    checkInTime: resolvedIn,
    checkOutTime: resolvedOut,
    lateMinutes,
    earlyLeaveMinutes,
    workDurationMinutes: computeWorkDurationMinutes(resolvedIn, resolvedOut),
    status,
    isManualOverride: true,
    manualReason: reason.trim(),
    manualUpdatedBy: actorName,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  try {
    await setDoc(
      doc(db, 'hr_attendance_records', recordId),
      stripUndefined(record as unknown as Record<string, unknown>)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `hr_attendance_records/${recordId}`);
  }

  return record;
}

// =========================================================================
// EXCEL TEMPLATE & IMPORTER FOR EMPLOYEES
// =========================================================================

export interface ParsedEmployeeImportRow {
  rowNumber: number;
  nip: string;
  fullName: string;
  position: string;
  rawUnitInput: string;
  unitId: string;
  unitName: string;
  employmentStatus: EmployeeEmploymentStatus;
  phone: string;
  email: string;
  username: string;
  isActive: boolean;
  action: 'NEW' | 'UPDATE' | 'ERROR';
  existingEmployeeId?: string;
  errorMessage?: string;
}

export function downloadEmployeeImportTemplate(units: Unit[]): void {
  const wb = XLSX.utils.book_new();

  const unitCodeSample1 =
    units.find((u) => u.code === 'UP-LBS')?.code || units[0]?.code || 'UP-LBS';
  const unitCodeSample2 =
    units.find((u) => u.code === 'BDG-UK')?.code || units[1]?.code || 'BDG-UK';
  const unitCodeSample3 =
    units.find((u) => u.code === 'UP-BNJ')?.code || units[2]?.code || 'UP-BNJ';

  const templateRows = [
    {
      NIP: '19900512 201501 1 001',
      'Nama Lengkap': 'Andi Pratama, S.T.',
      Jabatan: 'Staf Teknik Distribusi',
      'Kode / Nama Unit': unitCodeSample1,
      'Status Kepegawaian': 'Pegawai Tetap',
      'No HP': '081234567801',
      Email: 'andi.pratama@tirtasaiyo.co.id',
      'Username Login': 'andi_lbs',
      'Status Aktif': 'Aktif',
    },
    {
      NIP: '19940819 202003 2 005',
      'Nama Lengkap': 'Rina Oktavia, S.E.',
      Jabatan: 'Staf Administrasi & Kasir',
      'Kode / Nama Unit': unitCodeSample2,
      'Status Kepegawaian': 'Pegawai Tetap',
      'No HP': '081234567802',
      Email: 'rina.oktavia@tirtasaiyo.co.id',
      'Username Login': 'rina_keu',
      'Status Aktif': 'Aktif',
    },
    {
      NIP: 'KONTRAK-2026-011',
      'Nama Lengkap': 'Dedi Kurniawan',
      Jabatan: 'Petugas Pencatat Meter',
      'Kode / Nama Unit': unitCodeSample3,
      'Status Kepegawaian': 'Kontrak / Honorer',
      'No HP': '081234567803',
      Email: '',
      'Username Login': 'dedi_bnj',
      'Status Aktif': 'Aktif',
    },
  ];

  const wsTemplate = XLSX.utils.json_to_sheet(templateRows);
  wsTemplate['!cols'] = [
    { wch: 24 },
    { wch: 28 },
    { wch: 26 },
    { wch: 28 },
    { wch: 20 },
    { wch: 16 },
    { wch: 30 },
    { wch: 18 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, wsTemplate, 'Template Karyawan');

  const unitSheetRows = units.map((u, idx) => ({
    No: idx + 1,
    'Kode Unit': u.code,
    'Nama Unit / Kantor': u.name,
    Kategori: u.category,
    Wilayah: u.location || 'Kab. Pasaman',
  }));
  const wsUnits = XLSX.utils.json_to_sheet(unitSheetRows);
  wsUnits['!cols'] = [{ wch: 6 }, { wch: 14 }, { wch: 36 }, { wch: 18 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, wsUnits, 'Daftar Unit Pelayanan');

  const guideRows = [
    {
      Kolom: 'NIP',
      Wajib: 'Ya',
      Keterangan: 'Nomor Induk Pegawai atau Kode Karyawan unik (tidak boleh kosong).',
    },
    {
      Kolom: 'Nama Lengkap',
      Wajib: 'Ya',
      Keterangan: 'Nama lengkap pegawai beserta gelar bila ada.',
    },
    {
      Kolom: 'Jabatan',
      Wajib: 'Ya',
      Keterangan: 'Nama jabatan pegawai di unit kerja / kantor pusat.',
    },
    {
      Kolom: 'Kode / Nama Unit',
      Wajib: 'Ya',
      Keterangan:
        'Isi dengan Kode Unit (contoh: UP-LBS, BDG-UK, DIR) atau Nama Unit persis seperti di sheet Daftar Unit Pelayanan.',
    },
    {
      Kolom: 'Status Kepegawaian',
      Wajib: 'Opsional',
      Keterangan: 'Pilihan: Pegawai Tetap | Kontrak / Honorer | Capeg | Magang',
    },
    {
      Kolom: 'No HP',
      Wajib: 'Opsional',
      Keterangan: 'Nomor telepon / WhatsApp aktif karyawan.',
    },
    {
      Kolom: 'Email',
      Wajib: 'Opsional',
      Keterangan: 'Email kedinasan. Jika kosong akan dibuat otomatis saat generate akun login.',
    },
    {
      Kolom: 'Username Login',
      Wajib: 'Opsional',
      Keterangan: 'Username login karyawan (tanpa spasi). Jika kosong dibuat dari NIP.',
    },
    {
      Kolom: 'Status Aktif',
      Wajib: 'Opsional',
      Keterangan: 'Isi "Aktif" atau "Nonaktif" (default: Aktif).',
    },
  ];
  const wsGuide = XLSX.utils.json_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 22 }, { wch: 10 }, { wch: 70 }];
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Petunjuk Pengisian');

  XLSX.writeFile(wb, 'Template_Import_Karyawan_Tirta_Saiyo.xlsx');
}

function pickColumnValue(
  row: Record<string, unknown>,
  candidates: string[]
): string {
  const entries = Object.entries(row);
  for (const cand of candidates) {
    const found = entries.find(
      ([k]) => k.trim().toLowerCase().replace(/[^a-z0-9]/g, '') === cand
    );
    if (found && found[1] !== undefined && found[1] !== null) {
      return String(found[1]).trim();
    }
  }
  return '';
}

function normalizeEmploymentStatus(raw: string): EmployeeEmploymentStatus {
  const lower = raw.trim().toLowerCase();
  if (lower.includes('kontrak') || lower.includes('honorer') || lower.includes('thl')) {
    return 'Kontrak / Honorer';
  }
  if (lower.includes('capeg') || lower.includes('calon')) return 'Capeg';
  if (lower.includes('magang') || lower.includes('pkl')) return 'Magang';
  return 'Pegawai Tetap';
}

export async function parseEmployeeExcelFile(
  file: File,
  units: Unit[],
  existingEmployees: Employee[]
): Promise<ParsedEmployeeImportRow[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = wb.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('File Excel tidak memiliki sheet yang dapat dibaca.');
  }

  const ws = wb.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
  if (rawRows.length === 0) {
    throw new Error('Sheet pertama pada file Excel kosong.');
  }

  const existingByNip = new Map<string, Employee>();
  existingEmployees.forEach((emp) => {
    existingByNip.set(emp.nip.trim().toLowerCase(), emp);
  });

  const results: ParsedEmployeeImportRow[] = [];

  rawRows.forEach((row, index) => {
    const rowNumber = index + 2;
    const nip = pickColumnValue(row, ['nip', 'nik', 'nipnik', 'kodekaryawan', 'nokaryawan']);
    const fullName = pickColumnValue(row, ['namalengkap', 'nama', 'namakaryawan', 'namapegawai']);
    const position = pickColumnValue(row, ['jabatan', 'posisi', 'posisiunit']) || 'Staf Operasional';
    const rawUnitInput = pickColumnValue(row, [
      'kodenamaunit',
      'kodeunit',
      'namaunit',
      'unit',
      'unitkerja',
      'unitpelayanan',
      'divisi',
      'bidang',
    ]);
    const rawStatus = pickColumnValue(row, ['statuskepegawaian', 'statuspegawai', 'tipepegawai']);
    const phone = pickColumnValue(row, ['nohp', 'hp', 'telepon', 'whatsapp', 'nowa', 'notelp']);
    const email = pickColumnValue(row, ['email', 'emaildinas', 'surel']).toLowerCase();
    const username = pickColumnValue(row, ['usernamelogin', 'username', 'userlogin'])
      .toLowerCase()
      .replace(/\s+/g, '');
    const activeStr = pickColumnValue(row, ['statusaktif', 'aktif', 'status']);

    if (!nip && !fullName) return; // skip completely blank trailing row

    const matchedUnit =
      units.find(
        (u) =>
          u.code.toLowerCase() === rawUnitInput.toLowerCase() ||
          u.name.toLowerCase() === rawUnitInput.toLowerCase()
      ) ||
      units.find(
        (u) =>
          rawUnitInput &&
          (u.name.toLowerCase().includes(rawUnitInput.toLowerCase()) ||
            rawUnitInput.toLowerCase().includes(u.code.toLowerCase()))
      );

    const isActive =
      !activeStr ||
      (!activeStr.toLowerCase().includes('non') &&
        activeStr.toLowerCase() !== 'tidak' &&
        activeStr.toLowerCase() !== 'false');

    const errors: string[] = [];
    if (!nip) errors.push('NIP wajib diisi');
    if (!fullName) errors.push('Nama Lengkap wajib diisi');
    if (!matchedUnit) {
      errors.push(
        rawUnitInput
          ? `Unit "${rawUnitInput}" tidak cocok dengan Master Unit`
          : 'Kolom Unit belum diisi'
      );
    }

    const existing = nip ? existingByNip.get(nip.toLowerCase()) : undefined;

    results.push({
      rowNumber,
      nip,
      fullName,
      position,
      rawUnitInput,
      unitId: matchedUnit?.id || '',
      unitName: matchedUnit?.name || rawUnitInput || '-',
      employmentStatus: normalizeEmploymentStatus(rawStatus),
      phone,
      email,
      username,
      isActive,
      action: errors.length > 0 ? 'ERROR' : existing ? 'UPDATE' : 'NEW',
      existingEmployeeId: existing?.id,
      errorMessage: errors.join('; '),
    });
  });

  return results;
}

export async function commitEmployeeImport(params: {
  rows: ParsedEmployeeImportRow[];
  locations: AttendanceLocation[];
  skipDuplicates: boolean;
  createLoginAccounts: boolean;
  defaultPassword: string;
  actorName: string;
}): Promise<{ createdCount: number; updatedCount: number; accountsCreated: number }> {
  const {
    rows,
    locations,
    skipDuplicates,
    createLoginAccounts,
    defaultPassword,
    actorName,
  } = params;

  const validRows = rows.filter((r) => {
    if (r.action === 'ERROR') return false;
    if (r.action === 'UPDATE' && skipDuplicates) return false;
    return true;
  });

  if (validRows.length === 0) {
    return { createdCount: 0, updatedCount: 0, accountsCreated: 0 };
  }

  const now = new Date().toISOString();
  let createdCount = 0;
  let updatedCount = 0;
  let accountsCreated = 0;

  const chunkSize = 200;
  for (let i = 0; i < validRows.length; i += chunkSize) {
    const slice = validRows.slice(i, i + chunkSize);
    const batch = writeBatch(db);

    for (let idx = 0; idx < slice.length; idx++) {
      const row = slice[idx];
      const empId =
        row.existingEmployeeId ||
        `emp-${row.nip.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}-${Date.now().toString().slice(-4)}-${idx}`;

      const matchedLocation =
        locations.find((l) => l.unitId && l.unitId === row.unitId) ||
        locations.find((l) => l.locationType === 'KANTOR_PUSAT');

      const username = row.username || buildDefaultUsername({ nip: row.nip, fullName: row.fullName });
      const email = row.email || `${username}@tirtasaiyo.co.id`;
      const linkedUid = createLoginAccounts ? `usr_emp_${empId}` : undefined;

      const empData: Employee = {
        id: empId,
        nip: row.nip,
        fullName: row.fullName,
        position: row.position,
        unitId: row.unitId,
        unitName: row.unitName,
        employmentStatus: row.employmentStatus,
        email,
        phone: row.phone,
        assignedLocationId: matchedLocation?.id || '',
        assignedLocationName: matchedLocation?.name || '',
        linkedUserUid: linkedUid,
        linkedUsername: username,
        isActive: row.isActive,
        createdBy: actorName,
        createdAt: now,
        updatedAt: now,
      };

      batch.set(
        doc(db, 'hr_employees', empId),
        stripUndefined(empData as unknown as Record<string, unknown>),
        { merge: true }
      );
      if (row.action === 'NEW') createdCount++;
      else updatedCount++;

      if (createLoginAccounts && linkedUid) {
        const userProf: UserProfile = {
          uid: linkedUid,
          username,
          email,
          password: defaultPassword.trim() || 'pegawai123',
          displayName: row.fullName,
          role: 'KARYAWAN',
          unitId: row.unitId,
          unitName: row.unitName,
          employeeId: empId,
          position: row.position,
          nip: row.nip,
          phone: row.phone,
          isActive: row.isActive,
          approvalStatus: 'APPROVED',
          createdAt: now,
        };
        batch.set(
          doc(db, 'users', linkedUid),
          stripUndefined(userProf as unknown as Record<string, unknown>),
          { merge: true }
        );
        accountsCreated++;
      }
    }

    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'hr_employees');
    }
  }

  return { createdCount, updatedCount, accountsCreated };
}

// =========================================================================
// MONTHLY REPORT BUILDER & EXCEL EXPORTER
// =========================================================================

export function buildMonthlyAttendanceSummary(
  employees: Employee[],
  records: AttendanceRecord[],
  year: number,
  month: number,
  workingDays: number[],
  todayIso: string = getTodayLocalIso()
): MonthlyEmployeeAttendanceSummary[] {
  const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
  const elapsedWorkingDates = getWorkingDatesInMonth(year, month, workingDays, todayIso);
  const totalWorkingDays = elapsedWorkingDates.length;

  const recordsByEmpDate = new Map<string, AttendanceRecord>();
  records.forEach((rec) => {
    if (rec.year === year && rec.month === month) {
      recordsByEmpDate.set(`${rec.employeeId}_${rec.date}`, rec);
    }
  });

  return employees
    .filter((e) => e.isActive)
    .sort((a, b) => a.fullName.localeCompare(b.fullName, 'id'))
    .map((emp) => {
      let onTimeCount = 0;
      let lateCount = 0;
      let earlyLeaveCount = 0;
      let izinCount = 0;
      let sakitCount = 0;
      let cutiCount = 0;
      let dinasLuarCount = 0;
      let alfaCount = 0;
      let totalLateMinutes = 0;
      let totalWorkMinutes = 0;
      let distanceSum = 0;
      let distanceSamples = 0;
      let outOfRadiusCount = 0;

      const dailyMap: Record<number, AttendanceRecord | undefined> = {};
      const totalDaysInMonth = getDaysInMonth(year, month);

      for (let d = 1; d <= totalDaysInMonth; d++) {
        const dateIso = `${monthPrefix}-${String(d).padStart(2, '0')}`;
        const rec = recordsByEmpDate.get(`${emp.id}_${dateIso}`);
        if (rec) {
          dailyMap[d] = rec;
          totalLateMinutes += rec.lateMinutes || 0;
          totalWorkMinutes += rec.workDurationMinutes || 0;

          if (typeof rec.checkInDistanceMeters === 'number') {
            distanceSum += rec.checkInDistanceMeters;
            distanceSamples++;
            if (rec.checkInWithinRadius === false) outOfRadiusCount++;
          }

          switch (rec.status) {
            case 'HADIR':
              onTimeCount++;
              break;
            case 'TERLAMBAT':
              lateCount++;
              break;
            case 'PULANG_CEPAT':
              earlyLeaveCount++;
              break;
            case 'TERLAMBAT_PULANG_CEPAT':
              lateCount++;
              earlyLeaveCount++;
              break;
            case 'IZIN':
              izinCount++;
              break;
            case 'SAKIT':
              sakitCount++;
              break;
            case 'CUTI':
              cutiCount++;
              break;
            case 'DINAS_LUAR':
              dinasLuarCount++;
              break;
            case 'ALFA':
              alfaCount++;
              break;
          }
        } else if (elapsedWorkingDates.includes(dateIso) && dateIso < todayIso) {
          alfaCount++;
        }
      }

      const presentCount = onTimeCount + lateCount;
      const effectiveAttendance = presentCount + dinasLuarCount + cutiCount;
      const disciplinePct =
        totalWorkingDays > 0
          ? Math.min(100, Math.round((effectiveAttendance / totalWorkingDays) * 1000) / 10)
          : 100;

      return {
        employeeId: emp.id,
        nip: emp.nip,
        fullName: emp.fullName,
        position: emp.position,
        unitId: emp.unitId,
        unitName: emp.unitName,
        employmentStatus: emp.employmentStatus,
        totalWorkingDays,
        onTimeCount,
        lateCount,
        earlyLeaveCount,
        presentCount,
        izinCount,
        sakitCount,
        cutiCount,
        dinasLuarCount,
        alfaCount,
        totalLateMinutes,
        totalWorkMinutes,
        avgDistanceMeters:
          distanceSamples > 0 ? Math.round((distanceSum / distanceSamples) * 10) / 10 : 0,
        outOfRadiusCount,
        disciplinePct,
        dailyMap,
      };
    });
}

export function exportMonthlyAttendanceExcel(params: {
  summaries: MonthlyEmployeeAttendanceSummary[];
  records: AttendanceRecord[];
  year: number;
  month: number;
  institutionName: string;
}): void {
  const { summaries, records, year, month, institutionName } = params;
  const monthName = FISCAL_MONTHS[month - 1] || String(month);
  const totalDays = getDaysInMonth(year, month);
  const wb = XLSX.utils.book_new();

  // Sheet 1: Rekapitulasi Bulanan
  const recapRows = summaries.map((s, idx) => ({
    No: idx + 1,
    NIP: s.nip,
    'Nama Karyawan': s.fullName,
    Jabatan: s.position,
    'Unit Kerja': s.unitName,
    'Hari Kerja Berjalan': s.totalWorkingDays,
    'Tepat Waktu': s.onTimeCount,
    Terlambat: s.lateCount,
    'Pulang Cepat': s.earlyLeaveCount,
    'Total Hadir Fisik': s.presentCount,
    'Dinas Luar': s.dinasLuarCount,
    Izin: s.izinCount,
    Sakit: s.sakitCount,
    Cuti: s.cutiCount,
    Alfa: s.alfaCount,
    'Total Menit Terlambat': s.totalLateMinutes,
    'Total Jam Kerja': formatDurationMinutes(s.totalWorkMinutes),
    'Rata-rata Jarak GPS (m)': s.avgDistanceMeters,
    'Persentase Kehadiran (%)': s.disciplinePct,
  }));
  const wsRecap = XLSX.utils.json_to_sheet(recapRows);
  XLSX.utils.book_append_sheet(wb, wsRecap, 'Rekap Bulanan');

  // Sheet 2: Matriks Kehadiran Harian (1..totalDays)
  const matrixRows = summaries.map((s, idx) => {
    const row: Record<string, unknown> = {
      No: idx + 1,
      NIP: s.nip,
      'Nama Karyawan': s.fullName,
      Unit: s.unitName,
    };
    for (let d = 1; d <= totalDays; d++) {
      const rec = s.dailyMap[d];
      row[`Tgl ${d}`] = rec ? getAttendanceShortCode(rec.status) : '-';
    }
    return row;
  });
  const wsMatrix = XLSX.utils.json_to_sheet(matrixRows);
  XLSX.utils.book_append_sheet(wb, wsMatrix, 'Matriks Harian');

  // Sheet 3: Log Koordinat Detail
  const filteredRecords = records
    .filter((r) => r.year === year && r.month === month)
    .sort((a, b) => a.date.localeCompare(b.date) || a.employeeName.localeCompare(b.employeeName));

  const logRows = filteredRecords.map((r, idx) => ({
    No: idx + 1,
    Tanggal: r.date,
    NIP: r.employeeNip,
    'Nama Karyawan': r.employeeName,
    'Unit Kerja': r.unitName,
    'Titik Absen': r.locationName,
    'Jam Masuk': r.checkInTime || '-',
    'Jarak Masuk (m)': r.checkInDistanceMeters ?? '-',
    'Status Radius Masuk':
      r.checkInWithinRadius === undefined
        ? '-'
        : r.checkInWithinRadius
        ? `Dalam Radius (<= ${r.radiusLimitMeters}m)`
        : `Di Luar Radius (> ${r.radiusLimitMeters}m)`,
    'Koordinat Masuk':
      r.checkInLatitude !== undefined && r.checkInLongitude !== undefined
        ? `${r.checkInLatitude.toFixed(6)}, ${r.checkInLongitude.toFixed(6)}`
        : '-',
    'Jam Pulang': r.checkOutTime || '-',
    'Jarak Pulang (m)': r.checkOutDistanceMeters ?? '-',
    'Terlambat (Menit)': r.lateMinutes,
    'Pulang Cepat (Menit)': r.earlyLeaveMinutes,
    'Status Hari': getAttendanceStatusLabel(r.status),
    Keterangan: r.manualReason || r.checkInNotes || '-',
  }));
  const wsLogs = XLSX.utils.json_to_sheet(logRows);
  XLSX.utils.book_append_sheet(wb, wsLogs, 'Log Koordinat Detail');

  const safeInst = institutionName.replace(/[^a-zA-Z0-9]/g, '_').slice(0, 20);
  XLSX.writeFile(wb, `Laporan_Absensi_${monthName}_${year}_${safeInst}.xlsx`);
}
