export type EmployeeEmploymentStatus =
  | 'Pegawai Tetap'
  | 'Kontrak / Honorer'
  | 'Capeg'
  | 'Magang';

export interface Employee {
  id: string;
  nip: string;
  fullName: string;
  position: string;
  unitId: string;
  unitName: string;
  employmentStatus: EmployeeEmploymentStatus;
  email: string;
  phone: string;
  joinDate?: string;
  gender?: 'L' | 'P';
  address?: string;
  assignedLocationId?: string;
  assignedLocationName?: string;
  linkedUserUid?: string;
  linkedUsername?: string;
  isActive: boolean;
  notes?: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export type AttendanceLocationType =
  | 'KANTOR_PUSAT'
  | 'UNIT_PELAYANAN'
  | 'INSTALASI_LAIN';

export interface AttendanceLocation {
  id: string;
  unitId?: string;
  code: string;
  name: string;
  locationType: AttendanceLocationType;
  address?: string;
  latitude: number;
  longitude: number;
  radiusMeters: number; // Default 30 meter
  isActive: boolean;
  updatedBy?: string;
  updatedAt: string;
}

export interface AttendanceSettings {
  id: string; // 'global'
  checkInTime: string; // '07:30'
  lateToleranceMinutes: number; // e.g., 15
  checkOutTime: string; // '16:00'
  earlyLeaveToleranceMinutes: number; // e.g., 0
  defaultRadiusMeters: number; // 30
  strictGeofence: boolean; // True = wajib dalam radius 30m
  allowCrossUnitCheckIn: boolean; // False = sesuai unit/kantor pusat, True = semua lokasi terdaftar
  workingDays: number[]; // 1=Senin .. 6=Sabtu, 0=Minggu
  updatedBy: string;
  updatedAt: string;
}

export type AttendanceDayStatus =
  | 'HADIR'
  | 'TERLAMBAT'
  | 'PULANG_CEPAT'
  | 'TERLAMBAT_PULANG_CEPAT'
  | 'IZIN'
  | 'SAKIT'
  | 'CUTI'
  | 'DINAS_LUAR'
  | 'ALFA';

export interface AttendanceRecord {
  id: string; // `${employeeId}_${date}`
  employeeId: string;
  employeeNip: string;
  employeeName: string;
  employeePosition: string;
  userUid?: string;
  unitId: string;
  unitName: string;
  date: string; // YYYY-MM-DD
  year: number;
  month: number; // 1..12
  monthName: string;
  locationId: string;
  locationName: string;
  targetLatitude: number;
  targetLongitude: number;
  radiusLimitMeters: number;
  checkInTime?: string; // HH:mm:ss
  checkInIso?: string;
  checkInLatitude?: number;
  checkInLongitude?: number;
  checkInAccuracyMeters?: number;
  checkInDistanceMeters?: number;
  checkInWithinRadius?: boolean;
  checkInNotes?: string;
  checkOutTime?: string; // HH:mm:ss
  checkOutIso?: string;
  checkOutLatitude?: number;
  checkOutLongitude?: number;
  checkOutAccuracyMeters?: number;
  checkOutDistanceMeters?: number;
  checkOutWithinRadius?: boolean;
  checkOutNotes?: string;
  lateMinutes: number;
  earlyLeaveMinutes: number;
  workDurationMinutes: number;
  status: AttendanceDayStatus;
  isManualOverride?: boolean;
  manualReason?: string;
  manualUpdatedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MonthlyEmployeeAttendanceSummary {
  employeeId: string;
  nip: string;
  fullName: string;
  position: string;
  unitId: string;
  unitName: string;
  employmentStatus: EmployeeEmploymentStatus;
  totalWorkingDays: number;
  onTimeCount: number;
  lateCount: number;
  earlyLeaveCount: number;
  presentCount: number; // onTime + late + earlyLeave
  izinCount: number;
  sakitCount: number;
  cutiCount: number;
  dinasLuarCount: number;
  alfaCount: number;
  totalLateMinutes: number;
  totalWorkMinutes: number;
  avgDistanceMeters: number;
  outOfRadiusCount: number;
  disciplinePct: number;
  dailyMap: Record<number, AttendanceRecord | undefined>;
}
