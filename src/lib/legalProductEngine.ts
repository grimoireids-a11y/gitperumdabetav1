import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { computeTotalDurationSummary, stripUndefined } from './sopEngine';
import {
  LegalProductCategory,
  LegalProductDocument,
  LegalProductStatus,
} from '../types/legalProduct';
import { SOPDocument, SOPStatus } from '../types/sop';
import {
  formatLegalTablesAsPlainText,
  unwrapLegalParagraphText,
} from './legalTableParser';

export interface LegalProductCategoryMeta {
  id: LegalProductCategory;
  order: number;
  tierLabel: 'Nasional' | 'Daerah' | 'Internal BUMD';
  label: string;
  shortLabel: string;
  defaultHeading: string;
  defaultStructure: 'BAB_PASAL' | 'DIKTUM' | 'TEKS_ASLI';
  description: string;
}

export const LEGAL_PRODUCT_CATEGORIES: LegalProductCategoryMeta[] = [
  {
    id: 'UNDANG_UNDANG',
    order: 1,
    tierLabel: 'Nasional',
    label: 'Undang-Undang',
    shortLabel: 'Undang-Undang',
    defaultHeading: 'UNDANG-UNDANG REPUBLIK INDONESIA',
    defaultStructure: 'BAB_PASAL',
    description:
      'Regulasi tingkat nasional yang dibentuk oleh DPR bersama Presiden sebagai payung hukum utama.',
  },
  {
    id: 'PERATURAN_PEMERINTAH',
    order: 2,
    tierLabel: 'Nasional',
    label: 'Peraturan Pemerintah',
    shortLabel: 'Peraturan Pemerintah',
    defaultHeading: 'PERATURAN PEMERINTAH REPUBLIK INDONESIA',
    defaultStructure: 'BAB_PASAL',
    description:
      'Peraturan pelaksanaan Undang-Undang yang ditetapkan oleh Presiden (mis. PP BUMD / SPAM).',
  },
  {
    id: 'PERATURAN_PRESIDEN',
    order: 3,
    tierLabel: 'Nasional',
    label: 'Peraturan Presiden',
    shortLabel: 'Peraturan Presiden',
    defaultHeading: 'PERATURAN PRESIDEN REPUBLIK INDONESIA',
    defaultStructure: 'BAB_PASAL',
    description:
      'Peraturan yang ditetapkan oleh Presiden untuk menjalankan perintah UU atau penyelenggaraan pemerintahan.',
  },
  {
    id: 'PERATURAN_MENTERI',
    order: 4,
    tierLabel: 'Nasional',
    label: 'Peraturan Menteri',
    shortLabel: 'Peraturan Menteri',
    defaultHeading: 'PERATURAN MENTERI',
    defaultStructure: 'BAB_PASAL',
    description:
      'Regulasi sektoral kementerian (Permendagri, Permen PUPR, PermenPAN-RB, PMK) terkait pengelolaan PDAM/BUMD.',
  },
  {
    id: 'PERATURAN_DAERAH',
    order: 5,
    tierLabel: 'Daerah',
    label: 'Peraturan Daerah',
    shortLabel: 'Peraturan Daerah',
    defaultHeading: 'PERATURAN DAERAH',
    defaultStructure: 'BAB_PASAL',
    description:
      'Peraturan Daerah (Perda) tentang pendirian, penyertaan modal, dan tata kelola Perumda Air Minum.',
  },
  {
    id: 'PERATURAN_KEPALA_DAERAH',
    order: 6,
    tierLabel: 'Daerah',
    label: 'Peraturan Kepala Daerah / Perbub',
    shortLabel: 'Perkada / Perbub',
    defaultHeading: 'PERATURAN BUPATI',
    defaultStructure: 'BAB_PASAL',
    description:
      'Peraturan Bupati / Wali Kota / Gubernur mengenai tarif air minum, tata cara pengawasan, dan pelimpahan kewenangan.',
  },
  {
    id: 'PERDIR',
    order: 7,
    tierLabel: 'Internal BUMD',
    label: 'Peraturan Direktur',
    shortLabel: 'Peraturan Direktur',
    defaultHeading: 'PERATURAN DIREKTUR',
    defaultStructure: 'BAB_PASAL',
    description:
      'Regulasi pokok internal perusahaan berbentuk Bab & Pasal sesuai tata naskah dinas resmi.',
  },
  {
    id: 'SK_DIREKTUR',
    order: 8,
    tierLabel: 'Internal BUMD',
    label: 'Keputusan Direktur',
    shortLabel: 'Keputusan Direktur',
    defaultHeading: 'KEPUTUSAN DIREKTUR',
    defaultStructure: 'DIKTUM',
    description:
      'Penetapan keputusan konkret, pembentukan tim/panitia, pengangkatan, penetapan tarif/skala gaji, dan penugasan resmi.',
  },
  {
    id: 'EDARAN_INSTRUKSI',
    order: 9,
    tierLabel: 'Internal BUMD',
    label: 'SOP / Instruksi / Pedoman Kerja',
    shortLabel: 'SOP / Instruksi / Pedoman',
    defaultHeading: 'STANDAR OPERASIONAL PROSEDUR / PEDOMAN KERJA',
    defaultStructure: 'TEKS_ASLI',
    description:
      'Standar Operasional Prosedur (SOP PermenPAN-RB 35/2012 otomatis tersinkron), buku pedoman, panduan kerja, atau instruksi direktur.',
  },
  {
    id: 'LAINNYA',
    order: 10,
    tierLabel: 'Internal BUMD',
    label: 'Produk Hukum / Dokumen Lainnya',
    shortLabel: 'Lainnya',
    defaultHeading: 'DOKUMEN HUKUM',
    defaultStructure: 'TEKS_ASLI',
    description:
      'Piagam pengawasan (Internal Audit Charter), pakta integritas, maklumat pelayanan, atau naskah hukum pendukung lainnya.',
  },
];

export function getLegalCategoryMeta(cat: LegalProductCategory): LegalProductCategoryMeta {
  return (
    LEGAL_PRODUCT_CATEGORIES.find((c) => c.id === cat) ||
    LEGAL_PRODUCT_CATEGORIES.find((c) => c.id === 'PERDIR') ||
    LEGAL_PRODUCT_CATEGORIES[0]
  );
}

export function createBlankLegalProductDraft(
  category: LegalProductCategory,
  createdBy: string,
  createdByRole: string,
  existingCount = 0
): LegalProductDocument {
  const nowIso = new Date().toISOString();
  const year = new Date().getFullYear();
  const meta = getLegalCategoryMeta(category);
  const seq = String(existingCount + 1).padStart(2, '0');
  const defaultStruct = meta.defaultStructure;

  const numberLineDisplay =
    category === 'SK_DIREKTUR'
      ? `NOMOR  ${seq}/KPTS-DIR/PERUMDA-TS/${year}`
      : `NOMOR  ${seq}  TAHUN  ${year}`;

  const todayFormatted = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const isNational = meta.tierLabel === 'Nasional';
  const institutionLine =
    category === 'UNDANG_UNDANG' ||
    category === 'PERATURAN_PEMERINTAH' ||
    category === 'PERATURAN_PRESIDEN'
      ? 'REPUBLIK INDONESIA'
      : category === 'PERATURAN_MENTERI'
      ? 'KEMENTERIAN TERKAIT REPUBLIK INDONESIA'
      : category === 'PERATURAN_DAERAH' || category === 'PERATURAN_KEPALA_DAERAH'
      ? 'KABUPATEN PASAMAN'
      : 'PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO';

  return {
    id: `legal-${Date.now()}`,
    category,
    status: 'Draft',
    structureMode: defaultStruct,
    kopLine1: isNational ? 'REPUBLIK INDONESIA' : 'PEMERINTAH KABUPATEN PASAMAN',
    kopLine2:
      meta.tierLabel === 'Internal BUMD'
        ? 'PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO'
        : institutionLine,
    kopAddress:
      meta.tierLabel === 'Internal BUMD'
        ? 'Jln. Pemandian Puti Sangka Bulan No. 12 Telp (0753) 20463 Fax (0753) 321899'
        : '',
    kopCity: isNational ? 'JAKARTA' : 'LUBUK SIKAPING',
    documentHeading: meta.defaultHeading,
    institutionTitleLine: institutionLine,
    docNumber: category === 'SK_DIREKTUR' ? `${seq}/KPTS-DIR/PERUMDA-TS/${year}` : seq,
    year,
    numberLineDisplay,
    titleSubject:
      category === 'SK_DIREKTUR'
        ? 'PENETAPAN TIM PELAKSANA TUGAS OPERASIONAL PERUSAHAAN'
        : category === 'EDARAN_INSTRUKSI'
        ? 'PEDOMAN KERJA / INSTRUKSI OPERASIONAL PERUSAHAAN'
        : 'KETENTUAN POKOK TATA KELOLA',
    summaryNote: `Dokumen ${meta.label} baru.`,
    enactingOfficerHeading:
      category === 'UNDANG_UNDANG'
        ? 'DENGAN RAHMAT TUHAN YANG MAHA ESA, PRESIDEN REPUBLIK INDONESIA,'
        : category === 'PERATURAN_PEMERINTAH' || category === 'PERATURAN_PRESIDEN'
        ? 'PRESIDEN REPUBLIK INDONESIA,'
        : category === 'PERATURAN_MENTERI'
        ? 'MENTERI REPUBLIK INDONESIA,'
        : category === 'PERATURAN_DAERAH' || category === 'PERATURAN_KEPALA_DAERAH'
        ? 'BUPATI PASAMAN,'
        : 'DIREKTUR PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO,',
    menimbang:
      defaultStruct === 'TEKS_ASLI'
        ? []
        : [
            'bahwa untuk menjamin kelancaran pelaksanaan tugas dan tata kelola yang efektif, efisien, dan akuntabel, dipandang perlu menetapkan ketentuan dimaksud;',
            'bahwa berdasarkan pertimbangan sebagaimana dimaksud pada huruf a, perlu menetapkan peraturan/keputusan ini;',
          ],
    mengingat:
      defaultStruct === 'TEKS_ASLI'
        ? []
        : [
            'Undang-Undang Nomor 23 Tahun 2014 tentang Pemerintahan Daerah;',
            'Peraturan Pemerintah Nomor 54 Tahun 2017 tentang Badan Usaha Milik Daerah;',
          ],
    memperhatikan: [],
    menetapkanText:
      defaultStruct === 'TEKS_ASLI'
        ? ''
        : `${meta.defaultHeading} TENTANG ${
            category === 'SK_DIREKTUR'
              ? 'PENETAPAN TIM PELAKSANA TUGAS OPERASIONAL PERUSAHAAN.'
              : 'KETENTUAN POKOK TATA KELOLA.'
          }`,
    chapters:
      defaultStruct === 'BAB_PASAL'
        ? [
            {
              id: `bab-${Date.now()}-1`,
              babNumber: 'I',
              babTitle: 'KETENTUAN UMUM',
              pasals: [
                {
                  id: `pasal-${Date.now()}-1`,
                  pasalNumber: '1',
                  bodyText: 'Dalam ketentuan ini yang dimaksud dengan:\n1. ...',
                },
              ],
            },
          ]
        : [],
    dictums:
      defaultStruct === 'DIKTUM'
        ? [
            {
              id: `dik-${Date.now()}-1`,
              label: 'KESATU',
              bodyText:
                'Menetapkan susunan tim dan uraian tugas sebagaimana tercantum dalam Lampiran yang merupakan bagian tidak terpisahkan dari Keputusan ini.',
            },
            {
              id: `dik-${Date.now()}-2`,
              label: 'KEDUA',
              bodyText:
                'Keputusan ini mulai berlaku sejak tanggal ditetapkan, dengan ketentuan apabila di kemudian hari terdapat kekeliruan akan diadakan perbaikan sebagaimana mestinya.',
            },
          ]
        : [],
    closingLocation: isNational ? 'Jakarta' : 'Lubuk Sikaping',
    closingDateText: todayFormatted,
    signerPositionLabel:
      meta.tierLabel === 'Internal BUMD' ? 'DIREKTUR,' : 'PEJABAT YANG MENETAPKAN,',
    signerName: meta.tierLabel === 'Internal BUMD' ? 'H. AHMAD ZAKI, S.T., M.M.' : '',
    signerNip: '',
    attachments: [],
    ...(defaultStruct === 'TEKS_ASLI'
      ? {
          convertedPlainText:
            'Tuliskan atau unggah isi teks dokumen/buku pedoman kerja di sini sesuai format aslinya.',
        }
      : {}),
    effectiveDate: nowIso.split('T')[0],
    createdBy,
    createdByRole,
    createdAt: nowIso,
    updatedBy: createdBy,
    updatedAt: nowIso,
  };
}

export function buildOfficialLegalProductPresets(
  actorName = 'Superuser / Kepala SPI'
): LegalProductDocument[] {
  const nowIso = new Date().toISOString();

  const perdirKepegawaian: LegalProductDocument = {
    id: 'legal-preset-perdir-01-2023',
    category: 'PERDIR',
    status: 'Berlaku / Disahkan',
    structureMode: 'BAB_PASAL',
    kopLine1: 'PEMERINTAH KABUPATEN PASAMAN',
    kopLine2: 'PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO',
    kopAddress: 'Jln. Pemandian Puti Sangka Bulan No. 12 Telp (0753) 20463 Fax (0753) 321899',
    kopCity: 'LUBUK SIKAPING',
    documentHeading: 'PERATURAN DIREKTUR',
    institutionTitleLine: 'PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO',
    docNumber: '01',
    year: 2023,
    numberLineDisplay: 'NOMOR  01  TAHUN  2023',
    titleSubject: 'KEPEGAWAIAN',
    summaryNote:
      'Peraturan pokok kepegawaian Perumda Air Minum Tirta Saiyo (12 Bab, Pasal 1–79, dan Lampiran Pangkat & Golongan Pegawai).',
    enactingOfficerHeading: 'DIREKTUR PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO,',
    menimbang: [
      'bahwa dalam rangka peningkatan kinerja Perusahaan Umum Daerah Air Minum Tirta Saiyo dapat dilaksanakan secara efektif dan efisien dengan prinsip perusahaan, diperlukan pembinaan Pegawai yang sasarannya adalah untuk meningkatkan kemampuan personil dalam melaksanakan tugas secara profesional, bertanggungjawab, taat hukum, demokratis, kritis dan bermoral tinggi serta untuk menciptakan ketenangan / keselarasan kerja dan menjamin adanya kepastian dalam melaksanakan tugas sehingga hasilnya dapat dipertanggung jawabkan selaras dengan perubahan Peraturan Daerah Perusahaan Umum Daerah Air Minum Tirta Saiyo;',
      'bahwa berdasarkan pertimbangan sebagaimana dimaksud huruf a, perlu menetapkan Peraturan Direktur tentang Kepegawaian Perusahaan Umum Daerah Air Minum Tirta Saiyo;',
    ],
    mengingat: [
      'Undang-Undang Nomor 12 Tahun 1956 tentang Pembentukan Daerah Otonom Kabupaten Dalam Lingkungan Daerah Propinsi Sumatera Tengah (Lembaran Negara Republik Indonesia Tahun 1956 Nomor 25);',
      'Undang-Undang Nomor 5 Tahun 1962, tentang Perusahaan Daerah (Lembaran Negara Republik Indonesia Tahun 1962 Nomor 10, Tambahan Lembaran Negara Republik Indonesia Nomor 2387);',
      'Undang-Undang Nomor 23 Tahun 2014 tentang Pemerintahan Daerah (Lembaran Negara Republik Indonesia Tahun 2014 Nomor 244, Tambahan Lembaran Negara Republik Indonesia Nomor 5587) sebagaimana telah diubah beberapa kali terakhir dengan Peraturan Pemerintah Pengganti Undang-Undang Nomor 2 Tahun 2022 tentang Cipta Kerja (Lembaran Negara Republik Indonesia Tahun 2022 Nomor 238, Tambahan Lembaran Negara Republik Indonesia Nomor 684);',
      'Peraturan Pemerintah Nomor 121 Tahun 2015 tentang Pengusahaan Sumber Daya Air (Lembaran Negara Republik Indonesia Tahun 2015 Nomor 344);',
      'Peraturan Pemerintah Nomor 122 Tahun 2015 tentang Sistem Penyediaan Air Minum (Lembaran Negara Republik Indonesia Tahun 2015 Nomor 345, Tambahan Lembaran Negara Republik Indonesia Nomor 5802);',
      'Peraturan Pemerintah Nomor 54 Tahun 2017 tentang Badan Usaha Milik Daerah (Lembaran Negara Republik Indonesia Tahun 2017 Nomor 304);',
      'Peraturan Menteri Dalam Negeri Nomor 23 Tahun 2024 tentang Organ dan Kepegawaian Perusahaan Daerah Air Minum;',
      'Peraturan Daerah Kabupaten Pasaman Nomor 2 Tahun 2021 tentang Perusahaan Umum Daerah Air Minum Tirta Saiyo (Lembaran Daerah Kabupaten Pasaman Tahun 2021 Nomor 2, Tambahan Lembaran Daerah Kabupaten Pasaman Nomor 2);',
    ],
    menetapkanText:
      'PERATURAN DIREKTUR PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO TENTANG KEPEGAWAIAN.',
    chapters: [
      {
        id: 'bab-1',
        babNumber: 'I',
        babTitle: 'KETENTUAN UMUM',
        pasals: [
          {
            id: 'p-1',
            pasalNumber: '1',
            bodyText: [
              'Dalam Peraturan Direktur ini yang dimaksud dengan :',
              '1. Perusahaan Umum Daerah adalah Perusahaan Umum Daerah Air Minum Tirta Saiyo yang selanjutnya disingkat Perumda Air Minum Tirta Saiyo milik Pemerintah Kabupaten Pasaman yang didirikan berdasarkan Peraturan Daerah Kabupaten Pasaman Nomor 2 tahun 2021 tentang Perusahaan Umum Daerah Air Minum Tirta Saiyo;',
              '2. Direktur adalah Direktur Perusahaan Umum Daerah Air Minum Tirta Saiyo;',
              '3. Satuan Pengawas Intern adalah Pejabat setingkat di bawah Direktur Perusahaan Umum Daerah Air Minum Tirta Saiyo;',
              '4. Kepala Bagian adalah Pejabat setingkat di bawah Direktur Perusahaan Umum Daerah Air Minum Tirta Saiyo.',
              '5. Kepala Unit adalah Pejabat setingkat dibawah Kepala Bagian yang memimpin Unit Pelayanan di Kecamatan.',
              '6. Kepala Sub Bagian adalah pejabat setingkat dibawah Kepala Bagian yang memimpin Sub Bagian.',
              '7. Kepala Urusan adalah pejabat setingkat dibawah Kepala Unit yang memimpin bidang di unit pelayanan.',
              '8. Pegawai adalah Pegawai Perusahaan Umum Daerah Air Minum Tirta Saiyo yang diangkat dan diberhentikan oleh Direktur.',
              '9. Calon Pegawai adalah calon Pegawai Perusahaan Umum Daerah Air Minum Tirta Saiyo yang sedang menjalani masa percobaan.',
              '10. Istri/suami adalah istri/suami dari Pegawai berdasarkan Perkawinan yang sah sesuai dengan ketentuan yang berlaku.',
              '11. Anak adalah anak kandung Pegawai yang lahir dari perkawinan yang sah, anak tiri dan anak angkat yang sah menurut peraturan perundang-undangan yang berlaku.',
              '12. Gaji pokok adalah pendapatan yang ditentukan dalam skala gaji pokok yang mengacu kepada peraturan pemerintah dan ditetapkan dengan Keputusan Direktur.',
              '13. Gaji adalah gaji pokok ditambah dengan tunjangan.',
              '14. Penghasilan adalah gaji ditambah dengan tunjangan.',
              '15. Penghasilan dasar adalah penghasilan Pegawai yang terdiri dari gaji pokok, tunjangan istri/suami dan tunjangan anak.',
              '16. Tunjangan terdiri atas tunjangan tetap dan tunjangan lainnya.',
              '17. Tunjangan tetap adalah tunjangan istri/suami dan tunjangan anak.',
              '18. Tunjangan lainnya adalah tunjangan selain tunjangan tetap.',
              '19. Pensiun adalah masa dimana Pegawai tidak lagi bekerja di Perusahaan yang diberhentikan dengan keputusan Direktur dan memperoleh manfaat pensiun.',
              '20. Perhitungan dasar Pensiun adalah dasar perhitungan pensiun sebagai acuan penetapan iuran pensiun dan manfaat pensiun bagi Pegawai yang memasuki masa pensiun.',
              '21. Pesangon adalah sejumlah uang yang diberikan kepada Pegawai yang memasuki masa pensiun.',
              '22. Ijazah adalah surat Tanda Tamat Belajar dari Sekolah atau Perguruan Tinggi Negeri atau Swasta yang statusnya terakreditasi.',
              '23. Jabatan adalah kedudukan seorang Pegawai Perusahaan Umum Daerah Air Minum Tirta Saiyo yang menunjukan tugas dan tanggung jawab serta wewenangnya.',
              '24. Pangkat adalah tingkatan penghargaan yang diberikan oleh perusahaan kepada Pegawai berdasarkan tingkat pendidikan, masa kerja dan prestasi kerja.',
              '25. Pegawai tidak tetap adalah Pegawai yang bekerja di Perusahaan Umum Daerah Air Minum Tirta Saiyo berdasarkan Perjanjian kerja waktu tertentu.',
            ].join('\n'),
          },
        ],
      },
      {
        id: 'bab-2',
        babNumber: 'II',
        babTitle: 'HUBUNGAN KERJA',
        bagianLabel: 'Bagian Kesatu - Pengangkatan Pegawai, Pegawai Tidak Tetap, Jabatan, Pangkat & Mutasi',
        pasals: [
          {
            id: 'p-2',
            pasalNumber: '2',
            bodyText:
              '(1) Direktur berwenang mengangkat dan memberhentikan Pegawai.\n(2) Pengangkatan Pegawai sebagaimana dimaksud pada ayat (1) hanya dilakukan untuk mengisi formasi tenaga kerja berdasarkan kebutuhan dan kemampuan keuangan Perumda.\n(3) Kebutuhan Pegawai sebagaimana dimaksud pada ayat (2) harus melalui anggaran yang telah disetujui.',
          },
          {
            id: 'p-3',
            pasalNumber: '3',
            bodyText:
              '(1) Pengangkatan pegawai harus memenuhi persyaratan: WNI, berpendidikan paling rendah lulus SMP, berkelakuan baik, sehat jasmani/rohani dari RSU yang ditunjuk Direktur, usia minimal 18 tahun dan maksimal 35 tahun saat diterima, tidak merangkap PNS/pegawai lain, tidak terikat hubungan suami/istri dengan pegawai Perumda, dan lulus seleksi.\n(2) Pengangkatan, pembinaan dan pemberhentian pegawai berdasarkan beban kerja dan kemampuan keuangan Perumda dengan memperhatikan rasio pegawai per 1.000 pelanggan di wilayah Kabupaten Pasaman.',
          },
          {
            id: 'p-8',
            pasalNumber: '8',
            bodyText:
              '(1) Pelamar yang dinyatakan lulus ujian diangkat oleh Direktur menjadi Calon Pegawai dengan masa percobaan selama 6 (enam) bulan.\n(2) Calon Pegawai dalam masa percobaan diberikan gaji pokok sebesar 80% (delapan puluh perseratus) dari gaji pokok menurut ruang dan golongan ditambah tunjangan tetap dan tunjangan lainnya.\n(3) Calon Pegawai yang lulus masa percobaan berdasarkan DPKP baik diangkat menjadi Pegawai tetap dan diberikan gaji pokok 100% (seratus perseratus).',
          },
          {
            id: 'p-10',
            pasalNumber: '10',
            bodyText:
              '(1) Pegawai berhak atas penghasilan, pembayaran lembur yang disetujui, cuti, jaminan kesehatan (pegawai, pasangan, maks. 2 anak), BPJS Ketenagakerjaan, dana pensiun dan pesangon, kesempatan pengembangan karier/diklat, serta hak mengundurkan diri.\n(2) Pegawai wajib mematuhi seluruh peraturan perusahaan dan peraturan perundang-undangan, melaksanakan tugas dengan penuh tanggung jawab, mentaati perintah kedinasan, serta menjaga barang inventaris.',
          },
          {
            id: 'p-14',
            pasalNumber: '14',
            bodyText:
              'Pangkat pengangkatan pertama pegawai ditentukan berdasarkan ijazah:\na. Pegawai Dasar Muda Golongan A.1 (SD/sederajat);\nb. Pegawai Dasar Muda Tingkat I Golongan A.2 (SLTP/sederajat);\nc. Pelaksana Muda Golongan B.1 (SLTA/SMU/SMK/D-I/D-II);\nd. Pelaksana Muda Tingkat I Golongan B.2 (D-III/Politeknik);\ne. Staf Muda Golongan C.1 (D-IV/S-1);\nf. Staf Muda Tingkat I Golongan C.2 (S-2).',
          },
          {
            id: 'p-18',
            pasalNumber: '18',
            bodyText:
              '(1) Direktur berwenang memutasikan Pegawai pada semua unit kerja dalam rangka pendayagunaan tenaga kerja untuk pencapaian tujuan perusahaan.\n(2) Mutasi dapat berupa promosi, rotasi, dan demosi.',
          },
        ],
      },
      {
        id: 'bab-3',
        babNumber: 'III',
        babTitle: 'PENGHASILAN DAN CUTI',
        pasals: [
          {
            id: 'p-22',
            pasalNumber: '22',
            bodyText:
              '(1) Pegawai diberikan penghasilan terdiri dari: Gaji, Tunjangan, Fasilitas, dan Jasa produksi atau insentif pekerjaan.\n(2) Tunjangan tetap terdiri atas tunjangan istri/suami sebesar 10% dari gaji pokok dan tunjangan anak sebesar 5% dari gaji pokok paling banyak untuk 2 orang anak, serta tunjangan beras dalam bentuk uang.',
          },
          {
            id: 'p-28',
            pasalNumber: '28',
            bodyText:
              'Kenaikan gaji berkala diberikan 2 (dua) tahun sekali apabila mencapai nilai Daftar Penilaian Kinerja Pegawai (DPKP) baik dalam 1 tahun terakhir, tidak sedang menjalani sanksi, dan masih dalam batas masa kerja golongan.',
          },
          {
            id: 'p-29',
            pasalNumber: '29',
            bodyText:
              '(1) Pegawai diberikan Tunjangan Hari Raya (THR) keagamaan minimal 1 (satu) bulan penghasilan terakhir paling lambat 7 hari sebelum Hari Raya.\n(2) Pegawai diberikan gaji ketiga belas setiap tahunnya pada bulan Juli.\n(3) Pegawai yang memasuki masa pensiun diberikan pesangon sesuai kemampuan keuangan perusahaan melalui Keputusan Direktur.',
          },
          {
            id: 'p-32',
            pasalNumber: '32',
            bodyText:
              'Cuti terdiri dari:\na. Cuti Tahunan (12 hari kerja bagi pegawai yang telah bekerja 24 bulan terus-menerus);\nb. Cuti Sakit;\nc. Cuti Bersalin (3 bulan dengan penghasilan penuh); dan\nd. Cuti Karena Alasan Penting.',
          },
        ],
      },
      {
        id: 'bab-4',
        babNumber: 'IV',
        babTitle: 'PERJALANAN DINAS',
        pasals: [
          {
            id: 'p-39',
            pasalNumber: '39',
            bodyText:
              '(1) Untuk menunjang kelancaran pelaksanaan tugas Perumda Air Minum Tirta Saiyo, pegawai dapat ditugaskan melaksanakan perjalanan dinas dalam negeri maupun luar negeri.\n(2) Penugasan perjalanan dinas ditetapkan oleh Direktur dengan Surat Tugas dan Surat Perintah Perjalanan Dinas (SPPD) sesuai standar biaya Keputusan Direktur.',
          },
        ],
      },
      {
        id: 'bab-5',
        babNumber: 'V',
        babTitle: 'PEMBINAAN PENDIDIKAN DAN LATIHAN PEGAWAI',
        pasals: [
          {
            id: 'p-42',
            pasalNumber: '42',
            bodyText:
              'Pembinaan Pegawai bertujuan menciptakan pegawai yang profesional, inovatif, produktif, dan berdisiplin melalui pendidikan dan pelatihan formal/non-formal, pembinaan karier, DPKP, pemberian penghargaan, dan penegakan disiplin.',
          },
        ],
      },
      {
        id: 'bab-6',
        babNumber: 'VI',
        babTitle: 'DISIPLIN PEGAWAI',
        pasals: [
          {
            id: 'p-46',
            pasalNumber: '46',
            bodyText:
              'Setiap Pegawai wajib setia kepada Pancasila dan UUD 1945, mentaati ketentuan jam kerja dan ketentuan perusahaan, menyimpan rahasia jabatan/perusahaan, melaksanakan tugas sesuai Standar Operasional Prosedur (SOP), memelihara barang inventaris, serta melaporkan hal yang membahayakan keselamatan perusahaan.',
          },
          {
            id: 'p-47',
            pasalNumber: '47',
            bodyText:
              'Setiap Pegawai dilarang menyalahgunakan wewenang/jabatan, melakukan pungutan tidak sah, membocorkan rahasia perusahaan, memanipulasi data/pemakaian air tidak tercatat, menyalahgunakan barang/uang perusahaan, melalaikan tugas, berjudi/mabuk/narkotika di tempat kerja, memalsukan ijazah/dokumen, atau menjadi anggota/pengurus partai politik.',
          },
          {
            id: 'p-49',
            pasalNumber: '49',
            bodyText:
              '(1) Jenis Hukuman Disiplin terdiri atas:\na. Hukuman disiplin ringan: peringatan lisan dan peringatan tertulis;\nb. Hukuman disiplin sedang: penundaan kenaikan gaji berkala, penurunan gaji 1 kali berkala, atau penundaan kenaikan pangkat paling lama 1 tahun;\nc. Hukuman disiplin berat: penurunan pangkat setingkat lebih rendah, pembebasan jabatan, skorsing maksimal 6 bulan (penghasilan 50%), pemberhentian dengan hormat tidak atas permintaan sendiri, atau pemberhentian tidak dengan hormat.\n(2) Pelanggaran disiplin yang mengakibatkan kerugian materil dikenakan hukuman tambahan berupa ganti rugi sebesar kerugian perusahaan.',
          },
        ],
      },
      {
        id: 'bab-7',
        babNumber: 'VII',
        babTitle: 'PEMBERHENTIAN DAN PENSIUN PEGAWAI',
        pasals: [
          {
            id: 'p-64',
            pasalNumber: '64',
            bodyText:
              '(1) Pegawai yang telah mencapai batas usia pensiun 56 (lima puluh enam) tahun diberhentikan dengan hormat sebagai pegawai.\n(2) Pensiun dini dapat diajukan dengan hak pensiun setelah berusia 46 (empat puluh enam) tahun.\n(3) Pengelolaan pensiun dan jaminan hari tua dilaksanakan sesuai ketentuan dana pensiun dan BPJS Ketenagakerjaan.',
          },
        ],
      },
      {
        id: 'bab-8',
        babNumber: 'VIII',
        babTitle: 'BONUS, BANTUAN HUKUM & JAMINAN SOSIAL',
        pasals: [
          {
            id: 'p-73',
            pasalNumber: '73',
            bodyText:
              'Pegawai yang memberikan peningkatan kinerja, efisiensi, efektivitas, dan penambahan pendapatan perusahaan dapat diberikan bonus sesuai Keputusan Direktur dengan memperhatikan kemampuan perusahaan.',
          },
          {
            id: 'p-74',
            pasalNumber: '74',
            bodyText:
              '(1) Setiap Pegawai diberikan Nomor Induk Kepegawaian (NIK) dan surat tugas/SPK saat bertugas di lapangan.\n(2) Pegawai yang mengalami masalah hukum akibat pelaksanaan tugas kedinasan secara sah (bukan perbuatan melawan hukum yang disengaja) berhak memperoleh bantuan hukum dari Perumda.',
          },
          {
            id: 'p-75',
            pasalNumber: '75',
            bodyText:
              'Pegawai yang mengalami kecelakaan dalam dinas diberikan penghasilan penuh paling lama 1 (satu) tahun, dan pegawai beserta keluarga yang terdaftar memperoleh pemeliharaan kesehatan sampai dengan anak ketiga.',
          },
        ],
      },
      {
        id: 'bab-9',
        babNumber: 'IX',
        babTitle: 'KETENTUAN PERALIHAN DAN PENUTUP',
        pasals: [
          {
            id: 'p-77',
            pasalNumber: '77',
            bodyText:
              'Dengan berlakunya peraturan ini, semua ketentuan yang telah ditetapkan sebelumnya tetap berlaku sepanjang mengenai hal-hal yang tidak diatur dalam peraturan ini.',
          },
          {
            id: 'p-78',
            pasalNumber: '78',
            bodyText:
              'Hal-hal yang belum atau belum cukup diatur dalam peraturan ini, dalam pelaksanaannya akan diatur lebih lanjut oleh Direktur.',
          },
          {
            id: 'p-79',
            pasalNumber: '79',
            bodyText:
              'Peraturan ini mulai berlaku sejak tanggal ditetapkan. Agar setiap Pegawai Perumda Air Minum Tirta Saiyo mengetahuinya.',
          },
        ],
      },
    ],
    dictums: [],
    closingLocation: 'Lubuk Sikaping',
    closingDateText: 'April 2023',
    signerPositionLabel: 'DIREKTUR,',
    signerName: 'AHMAD SUBUR, ST',
    signerNip: '',
    attachments: [
      {
        id: 'att-pangkat-2023',
        headingTitle: 'PANGKAT DAN GOLONGAN PEGAWAI',
        rows: [
          { label: '1. Pegawai Dasar Muda', value: 'Golongan A ruang 1' },
          { label: '2. Pegawai Dasar Muda Tingkat I', value: 'Golongan A ruang 2' },
          { label: '3. Pegawai Dasar', value: 'Golongan A ruang 3' },
          { label: '4. Pegawai Dasar Tingkat I', value: 'Golongan A ruang 4' },
          { label: '5. Pelaksana Muda', value: 'Golongan B ruang 1' },
          { label: '6. Pelaksana Muda Tingkat I', value: 'Golongan B ruang 2' },
          { label: '7. Pelaksana', value: 'Golongan B ruang 3' },
          { label: '8. Pelaksana Tingkat I', value: 'Golongan B ruang 4' },
          { label: '9. Staf Muda', value: 'Golongan C ruang 1' },
          { label: '10. Staf Muda Tingkat I', value: 'Golongan C ruang 2' },
          { label: '11. Staf', value: 'Golongan C ruang 3' },
          { label: '12. Staf Tingkat I', value: 'Golongan C ruang 4' },
          { label: '13. Staf Madya', value: 'Golongan D ruang 1' },
          { label: '14. Staf Madya I', value: 'Golongan D ruang 2' },
          { label: '15. Staf Utama Madya', value: 'Golongan D ruang 3' },
          { label: '16. Staf Utama', value: 'Golongan D ruang 4' },
        ],
      },
    ],
    effectiveDate: '2023-04-01',
    createdBy: actorName,
    createdByRole: 'ADMIN_SISTEM',
    createdAt: nowIso,
    updatedBy: actorName,
    updatedAt: nowIso,
    approvedAt: nowIso,
  };

  const skTimOperasional: LegalProductDocument = {
    id: 'legal-preset-sk-012-2026',
    category: 'SK_DIREKTUR',
    status: 'Berlaku / Disahkan',
    structureMode: 'DIKTUM',
    kopLine1: 'PEMERINTAH KABUPATEN PASAMAN',
    kopLine2: 'PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO',
    kopAddress: 'Jln. Pemandian Puti Sangka Bulan No. 12 Telp (0753) 20463 Fax (0753) 321899',
    kopCity: 'LUBUK SIKAPING',
    documentHeading: 'KEPUTUSAN DIREKTUR',
    institutionTitleLine: 'PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO',
    docNumber: '012/KPTS-DIR/PERUMDA-TS/2026',
    year: 2026,
    numberLineDisplay: 'NOMOR  012/KPTS-DIR/PERUMDA-TS/2026',
    titleSubject:
      'PENETAPAN TIM PELAKSANA STOCK OPNAME GUDANG, VERIFIKATOR ABSENSI GPS, DAN STANDAR KINERJA PELAYANAN',
    summaryNote:
      'Keputusan Direktur tentang penunjukan tim operasional stock opname gudang dan pengendalian disiplin absensi berbasis koordinat GPS.',
    enactingOfficerHeading: 'DIREKTUR PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO,',
    menimbang: [
      'bahwa dalam rangka tertib administrasi aset persediaan gudang dan peningkatan disiplin kehadiran pegawai berbasis koordinat GPS pada Kantor Pusat dan seluruh Unit Pelayanan Perumda Air Minum Tirta Saiyo, perlu dibentuk tim pelaksana yang kompeten dan akuntabel;',
      'bahwa nama-nama pejabat dan pegawai yang tercantum dalam Lampiran Keputusan ini dipandang cakap dan memenuhi syarat untuk melaksanakan tugas dimaksud;',
    ],
    mengingat: [
      'Undang-Undang Nomor 23 Tahun 2014 tentang Pemerintahan Daerah;',
      'Peraturan Pemerintah Nomor 54 Tahun 2017 tentang Badan Usaha Milik Daerah;',
      'Peraturan Daerah Kabupaten Pasaman Nomor 2 Tahun 2021 tentang Perusahaan Umum Daerah Air Minum Tirta Saiyo;',
      'Peraturan Direktur Perumda Air Minum Tirta Saiyo Nomor 01 Tahun 2023 tentang Kepegawaian;',
    ],
    menetapkanText:
      'KEPUTUSAN DIREKTUR PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO TENTANG PENETAPAN TIM PELAKSANA STOCK OPNAME GUDANG, VERIFIKATOR ABSENSI GPS, DAN STANDAR KINERJA PELAYANAN.',
    chapters: [],
    dictums: [
      {
        id: 'sk-d1',
        label: 'KESATU',
        bodyText:
          'Membentuk Tim Pelaksana Stock Opname Gudang dan Verifikator Absensi GPS Perumda Air Minum Tirta Saiyo dengan susunan keanggotaan sebagaimana tercantum dalam Lampiran Keputusan ini.',
      },
      {
        id: 'sk-d2',
        label: 'KEDUA',
        bodyText:
          'Tim Stock Opname Gudang bertugas melakukan penghitungan fisik persediaan perpipaan, fitting, bahan kimia, dan meter air secara berkala, menganalisis selisih fisik terhadap saldo buku, serta menyusun Berita Acara Stock Opname (BASO) yang diawasi oleh Satuan Pengawasan Intern (SPI).',
      },
      {
        id: 'sk-d3',
        label: 'KETIGA',
        bodyText:
          'Penetapan titik koordinat kehadiran dan toleransi keterlambatan pegawai pada aplikasi absensi GPS wajib diverifikasi oleh Subbagian Umum & SDM bersama Superuser dengan radius baku 30 meter dari titik kantor pusat dan masing-masing unit pelayanan.',
      },
      {
        id: 'sk-d4',
        label: 'KEEMPAT',
        bodyText:
          'Segala biaya yang timbul sebagai akibat ditetapkannya Keputusan ini dibebankan pada Rencana Kerja dan Anggaran (RKA) Perumda Air Minum Tirta Saiyo.',
      },
      {
        id: 'sk-d5',
        label: 'KELIMA',
        bodyText:
          'Keputusan ini mulai berlaku sejak tanggal ditetapkan, dengan ketentuan apabila di kemudian hari terdapat kekeliruan akan diadakan perbaikan sebagaimana mestinya.',
      },
    ],
    closingLocation: 'Lubuk Sikaping',
    closingDateText: '12 Januari 2026',
    signerPositionLabel: 'DIREKTUR,',
    signerName: 'H. AHMAD ZAKI, S.T., M.M.',
    signerNip: '19740612 199803 1 002',
    attachments: [
      {
        id: 'att-sk-012',
        headingTitle: 'SUSUNAN TIM PELAKSANA STOCK OPNAME & VERIFIKATOR ABSENSI GPS',
        rows: [
          { label: '1. Penanggung Jawab', value: 'Direktur Perumda Air Minum Tirta Saiyo' },
          { label: '2. Pengawas Independen', value: 'Kepala Satuan Pengawasan Intern (SPI)' },
          { label: '3. Ketua Tim Stock Opname', value: 'Kepala Bagian Umum dan Keuangan' },
          { label: '4. Sekretaris & Admin Data', value: 'Kepala Subbagian Gudang & Perlengkapan' },
          { label: '5. Anggota Pemeriksa Teknis', value: 'Perwakilan Bidang Teknik & Distribusi' },
          { label: '6. Verifikator Absensi GPS', value: 'Kepala Subbagian Umum & Kepegawaian' },
        ],
      },
    ],
    effectiveDate: '2026-01-12',
    createdBy: actorName,
    createdByRole: 'ADMIN_SISTEM',
    createdAt: nowIso,
    updatedBy: actorName,
    updatedAt: nowIso,
    approvedAt: nowIso,
  };

  return [perdirKepegawaian, skTimOperasional];
}

export function mapSopStatusToLegalStatus(status: SOPStatus): LegalProductStatus {
  switch (status) {
    case 'Berlaku / Disahkan':
      return 'Berlaku / Disahkan';
    case 'Review Kepala SPI':
      return 'Review';
    case 'Diarsipkan':
      return 'Dicabut / Diarsipkan';
    case 'Draft':
    default:
      return 'Draft';
  }
}

export function formatSopDocumentAsPlainText(sop: SOPDocument): string {
  const lines: string[] = [];
  const actorMap = new Map(
    (sop.actors || []).map((a) => [a.id, a.name || a.shortLabel || 'Pelaksana'])
  );

  lines.push((sop.institutionName || 'PERUMDA AIR MINUM TIRTA SAIYO').toUpperCase());
  lines.push(`UNIT PENGAMPU : ${sop.ownerUnit || '-'}`);
  lines.push('================================================================');
  lines.push('STANDAR OPERASIONAL PROSEDUR (SOP PERMENPAN-RB NO. 35 TAHUN 2012)');
  lines.push(`NOMOR SOP       : ${sop.sopNumber || '-'}`);
  lines.push(`JUDUL SOP       : ${sop.title || '-'}`);
  lines.push(`KELOMPOK SOP    : ${sop.group || '-'}`);
  lines.push(`STATUS          : ${sop.status || '-'}`);
  lines.push(`TGL PEMBUATAN   : ${sop.createdDate || '-'}`);
  lines.push(`TGL REVISI      : ${sop.revisionDate || '-'}`);
  lines.push(`TGL EFEKTIF     : ${sop.effectiveDate || '-'}`);
  lines.push(`REVISI KE       : ${sop.revisionNumber || '00'}`);
  lines.push(`DISAHKAN OLEH   : ${sop.approvedByPosition || '-'} — ${sop.approvedByName || '-'}${sop.approvedByNip ? ` (NIP. ${sop.approvedByNip})` : ''}`);
  if (sop.summaryObjective) {
    lines.push('');
    lines.push('TUJUAN / RINGKASAN:');
    lines.push(sop.summaryObjective);
  }

  lines.push('');
  lines.push('1. DASAR HUKUM:');
  if (sop.legalBasis?.length) {
    sop.legalBasis.forEach((item, idx) => lines.push(`   ${idx + 1}. ${item}`));
  } else {
    lines.push('   -');
  }

  lines.push('');
  lines.push('2. KUALIFIKASI PELAKSANA:');
  if (sop.executorQualifications?.length) {
    sop.executorQualifications.forEach((item, idx) => lines.push(`   ${idx + 1}. ${item}`));
  } else {
    lines.push('   -');
  }

  lines.push('');
  lines.push('3. KETERKAITAN:');
  if (sop.relatedSops?.length) {
    sop.relatedSops.forEach((item, idx) => lines.push(`   ${idx + 1}. ${item}`));
  } else {
    lines.push('   -');
  }

  lines.push('');
  lines.push('4. PERALATAN / PERLENGKAPAN:');
  if (sop.equipmentAndTools?.length) {
    sop.equipmentAndTools.forEach((item, idx) => lines.push(`   ${idx + 1}. ${item}`));
  } else {
    lines.push('   -');
  }

  lines.push('');
  lines.push(`5. PERINGATAN:`);
  lines.push(`   ${sop.warnings || '-'}`);

  lines.push('');
  lines.push(`6. PENCATATAN DAN PENDATAAN:`);
  lines.push(`   ${sop.recordingAndFiling || '-'}`);

  lines.push('');
  lines.push('PELAKSANA (SWIMLANE):');
  (sop.actors || [])
    .slice()
    .sort((a, b) => a.order - b.order)
    .forEach((a, idx) => {
      lines.push(`   ${idx + 1}. ${a.name}${a.unitOrPosition ? ` (${a.unitOrPosition})` : ''}`);
    });

  lines.push('');
  lines.push(
    `URAIAN PROSEDUR & MUTU BAKU (${(sop.steps || []).length} Langkah | Est. Waktu: ${
      sop.estimatedTotalDurationLabel || computeTotalDurationSummary(sop.steps || [])
    }):`
  );
  (sop.steps || [])
    .slice()
    .sort((a, b) => a.stepNumber - b.stepNumber)
    .forEach((step) => {
      const actorName = actorMap.get(step.actorId) || '-';
      lines.push(`   ${step.stepNumber}. [${actorName}] ${step.activity}`);
      lines.push(
        `      Kelengkapan: ${step.mutuBaku?.kelengkapan || '-'} | Waktu: ${
          step.mutuBaku?.waktu || '-'
        } | Output: ${step.mutuBaku?.output || '-'}`
      );
      if (step.symbolType === 'DECISION') {
        lines.push(
          `      Keputusan: ${step.branchYesLabel || 'Ya'} -> Langkah ${
            step.branchYesTarget ?? step.stepNumber + 1
          } | ${step.branchNoLabel || 'Tidak'} -> Langkah ${
            step.branchNoTarget ?? Math.max(1, step.stepNumber - 1)
          }`
        );
      }
      if (step.notes) {
        lines.push(`      Keterangan: ${step.notes}`);
      }
    });

  if (sop.distributionUnits?.length) {
    lines.push('');
    lines.push(`DISTRIBUSI UNIT: ${sop.distributionUnits.join(', ')}`);
  }

  if (sop.revisions?.length) {
    lines.push('');
    lines.push('RIWAYAT REVISI:');
    sop.revisions.forEach((r) => {
      lines.push(`   - Rev. ${r.revisionNumber} (${r.date}): ${r.summary} [${r.updatedBy}]`);
    });
  }

  return lines.join('\n').trim();
}

export function convertSopDocumentToLegalProduct(sop: SOPDocument): LegalProductDocument {
  const yearMatch = (sop.effectiveDate || sop.createdDate || '').match(/\b(20\d{2}|19\d{2})\b/);
  const parsedYear = yearMatch ? Number(yearMatch[1]) : new Date().getFullYear();

  return {
    id: `sop-legal-${sop.id}`,
    category: 'EDARAN_INSTRUKSI',
    status: mapSopStatusToLegalStatus(sop.status),
    structureMode: 'TEKS_ASLI',
    kopLine1: 'PEMERINTAH KABUPATEN PASAMAN',
    kopLine2: sop.institutionName || 'PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO',
    kopAddress:
      'Jln. Pemandian Puti Sangka Bulan No. 12 Telp (0753) 20463 Fax (0753) 321899',
    kopCity: 'LUBUK SIKAPING',
    documentHeading: 'STANDAR OPERASIONAL PROSEDUR',
    institutionTitleLine: sop.institutionName || 'PERUMDA AIR MINUM TIRTA SAIYO',
    docNumber: sop.sopNumber || sop.id,
    year: parsedYear,
    numberLineDisplay: sop.sopNumber || `SOP/${parsedYear}`,
    titleSubject: sop.title || 'Standar Operasional Prosedur',
    summaryNote: sop.summaryObjective || `${sop.group} — ${sop.ownerUnit}`,
    enactingOfficerHeading: sop.approvedByPosition || 'DIREKTUR PERUMDA AIR MINUM TIRTA SAIYO,',
    menimbang: [],
    mengingat: sop.legalBasis || [],
    memperhatikan: [],
    menetapkanText: sop.title || '',
    chapters: [],
    dictums: [],
    closingLocation: 'Lubuk Sikaping',
    closingDateText: sop.effectiveDate || sop.createdDate || '',
    signerPositionLabel: sop.approvedByPosition || 'DIREKTUR,',
    signerName: sop.approvedByName || '',
    signerNip: sop.approvedByNip || '',
    attachments: [],
    convertedPlainText: formatSopDocumentAsPlainText(sop),
    effectiveDate: sop.effectiveDate || sop.createdDate,
    createdBy: sop.createdBy || 'Admin',
    createdByRole: sop.createdByRole || 'ADMIN_SISTEM',
    createdAt: sop.createdAt || new Date().toISOString(),
    updatedBy: sop.updatedBy || sop.createdBy || 'Admin',
    updatedAt: sop.updatedAt || sop.createdAt || new Date().toISOString(),
    approvedAt: sop.approvedAt,
    sourceSopId: sop.id,
    linkedSop: sop,
  };
}

export function formatLegalProductAsPlainText(docData: LegalProductDocument): string {
  if (docData.linkedSop) {
    return formatSopDocumentAsPlainText(docData.linkedSop);
  }
  if (
    docData.structureMode === 'TEKS_ASLI' &&
    ((docData.convertedPlainText && docData.convertedPlainText.trim().length > 0) ||
      (docData.plainTextTables?.length || 0) > 0 ||
      (docData.attachments?.length || 0) > 0)
  ) {
    const out: string[] = [];
    if (docData.convertedPlainText?.trim()) {
      out.push(docData.convertedPlainText.replace(/\s+$/, ''));
    }
    if (Array.isArray(docData.plainTextTables) && docData.plainTextTables.length > 0) {
      out.push('', ...formatLegalTablesAsPlainText(docData.plainTextTables));
    }
    (docData.attachments || []).forEach((att, idx) => {
      out.push('');
      out.push('----------------------------------------------------------------');
      out.push(
        `LAMPIRAN${(docData.attachments || []).length > 1 ? ` ${idx + 1}` : ''} ${docData.documentHeading}`
      );
      out.push(att.headingTitle.toUpperCase());
      if (att.introNote) out.push(unwrapLegalParagraphText(att.introNote));
      (att.rows || []).forEach((r) => out.push(`  ${r.label} : ${r.value}`));
      if (att.freeBodyText) out.push(unwrapLegalParagraphText(att.freeBodyText));
      if (Array.isArray(att.tables) && att.tables.length > 0) {
        out.push(...formatLegalTablesAsPlainText(att.tables));
      }
    });
    return out.join('\n').trim();
  }
  if (docData.structureMode === 'TEKS_ASLI') {
    return docData.summaryNote || '';
  }

  const hasStructuredContent =
    (docData.chapters?.length || 0) > 0 || (docData.dictums?.length || 0) > 0;
  if (!hasStructuredContent && docData.convertedPlainText?.trim()) {
    return docData.convertedPlainText.replace(/\s+$/, '');
  }

  const lines: string[] = [];
  if (docData.kopLine1) lines.push(docData.kopLine1.toUpperCase());
  if (docData.kopLine2) lines.push(docData.kopLine2.toUpperCase());
  if (docData.kopAddress) lines.push(docData.kopAddress);
  if (docData.kopCity) lines.push(docData.kopCity.toUpperCase());
  lines.push('================================================================');
  lines.push('');
  lines.push(docData.documentHeading.toUpperCase());
  lines.push(docData.institutionTitleLine.toUpperCase());
  lines.push(docData.numberLineDisplay.toUpperCase());
  lines.push('');
  lines.push('TENTANG');
  lines.push(docData.titleSubject.toUpperCase());
  lines.push('');
  lines.push(docData.enactingOfficerHeading.toUpperCase());
  lines.push('');

  if (docData.menimbang?.length || docData.menimbangTables?.length) {
    lines.push('Menimbang :');
    (docData.menimbang || []).forEach((m, idx) => {
      lines.push(`  ${String.fromCharCode(97 + idx)}. ${unwrapLegalParagraphText(m)}`);
    });
    if (Array.isArray(docData.menimbangTables) && docData.menimbangTables.length > 0) {
      lines.push(...formatLegalTablesAsPlainText(docData.menimbangTables));
    }
    lines.push('');
  }

  if (docData.mengingat?.length || docData.mengingatTables?.length) {
    lines.push('Mengingat :');
    (docData.mengingat || []).forEach((m, idx) => {
      lines.push(`  ${idx + 1}. ${unwrapLegalParagraphText(m)}`);
    });
    if (Array.isArray(docData.mengingatTables) && docData.mengingatTables.length > 0) {
      lines.push(...formatLegalTablesAsPlainText(docData.mengingatTables));
    }
    lines.push('');
  }

  if (docData.memperhatikan?.length || docData.memperhatikanTables?.length) {
    lines.push('Memperhatikan :');
    (docData.memperhatikan || []).forEach((m, idx) => {
      lines.push(`  ${idx + 1}. ${unwrapLegalParagraphText(m)}`);
    });
    if (Array.isArray(docData.memperhatikanTables) && docData.memperhatikanTables.length > 0) {
      lines.push(...formatLegalTablesAsPlainText(docData.memperhatikanTables));
    }
    lines.push('');
  }

  lines.push('MEMUTUSKAN:');
  lines.push(`Menetapkan : ${docData.menetapkanText.toUpperCase()}`);
  if (Array.isArray(docData.menetapkanTables) && docData.menetapkanTables.length > 0) {
    lines.push(...formatLegalTablesAsPlainText(docData.menetapkanTables));
  }
  lines.push('');

  if (docData.structureMode === 'BAB_PASAL') {
    (docData.chapters || []).forEach((bab) => {
      lines.push(`BAB ${bab.babNumber}`);
      lines.push(bab.babTitle.toUpperCase());
      if (bab.bagianLabel) lines.push(bab.bagianLabel);
      lines.push('');
      (bab.pasals || []).forEach((p) => {
        lines.push(`Pasal ${p.pasalNumber}${p.pasalTitle ? ` — ${p.pasalTitle}` : ''}`);
        lines.push(unwrapLegalParagraphText(p.bodyText));
        if (Array.isArray(p.tables) && p.tables.length > 0) {
          lines.push(...formatLegalTablesAsPlainText(p.tables));
        }
        lines.push('');
      });
    });
  } else {
    (docData.dictums || []).forEach((d) => {
      lines.push(
        `${d.label.toUpperCase()} : ${d.title ? `${d.title}\n` : ''}${unwrapLegalParagraphText(d.bodyText)}`
      );
      if (Array.isArray(d.tables) && d.tables.length > 0) {
        lines.push(...formatLegalTablesAsPlainText(d.tables));
      }
      lines.push('');
    });
  }

  lines.push(`Ditetapkan di ${docData.closingLocation}`);
  lines.push(`pada tanggal ${docData.closingDateText}`);
  lines.push(docData.signerPositionLabel.toUpperCase());
  lines.push(docData.signerName.toUpperCase());
  if (docData.signerNip) lines.push(`NIP. ${docData.signerNip}`);

  (docData.attachments || []).forEach((att, idx) => {
    lines.push('');
    lines.push('----------------------------------------------------------------');
    lines.push(
      `LAMPIRAN${(docData.attachments || []).length > 1 ? ` ${idx + 1}` : ''} ${docData.documentHeading} ${docData.institutionTitleLine}`
    );
    lines.push(att.headingTitle.toUpperCase());
    if (att.introNote) lines.push(unwrapLegalParagraphText(att.introNote));
    (att.rows || []).forEach((r) => {
      lines.push(`  ${r.label} : ${r.value}`);
    });
    if (att.freeBodyText) lines.push(unwrapLegalParagraphText(att.freeBodyText));
    if (Array.isArray(att.tables) && att.tables.length > 0) {
      lines.push(...formatLegalTablesAsPlainText(att.tables));
    }
  });

  return lines.join('\n').trim();
}

export async function saveLegalProduct(docData: LegalProductDocument): Promise<void> {
  const path = `legal_products/${docData.id}`;
  try {
    const safeConvertedPlainText =
      typeof docData.convertedPlainText === 'string' && docData.convertedPlainText.trim()
        ? docData.convertedPlainText.replace(/\s+$/, '').slice(0, 350_000)
        : undefined;
    const { linkedSop: _omitLinkedSop, ...persistableDoc } = docData;
    void _omitLinkedSop;
    const cleanPayload = stripUndefined({
      ...persistableDoc,
      convertedPlainText: safeConvertedPlainText,
      updatedAt: new Date().toISOString(),
    });
    await setDoc(doc(db, 'legal_products', docData.id), cleanPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateLegalProductStatus(
  item: LegalProductDocument,
  newStatus: LegalProductStatus,
  actorName: string
): Promise<void> {
  const nowIso = new Date().toISOString();
  const updated: LegalProductDocument = {
    ...item,
    status: newStatus,
    updatedBy: actorName,
    updatedAt: nowIso,
    ...(newStatus === 'Berlaku / Disahkan' ? { approvedAt: nowIso } : {}),
  };
  await saveLegalProduct(updated);
}

export async function deleteLegalProduct(docId: string): Promise<void> {
  const path = `legal_products/${docId}`;
  try {
    await deleteDoc(doc(db, 'legal_products', docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function duplicateLegalProduct(
  source: LegalProductDocument,
  actorName: string,
  actorRole: string,
  existingCount: number
): Promise<LegalProductDocument> {
  const nowIso = new Date().toISOString();
  const seq = String(existingCount + 1).padStart(2, '0');
  const clone: LegalProductDocument = {
    ...source,
    id: `legal-${Date.now()}`,
    docNumber: `${source.docNumber}-SALINAN-${seq}`,
    numberLineDisplay: `${source.numberLineDisplay} (SALINAN)`,
    status: 'Draft',
    createdBy: actorName,
    createdByRole: actorRole,
    createdAt: nowIso,
    updatedBy: actorName,
    updatedAt: nowIso,
  };
  await saveLegalProduct(clone);
  return clone;
}

export async function seedOfficialLegalProductPresets(
  actorName: string
): Promise<{ created: number; skipped: number }> {
  const path = 'legal_products';
  try {
    const existingSnap = await getDocs(collection(db, 'legal_products'));
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const presets = buildOfficialLegalProductPresets(actorName);

    const batch = writeBatch(db);
    let created = 0;
    let skipped = 0;

    for (const preset of presets) {
      if (existingIds.has(preset.id)) {
        skipped += 1;
        continue;
      }
      batch.set(doc(db, 'legal_products', preset.id), stripUndefined(preset));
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
