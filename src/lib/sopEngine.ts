import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  SOPActor,
  SOPDocument,
  SOPGroup,
  SOPStatus,
  SOPStep,
  SOPSymbolType,
} from '../types/sop';

export interface SOPGroupMeta {
  id: SOPGroup;
  order: number;
  codePrefix: string;
  shortTitle: string;
  ownerUnitDefault: string;
  description: string;
}

export const SOP_GROUPS: SOPGroupMeta[] = [
  {
    id: 'SOP SATUAN PENGAWAS INTERN',
    order: 1,
    codePrefix: 'SOP-SPI',
    shortTitle: 'Satuan Pengawas Intern',
    ownerUnitDefault: 'Satuan Pengawasan Intern (SPI)',
    description:
      'Prosedur pengawasan intern, audit kinerja/keuangan, evaluasi SPIP, pemantauan tindak lanjut 5C, dan investigasi WBS.',
  },
  {
    id: 'SOP BIDANG TEKNIK',
    order: 2,
    codePrefix: 'SOP-TEK',
    shortTitle: 'Bidang Teknik',
    ownerUnitDefault: 'Bidang Teknik & Produksi Distribusi',
    description:
      'Prosedur operasional produksi air bersih, laboratorium kualitas air, pemeliharaan jaringan distribusi, dan pengendalian NRW.',
  },
  {
    id: 'SOP BIDANG UMUM dan KEUANGAN',
    order: 3,
    codePrefix: 'SOP-UK',
    shortTitle: 'Bidang Umum dan Keuangan',
    ownerUnitDefault: 'Bidang Umum dan Keuangan',
    description:
      'Prosedur verifikasi pencairan anggaran RKA, penatausahaan kas/bank, akuntansi, perpajakan, SDM, dan pengelolaan aset gudang.',
  },
  {
    id: 'SOP BIDANG HUBUNGAN LANGGANAN',
    order: 4,
    codePrefix: 'SOP-HL',
    shortTitle: 'Bidang Hubungan Langganan',
    ownerUnitDefault: 'Bidang Hubungan Langganan',
    description:
      'Prosedur pendaftaran sambungan baru (SR), pembacaan meter pelanggan, penagihan rekening air, dan penanganan pengaduan.',
  },
  {
    id: 'SOP SEKRETARIS BUMDAM',
    order: 5,
    codePrefix: 'SOP-SEK',
    shortTitle: 'Sekretaris BUMDAM',
    ownerUnitDefault: 'Sekretariat Perusahaan BUMDAM',
    description:
      'Prosedur tata naskah dinas, pengelolaan surat masuk/keluar, disposisi Direksi, risalah rapat, kehumasan, dan tata kelola Dewan Pengawas.',
  },
  {
    id: 'SOP LAINNYA',
    order: 6,
    codePrefix: 'SOP-LN',
    shortTitle: 'SOP Lainnya',
    ownerUnitDefault: 'Lintas Bidang / Unit Pelayanan',
    description:
      'Prosedur lintas unit, keselamatan dan kesehatan kerja (K3), tanggap darurat operasional, TI/keamanan sistem, dan kearsipan umum.',
  },
];

export const SOP_SYMBOL_INFO: Record<
  SOPSymbolType,
  { label: string; shapeName: string; description: string }
> = {
  START_END: {
    label: 'Kapsul (Mulai / Selesai)',
    shapeName: 'Terminator',
    description: 'Menandai titik awal dimulainya prosedur atau akhir selesainya prosedur.',
  },
  PROCESS: {
    label: 'Kotak (Proses / Kegiatan)',
    shapeName: 'Proses',
    description: 'Menggambarkan aktivitas eksekusi, verifikasi, pengolahan, atau penyusunan dokumen.',
  },
  DECISION: {
    label: 'Belah Ketupat (Keputusan)',
    shapeName: 'Keputusan (Ya / Tidak)',
    description:
      'Menunjukkan titik persetujuan atau pengujian syarat yang bercabang Ya/Lanjut dan Tidak/Revisi.',
  },
  OFF_PAGE: {
    label: 'Segi Lima (Penghubung Halaman)',
    shapeName: 'Off-Page Connector',
    description: 'Menghubungkan aliran prosedur yang bersambung ke halaman atau sub-SOP berikutnya.',
  },
};

export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

export function getGroupMeta(group: SOPGroup): SOPGroupMeta {
  return SOP_GROUPS.find((g) => g.id === group) || SOP_GROUPS[0];
}

export function buildSopDocNumber(group: SOPGroup, sequenceNumber: number, year = new Date().getFullYear()): string {
  const meta = getGroupMeta(group);
  const seq = String(Math.max(1, sequenceNumber)).padStart(3, '0');
  return `${meta.codePrefix}/${seq}/PERUMDA-TS/${year}`;
}

export function computeTotalDurationSummary(steps: SOPStep[]): string {
  let totalMinutes = 0;
  let hasDays = false;
  let totalDays = 0;

  for (const step of steps) {
    const raw = (step.mutuBaku?.waktu || '').toLowerCase();
    const numMatch = raw.match(/(\d+(?:[.,]\d+)?)/);
    if (!numMatch) continue;
    const val = parseFloat(numMatch[1].replace(',', '.'));
    if (Number.isNaN(val)) continue;

    if (raw.includes('hari')) {
      hasDays = true;
      totalDays += val;
    } else if (raw.includes('jam')) {
      totalMinutes += val * 60;
    } else if (raw.includes('menit') || raw.includes('mnt')) {
      totalMinutes += val;
    }
  }

  const parts: string[] = [];
  if (hasDays && totalDays > 0) {
    parts.push(`${Number.isInteger(totalDays) ? totalDays : totalDays.toFixed(1)} Hari Kerja`);
  }
  if (totalMinutes > 0) {
    if (totalMinutes >= 60) {
      const hours = Math.floor(totalMinutes / 60);
      const mins = Math.round(totalMinutes % 60);
      parts.push(mins > 0 ? `${hours} Jam ${mins} Menit` : `${hours} Jam`);
    } else {
      parts.push(`${Math.round(totalMinutes)} Menit`);
    }
  }

  return parts.length > 0 ? parts.join(' + ') : 'Sesuai Jadwal / SLA Unit';
}

export function createBlankSopDraft(
  group: SOPGroup,
  createdBy: string,
  createdByRole: string,
  existingCount = 0
): SOPDocument {
  const nowIso = new Date().toISOString();
  const today = nowIso.split('T')[0];
  const meta = getGroupMeta(group);
  const id = `sop-${Date.now()}`;

  const defaultActors: SOPActor[] = [
    { id: 'act-1', name: 'Pemohon / Unit Kerja', shortLabel: 'Unit/Pemohon', order: 1 },
    { id: 'act-2', name: 'Petugas / Pelaksana', shortLabel: 'Pelaksana', order: 2 },
    { id: 'act-3', name: 'Kepala Sub Bagian / Tim', shortLabel: 'Kasubbag', order: 3 },
    { id: 'act-4', name: 'Kepala Bidang / Kepala SPI', shortLabel: 'Kabid/Ka.SPI', order: 4 },
  ];

  const defaultSteps: SOPStep[] = [
    {
      id: 'step-1',
      stepNumber: 1,
      activity: 'Mengajukan permohonan / dokumen awal sesuai ketentuan yang berlaku.',
      symbolType: 'START_END',
      actorId: 'act-1',
      mutuBaku: {
        kelengkapan: 'Nota Dinas / Formulir Permohonan',
        waktu: '15 Menit',
        output: 'Berkas Permohonan Teregistrasi',
      },
      notes: 'Mulai prosedur',
    },
    {
      id: 'step-2',
      stepNumber: 2,
      activity: 'Menerima, mencatat, dan memverifikasi kelengkapan dokumen pendukung.',
      symbolType: 'PROCESS',
      actorId: 'act-2',
      mutuBaku: {
        kelengkapan: 'Berkas Permohonan Teregistrasi',
        waktu: '30 Menit',
        output: 'Lembar Verifikasi Awal',
      },
    },
    {
      id: 'step-3',
      stepNumber: 3,
      activity: 'Menelaah kesesuaian substansi terhadap regulasi dan standar mutu. Apakah lengkap dan sesuai?',
      symbolType: 'DECISION',
      actorId: 'act-3',
      mutuBaku: {
        kelengkapan: 'Lembar Verifikasi Awal & Dokumen',
        waktu: '1 Jam',
        output: 'Catatan Telaah / Persetujuan',
      },
      branchYesLabel: 'Ya',
      branchYesTarget: 4,
      branchNoLabel: 'Tidak',
      branchNoTarget: 1,
      notes: 'Jika Tidak sesuai, dikembalikan ke langkah 1 untuk perbaikan.',
    },
    {
      id: 'step-4',
      stepNumber: 4,
      activity: 'Mengesahkan hasil pelaksanaan dan menerbitkan dokumen final beserta arsip.',
      symbolType: 'START_END',
      actorId: 'act-4',
      mutuBaku: {
        kelengkapan: 'Draf Final & Catatan Telaah',
        waktu: '30 Menit',
        output: 'Dokumen Final Disahkan & Arsip',
      },
      notes: 'Selesai prosedur',
    },
  ];

  return {
    id,
    sopNumber: buildSopDocNumber(group, existingCount + 1),
    title: `SOP Baru - ${meta.shortTitle}`,
    group,
    ownerUnit: meta.ownerUnitDefault,
    institutionName: 'PERUMDA AIR MINUM TIRTA SAIYO KABUPATEN PASAMAN',
    createdDate: today,
    revisionDate: today,
    effectiveDate: today,
    revisionNumber: '00',
    approvedByPosition: 'Direktur Perumda Air Minum Tirta Saiyo',
    approvedByName: 'H. Ahmad Zaki, S.T., M.M.',
    approvedByNip: '19740612 199803 1 002',
    preparedByName: createdBy,
    preparedByPosition: 'Kepala Satuan Pengawasan Intern (SPI)',
    status: 'Draft',
    summaryObjective: `Menetapkan acuan standar pelaksanaan kerja yang terukur, transparan, dan akuntabel pada lingkup ${meta.shortTitle}.`,
    legalBasis: [
      'Peraturan Menteri PAN-RB Nomor 35 Tahun 2012 tentang Pedoman Penyusunan Standar Operasional Prosedur Administrasi Pemerintahan.',
      'Peraturan Pemerintah Nomor 54 Tahun 2017 tentang Badan Usaha Milik Daerah.',
      'Peraturan Daerah Kabupaten Pasaman tentang Pendirian Perumda Air Minum Tirta Saiyo.',
    ],
    executorQualifications: [
      'Memahami peraturan perundang-undangan dan ketentuan internal BUMD Air Minum.',
      'Memiliki kemampuan administrasi, analisis dokumen, dan pengoperasian aplikasi sistem informasi.',
    ],
    relatedSops: ['SOP Tata Naskah Dinas dan Pengendalian Arsip'],
    equipmentAndTools: [
      'Komputer / Perangkat Kerja & Jaringan Internet',
      'Aplikasi Tata Kelola Terpadu Perumda Air Minum Tirta Saiyo',
      'Formulir Kendali & Alat Tulis Kantor',
    ],
    warnings:
      'Apabila prosedur ini tidak dilaksanakan sesuai ketentuan, dapat mengakibatkan keterlambatan pelayanan, ketidakakuratan data pertanggungjawaban, dan temuan pemeriksaan audit.',
    recordingAndFiling:
      'Seluruh berkas permohonan, lembar verifikasi, dan dokumen hasil akhir direkam secara elektronik pada sistem informasi dan diarsipkan dalam map register unit kerja minimal 5 tahun.',
    actors: defaultActors,
    steps: defaultSteps,
    distributionUnits: [meta.ownerUnitDefault, 'Satuan Pengawasan Intern (SPI)', 'Arsip Sekretariat'],
    relatedFormCodes: ['FM-01/SOP', 'FM-02/VERIFIKASI'],
    estimatedTotalDurationLabel: computeTotalDurationSummary(defaultSteps),
    revisions: [
      {
        id: `rev-${Date.now()}`,
        revisionNumber: '00',
        date: today,
        summary: 'Penyusunan awal dokumen SOP standar PermenPAN-RB No. 35 Tahun 2012.',
        updatedBy: createdBy,
      },
    ],
    createdBy,
    createdByRole,
    createdAt: nowIso,
    updatedBy: createdBy,
    updatedAt: nowIso,
  };
}

export function buildOfficialSopPresets(actorName = 'Kepala SPI / Admin Sistem'): SOPDocument[] {
  const nowIso = new Date().toISOString();
  const today = '2026-01-05';

  const makeRev = (note: string) => [
    {
      id: 'rev-00',
      revisionNumber: '00',
      date: today,
      summary: note,
      updatedBy: actorName,
    },
  ];

  const presets: SOPDocument[] = [
    // 1. SOP SATUAN PENGAWAS INTERN
    {
      id: 'sop-preset-spi-001',
      sopNumber: 'SOP-SPI/001/PERUMDA-TS/2026',
      title: 'Pelaksanaan Audit Kinerja, Kepatuhan Operasional, dan Verifikasi Temuan 5C Unit Kerja',
      group: 'SOP SATUAN PENGAWAS INTERN',
      ownerUnit: 'Satuan Pengawasan Intern (SPI)',
      institutionName: 'PERUMDA AIR MINUM TIRTA SAIYO KABUPATEN PASAMAN',
      createdDate: today,
      revisionDate: today,
      effectiveDate: '2026-01-12',
      revisionNumber: '00',
      approvedByPosition: 'Direktur Perumda Air Minum Tirta Saiyo',
      approvedByName: 'H. Ahmad Zaki, S.T., M.M.',
      approvedByNip: '19740612 199803 1 002',
      preparedByName: 'Hendra Saputra, S.E., M.M., CRMP',
      preparedByPosition: 'Kepala Satuan Pengawasan Intern (SPI)',
      status: 'Berlaku / Disahkan',
      summaryObjective:
        'Menjamin pelaksanaan audit intern berbasis risiko mulai dari penerbitan Surat Tugas, penyusunan Kertas Kerja Audit (KKA), klarifikasi temuan 5C, hingga penerbitan Laporan Hasil Audit (LHA) berjalan objektif dan tepat waktu.',
      legalBasis: [
        'PermenPAN-RB Nomor 35 Tahun 2012 tentang Pedoman Penyusunan SOP Administrasi Pemerintahan.',
        'PP Nomor 60 Tahun 2008 tentang Sistem Pengendalian Intern Pemerintah (SPIP).',
        'Permendagri Nomor 2 Tahun 2007 tentang Organ dan Kepegawaian PDAM.',
        'Piagam Pengawasan Intern (Internal Audit Charter) Perumda Air Minum Tirta Saiyo.',
      ],
      executorQualifications: [
        'Memiliki sertifikasi Auditor Intern / CRMP / pelatihan audit sektor publik dan BUMD.',
        'Memahami akuntansi PDAM, indikator kinerja BPKP, dan teknik pengujian pengendalian intern.',
        'Menjunjung tinggi kode etik independensi dan objektivitas pengawas intern.',
      ],
      relatedSops: [
        'SOP Penyusunan PKPT Berbasis Risiko & Profil Risiko SPI',
        'SOP Pemantauan Tindak Lanjut Rekomendasi (TLR) & Whistleblowing System',
      ],
      equipmentAndTools: [
        'Aplikasi Sistem Tata Kelola & Audit Intern SPI (Modul PKPT, KKA, Temuan 5C, LHA)',
        'Program Kerja Audit (PKA) & Kuesioner Pengendalian Intern (ICQ)',
        'Perangkat Komputer, Alat Perekam Berita Acara, dan Dokumen Pembanding',
      ],
      warnings:
        'Keterlambatan penerbitan LHA atau KKA tanpa bukti audit yang cukup dan kompeten menyebabkan rekomendasi tidak dapat dipertanggungjawabkan serta menurunkan tingkat maturitas SPIP.',
      recordingAndFiling:
        'Seluruh Surat Tugas, PKA, KKA terkunci, Berita Acara Klarifikasi, Matriks 5C, dan LHA disimpan terpusat pada basis data Sistem Audit SPI serta diarsipkan secara fisik di lemari arsip terkunci SPI.',
      actors: [
        { id: 'spi-a1', name: 'Kepala SPI', shortLabel: 'Kepala SPI', order: 1 },
        { id: 'spi-a2', name: 'Ketua Tim Auditor', shortLabel: 'Ketua Tim', order: 2 },
        { id: 'spi-a3', name: 'Anggota Auditor SPI', shortLabel: 'Anggota SPI', order: 3 },
        { id: 'spi-a4', name: 'Unit Kerja / Auditee', shortLabel: 'Auditee', order: 4 },
        { id: 'spi-a5', name: 'Direktur', shortLabel: 'Direktur', order: 5 },
      ],
      steps: [
        {
          id: 'spi-s1',
          stepNumber: 1,
          activity: 'Menetapkan objek audit sesuai PKPT dan menerbitkan Surat Tugas Audit beserta ruang lingkup & jadwal pemeriksaan.',
          symbolType: 'START_END',
          actorId: 'spi-a1',
          mutuBaku: {
            kelengkapan: 'PKPT Disetujui & Profil Risiko Unit',
            waktu: '1 Hari Kerja',
            output: 'Surat Tugas Audit Resmi',
          },
          notes: 'Awal penugasan audit reguler/tematik',
        },
        {
          id: 'spi-s2',
          stepNumber: 2,
          activity: 'Menyusun Program Kerja Audit (PKA), menentukan sampel pengujian, dan melaksanakan entry meeting bersama unit auditee.',
          symbolType: 'PROCESS',
          actorId: 'spi-a2',
          mutuBaku: {
            kelengkapan: 'Surat Tugas & Data Awal Unit',
            waktu: '1 Hari Kerja',
            output: 'Dokumen PKA & Notulen Entry Meeting',
          },
        },
        {
          id: 'spi-s3',
          stepNumber: 3,
          activity: 'Menyiapkan dokumen pertanggungjawaban, buku kas, laporan operasional, dan memberikan akses pengujian lapangan.',
          symbolType: 'PROCESS',
          actorId: 'spi-a4',
          mutuBaku: {
            kelengkapan: 'Daftar Permintaan Data Audit (PBC)',
            waktu: '2 Hari Kerja',
            output: 'Bundel Bukti & Dokumen Operasional',
          },
        },
        {
          id: 'spi-s4',
          stepNumber: 4,
          activity: 'Melaksanakan pengujian substantif & kepatuhan, menuangkan analisis serta bukti pada Kertas Kerja Audit (KKA), dan menyusun draf Temuan 5C.',
          symbolType: 'PROCESS',
          actorId: 'spi-a3',
          mutuBaku: {
            kelengkapan: 'PKA & Bundel Bukti Auditee',
            waktu: '5 Hari Kerja',
            output: 'Draf KKA & Atribut Temuan 5C',
          },
        },
        {
          id: 'spi-s5',
          stepNumber: 5,
          activity: 'Melakukan reviu berjenjang atas KKA dan kecukupan bukti 5C (Kondisi, Kriteria, Sebab, Akibat, Rekomendasi). Apakah KKA & bukti memadai?',
          symbolType: 'DECISION',
          actorId: 'spi-a2',
          mutuBaku: {
            kelengkapan: 'Draf KKA & Bukti Pendukung',
            waktu: '1 Hari Kerja',
            output: 'Lembar Reviu KKA & Berita Acara Exit Meeting',
          },
          branchYesLabel: 'Ya',
          branchYesTarget: 6,
          branchNoLabel: 'Tidak',
          branchNoTarget: 4,
          notes: 'Jika bukti belum memadai, kembalikan ke langkah 4 untuk pendalaman KKA.',
        },
        {
          id: 'spi-s6',
          stepNumber: 6,
          activity: 'Memverifikasi final LHA, menyetujui penguncian KKA, dan menandatangani Laporan Hasil Audit untuk disampaikan kepada Direktur.',
          symbolType: 'PROCESS',
          actorId: 'spi-a1',
          mutuBaku: {
            kelengkapan: 'KKA Terkunci & Draf LHA Final',
            waktu: '1 Hari Kerja',
            output: 'LHA Resmi Ditandatangani Kepala SPI',
          },
        },
        {
          id: 'spi-s7',
          stepNumber: 7,
          activity: 'Menerima LHA final dan mendisposisikan pelaksanaan tindak lanjut rekomendasi kepada unit kerja terkait.',
          symbolType: 'START_END',
          actorId: 'spi-a5',
          mutuBaku: {
            kelengkapan: 'LHA Resmi & Matriks Rekomendasi',
            waktu: '1 Hari Kerja',
            output: 'Disposisi Tindak Lanjut & Arsip LHA',
          },
          notes: 'Selesai; rekomendasi masuk ke pemantauan TLR.',
        },
      ],
      distributionUnits: [
        'Direktur Perumda Air Minum Tirta Saiyo',
        'Satuan Pengawasan Intern (SPI)',
        'Seluruh Kepala Bidang & Kepala Unit Pelayanan',
      ],
      relatedFormCodes: ['FM-SPI-01/ST', 'FM-SPI-02/PKA', 'FM-SPI-03/KKA', 'FM-SPI-04/LHA'],
      estimatedTotalDurationLabel: '12 Hari Kerja',
      revisions: makeRev('Penetapan awal SOP Audit Kinerja & Temuan 5C SPI.'),
      createdBy: actorName,
      createdByRole: 'KEPALA_SPI',
      createdAt: nowIso,
      updatedBy: actorName,
      updatedAt: nowIso,
      approvedAt: nowIso,
    },

    // 2. SOP BIDANG TEKNIK
    {
      id: 'sop-preset-tek-001',
      sopNumber: 'SOP-TEK/001/PERUMDA-TS/2026',
      title: 'Penanganan Kebocoran Pipa Transmisi/Distribusi & Pengendalian Kehilangan Air (NRW)',
      group: 'SOP BIDANG TEKNIK',
      ownerUnit: 'Bidang Teknik - Subbagian Distribusi & Pemeliharaan',
      institutionName: 'PERUMDA AIR MINUM TIRTA SAIYO KABUPATEN PASAMAN',
      createdDate: today,
      revisionDate: today,
      effectiveDate: '2026-01-12',
      revisionNumber: '00',
      approvedByPosition: 'Direktur Perumda Air Minum Tirta Saiyo',
      approvedByName: 'H. Ahmad Zaki, S.T., M.M.',
      approvedByNip: '19740612 199803 1 002',
      preparedByName: 'Kepala Bidang Teknik',
      preparedByPosition: 'Kepala Bidang Teknik',
      status: 'Berlaku / Disahkan',
      summaryObjective:
        'Mempercepat waktu tanggap perbaikan kebocoran pipa jaringan agar kontinuitas suplai air terjaga dan persentase Non-Revenue Water (NRW) tetap terkendali sesuai target kinerja BPKP.',
      legalBasis: [
        'PermenPAN-RB Nomor 35 Tahun 2012 tentang Pedoman Penyusunan SOP Administrasi Pemerintahan.',
        'Permen PUPR Nomor 27/PRT/M/2016 tentang Penyelenggaraan Sistem Penyediaan Air Minum.',
        'Standar Teknis Penilaian Kinerja PDAM BPPSPAM / BPKP Bidang Operasional.',
      ],
      executorQualifications: [
        'Teknisi perpipaan menguasai teknik penyambungan pipa HDPE, PVC, GI serta pengoperasian valve.',
        'Mematuhi standar K3 penggalian jalan dan pekerjaan jaringan bertekanan.',
      ],
      relatedSops: [
        'SOP Permintaan dan Pengeluaran Material Pipa Gudang (Stock Opname)',
        'SOP Pengaturan Valve dan Penggelontoran (Flushing) Jaringan Pipa',
      ],
      equipmentAndTools: [
        'Alat Deteksi Kebocoran / Pressure Gauge & Peta Jaringan GIS',
        'Peralatan Galian, Mesin Las HDPE / Clamp Saddle, Pompa Alkon',
        'APD Lengkap (Helm, Rompi Reflektif, Sepatu Boot, Rambu Kerja) & Formulir Bon Material',
      ],
      warnings:
        'Penanganan kebocoran yang melewati SLA > 24 jam tanpa rekayasa aliran menyebabkan kehilangan air signifikan, keluhan massal pelanggan, dan berpotensi kontaminasi aliran balik.',
      recordingAndFiling:
        'Tiket pengaduan/deteksi, titik koordinat perbaikan, bon pemakaian material gudang, dan foto sebelum-sesudah diarsipkan dalam Log Pemeliharaan Jaringan Teknik.',
      actors: [
        { id: 'tek-a1', name: 'Call Center / Pelapor', shortLabel: 'Pelapor/CC', order: 1 },
        { id: 'tek-a2', name: 'Kasubbag Distribusi', shortLabel: 'Kasubbag Dist.', order: 2 },
        { id: 'tek-a3', name: 'Petugas Gudang Teknik', shortLabel: 'Gudang', order: 3 },
        { id: 'tek-a4', name: 'Tim URC / Teknisi Lapangan', shortLabel: 'Tim URC', order: 4 },
        { id: 'tek-a5', name: 'Kepala Bidang Teknik', shortLabel: 'Kabid Teknik', order: 5 },
      ],
      steps: [
        {
          id: 'tek-s1',
          stepNumber: 1,
          activity: 'Menerima laporan kebocoran dari pelanggan/inspeksi patroli dan mencatat lokasi koordinat serta indikasi diameter pipa.',
          symbolType: 'START_END',
          actorId: 'tek-a1',
          mutuBaku: {
            kelengkapan: 'Laporan Pelanggan / Temuan Patroli',
            waktu: '15 Menit',
            output: 'Tiket Perintah Kerja (SPK) Kebocoran',
          },
        },
        {
          id: 'tek-s2',
          stepNumber: 2,
          activity: 'Melakukan survei lokasi, menutup valve isolasi zona sementara, dan menentukan kebutuhan suku cadang pipa/fitting.',
          symbolType: 'PROCESS',
          actorId: 'tek-a4',
          mutuBaku: {
            kelengkapan: 'SPK & Peta Jaringan Zona',
            waktu: '1 Jam',
            output: 'Laporan Identifikasi Kerusakan & Bon Material',
          },
        },
        {
          id: 'tek-s3',
          stepNumber: 3,
          activity: 'Memverifikasi kategori kerusakan (kecil/darurat besar) dan menyetujui pengeluaran material perbaikan.',
          symbolType: 'PROCESS',
          actorId: 'tek-a2',
          mutuBaku: {
            kelengkapan: 'Bon Permintaan Material & Foto Lokasi',
            waktu: '30 Menit',
            output: 'Bon Pengeluaran Material Disetujui',
          },
        },
        {
          id: 'tek-s4',
          stepNumber: 4,
          activity: 'Menyiapkan, menimbang/menghitung, dan menyerahkan material pipa/clamp serta mencatat mutasi keluar pada kartu stok gudang.',
          symbolType: 'PROCESS',
          actorId: 'tek-a3',
          mutuBaku: {
            kelengkapan: 'Bon Pengeluaran Material Disetujui',
            waktu: '30 Menit',
            output: 'Material Terkirim & Mutasi Kartu Stok',
          },
        },
        {
          id: 'tek-s5',
          stepNumber: 5,
          activity: 'Melakukan perbaikan pipa bocor, flushing penggelontoran lumpur, membuka valve bertahap, serta uji tekanan dan kekeruhan.',
          symbolType: 'PROCESS',
          actorId: 'tek-a4',
          mutuBaku: {
            kelengkapan: 'Material Perbaikan & APD Lengkap',
            waktu: '3 Jam',
            output: 'Berita Acara Perbaikan & Uji Tekanan',
          },
        },
        {
          id: 'tek-s6',
          stepNumber: 6,
          activity: 'Memeriksa hasil uji tekanan dan kekeruhan pasca perbaikan. Apakah sudah bebas bocor & aliran normal?',
          symbolType: 'DECISION',
          actorId: 'tek-a2',
          mutuBaku: {
            kelengkapan: 'Berita Acara Perbaikan & Foto Hasil',
            waktu: '30 Menit',
            output: 'Laporan Verifikasi Teknis Lapangan',
          },
          branchYesLabel: 'Ya',
          branchYesTarget: 7,
          branchNoLabel: 'Tidak',
          branchNoTarget: 5,
          notes: 'Jika masih rembes/tekanan turun, ulangi langkah 5 perbaikan.',
        },
        {
          id: 'tek-s7',
          stepNumber: 7,
          activity: 'Menyetujui penutupan tiket perbaikan, memperbarui estimasi air hilang pada log NRW bulanan, dan mengarsipkan laporan.',
          symbolType: 'START_END',
          actorId: 'tek-a5',
          mutuBaku: {
            kelengkapan: 'Laporan Verifikasi & Realisasi Pemakaian Material',
            waktu: '30 Menit',
            output: 'Rekap Penanganan Kebocoran & Log NRW',
          },
        },
      ],
      distributionUnits: ['Bidang Teknik', 'Subbagian Gudang & Perlengkapan', 'Call Center Hublang'],
      relatedFormCodes: ['FM-TEK-01/SPK', 'FM-TEK-02/BON-MAT', 'FM-TEK-03/BA-NRW'],
      estimatedTotalDurationLabel: '6 Jam 15 Menit',
      revisions: makeRev('Penetapan awal SOP Penanganan Kebocoran Pipa & Pengendalian NRW.'),
      createdBy: actorName,
      createdByRole: 'KEPALA_SPI',
      createdAt: nowIso,
      updatedBy: actorName,
      updatedAt: nowIso,
      approvedAt: nowIso,
    },

    // 3. SOP BIDANG UMUM dan KEUANGAN
    {
      id: 'sop-preset-uk-001',
      sopNumber: 'SOP-UK/001/PERUMDA-TS/2026',
      title: 'Verifikasi Pencairan Anggaran RKA, Pengujian Kelengkapan SPJ, dan Pembayaran Tagihan',
      group: 'SOP BIDANG UMUM dan KEUANGAN',
      ownerUnit: 'Bidang Umum dan Keuangan',
      institutionName: 'PERUMDA AIR MINUM TIRTA SAIYO KABUPATEN PASAMAN',
      createdDate: today,
      revisionDate: today,
      effectiveDate: '2026-01-12',
      revisionNumber: '00',
      approvedByPosition: 'Direktur Perumda Air Minum Tirta Saiyo',
      approvedByName: 'H. Ahmad Zaki, S.T., M.M.',
      approvedByNip: '19740612 199803 1 002',
      preparedByName: 'Kepala Bidang Umum dan Keuangan',
      preparedByPosition: 'Kepala Bidang Umum dan Keuangan',
      status: 'Berlaku / Disahkan',
      summaryObjective:
        'Memastikan setiap realisasi belanja sesuai pagu RKA, didukung bukti pertanggungjawaban yang sah (validitas materil dan formil), serta terhindar dari duplikasi atau keterlambatan kewajiban pajak.',
      legalBasis: [
        'PermenPAN-RB Nomor 35 Tahun 2012 tentang Pedoman Penyusunan SOP Administrasi Pemerintahan.',
        'SAK Entitas Privat / SAK ETAP & Pedoman Akuntansi BUMD Air Minum.',
        'Peraturan Direksi tentang Sistem dan Prosedur Pengelolaan Keuangan dan RKA Tahunan.',
      ],
      executorQualifications: [
        'Memiliki kompetensi akuntansi keuangan BUMD dan ketentuan pemotongan pajak (PPh 21/22/23/PPN).',
        'Teliti dalam memverifikasi kesesuaian kuitansi, faktur pajak, BAST, dan pagu anggaran RKA.',
      ],
      relatedSops: [
        'SOP Rekonsiliasi Kas/Bank & Penutupan Buku Bulanan',
        'SOP Pengadaan Barang dan Jasa serta Pemeriksaan Gudang',
      ],
      equipmentAndTools: [
        'Modul Pengawasan Keuangan, RKA & Rekonsiliasi Bank pada Aplikasi SPI',
        'Token / CMS Internet Banking Korporasi & Aplikasi Perpajakan (e-Faktur/Coretax)',
        'Stempel Lunas / Verifikasi, Lembar Kendali SPJ, dan Dokumen Kontrak/PO',
      ],
      warnings:
        'Pembayaran tanpa verifikasi pagu RKA dan kelengkapan BAST/faktur berisiko menimbulkan pengeluaran melampaui anggaran, duplikasi pembayaran, serta temuan ketidaktertiban administrasi keuangan.',
      recordingAndFiling:
        'Voucher Pengeluaran Kas/Bank (BKK), bukti transfer, SSP pajak, dan bundel SPJ asli dicatat pada buku besar akuntansi serta diarsipkan secara kronologis berdasarkan nomor voucher.',
      actors: [
        { id: 'uk-a1', name: 'Unit Pengaju / PPTK', shortLabel: 'Unit Pengaju', order: 1 },
        { id: 'uk-a2', name: 'Verifikator Akuntansi', shortLabel: 'Akuntansi', order: 2 },
        { id: 'uk-a3', name: 'Kasubbag Keuangan/Kasir', shortLabel: 'Kasubbag Keu.', order: 3 },
        { id: 'uk-a4', name: 'Kabid Umum & Keuangan', shortLabel: 'Kabid UK', order: 4 },
        { id: 'uk-a5', name: 'Direktur', shortLabel: 'Direktur', order: 5 },
      ],
      steps: [
        {
          id: 'uk-s1',
          stepNumber: 1,
          activity: 'Mengajukan Surat Permohonan Pembayaran (SPP) beserta bundel SPJ (PO/Kontrak, BAST, Kuitansi, Faktur Pajak) sesuai pos RKA.',
          symbolType: 'START_END',
          actorId: 'uk-a1',
          mutuBaku: {
            kelengkapan: 'Bundel SPP & Dokumen Pengadaan/Kegiatan',
            waktu: '1 Jam',
            output: 'Berkas SPP Teregistrasi',
          },
        },
        {
          id: 'uk-s2',
          stepNumber: 2,
          activity: 'Menguji ketersediaan saldo pagu RKA, keabsahan dokumen tagihan, dan menghitung kewajiban pemotongan pajak.',
          symbolType: 'PROCESS',
          actorId: 'uk-a2',
          mutuBaku: {
            kelengkapan: 'Berkas SPP & Data Pagu RKA Berjalan',
            waktu: '2 Jam',
            output: 'Lembar Verifikasi Pajak & Voucher Jurnal',
          },
        },
        {
          id: 'uk-s3',
          stepNumber: 3,
          activity: 'Memeriksa kelengkapan formil & materil bundel SPJ. Apakah dokumen lengkap dan sesuai pagu RKA?',
          symbolType: 'DECISION',
          actorId: 'uk-a2',
          mutuBaku: {
            kelengkapan: 'Lembar Verifikasi & Bundel SPJ',
            waktu: '30 Menit',
            output: 'Persetujuan Verifikasi / Catatan Revisi',
          },
          branchYesLabel: 'Ya',
          branchYesTarget: 4,
          branchNoLabel: 'Tidak',
          branchNoTarget: 1,
          notes: 'Jika tidak lengkap, kembalikan ke Unit Pengaju pada langkah 1.',
        },
        {
          id: 'uk-s4',
          stepNumber: 4,
          activity: 'Memeriksa likuiditas kas/bank dan memaraf Surat Perintah Pencairan Dana (SP2D Internal / BKK).',
          symbolType: 'PROCESS',
          actorId: 'uk-a3',
          mutuBaku: {
            kelengkapan: 'Voucher Jurnal & Posisi Saldo Bank',
            waktu: '1 Jam',
            output: 'Draf BKK / Perintah Transfer Bank',
          },
        },
        {
          id: 'uk-s5',
          stepNumber: 5,
          activity: 'Mereviu dan menyetujui kelayakan pencairan anggaran sebelum diajukan otorisasi Direksi.',
          symbolType: 'PROCESS',
          actorId: 'uk-a4',
          mutuBaku: {
            kelengkapan: 'Draf BKK & Bundel SPJ Terverifikasi',
            waktu: '2 Jam',
            output: 'Paraf Persetujuan Kabid UK',
          },
        },
        {
          id: 'uk-s6',
          stepNumber: 6,
          activity: 'Memberikan otorisasi persetujuan pembayaran (tanda tangan BKK / approval CMS bank sesuai batas kewenangan).',
          symbolType: 'PROCESS',
          actorId: 'uk-a5',
          mutuBaku: {
            kelengkapan: 'BKK Berparaf & Ringkasan Cashflow',
            waktu: '1 Hari Kerja',
            output: 'Otorisasi Pembayaran Disetujui',
          },
        },
        {
          id: 'uk-s7',
          stepNumber: 7,
          activity: 'Mengeksekusi transfer pembayaran, memposting realisasi pada akun RKA & buku kas, serta menandai SPJ Lunas.',
          symbolType: 'START_END',
          actorId: 'uk-a3',
          mutuBaku: {
            kelengkapan: 'BKK Disetujui Direktur',
            waktu: '1 Jam',
            output: 'Bukti Transfer, Realisasi RKA & Arsip BKK',
          },
        },
      ],
      distributionUnits: ['Bidang Umum & Keuangan', 'Seluruh Unit Pengelola RKA', 'Satuan Pengawasan Intern (SPI)'],
      relatedFormCodes: ['FM-UK-01/SPP', 'FM-UK-02/VERIF-SPJ', 'FM-UK-03/BKK'],
      estimatedTotalDurationLabel: '1 Hari Kerja + 7 Jam 30 Menit',
      revisions: makeRev('Penetapan awal SOP Verifikasi Pencairan RKA dan Pembayaran.'),
      createdBy: actorName,
      createdByRole: 'KEPALA_SPI',
      createdAt: nowIso,
      updatedBy: actorName,
      updatedAt: nowIso,
      approvedAt: nowIso,
    },

    // 4. SOP BIDANG HUBUNGAN LANGGANAN
    {
      id: 'sop-preset-hl-001',
      sopNumber: 'SOP-HL/001/PERUMDA-TS/2026',
      title: 'Pemasangan Sambungan Rumah (SR) Baru & Aktivasi Rekening Pelanggan',
      group: 'SOP BIDANG HUBUNGAN LANGGANAN',
      ownerUnit: 'Bidang Hubungan Langganan',
      institutionName: 'PERUMDA AIR MINUM TIRTA SAIYO KABUPATEN PASAMAN',
      createdDate: today,
      revisionDate: today,
      effectiveDate: '2026-01-12',
      revisionNumber: '00',
      approvedByPosition: 'Direktur Perumda Air Minum Tirta Saiyo',
      approvedByName: 'H. Ahmad Zaki, S.T., M.M.',
      approvedByNip: '19740612 199803 1 002',
      preparedByName: 'Kepala Bidang Hubungan Langganan',
      preparedByPosition: 'Kepala Bidang Hubungan Langganan',
      status: 'Berlaku / Disahkan',
      summaryObjective:
        'Memberikan kepastian standar waktu, biaya transparan, dan verifikasi teknis jaringan pada proses pendaftaran hingga aktifnya sambungan air bersih pelanggan baru.',
      legalBasis: [
        'PermenPAN-RB Nomor 35 Tahun 2012 tentang Pedoman Penyusunan SOP Administrasi Pemerintahan.',
        'Peraturan Bupati Pasaman tentang Tarif Air Minum & Biaya Pemasangan Sambungan Baru.',
        'Maklumat Pelayanan Publik Perumda Air Minum Tirta Saiyo.',
      ],
      executorQualifications: [
        'Petugas pelayanan menguasai klasifikasi golongan tarif pelanggan dan etika layanan prima.',
        'Tim survei mampu mengukur jarak pipa tersier/sekunder dan menghitung RAB standar SR.',
      ],
      relatedSops: [
        'SOP Pembacaan Meter Air & Penerbitan Rekening Bulanan',
        'SOP Penanganan Pengaduan Kualitas Air dan Tagihan Pelanggan',
      ],
      equipmentAndTools: [
        'Sistem Billing & Registrasi Pelanggan (CIS PDAM)',
        'Meter Air Terkalibrasi (Tera Metrologi), Meteran Laser, dan Formulir Berita Acara Survei',
        'Loket Pembayaran / QRIS / Virtual Account Resmi Perusahaan',
      ],
      warnings:
        'Pemasangan sambungan di luar zona jaringan atau penerimaan biaya di luar loket/rekening resmi perusahaan merupakan pelanggaran berat disiplin dan berpotensi kecurangan pungutan liar.',
      recordingAndFiling:
        'Fotokopi KTP/KK, denah lokasi, RAB terhitung, bukti bayar resmi, nomor seri meter air, dan BA Aktivasi diarsipkan per Nomor Sambungan Langganan (SL).',
      actors: [
        { id: 'hl-a1', name: 'Calon Pelanggan', shortLabel: 'Calon Plg.', order: 1 },
        { id: 'hl-a2', name: 'Petugas Loket Hublang', shortLabel: 'Loket Hublang', order: 2 },
        { id: 'hl-a3', name: 'Tim Survei & Pasang SR', shortLabel: 'Tim Survei/SR', order: 3 },
        { id: 'hl-a4', name: 'Kasubbag Langganan', shortLabel: 'Kasubbag Lang.', order: 4 },
        { id: 'hl-a5', name: 'Kabid Hubungan Langganan', shortLabel: 'Kabid Hublang', order: 5 },
      ],
      steps: [
        {
          id: 'hl-s1',
          stepNumber: 1,
          activity: 'Mengisi formulir pendaftaran sambungan baru dengan melampirkan identitas diri dan denah lokasi persil.',
          symbolType: 'START_END',
          actorId: 'hl-a1',
          mutuBaku: {
            kelengkapan: 'Fotokopi KTP, KK & Formulir Pendaftaran',
            waktu: '15 Menit',
            output: 'Nomor Registrasi Calon Pelanggan',
          },
        },
        {
          id: 'hl-s2',
          stepNumber: 2,
          activity: 'Memverifikasi berkas administrasi pendaftaran dan menerbitkan surat perintah survei teknis lokasi.',
          symbolType: 'PROCESS',
          actorId: 'hl-a2',
          mutuBaku: {
            kelengkapan: 'Berkas Pendaftaran & Data Zona Layanan',
            waktu: '20 Menit',
            output: 'Surat Perintah Survei (SPS)',
          },
        },
        {
          id: 'hl-s3',
          stepNumber: 3,
          activity: 'Melaksanakan survei lapangan untuk memeriksa ketersediaan jaringan pipa, tekanan air, dan menetapkan golongan tarif serta RAB.',
          symbolType: 'PROCESS',
          actorId: 'hl-a3',
          mutuBaku: {
            kelengkapan: 'SPS & Alat Ukur Jarak',
            waktu: '1 Hari Kerja',
            output: 'Berita Acara Survei & Hitungan RAB',
          },
        },
        {
          id: 'hl-s4',
          stepNumber: 4,
          activity: 'Menelaah kelayakan teknis jaringan dan kesesuaian RAB. Apakah lokasi terjangkau jaringan & layak pasang?',
          symbolType: 'DECISION',
          actorId: 'hl-a4',
          mutuBaku: {
            kelengkapan: 'BA Survei & Hitungan RAB',
            waktu: '2 Jam',
            output: 'Persetujuan RAB / Surat Pemberitahuan Penundaan',
          },
          branchYesLabel: 'Ya',
          branchYesTarget: 5,
          branchNoLabel: 'Tidak',
          branchNoTarget: 2,
          notes: 'Jika belum terjangkau jaringan pipa, loket menginformasikan daftar tunggu / penyesuaian zona.',
        },
        {
          id: 'hl-s5',
          stepNumber: 5,
          activity: 'Melakukan pembayaran biaya penyambungan baru sesuai RAB resmi melalui loket kasir atau kanal pembayaran resmi bank.',
          symbolType: 'PROCESS',
          actorId: 'hl-a1',
          mutuBaku: {
            kelengkapan: 'Surat Penawaran RAB Resmi',
            waktu: '1 Hari Kerja',
            output: 'Kwitansi Pembayaran Resmi Lunas',
          },
        },
        {
          id: 'hl-s6',
          stepNumber: 6,
          activity: 'Memasang pipa dinas, aksesoris, dan meter air tersegel di lokasi persil serta membuat Berita Acara Pemasangan lengkap dengan foto koordinat.',
          symbolType: 'PROCESS',
          actorId: 'hl-a3',
          mutuBaku: {
            kelengkapan: 'SPK Pasang SR & Meter Air Terkalibrasi',
            waktu: '3 Hari Kerja',
            output: 'Berita Acara Pemasangan & Nomor Seri Meter',
          },
        },
        {
          id: 'hl-s7',
          stepNumber: 7,
          activity: 'Memvalidasi BA Pemasangan, mengaktifkan Nomor Sambungan Langganan (SL) pada sistem billing, dan mengarsipkan berkas pelanggan.',
          symbolType: 'START_END',
          actorId: 'hl-a5',
          mutuBaku: {
            kelengkapan: 'BA Pemasangan, Foto Meter & Kwitansi Lunas',
            waktu: '1 Jam',
            output: 'Nomor SL Aktif pada Sistem Billing',
          },
        },
      ],
      distributionUnits: ['Bidang Hubungan Langganan', 'Unit Pelayanan Cabang', 'Kasir & Penagihan'],
      relatedFormCodes: ['FM-HL-01/REG-SR', 'FM-HL-02/SURVEI', 'FM-HL-03/BA-PASANG'],
      estimatedTotalDurationLabel: '5 Hari Kerja + 3 Jam 35 Menit',
      revisions: makeRev('Penetapan awal SOP Pemasangan Sambungan Rumah Baru.'),
      createdBy: actorName,
      createdByRole: 'KEPALA_SPI',
      createdAt: nowIso,
      updatedBy: actorName,
      updatedAt: nowIso,
      approvedAt: nowIso,
    },

    // 5. SOP SEKRETARIS BUMDAM
    {
      id: 'sop-preset-sek-001',
      sopNumber: 'SOP-SEK/001/PERUMDA-TS/2026',
      title: 'Tata Naskah Dinas, Pengendalian Surat Masuk/Keluar, dan Disposisi Direksi',
      group: 'SOP SEKRETARIS BUMDAM',
      ownerUnit: 'Sekretariat Perusahaan (Sekretaris BUMDAM)',
      institutionName: 'PERUMDA AIR MINUM TIRTA SAIYO KABUPATEN PASAMAN',
      createdDate: today,
      revisionDate: today,
      effectiveDate: '2026-01-12',
      revisionNumber: '00',
      approvedByPosition: 'Direktur Perumda Air Minum Tirta Saiyo',
      approvedByName: 'H. Ahmad Zaki, S.T., M.M.',
      approvedByNip: '19740612 199803 1 002',
      preparedByName: 'Sekretaris BUMDAM',
      preparedByPosition: 'Sekretaris Perusahaan BUMDAM',
      status: 'Berlaku / Disahkan',
      summaryObjective:
        'Mewujudkan keseragaman format tata naskah dinas, ketepatan registrasi surat menyurat, kecepatan distribusi disposisi Direksi, serta tertib arsip korespondensi perusahaan.',
      legalBasis: [
        'PermenPAN-RB Nomor 35 Tahun 2012 tentang Pedoman Penyusunan SOP Administrasi Pemerintahan.',
        'Permendagri Nomor 1 Tahun 2023 tentang Tata Naskah Dinas di Lingkungan Pemerintah Daerah.',
        'Peraturan Direksi tentang Tata Naskah Dinas dan Kearsipan Perumda Air Minum Tirta Saiyo.',
      ],
      executorQualifications: [
        'Menguasai kaidah penulisan naskah dinas resmi, klasifikasi derajat surat, dan pengarsipan dinamis.',
        'Menjaga kerahasiaan isi surat dinas terutama surat kategori Rahasia dan Penting/Segera.',
      ],
      relatedSops: [
        'SOP Penyelenggaraan Rapat Direksi, Dewan Pengawas & Penyusunan Risalah',
        'SOP Retensi dan Penyusutan Arsip Perusahaan',
      ],
      equipmentAndTools: [
        'Buku Agenda Surat Masuk/Keluar & Sistem Persuratan Elektronik',
        'Lembar Disposisi Resmi, Stempel Nomor Agenda, dan Scanner Dokumen',
        'Ordner / Lemari Arsip Klasifikasi Subjek Surat',
      ],
      warnings:
        'Surat masuk kategori Segera yang tidak segera diagendakan dan diteruskan kepada Direksi berpotensi menyebabkan terlewatnya batas waktu undangan instansi, panggilan hukum, atau pelaporan wajib.',
      recordingAndFiling:
        'Seluruh surat masuk, lembar disposisi bertanda tangan Direktur, dan pertinggal surat keluar dipindai PDF dan disimpan pada register persuratan Sekretariat BUMDAM.',
      actors: [
        { id: 'sek-a1', name: 'Pengirim / Unit Kerja', shortLabel: 'Pengirim/Unit', order: 1 },
        { id: 'sek-a2', name: 'Staf Tata Usaha & Arsip', shortLabel: 'Staf TU', order: 2 },
        { id: 'sek-a3', name: 'Sekretaris BUMDAM', shortLabel: 'Sekretaris', order: 3 },
        { id: 'sek-a4', name: 'Direktur', shortLabel: 'Direktur', order: 4 },
      ],
      steps: [
        {
          id: 'sek-s1',
          stepNumber: 1,
          activity: 'Menyampaikan surat fisik/elektronik resmi atau draf naskah dinas keluar ke Sekretariat Perusahaan.',
          symbolType: 'START_END',
          actorId: 'sek-a1',
          mutuBaku: {
            kelengkapan: 'Naskah Surat Resmi / Draf Nota Dinas',
            waktu: '10 Menit',
            output: 'Tanda Terima Penyerahan Surat',
          },
        },
        {
          id: 'sek-s2',
          stepNumber: 2,
          activity: 'Mencatat nomor, tanggal, asal/tujuan surat pada Buku Agenda, memindai dokumen, dan melampirkan Lembar Disposisi.',
          symbolType: 'PROCESS',
          actorId: 'sek-a2',
          mutuBaku: {
            kelengkapan: 'Surat Masuk / Draf Surat Keluar',
            waktu: '20 Menit',
            output: 'Dokumen Teregistrasi & Lembar Disposisi',
          },
        },
        {
          id: 'sek-s3',
          stepNumber: 3,
          activity: 'Memeriksa kesesuaian format tata naskah dinas, klasifikasi kerahasiaan, dan prioritas tindak lanjut. Apakah sesuai kaidah tata naskah?',
          symbolType: 'DECISION',
          actorId: 'sek-a3',
          mutuBaku: {
            kelengkapan: 'Dokumen Teregistrasi & Pedoman Tata Naskah',
            waktu: '30 Menit',
            output: 'Paraf Telaah Sekretaris / Catatan Perbaikan',
          },
          branchYesLabel: 'Ya',
          branchYesTarget: 4,
          branchNoLabel: 'Tidak',
          branchNoTarget: 1,
          notes: 'Jika draf surat keluar tidak sesuai tata naskah, kembalikan ke Unit Kerja pada langkah 1.',
        },
        {
          id: 'sek-s4',
          stepNumber: 4,
          activity: 'Membaca, menetapkan instruksi pada Lembar Disposisi, dan/atau menandatangani naskah dinas final.',
          symbolType: 'PROCESS',
          actorId: 'sek-a4',
          mutuBaku: {
            kelengkapan: 'Berkas Surat & Paraf Sekretaris',
            waktu: '1 Hari Kerja',
            output: 'Disposisi Resmi / Naskah Dinas Ditandatangani',
          },
        },
        {
          id: 'sek-s5',
          stepNumber: 5,
          activity: 'Memberikan penomoran resmi, cap dinas, mendistribusikan disposisi ke unit tujuan, dan memindai arsip pertinggal.',
          symbolType: 'PROCESS',
          actorId: 'sek-a2',
          mutuBaku: {
            kelengkapan: 'Naskah / Disposisi Bertanda Tangan Direktur',
            waktu: '30 Menit',
            output: 'Ekspedisi Terkirim & Arsip Digital',
          },
        },
        {
          id: 'sek-s6',
          stepNumber: 6,
          activity: 'Memantau status tindak lanjut disposisi Direksi secara mingguan dan menutup arsip korespondensi selesai.',
          symbolType: 'START_END',
          actorId: 'sek-a3',
          mutuBaku: {
            kelengkapan: 'Buku Ekspedisi & Arsip Digital',
            waktu: '30 Menit',
            output: 'Rekap Pengendalian Surat & Disposisi',
          },
        },
      ],
      distributionUnits: ['Direktur', 'Sekretariat BUMDAM', 'Seluruh Kepala Bidang & SPI'],
      relatedFormCodes: ['FM-SEK-01/AGENDA', 'FM-SEK-02/DISPOSISI', 'FM-SEK-03/EKSPEDISI'],
      estimatedTotalDurationLabel: '1 Hari Kerja + 2 Jam',
      revisions: makeRev('Penetapan awal SOP Tata Naskah Dinas & Disposisi Direksi.'),
      createdBy: actorName,
      createdByRole: 'KEPALA_SPI',
      createdAt: nowIso,
      updatedBy: actorName,
      updatedAt: nowIso,
      approvedAt: nowIso,
    },

    // 6. SOP LAINNYA
    {
      id: 'sop-preset-ln-001',
      sopNumber: 'SOP-LN/001/PERUMDA-TS/2026',
      title: 'Keselamatan Kerja (K3), Tanggap Darurat Operasional IPA & Pelaporan Insiden Kerja',
      group: 'SOP LAINNYA',
      ownerUnit: 'Lintas Bidang / Tim K3 & Unit Pelayanan',
      institutionName: 'PERUMDA AIR MINUM TIRTA SAIYO KABUPATEN PASAMAN',
      createdDate: today,
      revisionDate: today,
      effectiveDate: '2026-01-12',
      revisionNumber: '00',
      approvedByPosition: 'Direktur Perumda Air Minum Tirta Saiyo',
      approvedByName: 'H. Ahmad Zaki, S.T., M.M.',
      approvedByNip: '19740612 199803 1 002',
      preparedByName: 'Koordinator K3 & Umum',
      preparedByPosition: 'Kepala Subbagian Umum & Kepegawaian',
      status: 'Berlaku / Disahkan',
      summaryObjective:
        'Menjamin keselamatan kerja personel pada instalasi pengolahan air, penanganan bahan kimia (kaporit/tawas), pekerjaan galian, serta kecepatan mitigasi saat terjadi kondisi darurat atau kecelakaan kerja.',
      legalBasis: [
        'PermenPAN-RB Nomor 35 Tahun 2012 tentang Pedoman Penyusunan SOP Administrasi Pemerintahan.',
        'Undang-Undang Nomor 1 Tahun 1970 tentang Keselamatan Kerja.',
        'PP Nomor 50 Tahun 2012 tentang Penerapan Sistem Manajemen Keselamatan dan Kesehatan Kerja (SMK3).',
      ],
      executorQualifications: [
        'Seluruh operator IPA dan teknisi lapangan telah mengikuti pengarahan K3 dan penanganan B3.',
        'Memahami titik kumpul evakuasi, penggunaan APAR, dan pertolongan pertama pada kecelakaan (P3K).',
      ],
      relatedSops: [
        'SOP Absensi Berbasis Koordinat GPS dan Disiplin Pegawai',
        'SOP Keamanan Sistem Informasi & Backup Basis Data Perusahaan',
      ],
      equipmentAndTools: [
        'APD Standar (Masker Kimia/Respirator, Sarung Tangan Karet, Helm Proyek, Kacamata Pelindung)',
        'Kotak P3K, Eyewash Station, APAR Aktif, dan Alat Komunikasi Radio/Ponsel Darurat',
        'Formulir Laporan Kejadian / Investigasi Insiden K3',
      ],
      warnings:
        'Pengabaian APD saat pembubuhan bahan kimia koagulan/disinfektan atau pemadaman darurat berisiko fatal terhadap keselamatan nyawa pegawai serta menghentikan operasional distribusi air bersih.',
      recordingAndFiling:
        'Checklist inspeksi K3 harian, formulir laporan insiden/near-miss, bukti perawatan medis BPJS Ketenagakerjaan, dan berita acara evaluasi K3 diarsipkan pada Subbagian Umum & Kepegawaian.',
      actors: [
        { id: 'ln-a1', name: 'Operator / Karyawan Pelapor', shortLabel: 'Karyawan', order: 1 },
        { id: 'ln-a2', name: 'Kepala Unit / Koordinator K3', shortLabel: 'Koord. K3', order: 2 },
        { id: 'ln-a3', name: 'Subbagian Umum & SDM', shortLabel: 'Umum/SDM', order: 3 },
        { id: 'ln-a4', name: 'Direktur / Kepala Bidang', shortLabel: 'Pimpinan', order: 4 },
      ],
      steps: [
        {
          id: 'ln-s1',
          stepNumber: 1,
          activity: 'Mengidentifikasi kondisi bahaya/insiden K3, mengamankan area berbahaya sesuai prosedur awal, dan membunyikan peringatan/melapor segera.',
          symbolType: 'START_END',
          actorId: 'ln-a1',
          mutuBaku: {
            kelengkapan: 'Alat Komunikasi & P3K Awal',
            waktu: '5 Menit',
            output: 'Laporan Cepat Kondisi Darurat / Insiden',
          },
        },
        {
          id: 'ln-s2',
          stepNumber: 2,
          activity: 'Melakukan tindakan pengamanan langsung (isolasi listrik/bahan kimia, evakuasi personel, pertolongan P3K) dan menilai tingkat kegawatan.',
          symbolType: 'PROCESS',
          actorId: 'ln-a2',
          mutuBaku: {
            kelengkapan: 'APD Darurat, APAR & Kotak P3K',
            waktu: '15 Menit',
            output: 'Status Pengendalian Lokasi & Penilaian Dampak',
          },
        },
        {
          id: 'ln-s3',
          stepNumber: 3,
          activity: 'Mengevaluasi tingkat insiden. Apakah memerlukan rujukan medis rumah sakit atau penghentian operasi unit sementara?',
          symbolType: 'DECISION',
          actorId: 'ln-a2',
          mutuBaku: {
            kelengkapan: 'Kondisi Korban / Kerusakan Instalasi',
            waktu: '10 Menit',
            output: 'Keputusan Eskalasi Medis / Darurat',
          },
          branchYesLabel: 'Ya',
          branchYesTarget: 4,
          branchNoLabel: 'Tidak',
          branchNoTarget: 5,
          notes: 'Jika Tidak butuh rujukan medis/darurat berat, langsung ke langkah 5 investigasi ringan.',
        },
        {
          id: 'ln-s4',
          stepNumber: 4,
          activity: 'Mengantar rujukan ke fasilitas kesehatan terdekat, mengurus penjaminan BPJS Ketenagakerjaan, dan mengamankan kelangsungan layanan alternatif.',
          symbolType: 'PROCESS',
          actorId: 'ln-a3',
          mutuBaku: {
            kelengkapan: 'Kartu BPJS TK & Kendaraan Operasional',
            waktu: '1 Jam',
            output: 'Bukti Penanganan Medis & Laporan Kecelakaan Kerja',
          },
        },
        {
          id: 'ln-s5',
          stepNumber: 5,
          activity: 'Menyusun Berita Acara Investigasi Akar Masalah (Root Cause) insiden dan rencana tindakan korektif pencegahan terulang.',
          symbolType: 'PROCESS',
          actorId: 'ln-a2',
          mutuBaku: {
            kelengkapan: 'Keterangan Saksi & Foto Lokasi',
            waktu: '1 Hari Kerja',
            output: 'Berita Acara Investigasi K3 & Rekomendasi Perbaikan',
          },
        },
        {
          id: 'ln-s6',
          stepNumber: 6,
          activity: 'Menyetujui langkah perbaikan sarana K3, mendistribusikan peringatan keselamatan ke seluruh unit, dan mengarsipkan berkas insiden.',
          symbolType: 'START_END',
          actorId: 'ln-a4',
          mutuBaku: {
            kelengkapan: 'Berita Acara Investigasi K3',
            waktu: '2 Jam',
            output: 'Instruksi Perbaikan K3 & Arsip Resmi',
          },
        },
      ],
      distributionUnits: ['Seluruh Unit Pelayanan & IPA', 'Subbagian Umum & SDM', 'Satuan Pengawasan Intern (SPI)'],
      relatedFormCodes: ['FM-LN-01/K3-CHKLST', 'FM-LN-02/INSIDEN', 'FM-LN-03/BPJSTK'],
      estimatedTotalDurationLabel: '1 Hari Kerja + 3 Jam 30 Menit',
      revisions: makeRev('Penetapan awal SOP K3, Tanggap Darurat IPA & Pelaporan Insiden.'),
      createdBy: actorName,
      createdByRole: 'KEPALA_SPI',
      createdAt: nowIso,
      updatedBy: actorName,
      updatedAt: nowIso,
      approvedAt: nowIso,
    },
  ];

  return presets;
}

export async function saveSopDocument(docData: SOPDocument): Promise<void> {
  const path = `sop_documents/${docData.id}`;
  try {
    const cleanPayload = stripUndefined({
      ...docData,
      estimatedTotalDurationLabel:
        docData.estimatedTotalDurationLabel?.trim() ||
        computeTotalDurationSummary(docData.steps || []),
      updatedAt: new Date().toISOString(),
    });
    await setDoc(doc(db, 'sop_documents', docData.id), cleanPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateSopStatus(
  sop: SOPDocument,
  newStatus: SOPStatus,
  actorName: string
): Promise<void> {
  const nowIso = new Date().toISOString();
  const updated: SOPDocument = {
    ...sop,
    status: newStatus,
    updatedBy: actorName,
    updatedAt: nowIso,
    ...(newStatus === 'Berlaku / Disahkan' ? { approvedAt: nowIso } : {}),
  };
  await saveSopDocument(updated);
}

export async function deleteSopDocument(sopId: string): Promise<void> {
  const path = `sop_documents/${sopId}`;
  try {
    await deleteDoc(doc(db, 'sop_documents', sopId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function duplicateSopDocument(
  source: SOPDocument,
  actorName: string,
  actorRole: string,
  existingCount: number
): Promise<SOPDocument> {
  const nowIso = new Date().toISOString();
  const today = nowIso.split('T')[0];
  const clone: SOPDocument = {
    ...source,
    id: `sop-${Date.now()}`,
    sopNumber: buildSopDocNumber(source.group, existingCount + 1),
    title: `${source.title} (Salinan)`,
    status: 'Draft',
    createdDate: today,
    revisionDate: today,
    revisionNumber: '00',
    revisions: [
      {
        id: `rev-${Date.now()}`,
        revisionNumber: '00',
        date: today,
        summary: `Duplikasi dari dokumen ${source.sopNumber}`,
        updatedBy: actorName,
      },
    ],
    createdBy: actorName,
    createdByRole: actorRole,
    createdAt: nowIso,
    updatedBy: actorName,
    updatedAt: nowIso,
  };
  await saveSopDocument(clone);
  return clone;
}

export async function seedOfficialSopPresets(
  actorName: string
): Promise<{ created: number; skipped: number }> {
  const path = 'sop_documents';
  try {
    const existingSnap = await getDocs(collection(db, 'sop_documents'));
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const presets = buildOfficialSopPresets(actorName);

    const batch = writeBatch(db);
    let created = 0;
    let skipped = 0;

    for (const preset of presets) {
      if (existingIds.has(preset.id)) {
        skipped += 1;
        continue;
      }
      batch.set(doc(db, 'sop_documents', preset.id), stripUndefined(preset));
      created += 1;
    }

    if (created > 0) {
      await batch.commit();
    }

    return { created, skipped };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
