import {
  EvkinBab1Data,
  EvkinBab2Data,
  EvkinCoverAndLetter,
} from '../types/evkin';

export function buildEvkin2025Cover(
  year: number,
  periodLabel: string
): EvkinCoverAndLetter {
  const reportYear = year >= 2025 ? year + 1 : new Date().getFullYear();
  return {
    institutionHeader: 'PERUSAHAAN UMUM DAERAH AIR MINUM TIRTA SAIYO',
    institutionSubHeader: 'KABUPATEN PASAMAN',
    spiUnitName: 'SATUAN PENGAWASAN INTERN (SPI)',
    addressLine:
      'Jalan Pemandian Puti Sangka Bulan No. 12, Lubuk Sikaping, Kabupaten Pasaman, Sumatera Barat',
    contactLine:
      'Telp. (0753) 20463 | Email: spi@tirtasaiyo.co.id / pdampasaman@yahoo.co.id | Website: https://pdampasaman.co.id/',
    reportTitle:
      'LAPORAN HASIL EVALUASI KINERJA (LHP EVKIN SPI)\nPENYELENGGARAAN SPAM PERPIPAAN PERKOTAAN',
    reportSubtitle: `PERUMDA AIR MINUM TIRTA SAIYO KABUPATEN PASAMAN\n${periodLabel.toUpperCase()}`,
    reportNumber: `LAP-EVKIN/001/SPI-TS/${reportYear}`,
    reportDate: `${reportYear}-09-09`,
    attachmentNote: '19 (sembilan belas) set lampiran kertas kerja',
    recipientLine:
      'Yth. Direktur Perusahaan Umum Daerah Air Minum Tirta Saiyo Kabupaten Pasaman\ndi Lubuk Sikaping',
    letterIntro: `Laporan Hasil Evaluasi Kinerja (EVKIN) Penyelenggaraan Sistem Penyediaan Air Minum (SPAM) Perpipaan Perkotaan Perumda Air Minum Tirta Saiyo Kabupaten Pasaman ${periodLabel} oleh Satuan Pengawasan Intern (SPI), kami sajikan dengan susunan sebagai berikut:`,
    signerTitle: 'Kepala Satuan Pengawasan Intern (SPI)',
    signerName: 'Jecky Frieska',
    signerNip: 'NIP. 19860512 201201 1 001',
    reviewerName: 'Kepala Satuan Pengawasan Intern (SPI)',
    teamLeaderName: 'Dean Gusti Wiyono, S.H.',
    teamMembers: 'Olivilia Zarsi, A.Md.Stat; Tim Auditor Intern SPI',
    assignmentLetterNumber: `ST-EVKIN/001/SPI-TS/${reportYear}`,
    assignmentLetterDate: `${reportYear}-05-04`,
    extensionLetterNumber: `ST-EVKIN/002/SPI-TS/${reportYear}`,
    extensionLetterDate: `${reportYear}-06-29`,
  };
}

export function buildEvkin2025Bab1(periodLabel: string): EvkinBab1Data {
  return {
    introParagraph: `Berdasarkan hasil Evaluasi Kinerja (EVKIN) Penyelenggaraan SPAM Perpipaan Perkotaan BUMD Air Minum ${periodLabel} yang dilaksanakan oleh Satuan Pengawasan Intern (SPI), secara umum dapat disimpulkan bahwa Perumda Air Minum Tirta Saiyo Kabupaten Pasaman telah mampu menyelenggarakan sistem penyediaan air minum perpipaan perkotaan bagi masyarakat Kabupaten Pasaman dengan cukup baik, walaupun masih terdapat sejumlah indikator kinerja yang belum mencapai target. Poin-poin penting yang dapat disimpulkan antara lain:`,
    simpulanPoints: [
      {
        no: 1,
        title: 'Capaian Target Kegiatan Prioritas Nasional Penyediaan Akses Air Minum',
        content:
          'Pada tahun 2025, capaian rumah tangga yang memiliki akses terhadap air minum jaringan perpipaan pada Kabupaten Pasaman sebanyak 14.999 RT, atau 81,73% dari target RKAP 2025 sebanyak 18.352 RT. Perumda belum menetapkan target akses air minum aman, dan belum sepenuhnya siap mendukung pencapaian target nasional 100% akses air minum aman.\nKinerja Perumda dinilai "Sehat" dengan kriteria KemenPUPR/BPPSPAM (skor 3,18), mengalami kenaikan dari tahun 2024 (skor 2,87). Kinerja Perumda berdasarkan Kepmendagri Nomor 47 Tahun 1999 juga mengalami kenaikan dari tahun 2024 sebesar 56,28 menjadi 57,13 (klasifikasi "Cukup") di tahun 2025. Hal ini terlihat dari rendahnya cakupan pelayanan, beberapa unit SPAM yang tidak memiliki water meter atau rusak, kualitas air yang belum memenuhi standar air minum, tingkat kehilangan air (NRW) produksi yang masih tinggi, serta kondisi keuangan perusahaan yang masih mengalami kerugian.',
      },
      {
        no: 2,
        title: 'Capaian Target Proyek Prioritas Nasional Penyediaan Akses Air Minum',
        content:
          'Dari 12 (dua belas) indikator proyek prioritas nasional penyediaan akses air minum (RPJMN 2025-2029) yang ditargetkan kepada Pemerintah Kabupaten Pasaman, sebanyak 3 (tiga) indikator telah mencapai 100%, yaitu Persentase NRW (distribusi) PDAM, Persentase BUMD Air Minum Berkinerja Sehat, dan BUMD Air Minum dengan Tarif FCR. Selain itu indikator Persentase Akses Air Minum Jaringan Perpipaan Kabupaten Pasaman hampir memenuhi target (93,33%). Sedangkan 8 (delapan) indikator yang belum memiliki target dan capaian yaitu Akses Rumah Tangga Perkotaan terhadap Air Siap Minum Perpipaan, Kabupaten/Kota dengan Kualitas Air Minum Memenuhi Syarat, Sarana Air Minum Memenuhi Syarat, Jakstra SPAM, RISPAM Termutakhirkan, Dokumen RPAM, Kapasitas SPAM Terbangun, dan Penyelarasan NSPK.',
      },
      {
        no: 3,
        title: 'Penyelenggaraan SPAM Jaringan Perpipaan Perkotaan',
        content:
          'a. Unit Air Baku: Memiliki 21 lokasi sumber air baku dengan potensi kapasitas 4.625 L/dtk yang baru termanfaatkan sebesar 314 L/dtk dan belum seluruhnya memiliki SIPA/SIPSDA (baru 1 SIPA terbit pada Batang Sontang per awal 2026). Baku Mutu Air Baku sesuai amanat PP 22/2021 belum ditetapkan Pemerintah Daerah.\n' +
          'b. Unit Produksi: Dari 10 unit SPAM dengan kapasitas terpasang 9.902.304 m³, sebanyak 354.741 m³ (3,58%) tidak dapat dimanfaatkan karena penurunan debit dan 1.510.877 m³ (15,26%) merupakan kapasitas menganggur (idle), sehingga volume produksi riil mencapai 8.036.686 m³ (81,16%), naik 4,40% dibanding tahun 2024 (76,76%).\n' +
          'c. Unit Distribusi: Pengaliran sepenuhnya menggunakan sistem gravitasi melalui pipa distribusi induk 98.831 m dan pipa distribusi bagi 312.050 m dengan 18 unit reservoir (kapasitas 3.340 m³). Volume air hilang (NRW) produksi sebesar 2.254.395 m³ (28,05%), terutama akibat luapan Broncaptering & Reservoir. Volume distribusi sebesar 5.782.291 m³ dengan air terjual 4.204.381 m³, menghasilkan NRW distribusi sebesar 1.577.910 m³ (27,29%), didominasi kebocoran jaringan transmisi & distribusi sebesar 1.109.648,40 m³ (70,32%).\n' +
          'd. Unit Pelayanan: Melayani 26.908 pelanggan (26.078 domestik; 830 non-domestik) dengan cakupan administratif 27,21% dan cakupan teknis 30,33%. Kualitas air belum memenuhi syarat air minum (Permenkes 2/2023), konsumsi RT 16,18 m³/bulan, kontinuitas 23,70 jam/hari, keterjangkauan tarif terpenuhi, dan tekanan ≥0,7 bar mencapai 92,40% pelanggan.',
      },
      {
        no: 4,
        title: 'Penyusunan dan Pelaksanaan Rencana Kerja dan Anggaran (RKA) BUMD Air Minum',
        content:
          'Perumda Air Minum Tirta Saiyo Kabupaten Pasaman telah menyusun Rencana Kerja dan Anggaran (RKA) serta RKA Perubahan Tahun 2025 sesuai Permendagri Nomor 118 Tahun 2018, telah ditandatangani bersama oleh Direksi dan Dewan Pengawas serta disahkan oleh Bupati Pasaman. Realisasi pendapatan operasi mencapai Rp15.990.635.319,00 (5,98% di bawah anggaran Rp17.006.880.600,00), sedangkan realisasi beban operasi mencapai Rp18.030.585.946,56 (0,19% di bawah anggaran Rp18.064.420.602,00).',
      },
      {
        no: 5,
        title: 'Penyertaan Modal, Subsidi, dan Hibah Pemerintah Daerah',
        content:
          'Pada Tahun Buku 2025 tidak terdapat tambahan penyertaan modal, subsidi, maupun hibah dari Pemerintah Kabupaten Pasaman. Nilai kumulatif penyertaan modal dan hibah daerah sebesar Rp45.019.855.454,00 (terdiri dari Penyertaan Modal Rp44.506.642.473,00 dan Hibah Rp513.212.981,00) dari rencana penyertaan modal sebesar Rp66.526.642.473,00 atau 67,67% sesuai Perda Kabupaten Pasaman Nomor 8 Tahun 2021.',
      },
      {
        no: 6,
        title: 'Bantuan Pemerintah yang Belum Ditetapkan Statusnya (BPYBDS)',
        content:
          'Tidak terdapat penambahan nilai Bantuan Pemerintah yang Belum Ditetapkan Statusnya (BPYBDS) pada tahun 2025 sehingga nilainya tetap sebesar Rp35.580.961.248,00 (25 paket aset tercatat On Balance Sheet dan seluruhnya dimanfaatkan) serta telah memberikan kontribusi operasional bagi perusahaan.',
      },
      {
        no: 7,
        title: 'Kontribusi Fiskal/Laba kepada Pemerintah Pusat dan Pemerintah Daerah',
        content:
          'Tahun 2025 Perumda Air Minum Tirta Saiyo telah memberikan kontribusi fiskal kepada Pemerintah Pusat (PPh) sebesar Rp82.394.693,00 dan kepada Pemerintah Daerah (Pajak Air Permukaan, PBB, dan Retribusi) sebesar Rp46.198.958,00 (total Rp128.593.651,00). Namun perusahaan belum mampu menyetorkan bagian laba bersih (dividen) kepada Pemerintah Daerah karena kondisi keuangan masih merugi sebesar Rp2.194.377.265,00.',
      },
      {
        no: 8,
        title: 'Kerja Sama Penyelenggaraan SPAM',
        content:
          'Perusahaan melaksanakan Kerja Sama Operasi (KSO) dengan BPSPAMS Jorong Sei Raya Nagari Padang Matinggi Kecamatan Rao dan BUMNAG Talago Saiyo Nagari Tanjuang Baringin Selatan Kecamatan Lubuk Sikaping terkait pemakaian air PDAM sebagai sumber air baku (tapping) dalam program PAMSIMAS berbasis pembacaan Water Meter.',
      },
      {
        no: 9,
        title: 'Pengelolaan Aset dan Penyelesaian Utang kepada Pemerintah Pusat',
        content:
          'Perumda Air Minum Tirta Saiyo telah menetapkan Kebijakan Pengelolaan Aset melalui SK Direktur Nomor 75A/KPTS/P-TIRTA SAIYO/PAS/2025 tanggal 4 Agustus 2025 dan telah menerapkan sistem Geographic Information System (GIS) terintegrasi SAS Planet. Sampai akhir 2025 perusahaan tidak memiliki utang kepada Pemerintah Pusat (saldo Rp0,00).',
      },
      {
        no: 10,
        title: 'Hal-Hal Lainnya yang Perlu Mendapat Perhatian',
        content:
          'a. Tata Kelola, Manajemen Risiko, Kepatuhan, dan SPI: Pedoman GCG dan Kebijakan MR masih dalam penyusunan serta belum dilakukan penilaian implementasi GCG/MR maupun self-assessment kapabilitas SPI.\n' +
          'b. Fraud dan Going Concern: Belum dilakukan identifikasi risiko fraud secara menyeluruh dan tidak terdapat kasus penyidikan APH; namun skor Springate tahun 2025 sebesar -6,026 (< 0,862) mengindikasikan tekanan keberlangsungan usaha (going concern negatif) akibat kerugian berulang.\n' +
          'c. Peristiwa Penting: Jabatan Dewan Pengawas masih kosong sejak pemberhentian melalui SK Bupati Pasaman Nomor 188.45/201/BUP-PAS/2024 tanggal 16 Mei 2024.\n' +
          'd. Tindak Lanjut Rekomendasi: Dari 15 rekomendasi evaluasi tahun 2024, sebanyak 10 rekomendasi telah ditindaklanjuti (66,67%), 1 sebagian, dan 4 belum ditindaklanjuti.',
      },
    ],
    rekomendasiIntro:
      'Terhadap permasalahan yang telah diuraikan, Satuan Pengawasan Intern (SPI) merekomendasikan kepada Direktur Perumda Air Minum Tirta Saiyo Kabupaten Pasaman agar mempertahankan kinerja BUMD Air Minum berkinerja "Sehat" berdasarkan indikator Kementerian PUPR/BPPSPAM dan meningkatkan kinerja berdasarkan indikator Kepmendagri Nomor 47 Tahun 1999 agar mencapai klasifikasi "Baik", melalui langkah strategis sebagai berikut:',
    rekomendasiItems: [
      {
        id: 'rec-evkin-1',
        no: 1,
        targetParty: 'Direktur, Kabag Umum & Keuangan, Kabag Hublang, dan Kabag Teknik',
        description:
          'Meningkatkan pendapatan, profitabilitas, dan memperbaiki skor Going Concern (Springate) Perumda Air Minum Tirta Saiyo Kabupaten Pasaman melalui program terpadu:',
        subItems: [
          'Melakukan usaha peningkatan pendapatan, efisiensi biaya operasional, dan keberlangsungan pelayanan air minum.',
          'Memperluas cakupan pelayanan melalui penambahan sambungan rumah (SR) secara bertahap berdasarkan potensi permintaan dan kemampuan pendanaan perusahaan.',
          'Mengoptimalisasi kapasitas produksi yang masih menganggur (idle 1.510.877 m³) serta mengurangi kehilangan air produksi (luapan Broncaptering dan Reservoir).',
          'Menurunkan NRW distribusi dari 27,29% menuju ≤25% melalui pemantauan rutin dan penggantian jaringan transmisi/distribusi yang bocor, uji akurasi/peneraan meter berkala, serta penggantian meter pelanggan yang rusak, tua, atau terbaca negatif.',
        ],
        legalRef: 'PP 54/2017; Permendagri 118/2018; Kepmendagri 47/1999',
        targetTimeline: 'Triwulan IV Tahun Berjalan',
      },
      {
        id: 'rec-evkin-2',
        no: 2,
        targetParty: 'Direktur & Kepala Bagian Teknik',
        description:
          'Mengusulkan penetapan Baku Mutu Air Baku kepada Pemerintah Kabupaten Pasaman serta memperluas pengujian kualitas air eksternal bersama Dinas Kesehatan guna memenuhi standar air minum Permenkes Nomor 2 Tahun 2023.',
        legalRef: 'PP 22/2021 Pasal 113; Permenkes Nomor 2 Tahun 2023',
        targetTimeline: 'Semester I Tahun Berikutnya',
      },
      {
        id: 'rec-evkin-3',
        no: 3,
        targetParty: 'Direktur & Bagian Perencanaan',
        description:
          'Berkoordinasi secara intensif dengan Pemerintah Kabupaten Pasaman untuk mendapatkan pengesahan dokumen Rencana Induk SPAM (RISPAM), Jakstra SPAM, serta menyusun dokumen Rencana Pengamanan Air Minum (RPAM).',
        legalRef: 'PP 122/2015; Perpres 12/2025 (RPJMN 2025-2029)',
        targetTimeline: 'Semester I Tahun Berikutnya',
      },
      {
        id: 'rec-evkin-4',
        no: 4,
        targetParty: 'Kepala Bagian Teknik & Seluruh Kepala Unit',
        description:
          'Memasang atau memperbaiki seluruh water meter induk pada 18 unit reservoir dan setiap titik sumber/produksi/distribusi serta menegakkan SOP pencatatan produksi dan distribusi harian.',
        legalRef: 'Permen PUPR 27/2016; SOP Pengelolaan Produksi & Distribusi',
        targetTimeline: 'Maks. 6 Bulan',
      },
      {
        id: 'rec-evkin-5',
        no: 5,
        targetParty: 'Direktur & Tim Perizinan Sumber Air Baku',
        description:
          'Melakukan pemantauan dan melengkapi seluruh persyaratan administratif maupun teknis atas permohonan SIPA/SIPSDA untuk 20 (dua puluh) sumber air baku lainnya hingga izin terbit seluruhnya.',
        legalRef: 'UU 17/2019; Permen PUPR 2/2024; Permen PUPR 3/2023',
        targetTimeline: 'Berkelanjutan s.d. Izin Terbit',
      },
      {
        id: 'rec-evkin-6',
        no: 6,
        targetParty: 'Direktur, Tim GCG, Satgas MR, dan Kepala SPI',
        description:
          'Menyelesaikan pengesahan Pedoman GCG, Kebijakan Manajemen Risiko, Piagam Audit Intern (IAC), dan penilaian risiko fraud, serta mendorong pengisian jabatan Dewan Pengawas kepada KPM/Bupati Pasaman.',
        legalRef: 'PP 54/2017; PP 60/2008 (SPIP); Permendagri 23/2024',
        targetTimeline: 'Triwulan II Tahun Berikutnya',
      },
    ],
    rekomendasiClosing:
      'Upaya perbaikan di atas diharapkan dapat menciptakan tata kelola dan kinerja perusahaan yang semakin sehat, akuntabel, dan berkelanjutan sehingga mampu mempercepat terwujudnya Visi dan Misi Pemerintah Daerah Kabupaten Pasaman dalam penyediaan layanan air minum prima bagi masyarakat.',
  };
}

export function buildEvkin2025Bab2(year: number): EvkinBab2Data {
  const y = year || 2025;
  return {
    dasarEvaluasi: [
      'Undang-Undang Nomor 23 Tahun 2014 tentang Pemerintahan Daerah sebagaimana telah diubah terakhir dengan UU Nomor 6 Tahun 2023 tentang Cipta Kerja.',
      'Undang-Undang Nomor 17 Tahun 2019 tentang Sumber Daya Air.',
      'Peraturan Pemerintah Nomor 60 Tahun 2008 tentang Sistem Pengendalian Intern Pemerintah (SPIP).',
      'Peraturan Pemerintah Nomor 122 Tahun 2015 tentang Sistem Penyediaan Air Minum.',
      'Peraturan Pemerintah Nomor 54 Tahun 2017 tentang Badan Usaha Milik Daerah.',
      'Peraturan Pemerintah Nomor 22 Tahun 2021 tentang Penyelenggaraan Perlindungan dan Pengelolaan Lingkungan Hidup.',
      'Peraturan Pemerintah Nomor 30 Tahun 2024 tentang Pengelolaan Sumber Daya Air.',
      'Peraturan Presiden Nomor 12 Tahun 2025 tentang Rencana Pembangunan Jangka Menengah Nasional (RPJMN) Tahun 2025–2029.',
      'Instruksi Presiden Republik Indonesia Nomor 1 Tahun 2024 tentang Percepatan Penyediaan Air Minum dan Layanan Pengelolaan Air Limbah Domestik.',
      'Peraturan Menteri Kesehatan Nomor 2 Tahun 2023 tentang Peraturan Pelaksanaan PP Nomor 66 Tahun 2014 tentang Kesehatan Lingkungan.',
      'Peraturan Menteri Dalam Negeri Nomor 71 Tahun 2016 sebagaimana diubah dengan Permendagri Nomor 21 Tahun 2020 tentang Perhitungan dan Penetapan Tarif Air Minum.',
      'Peraturan Menteri Dalam Negeri Nomor 118 Tahun 2018 tentang Rencana Bisnis, RKA, Kerja Sama, Pelaporan dan Evaluasi BUMD.',
      'Peraturan Menteri Dalam Negeri Nomor 23 Tahun 2024 tentang Organ dan Kepegawaian BUMD Air Minum.',
      'Peraturan Menteri PUPR Nomor 27/PRT/M/2016 tentang Penyelenggaraan Sistem Penyediaan Air Minum dan Permen PUPR Nomor 29/PRT/M/2018 tentang SPM PUPR.',
      'Keputusan Menteri Dalam Negeri Nomor 47 Tahun 1999 tentang Pedoman Penilaian Kinerja Perusahaan Daerah Air Minum.',
      'Keputusan Ketua BPPSPAM Nomor 002/KPTS/K-6/IV/2010 tentang Buku Petunjuk Teknis Penilaian Kinerja PDAM (Indikator KemenPUPR).',
      'Peraturan Daerah Kabupaten Pasaman Nomor 2 Tahun 2021 tentang Perusahaan Umum Daerah Air Minum Tirta Saiyo.',
      'Peraturan Daerah Kabupaten Pasaman Nomor 8 Tahun 2021 tentang Penyertaan Modal Pemerintah Daerah kepada Perumda Air Minum Tirta Saiyo.',
      'Program Kerja Pengawasan Tahunan (PKPT) dan Surat Perintah Tugas Evaluasi Kinerja Satuan Pengawasan Intern (SPI) Perumda Air Minum Tirta Saiyo Kabupaten Pasaman.',
    ],
    tujuanEvaluasi: [
      'Menilai capaian indikator Kegiatan Prioritas dan Proyek Prioritas terkait penyelenggaraan SPAM yang dikelola BUMD Air Minum pada RPJMN 2025–2029.',
      'Memenuhi Agenda Prioritas Pengawasan Intern (PKPT) terkait Evaluasi Kinerja Penyelenggaraan SPAM Perpipaan Perkotaan.',
      'Mengidentifikasi permasalahan/mode kegagalan serta menganalisis dampaknya pada aspek keuangan, pelayanan, operasional, SDM, dan administrasi.',
      'Berkontribusi dalam perbaikan tata kelola (GCG), manajemen risiko (MR), dan sistem pengendalian intern (SPIP) dalam bentuk rekomendasi perbaikan yang terukur.',
    ],
    ruangLingkupIntro:
      'Ruang lingkup Evaluasi Kinerja Penyelenggaraan SPAM Perpipaan Perkotaan oleh Satuan Pengawasan Intern (SPI) meliputi aspek kelembagaan, kebijakan, implementasi kebijakan, kinerja keuangan dan operasional, serta capaian pelayanan pada seluruh unit kerja Perumda Air Minum Tirta Saiyo Kabupaten Pasaman.',
    sasaranEvaluasi: [
      'Mengukur tingkat kesehatan BUMD Air Minum berdasarkan indikator KemenPUPR/BPPSPAM dan Kepmendagri Nomor 47 Tahun 1999.',
      'Melakukan reviu atas penyusunan dan pelaksanaan Corporate Plan/Rencana Bisnis, RKAP, dan RPAM.',
      'Menilai penyelesaian utang kepada Pemerintah Pusat.',
      'Mengidentifikasi penyertaan modal, subsidi, dan hibah Pemerintah Daerah serta status BPYBDS.',
      'Mengidentifikasi kontribusi fiskal/laba kepada Pemerintah Pusat dan Pemerintah Daerah.',
      'Menilai pencapaian cakupan pelayanan administratif & teknis, 4K (Kualitas, Kuantitas, Kontinuitas, Keterjangkauan), FCR, dan efektivitas penagihan.',
      'Menilai ketersediaan, perizinan (SIPA/SIPSDA), dan baku mutu air baku, kapasitas & efisiensi produksi, sistem distribusi & reservoir, tekanan air, dan NRW.',
      'Menilai kebijakan pengelolaan aset, kerja sama SPAM dengan pihak lain, penerapan GCG, Manajemen Risiko, kapabilitas SPI, risiko fraud, going concern (Springate), peristiwa penting, serta tindak lanjut rekomendasi tahun sebelumnya.',
    ],
    metodologiEvaluasi:
      'Evaluasi Kinerja dilaksanakan oleh Satuan Pengawasan Intern (SPI) melalui reviu dokumen keuangan dan operasional, rekonsiliasi data lintas sistem aplikasi SPI SMART, wawancara dengan manajemen/kepala bagian/kepala unit, serta observasi lapangan pada instalasi air baku, IPA, dan reservoir dengan berpedoman pada Standar Audit Intern Pemerintah Indonesia (AAIPI), GIAS 2024, dan metodologi penilaian kinerja BUMD Air Minum.',
    infoUmum: {
      ringkasSpamKabupaten:
        'Jumlah penduduk wilayah administratif Kabupaten Pasaman tahun 2025 sebanyak 317.415 jiwa. Penduduk yang memperoleh akses air minum perpipaan Perumda sebanyak 86.380 jiwa (27,21% administratif) dengan cakupan wilayah teknis sebesar 30,33% (86.154 jiwa dari 284.054 jiwa pada 9 kecamatan terlayani; 3 kecamatan yaitu Rao Utara, Mapat Tunggul, dan Mapat Tunggul Selatan belum terlayani). Total kapasitas air baku termanfaatkan sebesar 9.902.304 m³/tahun (314 L/dtk) untuk melayani 26.908 pelanggan.',
      pendirian:
        'Perusahaan Umum Daerah (Perumda) Air Minum Tirta Saiyo Kabupaten Pasaman didirikan berdasarkan Perda Tingkat II Pasaman Nomor 6 Tahun 1989 tanggal 21 Agustus 1989, diubah dengan Perda Nomor 7 Tahun 2012, dan disesuaikan bentuk badan hukumnya berdasarkan PP Nomor 54 Tahun 2017 melalui Perda Kabupaten Pasaman Nomor 2 Tahun 2021 tanggal 12 Maret 2021.',
      namaBumd: 'Perumda Air Minum Tirta Saiyo Kabupaten Pasaman',
      alamat: 'Jalan Pemandian Puti Sangka Bulan No. 12, Lubuk Sikaping, Kabupaten Pasaman',
      telepon: 'Telp. (0753) 20463',
      email: 'pdampasaman@yahoo.co.id',
      website: 'https://pdampasaman.co.id/',
      visi: 'Terpenuhinya Kebutuhan Masyarakat akan Air Bersih yang Berkelanjutan Menuju Pelayanan Prima.',
      misi: [
        'Mengembangkan usaha dalam rangka meningkatkan pelayanan masyarakat.',
        'Mengoptimalkan cakupan pelayanan air bersih kepada masyarakat.',
        'Meningkatkan kualitas, kuantitas dan kontinuitas dalam rangka memenuhi kebutuhan masyarakat sesuai standar kesehatan.',
        'Menciptakan laba usaha dalam rangka kesinambungan perusahaan yang berorientasi kepada sosial dan profit.',
      ],
      tujuanPerusahaan: [
        'Menjamin tersedianya pelayanan air minum untuk memenuhi hak masyarakat guna meningkatkan derajat kesehatan masyarakat;',
        'Meningkatkan pelayanan air minum yang berkualitas dengan harga terjangkau kepada masyarakat di daerah;',
        'Mewujudkan penyelenggaraan air minum yang efektif dan efisien untuk memperluas cakupan pelayanan air minum;',
        'Mewujudkan pengelolaan perusahaan daerah yang efektif, efisien, akuntabel dan profesional; dan',
        'Meningkatkan pendapatan asli daerah (PAD).',
      ],
      fungsiPerusahaan:
        'Memberikan pelayanan air minum kepada masyarakat melalui penyelenggaraan SPAM jaringan perpipaan dan/atau bukan jaringan perpipaan di Kabupaten Pasaman dan sekitarnya.',
      susunanOrganisasi:
        'Struktur Organisasi ditetapkan berdasarkan SK Bupati Pasaman Nomor 9 Tahun 1998 yang disempurnakan dengan SK Direktur Nomor 154/KPTS/PDAM-PAS/2017 serta disesuaikan melalui Peraturan Direktur Nomor 1/P-TIRTA SAIYO/II/2026 tentang SOTK Perumda Air Minum Tirta Saiyo.',
      dewanPengawas:
        'Sampai dengan berakhirnya evaluasi, jabatan Dewan Pengawas masih kosong setelah pemberhentian Dewan Pengawas periode 2022–2026 melalui SK Bupati Pasaman Nomor 188.45/201/BUP-PAS/2024 tanggal 16 Mei 2024.',
      direksi:
        'Direktur Perumda Air Minum Tirta Saiyo Kabupaten Pasaman ditetapkan berdasarkan Keputusan KPM Nomor K.2/KPM/P-TIRTA SAIYO/VIII/2024 untuk periode 2024–2029.',
      sotkRows: [
        { id: 'sotk-1', sotk: 'Direktur', tetap: 0, tidakTetap: 1, teknis: 0, nonTeknis: 1 },
        { id: 'sotk-2', sotk: 'Bagian Administrasi Umum dan Keuangan', tetap: 12, tidakTetap: 1, teknis: 0, nonTeknis: 13 },
        { id: 'sotk-3', sotk: 'Bagian Hubungan Langganan', tetap: 35, tidakTetap: 9, teknis: 0, nonTeknis: 44 },
        { id: 'sotk-4', sotk: 'Bagian Teknik', tetap: 37, tidakTetap: 6, teknis: 43, nonTeknis: 0 },
        { id: 'sotk-5', sotk: 'Satuan Pengawasan Intern (SPI)', tetap: 2, tidakTetap: 0, teknis: 0, nonTeknis: 2 },
      ],
      keberadaanSpi:
        'Keberadaan dan kedudukan Satuan Pengawasan Intern (SPI) diakomodasi dalam SK Direktur Nomor 154/KPTS/PDAM-PAS/2017 tanggal 31 Januari 2017 dengan pengangkatan personil berdasarkan SK Direktur Nomor 54/KPTS/P-TIRTA SAIYO/PAS/2023 tanggal 30 Oktober 2023.',
      laporanKeuanganNarasi:
        'Laporan Keuangan Tahun Buku 2025 Perumda Air Minum Tirta Saiyo Kabupaten Pasaman telah disusun oleh internal perusahaan dan telah diaudit oleh Auditor Independen (KAP) dengan opini "Wajar Tanpa Pengecualian" (Unqualified). Rincian Laporan Keuangan disajikan pada Lampiran 1 s.d. Lampiran 4.',
      opiniAuditor: 'Wajar Tanpa Pengecualian (Unqualified)',
    },
    hasilEvaluasi: {
      sub1Intro:
        'Pemerintah Kabupaten Pasaman telah menetapkan target Program/Kegiatan dukungan Kegiatan Prioritas Nasional Penyediaan Akses Air Minum Tahun 2025 melalui Keputusan KPM Nomor K.1/KPM/P-TIRTA SAIYO/XI/2025 tentang Pengesahan RKAP Perubahan Tahun 2025.',
      sub1RtPerpipaan:
        'Jumlah rumah tangga dengan akses air minum jaringan perpipaan yang dilayani pada tahun 2025 sebanyak 14.999 SR atau 81,73% dari target RKAP Perubahan sebesar 18.352 SR. Pada tahun 2025 telah dilakukan reklasifikasi pelanggan yang memisahkan golongan Rumah Tangga (14.999 SR) dan Niaga Kecil/Menengah (4.442 SR).',
      sub1RtAman:
        'Jumlah rumah tangga yang mendapatkan akses air minum aman melalui SPAM perpipaan perkotaan saat ini belum tersedia (0%) karena keterbatasan infrastruktur pengolahan dan reagen laboratorium sehingga kualitas air belum memenuhi seluruh parameter air minum Permenkes 2/2023.',
      sub1PuprNarasi:
        'Nilai kinerja Tahun Buku 2025 berdasarkan indikator KemenPUPR/BPPSPAM mencapai 3,18 dengan kategori "SEHAT", meningkat sebesar 0,31 dibandingkan Tahun Buku 2024 (2,87). Kenaikan utama berasal dari Aspek Keuangan (+0,05 dari Efektivitas Penagihan 69,12% menjadi 79,18%) dan Aspek Operasional (+0,26 dari peningkatan Efisiensi Produksi 81,16%, Tekanan Air 92,40%, dan Kalibrasi/Penggantian Meter 10,23%). Rincian perhitungan tersaji pada Lampiran 5.',
      sub1KepmendagriNarasi:
        'Nilai kinerja berdasarkan Kepmendagri Nomor 47 Tahun 1999 Tahun Buku 2025 mencapai 57,13 dengan klasifikasi "CUKUP", meningkat 0,85 dari tahun 2024 (56,28). Rincian: Aspek Keuangan 22,50 (30/60 × 45), Aspek Operasional 22,13 (26/47 × 40, naik 0,85 dari peningkatan kecepatan sambungan baru ≤6 hari), dan Aspek Administrasi 12,50 (30/36 × 15). Rincian perhitungan tersaji pada Lampiran 6.',
      sub2RpjmnRows: [
        { id: 'rpjmn-1', noGroup: '1', proyekPrioritas: 'Pengembangan SPAM Terintegrasi Hulu ke Hilir', indikator: 'Akses rumah tangga perkotaan terhadap air siap minum perpipaan (%)', targetNasional: '39,20', targetKabupaten: '-', realisasiKabupaten: '-', persenCapaian: '-' },
        { id: 'rpjmn-2', noGroup: '1', proyekPrioritas: 'Pengembangan SPAM Terintegrasi Hulu ke Hilir', indikator: 'Kapasitas SPAM terbangun (liter/detik)', targetNasional: '281.797', targetKabupaten: '-', realisasiKabupaten: '-', persenCapaian: '-' },
        { id: 'rpjmn-3', noGroup: '1', proyekPrioritas: 'Pengembangan SPAM Terintegrasi Hulu ke Hilir', indikator: 'Akses air minum jaringan perpipaan (%)', targetNasional: '28,20', targetKabupaten: '90%', realisasiKabupaten: '84,00%', persenCapaian: '93,33%' },
        { id: 'rpjmn-4', noGroup: '1', proyekPrioritas: 'Pengembangan SPAM Terintegrasi Hulu ke Hilir', indikator: 'Persentase Non Revenue Water (NRW) PDAM (%)', targetNasional: '32,00', targetKabupaten: '-', realisasiKabupaten: '27,29%', persenCapaian: '117,26%' },
        { id: 'rpjmn-5', noGroup: '1', proyekPrioritas: 'Pengembangan SPAM Terintegrasi Hulu ke Hilir', indikator: 'Kab/Kota dengan kualitas air minum memenuhi syarat', targetNasional: '100', targetKabupaten: '-', realisasiKabupaten: 'MSAB (Air Bersih)', persenCapaian: '-' },
        { id: 'rpjmn-6', noGroup: '1', proyekPrioritas: 'Pengembangan SPAM Terintegrasi Hulu ke Hilir', indikator: 'Kab/Kota dengan sarana air minum memenuhi syarat', targetNasional: '50', targetKabupaten: '-', realisasiKabupaten: 'MSAB (Air Bersih)', persenCapaian: '-' },
        { id: 'rpjmn-7', noGroup: '2', proyekPrioritas: 'Penguatan Tata Kelola Penyelenggaraan Air Minum & Sanitasi', indikator: 'Kepemilikan Jakstra SPAM', targetNasional: '15 Prov / 103 Kab/Kota', targetKabupaten: '-', realisasiKabupaten: 'Draft', persenCapaian: '-' },
        { id: 'rpjmn-8', noGroup: '2', proyekPrioritas: 'Penguatan Tata Kelola Penyelenggaraan Air Minum & Sanitasi', indikator: 'Kepemilikan RISPAM Termutakhirkan', targetNasional: '21 Prov / 505 Kab/Kota', targetKabupaten: '-', realisasiKabupaten: 'Belum disahkan', persenCapaian: '-' },
        { id: 'rpjmn-9', noGroup: '2', proyekPrioritas: 'Penguatan Tata Kelola Penyelenggaraan Air Minum & Sanitasi', indikator: 'Kepemilikan Dokumen RPAM', targetNasional: '394', targetKabupaten: '-', realisasiKabupaten: '-', persenCapaian: '-' },
        { id: 'rpjmn-10', noGroup: '2', proyekPrioritas: 'Penguatan Tata Kelola Penyelenggaraan Air Minum & Sanitasi', indikator: 'BUMD Air Minum berkinerja sehat', targetNasional: '100%', targetKabupaten: '-', realisasiKabupaten: 'Sehat (3,18)', persenCapaian: '100%' },
        { id: 'rpjmn-11', noGroup: '2', proyekPrioritas: 'Penguatan Tata Kelola Penyelenggaraan Air Minum & Sanitasi', indikator: 'BUMD Air Minum dengan tarif Full Cost Recovery (FCR)', targetNasional: '60%', targetKabupaten: '-', realisasiKabupaten: 'Tercapai (FCR)', persenCapaian: '100%' },
        { id: 'rpjmn-12', noGroup: '3', proyekPrioritas: 'Penyusunan & Pendampingan Pengaturan & NSPK Air Minum', indikator: 'Penyelarasan NSPK Air Minum', targetNasional: '-', targetKabupaten: '-', realisasiKabupaten: 'Belum', persenCapaian: '-' },
      ],
      sub2RpjmnNarasi:
        'Dari 12 indikator Proyek Prioritas Nasional pada Kabupaten Pasaman, 3 indikator mencapai 100% (NRW distribusi dibanding target nasional 32%, Kinerja Sehat, dan Tarif FCR), 1 indikator mendekati target (Akses air minum perpipaan 93,33%), dan 8 indikator belum ditetapkan target atau masih berstatus draft/belum disahkan (Jakstra SPAM, RISPAM 2023–2043, RPAM, dan NSPK).',
      sub2NrwCategories: [
        { id: 'nrw-1', kelompok: 'Konsumsi Resmi Tak Berekening', subKelompok: 'Konsumsi Bermeter Tak Berekening', volumeM3: 78043.6, persenNrw: 4.95 },
        { id: 'nrw-2', kelompok: 'Konsumsi Resmi Tak Berekening', subKelompok: 'Konsumsi Tak Bermeter Tak Berekening', volumeM3: 31217.44, persenNrw: 1.98 },
        { id: 'nrw-3', kelompok: 'Kehilangan Air Non Fisik (Komersial)', subKelompok: 'Konsumsi Tak Resmi', volumeM3: 31217.44, persenNrw: 1.98 },
        { id: 'nrw-4', kelompok: 'Kehilangan Air Non Fisik (Komersial)', subKelompok: 'Ketidakakuratan Meter dan Kesalahan Penanganan Data', volumeM3: 15608.72, persenNrw: 0.99 },
        { id: 'nrw-5', kelompok: 'Kehilangan Air Fisik', subKelompok: 'Kebocoran pada Transmisi dan Distribusi', volumeM3: 1109648.4, persenNrw: 70.32 },
        { id: 'nrw-6', kelompok: 'Kehilangan Air Fisik', subKelompok: 'Kebocoran pada Pipa Dinas sampai Meter Pelanggan', volumeM3: 109261.04, persenNrw: 6.92 },
        { id: 'nrw-7', kelompok: 'Kehilangan Air Fisik', subKelompok: 'Kebocoran dari Luapan pada Tangki dan Reservoir', volumeM3: 202913.36, persenNrw: 12.86 },
      ],
      sub2FcrNarasi:
        'Berdasarkan Keputusan Bupati Pasaman Nomor 188.45/358/BUP-PAS/2025 tanggal 31 Desember 2025 yang selaras dengan SK Gubernur Sumbar Nomor 500-760-2024, rata-rata tarif air mencapai Rp3.439,17/m³. Dengan NRW standar 25%, HPP air adalah Rp2.991,38/m³ (selisih +Rp447,79/m³ atau 114,97% dari BEP). Dengan NRW riil 27,29%, HPP air adalah Rp3.085,54/m³ (selisih +Rp353,63/m³ atau 111,46% dari BEP), sehingga tarif telah memenuhi Full Cost Recovery (FCR).',
      sub3SpamIntro:
        'Penyelenggaraan SPAM jaringan perpipaan perkotaan di Kabupaten Pasaman Tahun 2025 dilaksanakan oleh Perumda Air Minum Tirta Saiyo melayani 26.078 SR domestik (86.380 jiwa / 27,21% administratif). Realisasi pembiayaan pengembangan SPAM mencapai Rp1.006.957.791,11 (52,65% dari pagu investasi RKAP Perubahan Rp1.912.516.000,00 dan 112,51% dari target Renbis Rp895.000.000,00) yang seluruhnya bersumber dari Dana Internal Perumda.',
      sub3PembiayaanRows: [
        { id: 'biaya-1', sumberPembiayaan: 'Bantuan Program Pemerintah Pusat', unitAirBaku: 0, unitProduksi: 0, unitDistribusi: 0, unitPelayanan: 0 },
        { id: 'biaya-2', sumberPembiayaan: 'Hibah Air Minum MBR', unitAirBaku: 0, unitProduksi: 0, unitDistribusi: 0, unitPelayanan: 0 },
        { id: 'biaya-3', sumberPembiayaan: 'Hibah Air Minum Berbasis Kinerja MBR', unitAirBaku: 0, unitProduksi: 0, unitDistribusi: 0, unitPelayanan: 0 },
        { id: 'biaya-4', sumberPembiayaan: 'Dana Alokasi Khusus (DAK)', unitAirBaku: 0, unitProduksi: 0, unitDistribusi: 0, unitPelayanan: 0 },
        { id: 'biaya-5', sumberPembiayaan: 'APBD Non Dana Alokasi Khusus (DAK)', unitAirBaku: 0, unitProduksi: 0, unitDistribusi: 0, unitPelayanan: 0 },
        { id: 'biaya-6', sumberPembiayaan: 'Penyertaan Modal Pemerintah Daerah', unitAirBaku: 0, unitProduksi: 0, unitDistribusi: 0, unitPelayanan: 0 },
        { id: 'biaya-7', sumberPembiayaan: 'Dana Internal BUMD Air Minum', unitAirBaku: 0, unitProduksi: 211300000, unitDistribusi: 448045472.4, unitPelayanan: 347612318.71 },
        { id: 'biaya-8', sumberPembiayaan: 'Kerja Sama Pemerintah dengan Badan Usaha (KPBU)', unitAirBaku: 0, unitProduksi: 0, unitDistribusi: 0, unitPelayanan: 0 },
      ],
      sub3PembiayaanNarasi:
        'Pemerintah Kabupaten Pasaman telah melakukan pembinaan (bimbingan, supervisi, konsultasi), namun belum melaksanakan pemantauan/evaluasi formal SPAM ke Pemprov Sumbar serta belum memberikan penilaian SPM (Permen PUPR 29/2018).',
      sub3UnitAirBakuIzinNarasi:
        'Air baku berasal dari 14 sumber air permukaan dan 7 sumber air tanah (mata air) dengan total potensi 4.625 L/dtk (termanfaatkan 314 L/dtk; realisasi 302,74 L/dtk). Sampai akhir evaluasi telah terbit 1 SIPA yaitu Batang Sontang (Kepmen PU No. 122/KPTS/M/Izin-SDA/2026 tanggal 28 Januari 2026), sementara 20 sumber lainnya masih dalam tahap verifikasi/pemenuhan kelengkapan dokumen (as built drawing, kesesuaian RTRW, persetujuan lingkungan) karena sebagian besar bangunan diterima pasca-konstruksi tahun 1981–2019. Baku mutu air baku sesuai PP 22/2021 Pasal 113 belum ditetapkan Pemkab Pasaman.',
      sub3BakuMutuRows: [
        { id: 'bm-1', kategori: 'A. Air Permukaan', sumberAirBaku: 'Kepala Bandar', jenisSumber: 'Sungai', lokasiIntake: 'Jorong Kp Nan VI Nagari Air Manggih Kec. Lubuk Sikaping', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 20.0 },
        { id: 'bm-2', kategori: 'A. Air Permukaan', sumberAirBaku: 'Pigariang', jenisSumber: 'Sungai', lokasiIntake: 'Jorong IV Benteng Nagari Tj. Beringin Kec. Lubuk Sikaping', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 10.0 },
        { id: 'bm-3', kategori: 'A. Air Permukaan', sumberAirBaku: 'Jambak', jenisSumber: 'Sungai', lokasiIntake: 'Jorong Caniago Nagari Jambak Kec. Lubuk Sikaping', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 1.5 },
        { id: 'bm-4', kategori: 'A. Air Permukaan', sumberAirBaku: 'Sungai Landai', jenisSumber: 'Sungai', lokasiIntake: 'Jorong VI Batuang Baririk Nagari Tj. Beringin Kec. Lubuk Sikaping', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 19.8 },
        { id: 'bm-5', kategori: 'A. Air Permukaan', sumberAirBaku: 'Marumuak', jenisSumber: 'Sungai', lokasiIntake: 'Jorong VII Koto Tangah Nagari Tj. Beringin Kec. Lubuk Sikaping', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 19.8 },
        { id: 'bm-6', kategori: 'A. Air Permukaan', sumberAirBaku: 'Musus', jenisSumber: 'Sungai', lokasiIntake: 'Jorong Musus Nagari Ganggo Hilia Kec. Bonjol', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 18.52 },
        { id: 'bm-7', kategori: 'A. Air Permukaan', sumberAirBaku: 'Maringgiang', jenisSumber: 'Sungai', lokasiIntake: 'Jorong Simpang Tigo Nagari Simpang Kec. Simpati', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 19.95 },
        { id: 'bm-8', kategori: 'A. Air Permukaan', sumberAirBaku: 'Batang Landu', jenisSumber: 'Sungai', lokasiIntake: 'Jorong Parik Lubang Nagari Ladang Panjang Kec. Tigo Nagari', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 19.0 },
        { id: 'bm-9', kategori: 'A. Air Permukaan', sumberAirBaku: 'Bancah Basuang', jenisSumber: 'Sungai', lokasiIntake: 'Jorong Siparayo Nagari Malampah Kec. Tigo Nagari', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 19.25 },
        { id: 'bm-10', kategori: 'A. Air Permukaan', sumberAirBaku: 'Batang Petok', jenisSumber: 'Sungai', lokasiIntake: 'Jorong Petok Nagari Panti Selatan Kec. Panti', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 8.5 },
        { id: 'bm-11', kategori: 'A. Air Permukaan', sumberAirBaku: 'Batu Hampar', jenisSumber: 'Sungai', lokasiIntake: 'Jorong Murni Nagari Panti Kec. Panti', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 14.92 },
        { id: 'bm-12', kategori: 'A. Air Permukaan', sumberAirBaku: 'Batang Sontang', jenisSumber: 'Sungai', lokasiIntake: 'Jorong Rambah Lanai Nagari Sontang Cubadak Kec. Pdg. Gelugur', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 15.0 },
        { id: 'bm-13', kategori: 'A. Air Permukaan', sumberAirBaku: 'Air Jilatang', jenisSumber: 'Sungai', lokasiIntake: 'Jorong Pacuan Nagari Tarung-Tarung Kec. Rao', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 28.5 },
        { id: 'bm-14', kategori: 'A. Air Permukaan', sumberAirBaku: 'Paraman Kakar', jenisSumber: 'Sungai', lokasiIntake: 'Jorong Tanah Putih Nagari Cubadak Kec. Duo Koto', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 4.75 },
        { id: 'bm-15', kategori: 'B. Air Tanah', sumberAirBaku: 'Bulakan', jenisSumber: 'Mata Air', lokasiIntake: 'Jorong IV Benteng Nagari Tj. Beringin Kec. Lubuk Sikaping', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 29.1 },
        { id: 'bm-16', kategori: 'B. Air Tanah', sumberAirBaku: 'Tanjung Bunga', jenisSumber: 'Mata Air', lokasiIntake: 'Jorong Tj Bungo Nagari Ganggo Hilia Kec. Bonjol', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 9.98 },
        { id: 'bm-17', kategori: 'B. Air Tanah', sumberAirBaku: 'Air Muruh', jenisSumber: 'Mata Air', lokasiIntake: 'Jorong Kampung Melayu Nagari Limo Koto Kec. Bonjol', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 14.14 },
        { id: 'bm-18', kategori: 'B. Air Tanah', sumberAirBaku: 'Batu Balah', jenisSumber: 'Mata Air', lokasiIntake: 'Jorong Batu Badinding Selatan Nagari Limo Koto Kec. Bonjol', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 2.49 },
        { id: 'bm-19', kategori: 'B. Air Tanah', sumberAirBaku: 'Toboh', jenisSumber: 'Mata Air', lokasiIntake: 'Jorong Simpang Tigo Nagari Simpang Kec. Simpati', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 4.27 },
        { id: 'bm-20', kategori: 'B. Air Tanah', sumberAirBaku: 'Alahan Tugak', jenisSumber: 'Mata Air', lokasiIntake: 'Jorong Kampung Baru Nagari Alahan Mati Kec. Simpati', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 4.27 },
        { id: 'bm-21', kategori: 'B. Air Tanah', sumberAirBaku: 'Mudik Tampang', jenisSumber: 'Mata Air', lokasiIntake: 'Jorong Pacuan Nagari Tarung-Tarung Kec. Rao', bakuMutuStatus: 'Tidak dapat dilakukan pengujian', realisasiLd: 19.0 },
      ],
      sub3UnitIntakeRows: [
        { id: 'in-1', namaIntake: 'Bulakan', kapTerpasangLd: 30, sumberAirBaku: 'Mata Air', izinLd: '-', realLd: 29.1, persenIzin: '-', ipaTujuan: 'Unit Lubuk Sikaping', ipaKapTerpasangLd: 101.5, ipaKapRiilLd: 100.2 },
        { id: 'in-2', namaIntake: 'Kepala Bandar', kapTerpasangLd: 20, sumberAirBaku: 'Sungai', izinLd: '-', realLd: 20.0, persenIzin: '-', ipaTujuan: 'Unit Lubuk Sikaping', ipaKapTerpasangLd: 0, ipaKapRiilLd: 0 },
        { id: 'in-3', namaIntake: 'Pigariang', kapTerpasangLd: 10, sumberAirBaku: 'Sungai', izinLd: '-', realLd: 10.0, persenIzin: '-', ipaTujuan: 'Unit Lubuk Sikaping', ipaKapTerpasangLd: 0, ipaKapRiilLd: 0 },
        { id: 'in-4', namaIntake: 'Jambak', kapTerpasangLd: 1.5, sumberAirBaku: 'Sungai', izinLd: '-', realLd: 1.5, persenIzin: '-', ipaTujuan: 'Unit Lubuk Sikaping', ipaKapTerpasangLd: 0, ipaKapRiilLd: 0 },
        { id: 'in-5', namaIntake: 'Sungai Landai', kapTerpasangLd: 20, sumberAirBaku: 'Sungai', izinLd: '-', realLd: 19.8, persenIzin: '-', ipaTujuan: 'Unit Lubuk Sikaping', ipaKapTerpasangLd: 0, ipaKapRiilLd: 0 },
        { id: 'in-6', namaIntake: 'Marumuak', kapTerpasangLd: 20, sumberAirBaku: 'Sungai', izinLd: '-', realLd: 19.8, persenIzin: '-', ipaTujuan: 'Unit Lubuk Sikaping', ipaKapTerpasangLd: 0, ipaKapRiilLd: 0 },
        { id: 'in-7', namaIntake: 'Air Muruh', kapTerpasangLd: 15, sumberAirBaku: 'Mata Air', izinLd: '-', realLd: 14.14, persenIzin: '-', ipaTujuan: 'Unit Kumpulan', ipaKapTerpasangLd: 17.5, ipaKapRiilLd: 16.63 },
        { id: 'in-8', namaIntake: 'Batu Balah', kapTerpasangLd: 2.5, sumberAirBaku: 'Mata Air', izinLd: '-', realLd: 2.49, persenIzin: '-', ipaTujuan: 'Unit Kumpulan', ipaKapTerpasangLd: 0, ipaKapRiilLd: 0 },
        { id: 'in-9', namaIntake: 'Toboh', kapTerpasangLd: 5, sumberAirBaku: 'Mata Air', izinLd: '-', realLd: 4.27, persenIzin: '-', ipaTujuan: 'Unit Simpati', ipaKapTerpasangLd: 30, ipaKapRiilLd: 28.49 },
        { id: 'in-10', namaIntake: 'Alahan Tugak', kapTerpasangLd: 5, sumberAirBaku: 'Mata Air', izinLd: '-', realLd: 4.27, persenIzin: '-', ipaTujuan: 'Unit Simpati', ipaKapTerpasangLd: 0, ipaKapRiilLd: 0 },
        { id: 'in-11', namaIntake: 'Maringgiang', kapTerpasangLd: 20, sumberAirBaku: 'Sungai', izinLd: '-', realLd: 19.95, persenIzin: '-', ipaTujuan: 'Unit Simpati', ipaKapTerpasangLd: 0, ipaKapRiilLd: 0 },
        { id: 'in-12', namaIntake: 'Tanjung Bunga', kapTerpasangLd: 10, sumberAirBaku: 'Mata Air', izinLd: '-', realLd: 9.98, persenIzin: '-', ipaTujuan: 'Unit Bonjol', ipaKapTerpasangLd: 30, ipaKapRiilLd: 28.5 },
        { id: 'in-13', namaIntake: 'Musus', kapTerpasangLd: 20, sumberAirBaku: 'Sungai', izinLd: '-', realLd: 18.52, persenIzin: '-', ipaTujuan: 'Unit Bonjol', ipaKapTerpasangLd: 0, ipaKapRiilLd: 0 },
        { id: 'in-14', namaIntake: 'Batu Hampar', kapTerpasangLd: 15, sumberAirBaku: 'Sungai', izinLd: '-', realLd: 14.92, persenIzin: '-', ipaTujuan: 'Unit Panti', ipaKapTerpasangLd: 15, ipaKapRiilLd: 14.92 },
        { id: 'in-15', namaIntake: 'Mudik Tampang', kapTerpasangLd: 20, sumberAirBaku: 'Mata Air', izinLd: '-', realLd: 19.0, persenIzin: '-', ipaTujuan: 'Unit Rao', ipaKapTerpasangLd: 50, ipaKapRiilLd: 47.5 },
        { id: 'in-16', namaIntake: 'Air Jilatang', kapTerpasangLd: 30, sumberAirBaku: 'Sungai', izinLd: '-', realLd: 28.5, persenIzin: '-', ipaTujuan: 'Unit Rao', ipaKapTerpasangLd: 0, ipaKapRiilLd: 0 },
        { id: 'in-17', namaIntake: 'Paraman Kakar', kapTerpasangLd: 5, sumberAirBaku: 'Sungai', izinLd: '-', realLd: 4.75, persenIzin: '-', ipaTujuan: 'Unit Cubadak', ipaKapTerpasangLd: 5, ipaKapRiilLd: 4.75 },
        { id: 'in-18', namaIntake: 'Batang Petok', kapTerpasangLd: 10, sumberAirBaku: 'Sungai', izinLd: '-', realLd: 8.5, persenIzin: '-', ipaTujuan: 'Unit Petok', ipaKapTerpasangLd: 10, ipaKapRiilLd: 8.5 },
        { id: 'in-19', namaIntake: 'Batang Sontang', kapTerpasangLd: 15, sumberAirBaku: 'Sungai', izinLd: '122/KPTS/M/2026', realLd: 15.0, persenIzin: '100%', ipaTujuan: 'Unit Sontang', ipaKapTerpasangLd: 15, ipaKapRiilLd: 15.0 },
        { id: 'in-20', namaIntake: 'Batang Landu', kapTerpasangLd: 20, sumberAirBaku: 'Sungai', izinLd: '-', realLd: 19.0, persenIzin: '-', ipaTujuan: 'Unit Tigo Nagari', ipaKapTerpasangLd: 40, ipaKapRiilLd: 38.25 },
        { id: 'in-21', namaIntake: 'Bancah Basuang', kapTerpasangLd: 20, sumberAirBaku: 'Sungai', izinLd: '-', realLd: 19.25, persenIzin: '-', ipaTujuan: 'Unit Tigo Nagari', ipaKapTerpasangLd: 0, ipaKapRiilLd: 0 },
      ],
      sub3PotensiAirBakuNarasi:
        'Total potensi sumber air baku yang tersedia sebesar 4.625 L/dtk (14 air permukaan & 7 mata air), namun pemanfaatan masih 314 L/dtk karena keterbatasan kapasitas intake dan IPA. Observasi lapangan menunjukkan bangunan intake Unit Sontang mengalami kerusakan akibat banjir sehingga proses pengendapan terbatas dan pembubuhan bahan kimia masih dilakukan manual. Tidak terdapat pemanfaatan bendungan PSN di Kabupaten Pasaman.',
      sub3UnitProduksiRows: [
        { id: 'pr-1', namaUnit: 'Unit Lubuk Sikaping', tahun: '1981', terpasangLd: 101.5, terpasangM3: 3200904, idleSumberM3: 40996, riilM3: 3159908, produksiM3: 3129237, idleProduksiM3: 30671, hilangProduksiM3: 854284, distribusiM3: 2274953 },
        { id: 'pr-2', namaUnit: 'Unit Kumpulan', tahun: '1984', terpasangLd: 17.5, terpasangM3: 551880, idleSumberM3: 27436, riilM3: 524444, produksiM3: 361671, idleProduksiM3: 162773, hilangProduksiM3: 86337, distribusiM3: 275334 },
        { id: 'pr-3', namaUnit: 'Unit Simpati', tahun: '2019', terpasangLd: 30, terpasangM3: 946080, idleSumberM3: 47305, riilM3: 898775, produksiM3: 518918, idleProduksiM3: 379857, hilangProduksiM3: 231733, distribusiM3: 287185 },
        { id: 'pr-4', namaUnit: 'Unit Bonjol', tahun: '2013', terpasangLd: 30, terpasangM3: 946080, idleSumberM3: 47304, riilM3: 898776, produksiM3: 605491, idleProduksiM3: 293285, hilangProduksiM3: 119016, distribusiM3: 486475 },
        { id: 'pr-5', namaUnit: 'Unit Panti', tahun: '1994', terpasangLd: 15, terpasangM3: 473040, idleSumberM3: 2549, riilM3: 470491, produksiM3: 471155, idleProduksiM3: -664, hilangProduksiM3: 77403, distribusiM3: 393752 },
        { id: 'pr-6', namaUnit: 'Unit Rao', tahun: '2014', terpasangLd: 50, terpasangM3: 1576800, idleSumberM3: 78840, riilM3: 1497960, produksiM3: 1489968, idleProduksiM3: 7992, hilangProduksiM3: 270251, distribusiM3: 1219717 },
        { id: 'pr-7', namaUnit: 'Unit Cubadak', tahun: '1984', terpasangLd: 5, terpasangM3: 157680, idleSumberM3: 7884, riilM3: 149796, produksiM3: 63072, idleProduksiM3: 86724, hilangProduksiM3: 28376, distribusiM3: 34696 },
        { id: 'pr-8', namaUnit: 'Unit Petok', tahun: '2004', terpasangLd: 10, terpasangM3: 315360, idleSumberM3: 47304, riilM3: 268056, produksiM3: 204422, idleProduksiM3: 63634, hilangProduksiM3: 95827, distribusiM3: 108595 },
        { id: 'pr-9', namaUnit: 'Unit Sontang', tahun: '2009', terpasangLd: 15, terpasangM3: 473040, idleSumberM3: 0, riilM3: 473040, produksiM3: 471744, idleProduksiM3: 1296, hilangProduksiM3: 111383, distribusiM3: 360361 },
        { id: 'pr-10', namaUnit: 'Unit Tigo Nagari', tahun: '2011', terpasangLd: 40, terpasangM3: 1261440, idleSumberM3: 55123, riilM3: 1206317, produksiM3: 721008, idleProduksiM3: 485309, hilangProduksiM3: 379785, distribusiM3: 341223 },
      ],
      sub3UnitProduksiNarasi:
        'Efisiensi produksi meningkat dari 76,76% (2024) menjadi 81,16% (2025). Kapasitas IPA menganggur terbesar berada pada Unit Tigo Nagari sebesar 485.309 m³ (32,12% dari total kapasitas menganggur). Rencana pengembangan IPA Unit Sontang kapasitas 50 L/dtk diusulkan melalui APBN Ditjen SDA & Cipta Karya Kementerian PU Tahun Anggaran 2027.',
      sub3PengembanganRows: [
        { id: 'dev-1', uraian: 'Pembelian dan pengurusan tanah untuk Unit IPA Sontang', nilaiRp: 211300000 },
        { id: 'dev-2', uraian: 'Pemasangan jaringan baru untuk transmisi dan distribusi', nilaiRp: 448045472.4 },
        { id: 'dev-3', uraian: 'Pemasangan sambungan pelanggan baru', nilaiRp: 347612318.71 },
      ],
      sub3UnitDistribusiRows: [
        { id: 'ud-1', unitDistribusi: 'Unit Lubuk Sikaping', volumeDistribusiM3: 2274953, reservoirNama: 'Kapalo Banda, Pigariang, Jambak, Sungai Landai, Marumuak (6 Unit)', reservoirUnit: 6, reservoirM3: 1080, sistemPompa: false, sistemGravitasi: true, areaLokasi: 'Air Manggis, Pauh, Durian Tinggi, Tanjung Beringin, Jambak', areaSr: 9084, nrwM3: 721923, nrwPersen: 45.75 },
        { id: 'ud-2', unitDistribusi: 'Unit Simpati', volumeDistribusiM3: 287185, reservoirNama: 'Toboh & Maringgiang', reservoirUnit: 2, reservoirM3: 400, sistemPompa: false, sistemGravitasi: true, areaLokasi: 'Simpang, Alahan Mati', areaSr: 1557, nrwM3: 96633, nrwPersen: 6.12 },
        { id: 'ud-3', unitDistribusi: 'Unit Kumpulan', volumeDistribusiM3: 275334, reservoirNama: '-', reservoirUnit: 0, reservoirM3: 0, sistemPompa: false, sistemGravitasi: true, areaLokasi: 'Lima Koto, Koto Kaciak', areaSr: 1298, nrwM3: 55976, nrwPersen: 3.55 },
        { id: 'ud-4', unitDistribusi: 'Unit Bonjol', volumeDistribusiM3: 486475, reservoirNama: 'Tanjung Bunga & Musus', reservoirUnit: 2, reservoirM3: 500, sistemPompa: false, sistemGravitasi: true, areaLokasi: 'Ganggo Hilia, Ganggo Mudiak', areaSr: 1927, nrwM3: 97317, nrwPersen: 6.17 },
        { id: 'ud-5', unitDistribusi: 'Unit Rao', volumeDistribusiM3: 1219717, reservoirNama: 'Mudik Tampang & Air Jilatang', reservoirUnit: 2, reservoirM3: 500, sistemPompa: false, sistemGravitasi: true, areaLokasi: 'Padang Maringgi, Tarung-tarung, Lubuk Layang, Lansek Kodok', areaSr: 4561, nrwM3: 399518, nrwPersen: 25.32 },
        { id: 'ud-6', unitDistribusi: 'Unit Cubadak', volumeDistribusiM3: 34696, reservoirNama: 'Paraman Kakar', reservoirUnit: 1, reservoirM3: 18, sistemPompa: false, sistemGravitasi: true, areaLokasi: 'Cubadak', areaSr: 463, nrwM3: 12066, nrwPersen: 0.76 },
        { id: 'ud-7', unitDistribusi: 'Unit Panti', volumeDistribusiM3: 393752, reservoirNama: 'Batu Hampar', reservoirUnit: 1, reservoirM3: 18, sistemPompa: false, sistemGravitasi: true, areaLokasi: 'Panti', areaSr: 2686, nrwM3: 2616, nrwPersen: 0.17 },
        { id: 'ud-8', unitDistribusi: 'Unit Petok', volumeDistribusiM3: 108595, reservoirNama: 'Batang Petok', reservoirUnit: 1, reservoirM3: 24, sistemPompa: false, sistemGravitasi: true, areaLokasi: 'Panti Selatan', areaSr: 776, nrwM3: 41724, nrwPersen: 2.64 },
        { id: 'ud-9', unitDistribusi: 'Unit Sontang', volumeDistribusiM3: 360361, reservoirNama: 'Batang Sontang', reservoirUnit: 1, reservoirM3: 200, sistemPompa: false, sistemGravitasi: true, areaLokasi: 'Padang Gelugur, Sontang Cubadak, Tanjung Betung', areaSr: 2230, nrwM3: 28852, nrwPersen: 1.83 },
        { id: 'ud-10', unitDistribusi: 'Unit Tigo Nagari', volumeDistribusiM3: 341223, reservoirNama: 'Batang Landu & Bancah Basuang', reservoirUnit: 2, reservoirM3: 600, sistemPompa: false, sistemGravitasi: true, areaLokasi: 'Ladang Panjang, Binjai, Malampah', areaSr: 2326, nrwM3: 121285, nrwPersen: 7.69 },
      ],
      sub3ReservoirRows: [
        { id: 'res-1', unitGroup: 'Unit Lubuk Sikaping', namaReservoir: 'Bulakan (Mata Air)', jumlahUnit: 0, kapTerpasangM3: 0, kapRiilM3: 0, tahun: '-', kondisi: '-', sistemPompa: false, sistemGravitasi: true, pompaUnit: 0, pompaKondisi: '-', wmUnit: 1, wmKondisi: 'Terendam' },
        { id: 'res-2', unitGroup: 'Unit Lubuk Sikaping', namaReservoir: 'Kapalo Banda', jumlahUnit: 1, kapTerpasangM3: 300, kapRiilM3: 300, tahun: '2015', kondisi: 'Baik', sistemPompa: false, sistemGravitasi: true, pompaUnit: 0, pompaKondisi: '-', wmUnit: 1, wmKondisi: 'Baik' },
        { id: 'res-3', unitGroup: 'Unit Lubuk Sikaping', namaReservoir: 'Pigariang', jumlahUnit: 1, kapTerpasangM3: 72, kapRiilM3: 72, tahun: '2006', kondisi: 'Baik', sistemPompa: false, sistemGravitasi: true, pompaUnit: 0, pompaKondisi: '-', wmUnit: 1, wmKondisi: 'Rusak' },
        { id: 'res-4', unitGroup: 'Unit Lubuk Sikaping', namaReservoir: 'Jambak', jumlahUnit: 1, kapTerpasangM3: 8, kapRiilM3: 8, tahun: '2020', kondisi: 'Baik', sistemPompa: false, sistemGravitasi: true, pompaUnit: 0, pompaKondisi: '-', wmUnit: 1, wmKondisi: 'Rusak' },
        { id: 'res-5', unitGroup: 'Unit Lubuk Sikaping', namaReservoir: 'Sungai Landai', jumlahUnit: 1, kapTerpasangM3: 300, kapRiilM3: 300, tahun: '2014', kondisi: 'Baik', sistemPompa: false, sistemGravitasi: true, pompaUnit: 0, pompaKondisi: '-', wmUnit: 1, wmKondisi: 'Baik' },
        { id: 'res-6', unitGroup: 'Unit Lubuk Sikaping', namaReservoir: 'Marumuak', jumlahUnit: 2, kapTerpasangM3: 400, kapRiilM3: 400, tahun: '2016', kondisi: 'Baik', sistemPompa: false, sistemGravitasi: true, pompaUnit: 0, pompaKondisi: '-', wmUnit: 2, wmKondisi: '1 Baik, 1 Rusak' },
        { id: 'res-7', unitGroup: 'Unit Kumpulan', namaReservoir: 'Air Muruh (Mata Air)', jumlahUnit: 0, kapTerpasangM3: 0, kapRiilM3: 0, tahun: '-', kondisi: '-', sistemPompa: false, sistemGravitasi: true, pompaUnit: 0, pompaKondisi: '-', wmUnit: 1, wmKondisi: 'Baik' },
        { id: 'res-8', unitGroup: 'Unit Simpati', namaReservoir: 'Toboh', jumlahUnit: 1, kapTerpasangM3: 100, kapRiilM3: 100, tahun: '1988', kondisi: 'Baik', sistemPompa: false, sistemGravitasi: true, pompaUnit: 0, pompaKondisi: '-', wmUnit: 0, wmKondisi: '-' },
        { id: 'res-9', unitGroup: 'Unit Simpati', namaReservoir: 'Maringgiang', jumlahUnit: 1, kapTerpasangM3: 300, kapRiilM3: 300, tahun: '2019', kondisi: 'Baik', sistemPompa: false, sistemGravitasi: true, pompaUnit: 0, pompaKondisi: '-', wmUnit: 1, wmKondisi: 'Baik' },
        { id: 'res-10', unitGroup: 'Unit Bonjol', namaReservoir: 'Tanjung Bunga', jumlahUnit: 1, kapTerpasangM3: 200, kapRiilM3: 200, tahun: '1990', kondisi: 'Baik', sistemPompa: false, sistemGravitasi: true, pompaUnit: 0, pompaKondisi: '-', wmUnit: 1, wmKondisi: 'Baik' },
        { id: 'res-11', unitGroup: 'Unit Bonjol', namaReservoir: 'Musus', jumlahUnit: 1, kapTerpasangM3: 300, kapRiilM3: 300, tahun: '2013', kondisi: 'Baik', sistemPompa: false, sistemGravitasi: true, pompaUnit: 0, pompaKondisi: '-', wmUnit: 1, wmKondisi: 'Baik' },
        { id: 'res-12', unitGroup: 'Unit Panti', namaReservoir: 'Batu Hampar', jumlahUnit: 1, kapTerpasangM3: 18, kapRiilM3: 18, tahun: '1994', kondisi: 'Baik', sistemPompa: false, sistemGravitasi: true, pompaUnit: 0, pompaKondisi: '-', wmUnit: 1, wmKondisi: 'Baik' },
        { id: 'res-13', unitGroup: 'Unit Rao', namaReservoir: 'Mudik Tampang', jumlahUnit: 1, kapTerpasangM3: 200, kapRiilM3: 200, tahun: '1984', kondisi: 'Baik', sistemPompa: false, sistemGravitasi: true, pompaUnit: 0, pompaKondisi: '-', wmUnit: 1, wmKondisi: 'Rusak' },
        { id: 'res-14', unitGroup: 'Unit Rao', namaReservoir: 'Air Jilatang', jumlahUnit: 1, kapTerpasangM3: 300, kapRiilM3: 300, tahun: '2014', kondisi: 'Baik', sistemPompa: false, sistemGravitasi: true, pompaUnit: 0, pompaKondisi: '-', wmUnit: 1, wmKondisi: 'Baik' },
        { id: 'res-15', unitGroup: 'Unit Cubadak', namaReservoir: 'Paraman Kakar', jumlahUnit: 1, kapTerpasangM3: 18, kapRiilM3: 18, tahun: '1984', kondisi: 'Baik', sistemPompa: false, sistemGravitasi: true, pompaUnit: 0, pompaKondisi: '-', wmUnit: 0, wmKondisi: '-' },
        { id: 'res-16', unitGroup: 'Unit Petok', namaReservoir: 'Batang Petok', jumlahUnit: 1, kapTerpasangM3: 24, kapRiilM3: 24, tahun: '2004', kondisi: 'Baik', sistemPompa: false, sistemGravitasi: true, pompaUnit: 0, pompaKondisi: '-', wmUnit: 1, wmKondisi: 'Baik' },
        { id: 'res-17', unitGroup: 'Unit Sontang', namaReservoir: 'Batang Sontang', jumlahUnit: 1, kapTerpasangM3: 200, kapRiilM3: 200, tahun: '2009', kondisi: 'Tidak Digunakan', sistemPompa: false, sistemGravitasi: true, pompaUnit: 0, pompaKondisi: '-', wmUnit: 1, wmKondisi: 'Rusak' },
        { id: 'res-18', unitGroup: 'Unit Tigo Nagari', namaReservoir: 'Batang Landu', jumlahUnit: 1, kapTerpasangM3: 300, kapRiilM3: 300, tahun: '2011', kondisi: 'Baik', sistemPompa: false, sistemGravitasi: true, pompaUnit: 0, pompaKondisi: '-', wmUnit: 1, wmKondisi: 'Rusak' },
        { id: 'res-19', unitGroup: 'Unit Tigo Nagari', namaReservoir: 'Bancah Basuang', jumlahUnit: 1, kapTerpasangM3: 300, kapRiilM3: 300, tahun: '2017', kondisi: 'Baik', sistemPompa: false, sistemGravitasi: true, pompaUnit: 0, pompaKondisi: '-', wmUnit: 1, wmKondisi: 'Baik' },
      ],
      sub3NrwProduksiRows: [
        { id: 'np-1', kelompok: 'Pemakaian Sendiri Lokasi Pengolahan', volumeM3: 5303 },
        { id: 'np-2', kelompok: 'Bantuan Bencana Alam', volumeM3: 12288 },
        { id: 'np-3', kelompok: 'Pemadam Kebakaran dan BPBD', volumeM3: 57 },
        { id: 'np-4', kelompok: 'Penanganan Kemacetan', volumeM3: 320 },
        { id: 'np-5', kelompok: 'Luapan pada Broncaptering dan Reservoir', volumeM3: 2141510 },
        { id: 'np-6', kelompok: 'Flushing (Pencucian Filter IPA dan Reservoir)', volumeM3: 94917 },
      ],
      sub3SebaranDistribusiRows: [
        { id: 'sd-1', unitArea: 'Unit Lubuk Sikaping', volumeProduksiM3: 3129237, nrwProduksiM3: 854284, volumeDistribusiM3: 2274953, nrwDistribusiM3: 721923, terjualM3: 1553030, jiwaPenduduk: 53563, jiwaTerlayani: 28841 },
        { id: 'sd-2', unitArea: 'Unit Simpati', volumeProduksiM3: 518918, nrwProduksiM3: 231733, volumeDistribusiM3: 287185, nrwDistribusiM3: 96633, terjualM3: 190552, jiwaPenduduk: 12801, jiwaTerlayani: 5002 },
        { id: 'sd-3', unitArea: 'Unit Kumpulan', volumeProduksiM3: 361671, nrwProduksiM3: 86337, volumeDistribusiM3: 275334, nrwDistribusiM3: 55976, terjualM3: 219358, jiwaPenduduk: 27795, jiwaTerlayani: 10301 },
        { id: 'sd-4', unitArea: 'Unit Bonjol', volumeProduksiM3: 605491, nrwProduksiM3: 119016, volumeDistribusiM3: 486475, nrwDistribusiM3: 97317, terjualM3: 389158, jiwaPenduduk: 0, jiwaTerlayani: 0 },
        { id: 'sd-5', unitArea: 'Unit Rao', volumeProduksiM3: 1489968, nrwProduksiM3: 270251, volumeDistribusiM3: 1219717, nrwDistribusiM3: 399518, terjualM3: 820199, jiwaPenduduk: 55562, jiwaTerlayani: 16108 },
        { id: 'sd-6', unitArea: 'Unit Cubadak', volumeProduksiM3: 63072, nrwProduksiM3: 28376, volumeDistribusiM3: 34696, nrwDistribusiM3: 12066, terjualM3: 22630, jiwaPenduduk: 30097, jiwaTerlayani: 1454 },
        { id: 'sd-7', unitArea: 'Unit Panti', volumeProduksiM3: 471155, nrwProduksiM3: 77403, volumeDistribusiM3: 393752, nrwDistribusiM3: 2616, terjualM3: 391136, jiwaPenduduk: 36611, jiwaTerlayani: 11279 },
        { id: 'sd-8', unitArea: 'Unit Petok', volumeProduksiM3: 204422, nrwProduksiM3: 95827, volumeDistribusiM3: 108595, nrwDistribusiM3: 41724, terjualM3: 66871, jiwaPenduduk: 0, jiwaTerlayani: 0 },
        { id: 'sd-9', unitArea: 'Unit Sontang', volumeProduksiM3: 471744, nrwProduksiM3: 111383, volumeDistribusiM3: 360361, nrwDistribusiM3: 28852, terjualM3: 331509, jiwaPenduduk: 34699, jiwaTerlayani: 5843 },
        { id: 'sd-10', unitArea: 'Unit Tigo Nagari', volumeProduksiM3: 721008, nrwProduksiM3: 379785, volumeDistribusiM3: 341223, nrwDistribusiM3: 121285, terjualM3: 219938, jiwaPenduduk: 32926, jiwaTerlayani: 7552 },
        { id: 'sd-11', unitArea: 'Kec. Mapat Tunggul', isNonWilayah: true, volumeProduksiM3: 0, nrwProduksiM3: 0, volumeDistribusiM3: 0, nrwDistribusiM3: 0, terjualM3: 0, jiwaPenduduk: 10380, jiwaTerlayani: 0 },
        { id: 'sd-12', unitArea: 'Kec. Mapat Tunggul Selatan', isNonWilayah: true, volumeProduksiM3: 0, nrwProduksiM3: 0, volumeDistribusiM3: 0, nrwDistribusiM3: 0, terjualM3: 0, jiwaPenduduk: 10289, jiwaTerlayani: 0 },
        { id: 'sd-13', unitArea: 'Kec. Rao Utara', isNonWilayah: true, volumeProduksiM3: 0, nrwProduksiM3: 0, volumeDistribusiM3: 0, nrwDistribusiM3: 0, terjualM3: 0, jiwaPenduduk: 12692, jiwaTerlayani: 0 },
      ],
      sub3DistribusiNarasi:
        'Dari 18 reservoir, 16 telah dilengkapi water meter (6 unit rusak), sementara 2 water meter terpasang pada sumber mata air tanpa reservoir. Kondisi ini menyebabkan sebagian pengukuran produksi/distribusi masih berbasis estimasi petugas. Unit Lubuk Sikaping menyumbang volume NRW distribusi terbesar (721.923 m³ / 45,75% total NRW), sedangkan persentase NRW tertinggi per unit terjadi di Unit Petok (38,42%).',
      sub3UnitPelayananNarasi:
        'Total pelanggan akhir 2025 sebanyak 26.908 pelanggan (26.078 domestik; 830 non-domestik; naik 396 pelanggan dari 26.512 di 2024). Hidran kebakaran tersedia pada 4 unit (Lubuk Sikaping, Bonjol, Simpati, Rao) tanpa hidran umum. Pemakaian rata-rata RT sebesar 16,18 m³/bulan (melampaui standar minimal 10 m³ Permendagri 21/2020 namun di bawah standar BPPSPAM ≥30 m³), kontinuitas 23,70 jam/hari, tekanan ≥0,7 bar mencapai 92,40% (18.730 dari 20.271 SR aktif, naik 13,82% dari 2024).',
      sub4RkaPenyusunanNarasi:
        'RKA dan RKAP Perubahan Tahun 2025 telah disusun sesuai Permendagri Nomor 118 Tahun 2018, memuat penerapan manajemen risiko, mengacu pada Rencana Bisnis 2025–2029, serta disahkan melalui Keputusan KPM Nomor K.9/KPM/P-TIRTA SAIYO/XII/2024 tanggal 31 Desember 2024 dan Perubahan Nomor K.1/KPM/P-TIRTA SAIYO/XI/2025 tanggal 25 November 2025.',
      sub4RkaCompareRows: [
        { id: 'rka-1', group: 'PENDAPATAN_AIR', uraian: 'Harga Air', anggaran: 15364184400, realisasi: 13404737500 },
        { id: 'rka-2', group: 'PENDAPATAN_AIR', uraian: 'Jasa Administrasi', anggaran: 0, realisasi: 366014000 },
        { id: 'rka-3', group: 'PENDAPATAN_AIR', uraian: 'Pendapatan Instalasi', anggaran: 0, realisasi: 640593500 },
        { id: 'rka-4', group: 'PENDAPATAN_AIR', uraian: 'Pendapatan Air Tangki', anggaran: 24570000, realisasi: 30910000 },
        { id: 'rka-5', group: 'PENDAPATAN_AIR', uraian: 'Pendapatan Air Lainnya', anggaran: 20183040, realisasi: 17330400 },
        { id: 'rka-6', group: 'PENDAPATAN_NON_AIR', uraian: 'Sambungan Baru', anggaran: 750000000, realisasi: 792377522 },
        { id: 'rka-7', group: 'PENDAPATAN_NON_AIR', uraian: 'Penyambungan Kembali', anggaran: 14125000, realisasi: 16410000 },
        { id: 'rka-8', group: 'PENDAPATAN_NON_AIR', uraian: 'Denda', anggaran: 756430960, realisasi: 661005000 },
        { id: 'rka-9', group: 'PENDAPATAN_NON_AIR', uraian: 'Penggantian Meter Rusak', anggaran: 1600000, realisasi: 1600000 },
        { id: 'rka-10', group: 'PENDAPATAN_NON_AIR', uraian: 'Pendapatan Non Air Lainnya', anggaran: 74758200, realisasi: 58922397 },
        { id: 'rka-11', group: 'PENDAPATAN_NON_AIR', uraian: 'Balik Nama', anggaran: 1029000, realisasi: 735000 },
        { id: 'rka-12', group: 'BEBAN_OPERASI', uraian: 'Beban Sumber Air', anggaran: 1195378322, realisasi: 1225167668.35 },
        { id: 'rka-13', group: 'BEBAN_OPERASI', uraian: 'Beban Pengolahan Air', anggaran: 1139992556, realisasi: 1256874419.28 },
        { id: 'rka-14', group: 'BEBAN_OPERASI', uraian: 'Beban Transmisi dan Distribusi', anggaran: 6075358492, realisasi: 6300669758.14 },
        { id: 'rka-15', group: 'BEBAN_OPERASI', uraian: 'Beban Harga Pokok Sambungan Baru', anggaran: 287947473, realisasi: 371542809.3 },
        { id: 'rka-16', group: 'BEBAN_OPERASI', uraian: 'Beban Umum dan Administrasi', anggaran: 9365743759, realisasi: 8876331291.49 },
      ],
      sub4RkaPelaksanaanNarasi:
        'Realisasi pendapatan operasi tahun 2025 sebesar Rp15.990.635.319,00 atau 5,98% di bawah anggaran karena rendahnya konsumsi air dan penambahan sambungan baru. Realisasi beban operasi sebesar Rp18.030.585.946,56 atau 0,19% di bawah anggaran.',
      sub5DukunganPemdaRows: [
        { id: 'dp-1', kategori: 'PENYERTAAN_MODAL', uraian: 'Perda Kabupaten Pasaman', nomor: 'Perda No. 8 Tahun 2021', tanggal: '8 Desember 2021', target: 66526642473, realisasi: 44506642473, sisa: 22020000000, peruntukan: 'Pemasangan jaringan penunjang MBR, pipa distribusi, sarpras gedung, washout, pembongkaran jalur JDU' },
        { id: 'dp-2', kategori: 'HIBAH', uraian: 'BAST Hibah s.d. Tahun 2018', nomor: '87/BASTB/SATKER/PSPAM-SB/VI-2016 & BA.01/BA/PDAM-PAS/I-2010', tanggal: '2016', target: 0, realisasi: 480673500, sisa: 0, peruntukan: 'Hibah aset penyelenggaraan SPAM sampai dengan tahun 2018' },
        { id: 'dp-3', kategori: 'HIBAH', uraian: 'Surat Hibah Kabupaten Pasaman', nomor: '900/328/BAKEUDA/2020', tanggal: '2020', target: 0, realisasi: 32539481, sisa: 0, peruntukan: 'Penyertaan modal/hibah Kabupaten Pasaman' },
      ],
      sub5DukunganNarasi:
        'Sepanjang Tahun Buku 2025 tidak terdapat tambahan penyertaan modal, subsidi, hibah, maupun pinjaman dari Pemerintah Kabupaten Pasaman. Rincian kumulatif sebesar Rp45.019.855.454,00 disajikan pada Lampiran 8.',
      sub6BpybdsNarasi:
        'Perumda Air Minum Tirta Saiyo mengelola 25 paket BPYBDS senilai Rp35.580.961.248,00 (seluruhnya tercatat On Balance Sheet dan dimanfaatkan). Tidak terdapat penambahan BPYBDS pada tahun 2025. Rincian daftar BPYBDS disajikan pada Lampiran 9.',
      sub7FiskalYears: [y - 3, y - 2, y - 1, y],
      sub7FiskalRows: [
        { id: 'fk-1', kode: '1', uraian: 'Dividen / Bagian Laba Pemda', tahunMinus3: 0, tahunMinus2: 0, tahunMinus1: 0, tahunIni: 0 },
        { id: 'fk-2', kode: '2a', uraian: 'Pajak Pertambahan Nilai (PPN)', tahunMinus3: 0, tahunMinus2: 0, tahunMinus1: 0, tahunIni: 0 },
        { id: 'fk-3', kode: '2b', uraian: 'Pajak Penghasilan (PPh)', tahunMinus3: 154966246, tahunMinus2: 99650381, tahunMinus1: 69770128, tahunIni: 82394693 },
        { id: 'fk-4', kode: '3a', uraian: 'Pajak Air Permukaan (PAP)', tahunMinus3: 25217250, tahunMinus2: 33765590, tahunMinus1: 25904078, tahunIni: 42000900 },
        { id: 'fk-5', kode: '3b', uraian: 'PBB, Pajak, dan Retribusi Daerah Lainnya', tahunMinus3: 53802652, tahunMinus2: 26597070, tahunMinus1: 16239212, tahunIni: 4198058 },
      ],
      sub7FiskalNarasi:
        'Total kontribusi fiskal Tahun Buku 2025 sebesar Rp128.593.651,00 (Pemerintah Pusat Rp82.394.693,00; Pemerintah Daerah Rp46.198.958,00), meningkat dari tahun 2024 sebesar Rp111.913.418,00. Setoran dividen masih Rp0,00 karena perusahaan membukukan rugi bersih.',
      sub8KerjasamaNarasi:
        'Perusahaan melaksanakan 2 perjanjian KSO pemakaian air sebagai sumber air baku (tapping) program PAMSIMAS dengan BPSPAMS Jorong Sei Raya (Nagari Padang Matinggi, Kec. Rao) dan BUMNAG Talago Saiyo (Nagari Tanjuang Baringin Selatan, Kec. Lubuk Sikaping) dengan kewajiban pembayaran berbasis Water Meter. Tidak ada proyek kerja sama KPBU/DPP. Rincian disajikan pada Lampiran 17.',
      sub9AsetUtangNarasi:
        'Kebijakan pengelolaan aset telah ditetapkan melalui SK Direktur Nomor 75A/KPTS/P-TIRTA SAIYO/PAS/2025 tanggal 4 Agustus 2025 dan didukung pemetaan jaringan pipa berbasis GIS & SAS Planet. Perusahaan tidak memiliki utang kepada Pemerintah Pusat (Lampiran 7).',
      sub10GcgMrSpiNarasi:
        'Perumda berupaya menerapkan GCG melalui pembentukan Tim GCG dan penyusunan pedoman GCG. Satgas Manajemen Risiko telah ditetapkan melalui SK Direktur Nomor 70/KPTS/P-TIRTA SAIYO/PAS/2025 tanggal 13 Juli 2025, namun kebijakan MR masih dalam penyusunan. SPI telah dibentuk berdasarkan SK Direktur Nomor 54/KPTS/P-TirtaSaiyo/PAS/2023 dengan 2 personil tetap dan sedang memperkuat kapabilitas serta penyusunan Piagam Audit Intern (IAC). Rincian profil GCG, MR, SPI, dan SPIP tersaji pada Lampiran 18.',
      sub10FraudNarasi:
        'Perumda Air Minum Tirta Saiyo belum menyusun penilaian risiko fraud secara formal, dan sepanjang Tahun 2025 tidak terdapat peristiwa berindikasi fraud yang sedang dalam penyelidikan/penyidikan Aparat Penegak Hukum (APH). Penguatan deteksi dini dilakukan melalui pengoperasian Portal WBS SPI.',
      sub10GoingConcernYears: [y - 4, y - 3, y - 2, y - 1, y],
      sub10Tren5TahunRows: [
        { id: 'tr-1', uraian: 'Kesehatan / KemenPUPR', values: ['Kurang Sehat / 2,70', 'Sehat / 3,09', 'Sehat / 3,05', 'Sehat / 2,87', 'Sehat / 3,18'], simpulan: 'Naik' },
        { id: 'tr-2', uraian: 'Cakupan Layanan Teknis', values: ['41,95%', '47,04%', '30,84%', '30,76%', '30,33%'], simpulan: 'Turun' },
        { id: 'tr-3', uraian: 'Tren Springate (Z-Score)', values: ['-3,568', '-6,690', '-1,765', '-5,048', '-6,026'], simpulan: 'Turun' },
      ],
      sub10GoingConcernNarasi:
        'Nilai Springate tahun 2025 menurun menjadi -6,026 (< ambang batas 0,862), menunjukkan tekanan keuangan serius akibat kerugian berulang sehingga belum memenuhi amanat pendirian BUMD dalam PP Nomor 54 Tahun 2017. Prioritas manajemen harus diarahkan pada peningkatan profitabilitas, optimalisasi kapasitas produksi, penurunan NRW, dan efisiensi beban operasi. Rincian perhitungan 8 tahun (2018–2025) disajikan pada Lampiran 19.',
      sub10PeristiwaPentingNarasi:
        'Sampai dengan berakhirnya evaluasi, belum ditetapkan Dewan Pengawas Perumda Air Minum Tirta Saiyo yang baru setelah pemberhentian Dewan Pengawas sebelumnya melalui SK Bupati Pasaman Nomor 188.45/201/BUP-PAS/2024 tanggal 16 Mei 2024.',
      sub10TlrIntro:
        'Dari 15 rekomendasi evaluasi kinerja tahun sebelumnya, sebanyak 10 rekomendasi telah ditindaklanjuti penuh (66,67%), 1 rekomendasi ditindaklanjuti sebagian, dan 4 rekomendasi belum ditindaklanjuti dengan rincian berikut:',
      sub10TlrPrevRows: [
        { id: 'tlr-1', no: 1, rekomendasi: 'Meningkatkan pendapatan dengan melakukan penyesuaian tarif', statusTl: 'Ya', uraianTl: 'Terdapat penetapan tarif air 2025 (SK Bupati No. 188.45/358/BUP-PAS/2025)', penyebabBelum: '-' },
        { id: 'tlr-2', no: 2, rekomendasi: 'Meningkatkan penagihan piutang', statusTl: 'Ya', uraianTl: 'Efektivitas penagihan meningkat dari 69,12% menjadi 79,18%', penyebabBelum: '-' },
        { id: 'tlr-3', no: 3, rekomendasi: 'Melakukan efisiensi biaya operasional', statusTl: 'Tidak', uraianTl: 'Beban perusahaan meningkat', penyebabBelum: 'Terjadi bencana banjir dan kekeringan yang meningkatkan beban pemeliharaan' },
        { id: 'tlr-4', no: 4, rekomendasi: 'Meningkatkan cakupan pelayanan dengan menambah sambungan rumah', statusTl: 'Ya', uraianTl: 'Terdapat pertumbuhan pelanggan dan realisasi sambungan baru (+396 SR)', penyebabBelum: '-' },
        { id: 'tlr-5', no: 5, rekomendasi: 'Mempercepat pemasangan SR', statusTl: 'Ya', uraianTl: 'Kecepatan penyambungan baru meningkat menjadi ≤6 hari', penyebabBelum: '-' },
        { id: 'tlr-6', no: 6, rekomendasi: 'Penggantian water meter dan peneraan/kalibrasi meter', statusTl: 'Ya', uraianTl: 'Penggantian/kalibrasi meter meningkat menjadi 2.074 unit (10,23%)', penyebabBelum: '-' },
        { id: 'tlr-7', no: 7, rekomendasi: 'Berkoordinasi dengan Dinkes untuk penambahan jumlah uji kualitas air eksternal', statusTl: 'Tidak', uraianTl: 'Belum terealisasi uji eksternal', penyebabBelum: 'Belum ada bukti tindakan koordinasi formal dan keterbatasan reagen' },
        { id: 'tlr-8', no: 8, rekomendasi: 'Bersama Pemda menyusun Jakstra SPAM dan RPAM', statusTl: 'Ya', uraianTl: 'Terdapat rapat dan penyusunan draf Jakstra SPAM dan RPAM', penyebabBelum: '-' },
        { id: 'tlr-9', no: 9, rekomendasi: 'Mengurus perizinan pengambilan air baku (SIPA/SIPSDA)', statusTl: 'Ya', uraianTl: 'Perusahaan telah mengajukan SIPA untuk seluruh sumber (1 telah terbit)', penyebabBelum: '-' },
        { id: 'tlr-10', no: 10, rekomendasi: 'Mengusulkan penetapan Baku Mutu Air kepada Pemkab Pasaman', statusTl: 'Tidak', uraianTl: 'Belum ada surat usulan penetapan baku mutu air baku', penyebabBelum: 'Pengelolaan kualitas air belum diikuti pengusulan resmi penetapan baku mutu ke Pemda' },
        { id: 'tlr-11', no: 11, rekomendasi: 'Menyusun dan menetapkan tarif air sesuai Permendagri 21/2020', statusTl: 'Ya', uraianTl: 'Penetapan tarif air 2025 telah mempertimbangkan Permendagri 21/2020', penyebabBelum: '-' },
        { id: 'tlr-12', no: 12, rekomendasi: 'Memasang atau memperbaiki water meter induk pada setiap sumber, produksi dan distribusi serta membuat SOP pencatatannya', statusTl: 'Sebagian', uraianTl: 'Sudah ada SOP pencatatan water meter induk, namun belum semua WM diperbaiki', penyebabBelum: 'Masih terdapat 6 water meter reservoir rusak' },
        { id: 'tlr-13', no: 13, rekomendasi: 'Melakukan perbaikan dan pengamanan aset sumber Batu Hampar (Unit Panti) dan sumber Toboh (Unit Simpati)', statusTl: 'Ya', uraianTl: 'Telah dilakukan pemasangan penanda dan pengamanan pada Unit Toboh dan Unit Panti', penyebabBelum: '-' },
        { id: 'tlr-14', no: 14, rekomendasi: 'Membuat kebijakan pengelolaan aset dan SOP tata kelola persediaan serta meningkatkan kompetensi pengurus gudang', statusTl: 'Tidak', uraianTl: 'Kebijakan aset belum meliputi tata kelola persediaan & belum ada pelatihan pengurus gudang', penyebabBelum: 'Belum tersedia program pelatihan pengurus gudang pada Perpamsi' },
        { id: 'tlr-15', no: 15, rekomendasi: 'Melakukan penyesuaian aturan kepegawaian sesuai Permendagri Nomor 23 Tahun 2024', statusTl: 'Ya', uraianTl: 'Telah terbit Perdir Nomor 1/P-TIRTA SAIYO/II/2026 tentang SOTK tanggal 26 Februari 2026', penyebabBelum: '-' },
      ],
    },
    customTables: [],
  };
}
