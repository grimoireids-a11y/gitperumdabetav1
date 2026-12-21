import {
  EvkinAccountLine,
  EvkinAspekTeknisUnitRow,
  EvkinBebanSektorItem,
  EvkinDiklatSertifikatRow,
  EvkinEkuitasRow,
  EvkinKecamatanPelangganRow,
  EvkinKepmendagriIndicator,
  EvkinKualitasAirBulanRow,
  EvkinLampiran10Cakupan,
  EvkinLampiran11KualitasAir,
  EvkinLampiran12PendapatanTarif,
  EvkinLampiran13Fcr,
  EvkinLampiran14BebanUsaha,
  EvkinLampiran15ManajerialTeknis,
  EvkinLampiran16Produksi,
  EvkinLampiran17Kerjasama,
  EvkinLampiran18GcgMrSpi,
  EvkinLampiran19Springate,
  EvkinLampiran1Neraca,
  EvkinLampiran2LabaRugi,
  EvkinLampiran3Ekuitas,
  EvkinLampiran4ArusKas,
  EvkinLampiran5Pupr,
  EvkinLampiran6Kepmendagri,
  EvkinLampiran7UtangPusat,
  EvkinLampiran8PenyertaanHibah,
  EvkinLampiran8Row,
  EvkinLampiran9Bpybds,
  EvkinLampiran9Row,
  EvkinPeriodType,
  EvkinPuprIndicator,
  EvkinReport,
  EvkinSpipSubElement,
  EvkinSpringateYearRow,
  EvkinStatusPengelolaanUnitRow,
} from '../types/evkin';
import {
  buildEvkinDocId,
  buildEvkinPeriodLabel,
  EVKIN_MONTH_NAMES,
  recalculateEvkinReport,
} from '../lib/evkinEngine';
import {
  buildEvkin2025Bab1,
  buildEvkin2025Bab2,
  buildEvkin2025Cover,
} from './evkinTemplate2025Narratives';

// ==========================================
// LAMPIRAN 1: NERACA
// ==========================================
export function buildLampiran1Neraca2025(year: number, blank = false): EvkinLampiran1Neraca {
  const z = (v: number) => (blank ? 0 : v);
  const lines: EvkinAccountLine[] = [
    { id: 'n_aset', section: 'ASET', group: 'TOTAL_ASET', label: 'ASET', level: 0, isSubtotal: true, currentYear: z(44632454008), prevYear: z(46672484002) },
    { id: 'n_al', section: 'ASET', group: 'ASET_LANCAR', label: 'ASET LANCAR', level: 1, isSubtotal: true, currentYear: z(7304008064), prevYear: z(6675092820) },
    { id: 'n_kas_bank', section: 'ASET', group: 'ASET_LANCAR', label: 'Kas dan Bank', level: 2, isSubtotal: true, currentYear: z(1842641149), prevYear: z(1788537178) },
    { id: 'n_kas', section: 'ASET', group: 'ASET_LANCAR', label: 'Kas', level: 3, currentYear: z(82500000), prevYear: z(52500000) },
    { id: 'n_bank', section: 'ASET', group: 'ASET_LANCAR', label: 'Bank', level: 3, currentYear: z(1760141149), prevYear: z(1736037178) },
    { id: 'n_inv_jp', section: 'ASET', group: 'ASET_LANCAR', label: 'Investasi Jangka Pendek', level: 2, isSubtotal: true, currentYear: 0, prevYear: 0 },
    { id: 'n_piutang_usaha_net', section: 'ASET', group: 'ASET_LANCAR', label: 'Piutang Usaha (Net)', level: 2, isSubtotal: true, currentYear: z(4304758838), prevYear: z(3602499976) },
    { id: 'n_piutang_air', section: 'ASET', group: 'ASET_LANCAR', label: 'Piutang Air', level: 3, currentYear: z(4304758838), prevYear: z(12071860346) },
    { id: 'n_piutang_non_air', section: 'ASET', group: 'ASET_LANCAR', label: 'Piutang Non Air', level: 3, currentYear: 0, prevYear: 0 },
    { id: 'n_penyisihan_pu', section: 'ASET', group: 'ASET_LANCAR', label: 'Penyisihan Piutang Usaha', level: 3, currentYear: 0, prevYear: z(-8469360370) },
    { id: 'n_piutang_non_usaha_net', section: 'ASET', group: 'ASET_LANCAR', label: 'Piutang Non Usaha (Net)', level: 2, isSubtotal: true, currentYear: z(50117968), prevYear: z(15245776) },
    { id: 'n_piutang_non_usaha', section: 'ASET', group: 'ASET_LANCAR', label: 'Piutang Non Usaha', level: 3, currentYear: z(50117968), prevYear: z(17910776) },
    { id: 'n_penyisihan_pnu', section: 'ASET', group: 'ASET_LANCAR', label: 'Penyisihan Piutang Non Usaha', level: 3, currentYear: 0, prevYear: z(-2665000) },
    { id: 'n_persediaan', section: 'ASET', group: 'ASET_LANCAR', label: 'Persediaan', level: 2, isSubtotal: true, currentYear: z(1079081776), prevYear: z(1261018223) },
    { id: 'n_pers_kimia', section: 'ASET', group: 'ASET_LANCAR', label: 'Persediaan Bahan Operasi Kimia', level: 3, currentYear: z(30742510), prevYear: z(39973540) },
    { id: 'n_pers_ops', section: 'ASET', group: 'ASET_LANCAR', label: 'Persediaan Bahan Operasi Lainnya', level: 3, currentYear: z(49264900), prevYear: z(35840389) },
    { id: 'n_pers_inst', section: 'ASET', group: 'ASET_LANCAR', label: 'Persediaan Bahan Instalasi', level: 3, currentYear: z(947898977), prevYear: z(1139473695) },
    { id: 'n_pers_lain', section: 'ASET', group: 'ASET_LANCAR', label: 'Persediaan Lain-lain', level: 3, currentYear: z(51175389), prevYear: z(45730599) },
    { id: 'n_bayar_dimuka', section: 'ASET', group: 'ASET_LANCAR', label: 'Pembayaran Dimuka', level: 2, isSubtotal: true, currentYear: z(27408333), prevYear: z(7791667) },
    { id: 'n_inv_jkp', section: 'ASET', group: 'ASET_NON_LANCAR', label: 'INVESTASI JANGKA PANJANG', level: 1, isSubtotal: true, currentYear: 0, prevYear: 0 },
    { id: 'n_prop_inv', section: 'ASET', group: 'ASET_NON_LANCAR', label: 'PROPERTI INVESTASI', level: 1, isSubtotal: true, currentYear: 0, prevYear: 0 },
    { id: 'n_aset_tetap', section: 'ASET', group: 'ASET_TETAP', label: 'ASET TETAP (Net)', level: 1, isSubtotal: true, currentYear: z(37328445944), prevYear: z(39997391182) },
    { id: 'n_at_perolehan', section: 'ASET', group: 'ASET_TETAP', label: 'Nilai Perolehan Aset Tetap', level: 2, isSubtotal: true, currentYear: z(98338668863), prevYear: z(96369399542) },
    { id: 'n_at_tanah', section: 'ASET', group: 'ASET_TETAP', label: 'Tanah dan Penyempurnaan Tanah', level: 3, currentYear: z(2455661723), prevYear: z(2244361723) },
    { id: 'n_at_sumber', section: 'ASET', group: 'ASET_TETAP', label: 'Instalasi Sumber Air', level: 3, currentYear: z(3028802481), prevYear: z(3013240481) },
    { id: 'n_at_pompa', section: 'ASET', group: 'ASET_TETAP', label: 'Instalasi Pompa', level: 3, currentYear: z(456514367), prevYear: z(324663367) },
    { id: 'n_at_pengolahan', section: 'ASET', group: 'ASET_TETAP', label: 'Instalasi Pengolahan Air', level: 3, currentYear: z(20201782000), prevYear: z(20179926000) },
    { id: 'n_at_trandis', section: 'ASET', group: 'ASET_TETAP', label: 'Instalasi Transmisi dan Distribusi', level: 3, currentYear: z(65648925422), prevYear: z(64262425608) },
    { id: 'n_at_bangunan', section: 'ASET', group: 'ASET_TETAP', label: 'Bangunan / Gedung', level: 3, currentYear: z(2832151936), prevYear: z(2772768936) },
    { id: 'n_at_peralatan', section: 'ASET', group: 'ASET_TETAP', label: 'Peralatan dan Perlengkapan', level: 3, currentYear: z(1011768304), prevYear: z(1011768297) },
    { id: 'n_at_kendaraan', section: 'ASET', group: 'ASET_TETAP', label: 'Kendaraan / Alat Pengangkutan', level: 3, currentYear: z(2051336650), prevYear: z(1934778650) },
    { id: 'n_at_inventaris', section: 'ASET', group: 'ASET_TETAP', label: 'Inventaris / Perabot Kantor', level: 3, currentYear: z(651725980), prevYear: z(625466480) },
    { id: 'n_at_akum_susut', section: 'ASET', group: 'ASET_TETAP', label: 'Akumulasi Penyusutan', level: 2, currentYear: z(-61010222919), prevYear: z(-56372008360) },
    { id: 'n_aset_lain', section: 'ASET', group: 'ASET_LAINNYA', label: 'ASET LAINNYA', level: 1, isSubtotal: true, currentYear: 0, prevYear: 0 },

    { id: 'n_kew_ekuitas', section: 'KEWAJIBAN_EKUITAS', group: 'TOTAL_PASSIVA', label: 'KEWAJIBAN DAN EKUITAS', level: 0, isSubtotal: true, currentYear: z(44632454008), prevYear: z(46672484002) },
    { id: 'n_kewajiban', section: 'KEWAJIBAN_EKUITAS', group: 'KEWAJIBAN', label: 'KEWAJIBAN', level: 1, isSubtotal: true, currentYear: z(2418067337), prevYear: z(2256849419) },
    { id: 'n_kew_jp', section: 'KEWAJIBAN_EKUITAS', group: 'KEWAJIBAN_JP', label: 'KEWAJIBAN JANGKA PENDEK', level: 2, isSubtotal: true, currentYear: z(201493269), prevYear: z(278193312) },
    { id: 'n_hutang_lancar', section: 'KEWAJIBAN_EKUITAS', group: 'KEWAJIBAN_JP', label: 'Hutang Lancar', level: 2, isSubtotal: true, currentYear: z(161592019), prevYear: z(224568062) },
    { id: 'n_hutang_usaha', section: 'KEWAJIBAN_EKUITAS', group: 'KEWAJIBAN_JP', label: 'Hutang Usaha', level: 3, currentYear: z(63147018), prevYear: z(56478520) },
    { id: 'n_hutang_non_usaha', section: 'KEWAJIBAN_EKUITAS', group: 'KEWAJIBAN_JP', label: 'Hutang Non Usaha', level: 3, currentYear: z(74888907), prevYear: z(145091988) },
    { id: 'n_biaya_ymhd', section: 'KEWAJIBAN_EKUITAS', group: 'KEWAJIBAN_JP', label: 'Biaya Yang Masih Harus Dibayar', level: 3, currentYear: z(19496474), prevYear: z(19496474) },
    { id: 'n_pend_dimuka', section: 'KEWAJIBAN_EKUITAS', group: 'KEWAJIBAN_JP', label: 'Pendapatan Diterima Dimuka', level: 3, currentYear: z(3591000), prevYear: z(2850000) },
    { id: 'n_hutang_pajak', section: 'KEWAJIBAN_EKUITAS', group: 'KEWAJIBAN_JP', label: 'Hutang Pajak', level: 3, currentYear: z(468620), prevYear: z(651080) },
    { id: 'n_kew_lain_jp', section: 'KEWAJIBAN_EKUITAS', group: 'KEWAJIBAN_JP', label: 'Kewajiban Jangka Pendek Lainnya', level: 3, currentYear: z(39901250), prevYear: z(53625250) },
    { id: 'n_kew_jkp', section: 'KEWAJIBAN_EKUITAS', group: 'KEWAJIBAN_JKP', label: 'KEWAJIBAN JANGKA PANJANG (Imbalan Pasca Kerja / Lainnya)', level: 2, isSubtotal: true, currentYear: z(1916052854), prevYear: z(1978656107) },
    { id: 'n_kew_lain2', section: 'KEWAJIBAN_EKUITAS', group: 'KEWAJIBAN_LAIN', label: 'KEWAJIBAN LAIN-LAIN (Pendapatan / Pajak Tangguhan)', level: 2, isSubtotal: true, currentYear: z(300521214), prevYear: 0 },

    { id: 'n_ekuitas', section: 'KEWAJIBAN_EKUITAS', group: 'EKUITAS', label: 'EKUITAS', level: 1, isSubtotal: true, currentYear: z(42214386671), prevYear: z(44415634583) },
    { id: 'n_ek_pemda', section: 'KEWAJIBAN_EKUITAS', group: 'EKUITAS', label: 'Kekayaan Pemda Yang Dipisahkan (Pemkab Pasaman)', level: 2, currentYear: z(44506642473), prevYear: z(44506642473) },
    { id: 'n_ek_bpybds', section: 'KEWAJIBAN_EKUITAS', group: 'EKUITAS', label: 'Bantuan Pemerintah Yang Belum Ditetapkan Statusnya (BPYBDS)', level: 2, currentYear: z(35580961248), prevYear: z(35580961248) },
    { id: 'n_ek_hibah', section: 'KEWAJIBAN_EKUITAS', group: 'EKUITAS', label: 'Modal Lainnya (Modal Hibah)', level: 2, currentYear: z(513212981), prevYear: z(513212981) },
    { id: 'n_ek_cadangan', section: 'KEWAJIBAN_EKUITAS', group: 'EKUITAS', label: 'Cadangan Umum & Tujuan', level: 2, currentYear: 0, prevYear: 0 },
    { id: 'n_ek_laba_ditahan', section: 'KEWAJIBAN_EKUITAS', group: 'EKUITAS', label: 'Laba Ditahan (Saldo Akhir Tahun Lalu)', level: 2, currentYear: z(-36192052766), prevYear: z(-34004815232) },
    { id: 'n_ek_laba_berjalan', section: 'KEWAJIBAN_EKUITAS', group: 'EKUITAS', label: 'Laba / (Rugi) Periode Berjalan', level: 2, currentYear: z(-2194377265), prevYear: z(-2180366887) },
  ];

  return {
    asOfDateCurrent: `31 Desember ${year}`,
    asOfDatePrev: `31 Desember ${year - 1}`,
    lines,
  };
}

// ==========================================
// LAMPIRAN 2: LABA RUGI
// ==========================================
export function buildLampiran2LabaRugi2025(year: number, blank = false): EvkinLampiran2LabaRugi {
  const z = (v: number) => (blank ? 0 : v);
  const lines: EvkinAccountLine[] = [
    { id: 'lr_pendapatan', section: 'PENDAPATAN', group: 'TOTAL_PENDAPATAN', label: 'PENDAPATAN', level: 0, isSubtotal: true, currentYear: z(16146677609), prevYear: z(14841464772) },
    { id: 'lr_pend_ops', section: 'PENDAPATAN', group: 'PEND_OPS', label: 'PENDAPATAN OPERASIONAL', level: 1, isSubtotal: true, currentYear: z(15990635319), prevYear: z(14770279036) },
    { id: 'lr_pend_air', section: 'PENDAPATAN', group: 'PEND_AIR', label: 'Pendapatan Penjualan Air', level: 2, isSubtotal: true, currentYear: z(14459585400), prevYear: z(13333227200) },
    { id: 'lr_harga_air', section: 'PENDAPATAN', group: 'PEND_AIR', label: 'Harga Air', level: 3, currentYear: z(14411345000), prevYear: z(13244196800) },
    { id: 'lr_beban_tetap', section: 'PENDAPATAN', group: 'PEND_AIR', label: 'Beban Tetap Pelanggan', level: 3, currentYear: 0, prevYear: 0 },
    { id: 'lr_air_lain', section: 'PENDAPATAN', group: 'PEND_AIR', label: 'Pendapatan Air Lainnya', level: 3, currentYear: z(48240400), prevYear: z(89030400) },
    { id: 'lr_pend_non_air', section: 'PENDAPATAN', group: 'PEND_NON_AIR', label: 'Pendapatan Non Air', level: 2, isSubtotal: true, currentYear: z(1531049919), prevYear: z(1437051836) },
    { id: 'lr_samb_baru', section: 'PENDAPATAN', group: 'PEND_NON_AIR', label: 'Pendapatan Sambungan Baru', level: 3, currentYear: z(792377522), prevYear: z(627554286) },
    { id: 'lr_denda', section: 'PENDAPATAN', group: 'PEND_NON_AIR', label: 'Pendapatan Denda', level: 3, currentYear: z(661005000), prevYear: z(740879350) },
    { id: 'lr_samb_kembali', section: 'PENDAPATAN', group: 'PEND_NON_AIR', label: 'Pendapatan Penyambungan Kembali', level: 3, currentYear: z(16410000), prevYear: z(11510000) },
    { id: 'lr_ganti_meter', section: 'PENDAPATAN', group: 'PEND_NON_AIR', label: 'Pendapatan Penggantian Meter Air', level: 3, currentYear: z(1600000), prevYear: z(699200) },
    { id: 'lr_non_air_lain', section: 'PENDAPATAN', group: 'PEND_NON_AIR', label: 'Pendapatan Non Air Lainnya', level: 3, currentYear: z(59657397), prevYear: z(56409000) },
    { id: 'lr_pend_non_ops', section: 'PENDAPATAN', group: 'PEND_NON_OPS', label: 'PENDAPATAN NON OPERASIONAL', level: 1, isSubtotal: true, currentYear: z(156042290), prevYear: z(71185736) },

    { id: 'lr_beban', section: 'BEBAN', group: 'TOTAL_BEBAN', label: 'BEBAN', level: 0, isSubtotal: true, currentYear: z(18040533660), prevYear: z(17021831659) },
    { id: 'lr_beban_ops', section: 'BEBAN', group: 'BEBAN_OPS', label: 'BEBAN OPERASIONAL', level: 1, isSubtotal: true, currentYear: z(18030585946), prevYear: z(17015236189) },
    { id: 'lr_b_pegawai', section: 'BEBAN', group: 'BEBAN_OPS', label: 'Beban Pegawai', level: 3, currentYear: z(9352327107), prevYear: z(9413937153) },
    { id: 'lr_b_listrik', section: 'BEBAN', group: 'BEBAN_OPS', label: 'Beban Listrik', level: 3, currentYear: z(108115496), prevYear: z(86585525) },
    { id: 'lr_b_bbm', section: 'BEBAN', group: 'BEBAN_OPS', label: 'Beban BBM', level: 3, currentYear: 0, prevYear: 0 },
    { id: 'lr_b_kimia', section: 'BEBAN', group: 'BEBAN_OPS', label: 'Beban Pemakaian Bahan Kimia', level: 3, currentYear: z(100181030), prevYear: z(110571835) },
    { id: 'lr_b_pemel', section: 'BEBAN', group: 'BEBAN_OPS', label: 'Beban Pemeliharaan', level: 3, currentYear: z(920810195), prevYear: z(737164708) },
    { id: 'lr_b_kantor', section: 'BEBAN', group: 'BEBAN_OPS', label: 'Beban Kantor', level: 3, currentYear: z(668748583), prevYear: z(630738586) },
    { id: 'lr_b_penyisihan', section: 'BEBAN', group: 'BEBAN_OPS', label: 'Beban Penyisihan Piutang', level: 3, currentYear: 0, prevYear: z(309474808) },
    { id: 'lr_b_penyusutan', section: 'BEBAN', group: 'BEBAN_OPS', label: 'Beban Penyusutan', level: 3, currentYear: z(4638214554), prevYear: z(4669192215) },
    { id: 'lr_b_lainnya', section: 'BEBAN', group: 'BEBAN_OPS', label: 'Beban Usaha Lainnya', level: 3, currentYear: z(2242188981), prevYear: z(1057571359) },
    { id: 'lr_beban_non_ops', section: 'BEBAN', group: 'BEBAN_NON_OPS', label: 'BEBAN NON OPERASIONAL', level: 1, isSubtotal: true, currentYear: z(9947714), prevYear: z(6595470) },

    { id: 'lr_ebt', section: 'HASIL', group: 'HASIL', label: 'LABA RUGI SEBELUM PAJAK PENGHASILAN', level: 0, isSubtotal: true, currentYear: z(-1893856051), prevYear: z(-2180366887) },
    { id: 'lr_pajak', section: 'HASIL', group: 'HASIL', label: 'PAJAK PENGHASILAN', level: 1, currentYear: z(300521214), prevYear: 0 },
    { id: 'lr_bersih', section: 'HASIL', group: 'HASIL', label: 'LABA RUGI BERSIH', level: 0, isSubtotal: true, currentYear: z(-2194377265), prevYear: z(-2180366887) },
  ];

  return {
    periodLabelCurrent: `Tahun ${year}`,
    periodLabelPrev: `Tahun ${year - 1}`,
    lines,
  };
}

// ==========================================
// LAMPIRAN 3: PERUBAHAN EKUITAS
// ==========================================
export function buildLampiran3Ekuitas2025(year: number, blank = false): EvkinLampiran3Ekuitas {
  const z = (v: number) => (blank ? 0 : v);
  const rows: EvkinEkuitasRow[] = [
    { id: 'ek-p-1', yearGroup: 'PREV', uraian: 'Saldo 1 Januari', kekayaanPemda: z(44506642473), bpybds: z(35580961248), modalLainnya: z(513212981), cadanganTujuan: 0, cadanganUmum: 0, saldoLabaDitahan: z(-33059611251) },
    { id: 'ek-p-2', yearGroup: 'PREV', uraian: 'Koreksi Audit', kekayaanPemda: 0, bpybds: 0, modalLainnya: 0, cadanganTujuan: 0, cadanganUmum: 0, saldoLabaDitahan: z(-945203981) },
    { id: 'ek-p-3', yearGroup: 'PREV', uraian: 'Mutasi Laba / (Rugi) Tahun Berjalan', kekayaanPemda: 0, bpybds: 0, modalLainnya: 0, cadanganTujuan: 0, cadanganUmum: 0, saldoLabaDitahan: z(-2180366887) },
    { id: 'ek-p-4', yearGroup: 'PREV', uraian: `Per 31 Desember ${year - 1}`, isEnding: true, kekayaanPemda: z(44506642473), bpybds: z(35580961248), modalLainnya: z(513212981), cadanganTujuan: 0, cadanganUmum: 0, saldoLabaDitahan: z(-36185182119) },
    { id: 'ek-c-1', yearGroup: 'CURRENT', uraian: 'Saldo 1 Januari', kekayaanPemda: z(44506642473), bpybds: z(35580961248), modalLainnya: z(513212981), cadanganTujuan: 0, cadanganUmum: 0, saldoLabaDitahan: z(-36185182119) },
    { id: 'ek-c-2', yearGroup: 'CURRENT', uraian: 'Koreksi Audit', kekayaanPemda: 0, bpybds: 0, modalLainnya: 0, cadanganTujuan: 0, cadanganUmum: 0, saldoLabaDitahan: z(-6870647) },
    { id: 'ek-c-3', yearGroup: 'CURRENT', uraian: 'Mutasi Laba / (Rugi) Tahun Berjalan', kekayaanPemda: 0, bpybds: 0, modalLainnya: 0, cadanganTujuan: 0, cadanganUmum: 0, saldoLabaDitahan: z(-2194377265) },
    { id: 'ek-c-4', yearGroup: 'CURRENT', uraian: `Per 31 Desember ${year}`, isEnding: true, kekayaanPemda: z(44506642473), bpybds: z(35580961248), modalLainnya: z(513212981), cadanganTujuan: 0, cadanganUmum: 0, saldoLabaDitahan: z(-38386430031) },
  ];
  return { rows };
}

// ==========================================
// LAMPIRAN 4: ARUS KAS
// ==========================================
export function buildLampiran4ArusKas2025(blank = false): EvkinLampiran4ArusKas {
  const z = (v: number) => (blank ? 0 : v);
  const lines: EvkinAccountLine[] = [
    { id: 'ak_op_laba', section: 'OPERASI', group: 'OPERASI', label: 'Laba (rugi) bersih', level: 2, currentYear: z(-2194377265), prevYear: z(-2180366887) },
    { id: 'ak_op_susut', section: 'OPERASI', group: 'OPERASI', label: 'Penyusutan', level: 2, currentYear: z(4638214554), prevYear: z(4669192215) },
    { id: 'ak_op_pu', section: 'OPERASI', group: 'OPERASI', label: 'Piutang Usaha', level: 2, currentYear: z(-702258862), prevYear: z(-403283592) },
    { id: 'ak_op_pl', section: 'OPERASI', group: 'OPERASI', label: 'Piutang Lain-lain', level: 2, currentYear: z(-34872192), prevYear: z(20762038) },
    { id: 'ak_op_pers', section: 'OPERASI', group: 'OPERASI', label: 'Persediaan', level: 2, currentYear: z(181936446), prevYear: z(135283215) },
    { id: 'ak_op_pjk_dm', section: 'OPERASI', group: 'OPERASI', label: 'Pajak dibayar dimuka', level: 2, currentYear: 0, prevYear: z(51305520) },
    { id: 'ak_op_by_dm', section: 'OPERASI', group: 'OPERASI', label: 'Biaya Dibayar Dimuka', level: 2, currentYear: z(-19616666), prevYear: z(20625000) },
    { id: 'ak_op_hu', section: 'OPERASI', group: 'OPERASI', label: 'Hutang Usaha', level: 2, currentYear: z(6668498), prevYear: z(-311892455) },
    { id: 'ak_op_hnu', section: 'OPERASI', group: 'OPERASI', label: 'Hutang Non Usaha', level: 2, currentYear: z(-70203081), prevYear: z(-287612618) },
    { id: 'ak_op_pdd', section: 'OPERASI', group: 'OPERASI', label: 'Pendapatan Diterima Dimuka', level: 2, currentYear: z(741000), prevYear: z(2850000) },
    { id: 'ak_op_hp', section: 'OPERASI', group: 'OPERASI', label: 'Hutang Pajak', level: 2, currentYear: z(-182460), prevYear: z(-25739) },
    { id: 'ak_op_ht', section: 'OPERASI', group: 'OPERASI', label: 'Hutang Titipan', level: 2, currentYear: z(-13724000), prevYear: z(9868750) },
    { id: 'ak_op_total', section: 'OPERASI', group: 'OPERASI', label: 'ARUS KAS BERSIH DARI AKTIVITAS OPERASI', level: 0, isSubtotal: true, currentYear: z(1792325972), prevYear: z(1726705447) },

    { id: 'ak_inv_at', section: 'INVESTASI', group: 'INVESTASI', label: 'Pelepasan (pemerolehan) Aset Tetap', level: 2, currentYear: z(-1969269314), prevYear: z(-2075623558) },
    { id: 'ak_inv_total', section: 'INVESTASI', group: 'INVESTASI', label: 'ARUS KAS BERSIH DARI AKTIVITAS INVESTASI', level: 0, isSubtotal: true, currentYear: z(-1969269314), prevYear: z(-2075623558) },

    { id: 'ak_pnd_ipk', section: 'PENDANAAN', group: 'PENDANAAN', label: 'Kewajiban Imbalan Pasca Kerja', level: 2, currentYear: z(-62603253), prevYear: z(447050209) },
    { id: 'ak_pnd_lpt', section: 'PENDANAAN', group: 'PENDANAAN', label: 'Liabilitas Pajak Tangguhan', level: 2, currentYear: z(300521214), prevYear: 0 },
    { id: 'ak_pnd_ltl', section: 'PENDANAAN', group: 'PENDANAAN', label: 'Laba tahun lalu / Koreksi Audit', level: 2, currentYear: z(-6870647), prevYear: z(-945203978) },
    { id: 'ak_pnd_total', section: 'PENDANAAN', group: 'PENDANAAN', label: 'ARUS KAS BERSIH DARI AKTIVITAS PENDANAAN', level: 0, isSubtotal: true, currentYear: z(231047314), prevYear: z(-498153769) },

    { id: 'ak_naik', section: 'RINGKASAN', group: 'RINGKASAN', label: 'KENAIKAN/(PENURUNAN) BERSIH KAS DAN SETARA KAS', level: 0, isSubtotal: true, currentYear: z(54103972), prevYear: z(-847071880) },
    { id: 'ak_awal', section: 'RINGKASAN', group: 'RINGKASAN', label: 'SALDO KAS SETARA KAS AWAL TAHUN', level: 1, currentYear: z(247014581), prevYear: z(394606865) },
    { id: 'ak_akhir_setara', section: 'RINGKASAN', group: 'RINGKASAN', label: 'SALDO KAS SETARA KAS AKHIR TAHUN', level: 1, currentYear: z(7382164478), prevYear: z(6988209613) },
    { id: 'ak_akhir', section: 'RINGKASAN', group: 'RINGKASAN', label: 'SALDO KAS AKHIR TAHUN', level: 0, isSubtotal: true, currentYear: z(7629831059), prevYear: z(7382164478) },
  ];
  return { lines };
}

// ==========================================
// LAMPIRAN 5: INDIKATOR KEMENPUPR (18 INDIKATOR)
// ==========================================
export function buildLampiran5Pupr2025(blank = false): EvkinLampiran5Pupr {
  const z = (v: number) => (blank ? 0 : v);
  const indicators: EvkinPuprIndicator[] = [
    // I. ASPEK KEUANGAN (0,25)
    { id: 'pupr_roe', code: 'I.1a', aspect: 'KEUANGAN', name: 'Return on Equity (ROE)', formulaTop: 'Laba Setelah Pajak', formulaBottom: 'Jumlah Ekuitas', formulaSuffix: 'X 100%', numerator: z(-2194377265), denominator: z(42214386671), weight: 0.055, unit: '%', rawValue: 0, score: 1, weightedScore: 0 },
    { id: 'pupr_bopo', code: 'I.1b', aspect: 'KEUANGAN', name: 'Rasio Operasional (BOPO)', formulaTop: 'Biaya Operasi', formulaBottom: 'Pendapatan Operasi', formulaSuffix: '', numerator: z(18030585946), denominator: z(15990635319), weight: 0.055, unit: 'ratio', rawValue: 0, score: 1, weightedScore: 0 },
    { id: 'pupr_cash_ratio', code: 'I.2a', aspect: 'KEUANGAN', name: 'Rasio Kas', formulaTop: 'Kas + Setara Kas', formulaBottom: 'Hutang Lancar', formulaSuffix: 'X 100%', numerator: z(1842641149), denominator: z(201493269), weight: 0.055, unit: '%', rawValue: 0, score: 1, weightedScore: 0 },
    { id: 'pupr_collection', code: 'I.2b', aspect: 'KEUANGAN', name: 'Efektifitas Penagihan', formulaTop: 'Jumlah Penerimaan Rekening Air', formulaBottom: 'Jumlah Rekening Air', formulaSuffix: 'X 100%', numerator: z(11410692450), denominator: z(14411345000), weight: 0.055, unit: '%', rawValue: 0, score: 1, weightedScore: 0 },
    { id: 'pupr_solvency', code: 'I.3', aspect: 'KEUANGAN', name: 'Solvabilitas', formulaTop: 'Total Aktiva', formulaBottom: 'Total Hutang', formulaSuffix: 'X 100%', numerator: z(44632454008), denominator: z(2418067337), weight: 0.03, unit: '%', rawValue: 0, score: 1, weightedScore: 0 },

    // II. ASPEK PELAYANAN (0,25)
    { id: 'pupr_coverage', code: 'II.1', aspect: 'PELAYANAN', name: 'Cakupan Pelayanan Teknis', formulaTop: 'Jumlah Penduduk Terlayani', formulaBottom: 'Jumlah Penduduk Wilayah Pelayanan', formulaSuffix: 'X 100%', numerator: z(86154), denominator: z(284054), weight: 0.05, unit: '%', rawValue: 0, score: 1, weightedScore: 0 },
    { id: 'pupr_growth', code: 'II.2', aspect: 'PELAYANAN', name: 'Pertumbuhan Pelanggan', formulaTop: 'Jml Pelanggan Thn Ini - Thn Lalu', formulaBottom: 'Jumlah Pelanggan Tahun Lalu', formulaSuffix: 'X 100%', numerator: z(396), denominator: z(26512), weight: 0.05, unit: '%', rawValue: 0, score: 1, weightedScore: 0 },
    { id: 'pupr_complaint', code: 'II.3', aspect: 'PELAYANAN', name: 'Penyelesaian Pengaduan', formulaTop: 'Pengaduan Selesai Ditangani', formulaBottom: 'Jumlah Pengaduan', formulaSuffix: 'X 100%', numerator: z(871), denominator: z(871), weight: 0.025, unit: '%', rawValue: 0, score: 1, weightedScore: 0 },
    { id: 'pupr_water_quality', code: 'II.4', aspect: 'PELAYANAN', name: 'Kualitas Air Pelanggan', formulaTop: 'Jml Uji Kualitas Yg Memenuhi Syarat', formulaBottom: 'Jumlah Titik Yg Diuji atau Titik Minimal', formulaSuffix: 'X 100%', numerator: 0, denominator: z(207), weight: 0.075, unit: '%', rawValue: 0, score: 1, weightedScore: 0 },
    { id: 'pupr_consumption', code: 'II.5', aspect: 'PELAYANAN', name: 'Konsumsi Air Domestik', formulaTop: 'Jml Air Yg Terjual pada Pel. Domestik', formulaBottom: 'Jumlah Pelanggan Domestik', formulaSuffix: '/ 12', numerator: z(3773638), denominator: z(19441), weight: 0.05, unit: 'm3', rawValue: 0, score: 1, weightedScore: 0 },

    // III. ASPEK OPERASIONAL (0,35)
    { id: 'pupr_production_eff', code: 'III.1', aspect: 'OPERASIONAL', name: 'Rasio Produksi', formulaTop: 'Volume Produksi Riil', formulaBottom: 'Jumlah Kapasitas Terpasang', formulaSuffix: 'X 100%', numerator: z(8036686), denominator: z(9902304), weight: 0.07, unit: '%', rawValue: 0, score: 1, weightedScore: 0 },
    { id: 'pupr_nrw', code: 'III.2', aspect: 'OPERASIONAL', name: 'Kehilangan Air (NRW)', formulaTop: 'Air Didistribusikan - Air Terjual', formulaBottom: 'Jumlah Air Didistribusikan', formulaSuffix: 'X 100%', numerator: z(1577910), denominator: z(5782291), weight: 0.07, unit: '%', rawValue: 0, score: 1, weightedScore: 0 },
    { id: 'pupr_service_hours', code: 'III.3', aspect: 'OPERASIONAL', name: 'Jam Operasi Layanan', formulaTop: 'Jumlah Waktu Pelayanan / Distribusi Setahun', formulaBottom: '365 Hari', formulaSuffix: '', numerator: z(8652), denominator: 365, weight: 0.08, unit: 'jam', rawValue: 0, score: 1, weightedScore: 0 },
    { id: 'pupr_pressure', code: 'III.4', aspect: 'OPERASIONAL', name: 'Tekanan Air pada SR', formulaTop: 'Jml Pelanggan dgn Tekanan >= 0,7 Bar', formulaBottom: 'Jumlah Pelanggan Aktif', formulaSuffix: 'X 100%', numerator: z(18730), denominator: z(20271), weight: 0.065, unit: '%', rawValue: 0, score: 1, weightedScore: 0 },
    { id: 'pupr_meter_cal', code: 'III.5', aspect: 'OPERASIONAL', name: 'Penggantian / Kalibrasi Meter Air', formulaTop: 'Jml Meter Air Diganti / Dikalibrasi Setahun', formulaBottom: 'Jumlah Pelanggan Aktif', formulaSuffix: 'X 100%', numerator: z(2074), denominator: z(20271), weight: 0.065, unit: '%', rawValue: 0, score: 1, weightedScore: 0 },

    // IV. ASPEK SDM (0,15)
    { id: 'pupr_staff_ratio', code: 'IV.1', aspect: 'SDM', name: 'Rasio Pegawai terhadap Pelanggan', formulaTop: 'Jumlah Pegawai', formulaBottom: 'Jumlah Seluruh Pelanggan / 1000', formulaSuffix: '', numerator: z(103), denominator: z(26.91), weight: 0.07, unit: 'pegawai', rawValue: 0, score: 1, weightedScore: 0 },
    { id: 'pupr_training_ratio', code: 'IV.2', aspect: 'SDM', name: 'Rasio Diklat Pegawai', formulaTop: 'Jumlah Pegawai Yang Ikut Diklat', formulaBottom: 'Jumlah Pegawai', formulaSuffix: 'X 100%', numerator: z(100), denominator: z(103), weight: 0.04, unit: '%', rawValue: 0, score: 1, weightedScore: 0 },
    { id: 'pupr_training_cost', code: 'IV.3', aspect: 'SDM', name: 'Rasio Biaya Diklat', formulaTop: 'Realisasi Biaya Diklat', formulaBottom: 'Realisasi Biaya Pegawai', formulaSuffix: 'X 100%', numerator: z(121167065), denominator: z(9352327107), weight: 0.04, unit: '%', rawValue: 0, score: 1, weightedScore: 0 },
  ];

  return {
    indicators,
    prevAspectScores: blank
      ? { keuangan: 0, pelayanan: 0, operasional: 0, sdm: 0, total: 0 }
      : { keuangan: 0.61, pelayanan: 0.45, operasional: 1.22, sdm: 0.59, total: 2.87 },
    aspectScores: { keuangan: 0, pelayanan: 0, operasional: 0, sdm: 0, total: 0 },
    category: 'SAKIT',
  };
}

// ==========================================
// LAMPIRAN 6: KEPMENDAGRI 47/1999 (30 INDIKATOR)
// ==========================================
export function buildLampiran6Kepmendagri2025(blank = false): EvkinLampiran6Kepmendagri {
  const z = (v: number) => (blank ? 0 : v);
  const indicators: EvkinKepmendagriIndicator[] = [
    // I. ASPEK KEUANGAN (Max 60 -> Bobot 45)
    { id: 'km_keu_1a', code: '1a', aspect: 'KEUANGAN', name: 'Rasio Laba terhadap Aktiva Produktif', formulaDesc: '(Laba Sebelum Pajak / Aktiva Produktif) x 100%', inputType: 'RATIO_PCT', maxPoints: 5, numeratorCurrent: z(-1893856051), denominatorCurrent: z(44632454008), numeratorPrev: z(-2180366887), denominatorPrev: z(46672484002), displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_keu_1b', code: '1b', aspect: 'KEUANGAN', name: 'Peningkatan Rasio Laba terhadap Aktiva Produktif', formulaDesc: 'Rasio Tahun Ini - Rasio Tahun Lalu', inputType: 'DELTA_PCT', maxPoints: 5, numeratorCurrent: z(-4.24), denominatorCurrent: z(-4.67), numeratorPrev: z(-4.67), denominatorPrev: z(-4.89), displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_keu_2a', code: '2a', aspect: 'KEUANGAN', name: 'Rasio Laba terhadap Penjualan', formulaDesc: '(Laba Sebelum Pajak / Pendapatan Operasi) x 100%', inputType: 'RATIO_PCT', maxPoints: 5, numeratorCurrent: z(-1893856051), denominatorCurrent: z(15990635319), numeratorPrev: z(-2180366887), denominatorPrev: z(14770279036), displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_keu_2b', code: '2b', aspect: 'KEUANGAN', name: 'Peningkatan Rasio Laba terhadap Penjualan', formulaDesc: 'Rasio Tahun Ini - Rasio Tahun Lalu', inputType: 'DELTA_PCT', maxPoints: 5, numeratorCurrent: z(-11.84), denominatorCurrent: z(-14.76), numeratorPrev: z(-14.76), denominatorPrev: z(-17.29), displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_keu_3', code: '3', aspect: 'KEUANGAN', name: 'Rasio Aktiva Lancar terhadap Utang Lancar', formulaDesc: 'Aktiva Lancar / Hutang Lancar', inputType: 'RATIO_DEC', maxPoints: 5, numeratorCurrent: z(7304008064), denominatorCurrent: z(201493269), numeratorPrev: z(6675092820), denominatorPrev: z(278193312), displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_keu_4', code: '4', aspect: 'KEUANGAN', name: 'Rasio Hutang Jangka Panjang terhadap Ekuitas', formulaDesc: 'Hutang Jangka Panjang / Ekuitas', inputType: 'RATIO_DEC', maxPoints: 5, numeratorCurrent: z(1916052854), denominatorCurrent: z(42214386671), numeratorPrev: z(1978656107), denominatorPrev: z(44415634583), displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_keu_5', code: '5', aspect: 'KEUANGAN', name: 'Rasio Total Aktiva terhadap Total Utang', formulaDesc: 'Total Aktiva / Total Hutang', inputType: 'RATIO_DEC', maxPoints: 5, numeratorCurrent: z(44632454008), denominatorCurrent: z(2418067337), numeratorPrev: z(46672484002), denominatorPrev: z(2256849419), displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_keu_6', code: '6', aspect: 'KEUANGAN', name: 'Rasio Biaya Operasi terhadap Pendapatan Operasi', formulaDesc: 'Total Biaya Operasi / Total Pendapatan Operasi', inputType: 'RATIO_DEC', maxPoints: 5, numeratorCurrent: z(18030585946), denominatorCurrent: z(15990635319), numeratorPrev: z(17015236189), denominatorPrev: z(14770279036), displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_keu_7', code: '7', aspect: 'KEUANGAN', name: 'Rasio Laba Operasi Sblm Penyusutan thd Angsuran Pokok & Bunga', formulaDesc: 'Laba Operasi sblm Penyusutan / (Angsuran Pokok + Bunga)', inputType: 'RATIO_DEC', maxPoints: 5, numeratorCurrent: z(2598263927), denominatorCurrent: 0, numeratorPrev: z(2424235062), denominatorPrev: 0, displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_keu_8', code: '8', aspect: 'KEUANGAN', name: 'Rasio Aktiva Produktif terhadap Penjualan Air', formulaDesc: 'Aktiva Produktif / Penjualan Air', inputType: 'RATIO_DEC', maxPoints: 5, numeratorCurrent: z(44632454008), denominatorCurrent: z(14459585400), numeratorPrev: z(46672484002), denominatorPrev: z(13333227200), displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_keu_9', code: '9', aspect: 'KEUANGAN', name: 'Jangka Waktu Penagihan Piutang', formulaDesc: 'Piutang Usaha / Jumlah Penjualan per Hari', inputType: 'DAYS', maxPoints: 5, numeratorCurrent: z(4304758838), denominatorCurrent: z(44418431), numeratorPrev: z(3602499976), denominatorPrev: z(41028553), displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_keu_10', code: '10', aspect: 'KEUANGAN', name: 'Efektifitas Penagihan', formulaDesc: '(Rekening Tertagih / Penjualan Air) x 100%', inputType: 'RATIO_PCT', maxPoints: 5, numeratorCurrent: z(11410692450), denominatorCurrent: z(14459585400), numeratorPrev: z(9153740650), denominatorPrev: z(13333227200), displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },

    // II. ASPEK OPERASIONAL (Max 47 -> Bobot 40)
    { id: 'km_ops_1a', code: '1a', aspect: 'OPERASIONAL', name: 'Cakupan Pelayanan', formulaDesc: '(Jumlah Penduduk Terlayani / Jumlah Penduduk) x 100%', inputType: 'RATIO_PCT', maxPoints: 5, numeratorCurrent: z(86380), denominatorCurrent: z(317415), numeratorPrev: z(86630), denominatorPrev: z(313837), displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_ops_1b', code: '1b', aspect: 'OPERASIONAL', name: 'Peningkatan Cakupan Pelayanan', formulaDesc: 'Cakupan Tahun Ini - Cakupan Tahun Lalu', inputType: 'DELTA_PCT', maxPoints: 5, numeratorCurrent: z(27.21), denominatorCurrent: z(27.6), numeratorPrev: z(27.6), denominatorPrev: z(27.68), displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_ops_2', code: '2', aspect: 'OPERASIONAL', name: 'Kualitas Air Distribusi', formulaDesc: '3=MSAM (Air Minum), 2=MSAB (Air Bersih), 1=TMS', inputType: 'KUALITAS', maxPoints: 3, numeratorCurrent: 0, denominatorCurrent: 0, gradeCurrent: blank ? 'TMS' : 'MSAB', numeratorPrev: 0, denominatorPrev: 0, gradePrev: blank ? 'TMS' : 'MSAB', displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_ops_3', code: '3', aspect: 'OPERASIONAL', name: 'Kontinuitas Air', formulaDesc: '2=Semua Pelanggan 24 Jam, 1=Tidak Semua Pelanggan', inputType: 'KONTINUITAS', maxPoints: 2, numeratorCurrent: 0, denominatorCurrent: 0, gradeCurrent: 'Tidak Semua Pelanggan', numeratorPrev: 0, denominatorPrev: 0, gradePrev: 'Tidak Semua Pelanggan', displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_ops_4', code: '4', aspect: 'OPERASIONAL', name: 'Produktifitas Pemanfaatan Instalasi Produksi', formulaDesc: '(Kapasitas Produksi Riil / Kapasitas Terpasang) x 100%', inputType: 'RATIO_PCT', maxPoints: 4, numeratorCurrent: z(9547563), denominatorCurrent: z(9902304), numeratorPrev: z(9468723), denominatorPrev: z(9902304), displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_ops_5a', code: '5a', aspect: 'OPERASIONAL', name: 'Tingkat Kehilangan Air', formulaDesc: '((Air Didistribusikan - Air Terjual) / Air Didistribusikan) x 100%', inputType: 'RATIO_PCT', maxPoints: 4, numeratorCurrent: z(1577910), denominatorCurrent: z(5782291), numeratorPrev: z(1560872), denominatorPrev: z(5641039), displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_ops_5b', code: '5b', aspect: 'OPERASIONAL', name: 'Penurunan Tingkat Kehilangan Air', formulaDesc: 'Rasio Tahun Ini - Rasio Tahun Lalu', inputType: 'DELTA_PCT', maxPoints: 4, numeratorCurrent: z(27.29), denominatorCurrent: z(27.67), numeratorPrev: z(27.67), denominatorPrev: z(27.73), displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_ops_6', code: '6', aspect: 'OPERASIONAL', name: 'Peneraan Meter', formulaDesc: '(Jumlah Pelanggan Yang Ditera / Total Pelanggan) x 100%', inputType: 'RATIO_PCT', maxPoints: 3, numeratorCurrent: z(1039), denominatorCurrent: z(26908), numeratorPrev: 0, denominatorPrev: z(26512), displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_ops_7', code: '7', aspect: 'OPERASIONAL', name: 'Kecepatan Penyambungan Baru', formulaDesc: '2 = <= 6 hari, 1 = > 6 hari', inputType: 'SAMB_BARU', maxPoints: 2, numeratorCurrent: 0, denominatorCurrent: 0, gradeCurrent: blank ? '> 6 hari' : '<= 6 hari', numeratorPrev: 0, denominatorPrev: 0, gradePrev: '> 6 hari', displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_ops_8', code: '8', aspect: 'OPERASIONAL', name: 'Kemampuan Penanganan Pengaduan Rata-rata per Bulan', formulaDesc: '(Pengaduan Selesai / Jumlah Pengaduan) x 100% (2: >=80%, 1: <80%)', inputType: 'RATIO_PCT', maxPoints: 2, numeratorCurrent: z(871), denominatorCurrent: z(871), numeratorPrev: z(874), denominatorPrev: z(874), displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_ops_9', code: '9', aspect: 'OPERASIONAL', name: 'Kemudahan Pelayanan Service Point di Luar Kantor Pusat', formulaDesc: '2=Tersedia, 1=Tidak Tersedia', inputType: 'YES_NO', maxPoints: 2, numeratorCurrent: 0, denominatorCurrent: 0, gradeCurrent: blank ? 'Tidak Tersedia' : 'Tersedia', numeratorPrev: 0, denominatorPrev: 0, gradePrev: blank ? 'Tidak Tersedia' : 'Tersedia', displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_ops_10', code: '10', aspect: 'OPERASIONAL', name: 'Rasio Karyawan per 1000 Pelanggan', formulaDesc: '(Jumlah Karyawan / Jumlah Pelanggan Aktif) x 1000', inputType: 'RATIO_DEC', maxPoints: 5, numeratorCurrent: z(103), denominatorCurrent: z(20271), numeratorPrev: z(96), denominatorPrev: z(20639), displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },

    // III. ASPEK ADMINISTRASI (Max 36 -> Bobot 15)
    { id: 'km_adm_1', code: '1', aspect: 'ADMINISTRASI', name: 'Rencana Jangka Panjang / Corporate Plan', formulaDesc: 'A=4 Sepenuhnya, B=3 Sebagian, C=2 Belum Dipedomani, D=1 Belum Memiliki', inputType: 'GRADE_ABCD', maxPoints: 4, numeratorCurrent: 0, denominatorCurrent: 0, gradeCurrent: blank ? 'D' : 'B', numeratorPrev: 0, denominatorPrev: 0, gradePrev: blank ? 'D' : 'B', displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_adm_2', code: '2', aspect: 'ADMINISTRASI', name: 'Rencana Organisasi dan Uraian Tugas', formulaDesc: 'A=4 Sepenuhnya, B=3 Sebagian, C=2 Belum Dipedomani, D=1 Belum Memiliki', inputType: 'GRADE_ABCD', maxPoints: 4, numeratorCurrent: 0, denominatorCurrent: 0, gradeCurrent: blank ? 'D' : 'B', numeratorPrev: 0, denominatorPrev: 0, gradePrev: blank ? 'D' : 'B', displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_adm_3', code: '3', aspect: 'ADMINISTRASI', name: 'Prosedur Operasi Standar / SOP', formulaDesc: 'A=4 Sepenuhnya, B=3 Sebagian, C=2 Belum Dipedomani, D=1 Belum Memiliki', inputType: 'GRADE_ABCD', maxPoints: 4, numeratorCurrent: 0, denominatorCurrent: 0, gradeCurrent: blank ? 'D' : 'B', numeratorPrev: 0, denominatorPrev: 0, gradePrev: blank ? 'D' : 'B', displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_adm_4', code: '4', aspect: 'ADMINISTRASI', name: 'Gambar Nyata Laksana / As-Built Drawing', formulaDesc: 'A=4 Sepenuhnya, B=3 Sebagian, C=2 Belum Dipedomani, D=1 Belum Memiliki', inputType: 'GRADE_ABCD', maxPoints: 4, numeratorCurrent: 0, denominatorCurrent: 0, gradeCurrent: blank ? 'D' : 'A', numeratorPrev: 0, denominatorPrev: 0, gradePrev: blank ? 'D' : 'A', displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_adm_5', code: '5', aspect: 'ADMINISTRASI', name: 'Pedoman Penilaian Kinerja Karyawan', formulaDesc: 'A=4 Sepenuhnya, B=3 Sebagian, C=2 Belum Dipedomani, D=1 Belum Memiliki', inputType: 'GRADE_ABCD', maxPoints: 4, numeratorCurrent: 0, denominatorCurrent: 0, gradeCurrent: blank ? 'D' : 'B', numeratorPrev: 0, denominatorPrev: 0, gradePrev: blank ? 'D' : 'B', displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_adm_6', code: '6', aspect: 'ADMINISTRASI', name: 'Rencana Kerja dan Anggaran Perusahaan (RKAP)', formulaDesc: 'A=4 Sepenuhnya, B=3 Sebagian, C=2 Belum Dipedomani, D=1 Belum Memiliki', inputType: 'GRADE_ABCD', maxPoints: 4, numeratorCurrent: 0, denominatorCurrent: 0, gradeCurrent: blank ? 'D' : 'A', numeratorPrev: 0, denominatorPrev: 0, gradePrev: blank ? 'D' : 'A', displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_adm_7', code: '7', aspect: 'ADMINISTRASI', name: 'Tertib Laporan Internal', formulaDesc: '2=Tepat Waktu, 1=Tidak Tepat Waktu', inputType: 'YES_NO', maxPoints: 2, numeratorCurrent: 0, denominatorCurrent: 0, gradeCurrent: blank ? 'Tidak Tepat Waktu' : 'Tepat Waktu', numeratorPrev: 0, denominatorPrev: 0, gradePrev: blank ? 'Tidak Tepat Waktu' : 'Tepat Waktu', displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_adm_8', code: '8', aspect: 'ADMINISTRASI', name: 'Tertib Laporan Eksternal', formulaDesc: '2=Tepat Waktu, 1=Tidak Tepat Waktu', inputType: 'YES_NO', maxPoints: 2, numeratorCurrent: 0, denominatorCurrent: 0, gradeCurrent: blank ? 'Tidak Tepat Waktu' : 'Tepat Waktu', numeratorPrev: 0, denominatorPrev: 0, gradePrev: blank ? 'Tidak Tepat Waktu' : 'Tepat Waktu', displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_adm_9', code: '9', aspect: 'ADMINISTRASI', name: 'Opini Auditor Independen', formulaDesc: '4=Unqualified (WTP), 3=Qualified, 2=Disclaimer, 1=Adverse, 0=Not Audit', inputType: 'OPINI', maxPoints: 4, numeratorCurrent: 0, denominatorCurrent: 0, gradeCurrent: blank ? 'Not Audit' : 'Unqualified', numeratorPrev: 0, denominatorPrev: 0, gradePrev: blank ? 'Not Audit' : 'Unqualified', displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
    { id: 'km_adm_10', code: '10', aspect: 'ADMINISTRASI', name: 'Tindak Lanjut Hasil Pemeriksaan Tahun Terakhir', formulaDesc: 'A=4 Tidak ada temuan, B=3 Di-TL seluruhnya, C=2 Di-TL sebagian, D=1 Tidak di-TL', inputType: 'TLR', maxPoints: 4, numeratorCurrent: 0, denominatorCurrent: 0, gradeCurrent: blank ? 'D' : 'C', numeratorPrev: 0, denominatorPrev: 0, gradePrev: blank ? 'D' : 'C', displayValueCurrent: '', pointsCurrent: 0, displayValuePrev: '', pointsPrev: 0 },
  ];

  return {
    indicators,
    keuanganPointsCurrent: 0,
    keuanganScoreCurrent: 0,
    operasionalPointsCurrent: 0,
    operasionalScoreCurrent: 0,
    administrasiPointsCurrent: 0,
    administrasiScoreCurrent: 0,
    totalScoreCurrent: 0,
    categoryCurrent: 'TIDAK BAIK',
    keuanganPointsPrev: 0,
    keuanganScorePrev: 0,
    operasionalPointsPrev: 0,
    operasionalScorePrev: 0,
    administrasiPointsPrev: 0,
    administrasiScorePrev: 0,
    totalScorePrev: 0,
    categoryPrev: 'TIDAK BAIK',
  };
}

// ==========================================
// LAMPIRAN 7: UTANG PUSAT
// ==========================================
export function buildLampiran7UtangPusat2025(year: number): EvkinLampiran7UtangPusat {
  return {
    posisiTanggal: `31 Desember ${year}`,
    pokokHutang: 0,
    bunga: 0,
    tunggakanPokok: 0,
    catatan: `Sampai dengan 31 Desember ${year}, Perumda Air Minum Tirta Saiyo Kabupaten Pasaman tidak memiliki utang kepada Pemerintah Pusat.`,
  };
}

// ==========================================
// LAMPIRAN 8: PENYERTAAN MODAL & HIBAH
// ==========================================
export function buildLampiran8Penyertaan2025(blank = false): EvkinLampiran8PenyertaanHibah {
  if (blank) return { rows: [] };
  const pmRows: Array<[string, string, number, number, string]> = [
    ['Sampai dengan 2017', 'Kabupaten Pasaman', 2017, 29056642473, 'Dimanfaatkan; Perda No. 17 Tahun 2012'],
    ['Sarana dan Prasarana Gedung', 'Kabupaten Pasaman', 2018, 199979000, 'Dimanfaatkan; Perda No. 17 Tahun 2012'],
    ['Jaringan Penunjang Program MBR', 'Kabupaten Pasaman', 2018, 1045541000, 'Dimanfaatkan; Perda No. 17 Tahun 2012'],
    ['Pengadaan Pipa dan Accessories', 'Kabupaten Pasaman', 2018, 893973000, 'Dimanfaatkan; Perda No. 17 Tahun 2012'],
    ['Pemasangan Sambungan Rumah MBR Tahun 2018', 'Kabupaten Pasaman', 2018, 204054200, 'Dimanfaatkan; Perda No. 17 Tahun 2012'],
    ['Pemasangan Jaringan Pipa Distribusi', 'Kabupaten Pasaman', 2018, 121187000, 'Dimanfaatkan; Perda No. 17 Tahun 2012'],
    ['Pengecoran Jalan Masuk IPA Kapalo Banda', 'Kapalo Banda', 2018, 16904000, 'Dimanfaatkan; Perda No. 17 Tahun 2012'],
    ['Penimbunan Tanah Kantor Unit Simpati', 'Simpati', 2018, 23708000, 'Dimanfaatkan; Perda No. 17 Tahun 2012'],
    ['Pemasangan/Penggantian Siphon Pipa', 'Simpati', 2018, 5670000, 'Dimanfaatkan; Perda No. 17 Tahun 2012'],
    ['Pemindahan Jalur Pipa JDU', 'Simpati', 2018, 17275000, 'Dimanfaatkan; Perda No. 17 Tahun 2012'],
    ['Pembuatan Wash Out dan Pembongkaran Jalur Pipa JDU', 'Simpati', 2018, 7904500, 'Dimanfaatkan; Perda No. 17 Tahun 2012'],
    ['Penyertaan Modal Daerah', 'Kabupaten Pasaman', 2018, 463804300, 'Dimanfaatkan; Perda No. 17 Tahun 2012'],
    ['Pemasangan Jaringan Pipa Distribusi MBR', 'Kabupaten Pasaman', 2019, 446459351, 'Dimanfaatkan; Perda No. 17 Tahun 2012'],
    ['Pemasangan Sambungan MBR', 'Kabupaten Pasaman', 2019, 513376799, 'Dimanfaatkan; Perda No. 17 Tahun 2012'],
    ['Pemasangan Pipa Distribusi', 'Kabupaten Pasaman', 2019, 26079387, 'Dimanfaatkan; Perda No. 17 Tahun 2012'],
    ['Pengadaan Pipa dan Accessories', 'Kabupaten Pasaman', 2019, 946000846, 'Dimanfaatkan; Perda No. 17 Tahun 2012'],
    ['Penyertaan Modal Kabupaten', 'Kabupaten Pasaman', 2019, 738083617, 'Dimanfaatkan; Perda No. 17 Tahun 2012'],
    ['Penyertaan Modal Kabupaten', 'Kabupaten Pasaman', 2020, 1800000000, 'Dimanfaatkan; Perda No. 17 Tahun 2012'],
    ['Penyertaan Modal Kabupaten', 'Kabupaten Pasaman', 2022, 6000000000, 'Dimanfaatkan; Perda No. 8 Tahun 2021'],
    ['Penyertaan Modal Kabupaten', 'Kabupaten Pasaman', 2023, 1980000000, 'Dimanfaatkan; Perda Nomor 8 Tahun 2021 tanggal 8 Desember 2021'],
  ];

  const rows: EvkinLampiran8Row[] = [
    ...pmRows.map((r, i) => ({
      id: `l8-pm-${i + 1}`,
      jenisPemberian: 'Penyertaan Modal' as const,
      namaPemberi: 'Pemerintah Kabupaten',
      uraianAset: r[0],
      lokasi: r[1],
      tahunPerolehan: r[2],
      nilaiRp: r[3],
      sumberDana: 'APBD Kab',
      unitPemberi: 'Pemerintah Kabupaten Pasaman',
      keterangan: r[4],
    })),
    {
      id: 'l8-hb-1',
      jenisPemberian: 'Hibah',
      namaPemberi: 'Pemerintah Kabupaten',
      uraianAset: 'Hibah sampai dengan tahun 2018',
      lokasi: 'Kabupaten Pasaman',
      tahunPerolehan: 2018,
      nilaiRp: 480673500,
      sumberDana: 'APBD Kab',
      unitPemberi: 'Pemerintah Kabupaten Pasaman',
      keterangan: 'Dimanfaatkan; 87/BASTB/SATKER/PSPAM-SB/VI-2016 dan BA.01/BA/PDAM-PAS/I-2010',
    },
    {
      id: 'l8-hb-2',
      jenisPemberian: 'Hibah',
      namaPemberi: 'Pemerintah Kabupaten',
      uraianAset: 'Penyertaan modal Kabupaten (Hibah)',
      lokasi: 'Kabupaten Pasaman',
      tahunPerolehan: 2020,
      nilaiRp: 32539481,
      sumberDana: 'APBD Kab',
      unitPemberi: 'Pemerintah Kabupaten Pasaman',
      keterangan: 'Dimanfaatkan; Nomor: 900/328/BAKEUDA/2020',
    },
  ];
  return { rows };
}

// ==========================================
// LAMPIRAN 9: BPYBDS (25 PAKET)
// ==========================================
export function buildLampiran9Bpybds2025(blank = false): EvkinLampiran9Bpybds {
  if (blank) return { rows: [] };
  const raw: Array<[string, string, number, number, string, string]> = [
    ['Penyertaan modal tahun 1980 berupa tanah, broncaptering, dan instalasi trandis', 'Lubuk Sikaping', 1980, 132182632.09, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 1981 berupa instalasi trandis', 'Lubuk Sikaping', 1981, 184757412.9, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 1983 berupa broncaptering dan instalasi perpompaan dan pengolahan', 'Duo Koto', 1983, 51490209, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 1984 berupa instalasi trandis dan bangunan kantor', 'Lubuk Sikaping', 1984, 207432465, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 1985 berupa broncaptering, bangunan pengolahan, instalasi trandis, dan bangunan kantor', 'Bonjol, Lbk Sikaping', 1985, 175808094, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 1986 berupa tanah dan instalasi trandis', 'Bonjol, Rao, Lbk Sikaping', 1986, 67422153, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 1987 berupa tanah, instalasi trandis, dan bangunan kantor', 'Duo Koto, Lbk Sikaping', 1987, 53936720, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 1988 berupa broncaptering, intake, instalasi trandis, bangunan kantor', 'Bonjol, Rao, Lbk Sikaping', 1988, 344204832, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 1989 berupa tanah, slow sand filter, instalasi trandis, intake, instalasi perpompaan dan pengolahan', 'Panti, Bonjol, Rao, Lbk Sikaping', 1989, 2353773533.59, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 1990 berupa intake dan instalasi trandis', 'Simpati, Lbk Sikaping', 1990, 377615309.52, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 1991 berupa instalasi trandis', 'Lbk Sikaping, Bonjol', 1991, 43422348, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 1992 berupa instalasi trandis', 'Lbk Sikaping, Panti', 1992, 26323050, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 1993 berupa instalasi trandis', 'Lbk Sikaping, Panti', 1993, 36698480, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 1994 berupa intake, saringan pasir lambat, dan instalasi trandis', 'Panti, Rao, Bonjol', 1994, 495741400, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 1996 berupa tanah dan instalasi trandis', 'Lbk Sikaping, Bonjol', 1996, 41095100, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 1997 berupa broncaptering dan instalasi trandis', 'Lbk Sikaping, Bonjol', 1997, 374997500, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 1998 berupa instalasi trandis', 'Lubuk Sikaping', 1998, 192034150, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 1999 berupa instalasi trandis', 'Lbk Sikaping, Bonjol', 1999, 107688315, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 2001-2005 berupa intake dan instalasi trandis', 'Lbk Sikaping, Panti', 2005, 592225564.83, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 2008', 'Padang Gelugur', 2008, 2832231885, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 2010-2011 berupa instalasi trandis', 'Bonjol', 2011, 1948291800.07, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 2013', 'Tigo Nagari', 2013, 8009778089, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 2015', 'Rao, Lbk Sikaping', 2015, 16719760000, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Penyertaan Modal tahun 2018 berupa Pembangunan SPAM (IKK Marumuak-LBS) pengadaan persediaan bahan kimia dan perlengkapan/peralatan lainnya', 'Kabupaten Pasaman', 2018, 151376405, 'Pemerintah Pusat', 'Dimanfaatkan'],
    ['Sampai dengan 2019 (BPYBDS Kabupaten)', 'Kabupaten Pasaman', 2019, 60673800, 'Pemerintah Kabupaten Pasaman', 'Dimanfaatkan; BA. 23/BA-STB/SATKER/PKPAM-SB/VII-2008'],
  ];

  const rows: EvkinLampiran9Row[] = raw.map((r, i) => ({
    id: `l9-${i + 1}`,
    balanceSheetStatus: 'ON',
    jenisPemberian: 'Penyertaan Modal',
    namaPemberi: r[4],
    uraianAset: r[0],
    satuan: 'Paket',
    jumlah: 1,
    lokasi: r[1],
    tahunPerolehan: r[2],
    nilaiRp: r[3],
    sumberDana: 'APBN',
    unitPemberi: r[4],
    digunakan: true,
    keterangan: r[5],
  }));
  return { rows };
}

// ==========================================
// LAMPIRAN 10: CAKUPAN PELAYANAN & SEBARAN KECAMATAN
// ==========================================
export function buildLampiran10Cakupan2025(blank = false): EvkinLampiran10Cakupan {
  const z = (v: number) => (blank ? 0 : v);
  const sebaranKecamatan: EvkinKecamatanPelangganRow[] = blank
    ? []
    : [
        { id: 'kec-1', kode: '13-8-12', namaKecamatan: 'Duo Koto', domNonAktif: 277, domRumahTangga: 92, domNiagaUkm: 70, domKomunalVertikal: 0, domHuTa: 0, nonDomNonAktif: 0, nonDomSosial: 3, nonDomNiagaBesar: 19, nonDomLain2: 2 },
        { id: 'kec-2', kode: '13-8-13', namaKecamatan: 'Tigo Nagari', domNonAktif: 1176, domRumahTangga: 829, domNiagaUkm: 275, domKomunalVertikal: 0, domHuTa: 0, nonDomNonAktif: 0, nonDomSosial: 15, nonDomNiagaBesar: 0, nonDomLain2: 31 },
        { id: 'kec-3', kode: '13-8-14', namaKecamatan: 'Rao', domNonAktif: 870, domRumahTangga: 2303, domNiagaUkm: 711, domKomunalVertikal: 0, domHuTa: 0, nonDomNonAktif: 0, nonDomSosial: 36, nonDomNiagaBesar: 5, nonDomLain2: 91 },
        { id: 'kec-4', kode: '13-8-16', namaKecamatan: 'Simpang Alahan Mati', domNonAktif: 559, domRumahTangga: 793, domNiagaUkm: 158, domKomunalVertikal: 0, domHuTa: 0, nonDomNonAktif: 0, nonDomSosial: 23, nonDomNiagaBesar: 0, nonDomLain2: 24 },
        { id: 'kec-5', kode: '13-8-17', namaKecamatan: 'Padang Gelugur', domNonAktif: 360, domRumahTangga: 985, domNiagaUkm: 419, domKomunalVertikal: 0, domHuTa: 0, nonDomNonAktif: 0, nonDomSosial: 6, nonDomNiagaBesar: 4, nonDomLain2: 22 },
        { id: 'kec-6', kode: '13-8-19', namaKecamatan: 'Rao Selatan', domNonAktif: 227, domRumahTangga: 752, domNiagaUkm: 0, domKomunalVertikal: 0, domHuTa: 0, nonDomNonAktif: 0, nonDomSosial: 0, nonDomNiagaBesar: 0, nonDomLain2: 0 },
        { id: 'kec-7', kode: '13-8-4', namaKecamatan: 'Bonjol', domNonAktif: 508, domRumahTangga: 2102, domNiagaUkm: 500, domKomunalVertikal: 0, domHuTa: 0, nonDomNonAktif: 0, nonDomSosial: 53, nonDomNiagaBesar: 2, nonDomLain2: 60 },
        { id: 'kec-8', kode: '13-8-5', namaKecamatan: 'Lubuk Sikaping', domNonAktif: 1959, domRumahTangga: 4936, domNiagaUkm: 1812, domKomunalVertikal: 0, domHuTa: 0, nonDomNonAktif: 0, nonDomSosial: 92, nonDomNiagaBesar: 3, nonDomLain2: 282 },
        { id: 'kec-9', kode: '13-8-7', namaKecamatan: 'Panti', domNonAktif: 701, domRumahTangga: 2207, domNiagaUkm: 497, domKomunalVertikal: 0, domHuTa: 0, nonDomNonAktif: 0, nonDomSosial: 17, nonDomNiagaBesar: 2, nonDomLain2: 38 },
      ];

  return {
    pendudukAdmin: z(317415),
    kkAdmin: z(95827),
    kecDilayani: z(9),
    kecTotalAdmin: z(12),
    pendudukTeknis: z(284054),
    kkTeknis: z(85980),
    pelangganRumahTangga: z(14999),
    pelangganNiagaKecilMenengah: z(4442),
    pelangganHunianVertikal: 0,
    pelangganHidranUmum: 0,
    pelangganTidakAktifDomestik: z(6637),
    rataJiwaAdmin: 0,
    jiwaTerlayaniAdmin: 0,
    cakupanAdminPct: 0,
    rataJiwaTeknis: 0,
    jiwaTerlayaniTeknis: 0,
    cakupanTeknisPct: 0,
    sebaranKecamatan,
  };
}

// ==========================================
// LAMPIRAN 11: KUALITAS AIR (DAFTAR 1 - 3)
// ==========================================
export function buildLampiran11KualitasAir2025(blank = false): EvkinLampiran11KualitasAir {
  const z = (v: number) => (blank ? 0 : v);
  const bulanan: EvkinKualitasAirBulanRow[] = EVKIN_MONTH_NAMES.map((name, idx) => {
    const m = idx + 1;
    let fisikT = 0;
    let mikroT = 0;
    let kwT = 0;
    let kwM = 0;
    let internT = 0;
    let msab = 0;
    let tms = 0;
    if (!blank) {
      if (m === 3) { mikroT = 42; internT = 42; msab = 29; tms = 13; }
      if (m === 6) { mikroT = 42; internT = 42; msab = 22; tms = 20; }
      if (m === 9) { mikroT = 42; internT = 42; msab = 28; tms = 14; }
      if (m === 12) { fisikT = 42; mikroT = 42; kwT = 42; kwM = 42; internT = 59; msab = 42; tms = 17; }
    }
    return {
      bulanIndex: m,
      bulanNama: name,
      sampelMinimal: blank ? 0 : m === 12 ? 20 : 17,
      fisikTerambil: fisikT,
      fisikMemenuhi: 0,
      mikroTerambil: mikroT,
      mikroMemenuhi: 0,
      kimiaWajibTerambil: kwT,
      kimiaWajibMemenuhi: kwM,
      kimiaKhususTerambil: 0,
      kimiaKhususMemenuhi: 0,
      internTerambil: internT,
      externTerambil: 0,
      internMsam: 0,
      internMsab: msab,
      internTms: tms,
      externMsam: 0,
      externMsab: 0,
      externTms: 0,
      tempatUji: 'Internal PDAM / Lab Pemda Kab. Pasaman',
    };
  });

  return {
    jumlahJiwaDilayani: z(86154),
    minimalFisik: z(207),
    minimalMikro: z(207),
    minimalKimiaWajib: z(69),
    minimalKimiaKhusus: z(69),
    titikSampelMinimal: z(207),
    bulanan,
  };
}

// ==========================================
// LAMPIRAN 12: PENDAPATAN AIR, TARIF & PEMAKAIAN
// ==========================================
export function buildLampiran12PendapatanTarif2025(blank = false): EvkinLampiran12PendapatanTarif {
  const z = (v: number) => (blank ? 0 : v);
  return {
    rataJiwaPerKk: 3.31,
    rows: [
      { id: 't-d1', kelompok: 'DOMESTIK', namaGolongan: 'Rumah Tangga', pemakaianAirM3: z(2841629), pendapatanAirRp: z(9894963300), jumlahPelanggan: z(14999) },
      { id: 't-d2', kelompok: 'DOMESTIK', namaGolongan: 'Niaga Kecil + Sedang (Berpenghuni)', pemakaianAirM3: z(916949), pendapatanAirRp: z(3229556450), jumlahPelanggan: z(4442) },
      { id: 't-d3', kelompok: 'DOMESTIK', namaGolongan: 'Hunian Vertikal + Kawasan Hunian', pemakaianAirM3: 0, pendapatanAirRp: 0, jumlahPelanggan: 0 },
      { id: 't-d4', kelompok: 'DOMESTIK', namaGolongan: 'Hidran Umum / Tangki Air', pemakaianAirM3: z(15060), pendapatanAirRp: z(48240400), jumlahPelanggan: 0 },
      { id: 't-d5', kelompok: 'DOMESTIK', namaGolongan: 'Non Aktif Domestik', pemakaianAirM3: 0, pendapatanAirRp: 0, jumlahPelanggan: z(6637) },
      { id: 't-n1', kelompok: 'NON_DOMESTIK', namaGolongan: 'Sosial', pemakaianAirM3: z(116874), pendapatanAirRp: z(206486800), jumlahPelanggan: z(245) },
      { id: 't-n2', kelompok: 'NON_DOMESTIK', namaGolongan: 'Niaga', pemakaianAirM3: z(11302), pendapatanAirRp: z(40567450), jumlahPelanggan: z(35) },
      { id: 't-n3', kelompok: 'NON_DOMESTIK', namaGolongan: 'Industri', pemakaianAirM3: z(124), pendapatanAirRp: z(460200), jumlahPelanggan: z(1) },
      { id: 't-n4', kelompok: 'NON_DOMESTIK', namaGolongan: 'Instansi Pemerintah', pemakaianAirM3: z(302443), pendapatanAirRp: z(1039310800), jumlahPelanggan: z(549) },
      { id: 't-n5', kelompok: 'NON_DOMESTIK', namaGolongan: 'Lainnya', pemakaianAirM3: 0, pendapatanAirRp: 0, jumlahPelanggan: 0 },
    ],
  };
}

// ==========================================
// LAMPIRAN 13: STRUKTUR HARGA POKOK (FCR)
// ==========================================
export function buildLampiran13Fcr2025(blank = false): EvkinLampiran13Fcr {
  const z = (v: number) => (blank ? 0 : v);
  return {
    bebanItems: [
      { id: 'fcr-1', uraian: 'Beban Pegawai', nilaiRp: z(9352327107) },
      { id: 'fcr-2', uraian: 'Beban Listrik', nilaiRp: z(108115496) },
      { id: 'fcr-3', uraian: 'Beban BBM', nilaiRp: 0 },
      { id: 'fcr-4', uraian: 'Beban Pemakaian Bahan Kimia', nilaiRp: z(100181030) },
      { id: 'fcr-5', uraian: 'Beban Pembelian Air Curah', nilaiRp: 0 },
      { id: 'fcr-6', uraian: 'Beban Pemeliharaan', nilaiRp: z(920810195) },
      { id: 'fcr-7', uraian: 'Beban Pemakaian Bahan Pembantu', nilaiRp: 0 },
      { id: 'fcr-8', uraian: 'Beban Kantor', nilaiRp: z(668748583) },
      { id: 'fcr-9', uraian: 'Beban Promosi', nilaiRp: 0 },
      { id: 'fcr-10', uraian: 'Beban Pinjaman', nilaiRp: 0 },
      { id: 'fcr-11', uraian: 'Beban Pajak dan Retribusi', nilaiRp: 0 },
      { id: 'fcr-12', uraian: 'Beban Penyisihan Piutang', nilaiRp: 0 },
      { id: 'fcr-13', uraian: 'Beban Penyusutan', nilaiRp: z(4638214554) },
      { id: 'fcr-14', uraian: 'Kerugian Penurunan Nilai', nilaiRp: 0 },
      { id: 'fcr-15', uraian: 'Beban Usaha Lainnya', nilaiRp: z(2242188981) },
    ],
    volumeProduksiAir: z(8036686),
    volumeDidistribusikan: z(5782291),
    volumeAirDijual: z(4204381),
    pendapatanAir: z(14459585400),
    nrwStandarPct: 25,
    totalBebanUsaha: 0,
    nrwM3: 0,
    nrwRiilPct: 0,
    tarifRataRata: 0,
    hppNrwStandar: 0,
    hppNrwRiil: 0,
    selisihNrwStandar: 0,
    rasioFcrStandarPct: 0,
    selisihNrwRiil: 0,
    rasioFcrRiilPct: 0,
  };
}

// ==========================================
// LAMPIRAN 14: RINCIAN BEBAN USAHA (4 SEKTOR)
// ==========================================
export function buildLampiran14BebanUsaha2025(blank = false): EvkinLampiran14BebanUsaha {
  const z = (v: number) => (blank ? 0 : v);
  const items: EvkinBebanSektorItem[] = [
    // SUMBER / POMPA (1.225.167.668)
    { id: 'b14-s1', sektor: 'SUMBER_POMPA', uraian: 'Beban Pegawai Inst. Sumber / Pompa', nilaiRp: z(847982552) },
    { id: 'b14-s2', sektor: 'SUMBER_POMPA', uraian: 'Beban Bahan Bakar & Pembantu', nilaiRp: 0 },
    { id: 'b14-s3', sektor: 'SUMBER_POMPA', uraian: 'Beban Listrik', nilaiRp: 0 },
    { id: 'b14-s4', sektor: 'SUMBER_POMPA', uraian: 'Beban Pemeliharaan', nilaiRp: z(185599912) },
    { id: 'b14-s5', sektor: 'SUMBER_POMPA', uraian: 'Beban Air Baku', nilaiRp: z(42000900) },
    { id: 'b14-s6', sektor: 'SUMBER_POMPA', uraian: 'Beban Penyusutan Inst. Sumber / Pompa', nilaiRp: z(149584304) },
    // PENGOLAHAN (1.256.874.420)
    { id: 'b14-p1', sektor: 'PENGOLAHAN', uraian: 'Beban Pegawai Inst. Pengolahan', nilaiRp: 0 },
    { id: 'b14-p2', sektor: 'PENGOLAHAN', uraian: 'Beban Bahan Kimia', nilaiRp: z(100181030) },
    { id: 'b14-p3', sektor: 'PENGOLAHAN', uraian: 'Beban Listrik', nilaiRp: z(108115496) },
    { id: 'b14-p4', sektor: 'PENGOLAHAN', uraian: 'Beban Pemeliharaan', nilaiRp: z(21613564) },
    { id: 'b14-p5', sektor: 'PENGOLAHAN', uraian: 'Beban Operasi Lainnya', nilaiRp: z(33700000) },
    { id: 'b14-p6', sektor: 'PENGOLAHAN', uraian: 'Beban Penyusutan Inst. Pengolahan', nilaiRp: z(993264330) },
    // TRANSMISI & DISTRIBUSI (6.672.212.567)
    { id: 'b14-t1', sektor: 'TRANSMISI_DISTRIBUSI', uraian: 'Beban Pegawai Inst. Trans. Distribusi', nilaiRp: z(2669604537) },
    { id: 'b14-t2', sektor: 'TRANSMISI_DISTRIBUSI', uraian: 'Beban Pemeliharaan', nilaiRp: z(399823660) },
    { id: 'b14-t3', sektor: 'TRANSMISI_DISTRIBUSI', uraian: 'Beban Operasi Lainnya (termasuk HPP Samb. Baru)', nilaiRp: z(371542809) },
    { id: 'b14-t4', sektor: 'TRANSMISI_DISTRIBUSI', uraian: 'Beban Penyusutan Inst. Trans. Distribusi', nilaiRp: z(3231241561) },
    // ADMINISTRASI & UMUM (8.876.331.291)
    { id: 'b14-a1', sektor: 'ADM_UMUM', uraian: 'Beban Kantor', nilaiRp: z(668748583) },
    { id: 'b14-a2', sektor: 'ADM_UMUM', uraian: 'Beban Pegawai Adm. dan Umum', nilaiRp: z(5834740018) },
    { id: 'b14-a3', sektor: 'ADM_UMUM', uraian: 'Beban Hubungan Langganan', nilaiRp: z(400703070) },
    { id: 'b14-a4', sektor: 'ADM_UMUM', uraian: 'Beban Penelitian dan Pengembangan', nilaiRp: z(49622000) },
    { id: 'b14-a5', sektor: 'ADM_UMUM', uraian: 'Beban Keuangan', nilaiRp: 0 },
    { id: 'b14-a6', sektor: 'ADM_UMUM', uraian: 'Beban Pemeliharaan', nilaiRp: z(313773059) },
    { id: 'b14-a7', sektor: 'ADM_UMUM', uraian: 'Beban Umum Lainnya', nilaiRp: z(1344620202) },
    { id: 'b14-a8', sektor: 'ADM_UMUM', uraian: 'Beban Penyusutan Adm. dan Umum', nilaiRp: z(264124359) },
    { id: 'b14-a9', sektor: 'ADM_UMUM', uraian: 'Beban Penyisihan Piutang', nilaiRp: 0 },
  ];
  return { items };
}

// ==========================================
// LAMPIRAN 15: ASPEK MANAJERIAL, DIKLAT & TEKNIS
// ==========================================
export function buildLampiran15ManajerialTeknis2025(year: number, blank = false): EvkinLampiran15ManajerialTeknis {
  const z = (v: number) => (blank ? 0 : v);

  const pegawaiSertifikat: EvkinDiklatSertifikatRow[] = blank
    ? []
    : [
        { id: 'dik-1', namaPegawai: 'Deddy Eka Putra, SE', jabatan: 'Direktur', jenisPelatihan: 'Pembekalan & Uji Kompetensi Ahli Manajemen Air Minum Tingkat Muda; Public Speaking & Service Excellent', tahunSertifikat: 2025, lembaga: 'Perpamsi Sumbar / Haus Public Speaking' },
        { id: 'dik-2', namaPegawai: 'Ngadi', jabatan: 'Kabag Umum & Keuangan', jenisPelatihan: 'Public Speaking & Service Excellent: Bicara Meyakinkan, Melayani Dengan Hati', tahunSertifikat: 2025, lembaga: 'Haus Public Speaking' },
        { id: 'dik-3', namaPegawai: 'Afdhal Djamar, SE', jabatan: 'Kabag Hubungan Langganan', jenisPelatihan: 'Public Speaking & Service Excellent: Bicara Meyakinkan, Melayani Dengan Hati', tahunSertifikat: 2025, lembaga: 'Haus Public Speaking' },
        { id: 'dik-4', namaPegawai: 'Agusta Suhendi', jabatan: 'Kabag Teknik', jenisPelatihan: 'Public Speaking & Service Excellent: Bicara Meyakinkan, Melayani Dengan Hati', tahunSertifikat: 2025, lembaga: 'Haus Public Speaking' },
        { id: 'dik-5', namaPegawai: 'Jecky Frieska', jabatan: 'Kepala SPI', jenisPelatihan: 'Public Speaking & Service Excellent: Bicara Meyakinkan, Melayani Dengan Hati', tahunSertifikat: 2025, lembaga: 'Haus Public Speaking' },
        { id: 'dik-6', namaPegawai: 'Dean Gusti Wiyono', jabatan: 'Anggota SPI', jenisPelatihan: 'Pelatihan PBJ Level 1; Bimtek GCG & Peningkatan Kinerja BUMD; Public Speaking', tahunSertifikat: 2025, lembaga: 'Pusat Diklat Nasional / Haus Public Speaking' },
        { id: 'dik-7', namaPegawai: 'Era Kurnia, A.Md', jabatan: 'Kasubag Rekening', jenisPelatihan: 'Upgrade Aplikasi Baca Meter V.6; Uji Kompetensi Ahli Manajemen Air Minum; Public Speaking', tahunSertifikat: 2025, lembaga: 'Bimasakti Alterra / Perpamsi Sumbar' },
        { id: 'dik-8', namaPegawai: 'Rahmadian Mahadika', jabatan: 'Kepala Unit Lubuk Sikaping', jenisPelatihan: 'Pembekalan & Uji Kompetensi Ahli Manajemen Air Minum Tingkat Muda; Public Speaking', tahunSertifikat: 2025, lembaga: 'Perpamsi Sumbar / Haus Public Speaking' },
        { id: 'dik-9', namaPegawai: 'Alex Yulianto, ST', jabatan: 'Kasubag Sumber & Produksi', jenisPelatihan: 'Pengoperasian & Pemeliharaan Pompa Sentrifugal; Public Speaking', tahunSertifikat: 2025, lembaga: 'KBS Training Center & Rucika' },
        { id: 'dik-10', namaPegawai: 'Putra Utama', jabatan: 'Kepala Unit Kumpulan', jenisPelatihan: 'Pelatihan Operator Perpipaan (Penyambungan Pipa Beda Material); Public Speaking', tahunSertifikat: 2025, lembaga: 'Ruchika Institut' },
        { id: 'dik-11', namaPegawai: 'Purwo Andri Prabowo, S.IP', jabatan: 'Staf Adm. Teknik & Sumber', jenisPelatihan: 'Pelatihan Pengadaan Barang dan Jasa Level 1; Public Speaking', tahunSertifikat: 2025, lembaga: 'Pusat Diklat Nasional' },
        { id: 'dik-12', namaPegawai: 'Khairul Rijal, A.Md & 89 Pegawai Lainnya (Total 100 Pegawai / 119 Sertifikat)', jabatan: 'Kasubag, Kepala Unit, Kaur, Operator & Staf', jenisPelatihan: 'Upgrade Aplikasi Baca Meter V.6 (20 pegawai) & Public Speaking & Service Excellent (91 pegawai)', tahunSertifikat: 2025, lembaga: 'Bimasakti Alterra / Haus Public Speaking' },
      ];

  const aspekTeknisUnits: EvkinAspekTeknisUnitRow[] = blank
    ? []
    : [
        { id: 'at-1', namaUnit: 'Unit Lubuk Sikaping', wilayahPelayanan: 'Kecamatan Lubuk Sikaping', namaSumberAir: 'Bulakan, Kepala Bandar, Pigariang, Jambak, Piudang, Sungai Landai, Marumuak', sistemPengaliranAirBaku: 'Gravitasi', kapAirBakuLd: 1922, debitAirBakuLd: 102, anggaranAirBaku: 245000000, kondisiAirBakuRbTd: 0, transmisiPanjangM: 8881, transmisiAnggaran: 0, transmisiKondisiRbTd: 0, ipaKapTerpasangLd: 102, ipaKapTerpasangM3: 3200904, ipaKapDimanfaatkanLd: 100, ipaKapDimanfaatkanM3: 3159908, ipaKapTakTerpakaiLd: 1, ipaKapTakTerpakaiM3: 40996, ipaProduksiLd: 99, ipaProduksiM3: 3129237, ipaIdleLd: 1, ipaIdleM3: 30671, ipaVolOpsLd: 27, ipaVolOpsM3: 854284, ipaVolDistLd: 72, ipaVolDistM3: 2274953, jamOperasi: 8573, ipaAnggaranPemel: 200000000, ipaKondisiRbTd: 0, reservoirUnit: 6, reservoirKapM3: 1080, reservoirAnggaran: 0, reservoirKondisiRbTd: 0, reservoirSistem: 'Gravitasi', distribusiPanjangM: 125583, distribusiAnggaran: 0, distribusiKondisiRbTd: 0, distribusiSistem: 'Gravitasi' },
        { id: 'at-2', namaUnit: 'Unit Kumpulan', wilayahPelayanan: 'Kecamatan Bonjol', namaSumberAir: 'Sumber Air Muruh dan Sumber Batu Balah', sistemPengaliranAirBaku: 'Gravitasi', kapAirBakuLd: 48, debitAirBakuLd: 18, anggaranAirBaku: 35000000, kondisiAirBakuRbTd: 0, transmisiPanjangM: 0, transmisiAnggaran: 0, transmisiKondisiRbTd: 0, ipaKapTerpasangLd: 18, ipaKapTerpasangM3: 551880, ipaKapDimanfaatkanLd: 17, ipaKapDimanfaatkanM3: 524444, ipaKapTakTerpakaiLd: 1, ipaKapTakTerpakaiM3: 27436, ipaProduksiLd: 11, ipaProduksiM3: 361671, ipaIdleLd: 5, ipaIdleM3: 162773, ipaVolOpsLd: 3, ipaVolOpsM3: 86337, ipaVolDistLd: 9, ipaVolDistM3: 275334, jamOperasi: 8760, ipaAnggaranPemel: 0, ipaKondisiRbTd: 0, reservoirUnit: 0, reservoirKapM3: 0, reservoirAnggaran: 0, reservoirKondisiRbTd: 0, reservoirSistem: 'Gravitasi', distribusiPanjangM: 17070, distribusiAnggaran: 0, distribusiKondisiRbTd: 0, distribusiSistem: 'Gravitasi' },
        { id: 'at-3', namaUnit: 'Unit Simpati', wilayahPelayanan: 'Kecamatan Simpati', namaSumberAir: 'Sumber Toboh dan Sumber Alahan Tugak', sistemPengaliranAirBaku: 'Gravitasi', kapAirBakuLd: 70, debitAirBakuLd: 30, anggaranAirBaku: 200000000, kondisiAirBakuRbTd: 0, transmisiPanjangM: 1330, transmisiAnggaran: 0, transmisiKondisiRbTd: 0, ipaKapTerpasangLd: 30, ipaKapTerpasangM3: 946080, ipaKapDimanfaatkanLd: 28, ipaKapDimanfaatkanM3: 898775, ipaKapTakTerpakaiLd: 2, ipaKapTakTerpakaiM3: 47305, ipaProduksiLd: 16, ipaProduksiM3: 518918, ipaIdleLd: 12, ipaIdleM3: 379857, ipaVolOpsLd: 7, ipaVolOpsM3: 231733, ipaVolDistLd: 9, ipaVolDistM3: 287185, jamOperasi: 8385, ipaAnggaranPemel: 50000000, ipaKondisiRbTd: 0, reservoirUnit: 2, reservoirKapM3: 400, reservoirAnggaran: 0, reservoirKondisiRbTd: 0, reservoirSistem: 'Gravitasi', distribusiPanjangM: 32706, distribusiAnggaran: 25000000, distribusiKondisiRbTd: 0, distribusiSistem: 'Gravitasi' },
        { id: 'at-4', namaUnit: 'Unit Bonjol', wilayahPelayanan: 'Kecamatan Bonjol', namaSumberAir: 'Sumber Tanjung Bunga dan Sumber Batang Musus', sistemPengaliranAirBaku: 'Gravitasi', kapAirBakuLd: 450, debitAirBakuLd: 30, anggaranAirBaku: 25000000, kondisiAirBakuRbTd: 0, transmisiPanjangM: 3850, transmisiAnggaran: 0, transmisiKondisiRbTd: 0, ipaKapTerpasangLd: 30, ipaKapTerpasangM3: 946080, ipaKapDimanfaatkanLd: 29, ipaKapDimanfaatkanM3: 898776, ipaKapTakTerpakaiLd: 2, ipaKapTakTerpakaiM3: 47304, ipaProduksiLd: 19, ipaProduksiM3: 605491, ipaIdleLd: 9, ipaIdleM3: 293285, ipaVolOpsLd: 4, ipaVolOpsM3: 119016, ipaVolDistLd: 15, ipaVolDistM3: 486475, jamOperasi: 8760, ipaAnggaranPemel: 0, ipaKondisiRbTd: 0, reservoirUnit: 2, reservoirKapM3: 500, reservoirAnggaran: 0, reservoirKondisiRbTd: 0, reservoirSistem: 'Gravitasi', distribusiPanjangM: 31652, distribusiAnggaran: 0, distribusiKondisiRbTd: 0, distribusiSistem: 'Gravitasi' },
        { id: 'at-5', namaUnit: 'Unit Panti', wilayahPelayanan: 'Kecamatan Panti', namaSumberAir: 'Sumber Batu Hampar', sistemPengaliranAirBaku: 'Gravitasi', kapAirBakuLd: 50, debitAirBakuLd: 15, anggaranAirBaku: 0, kondisiAirBakuRbTd: 0, transmisiPanjangM: 1624, transmisiAnggaran: 0, transmisiKondisiRbTd: 0, ipaKapTerpasangLd: 15, ipaKapTerpasangM3: 473040, ipaKapDimanfaatkanLd: 15, ipaKapDimanfaatkanM3: 470491, ipaKapTakTerpakaiLd: 0, ipaKapTakTerpakaiM3: 2549, ipaProduksiLd: 15, ipaProduksiM3: 471155, ipaIdleLd: 0, ipaIdleM3: -664, ipaVolOpsLd: 2, ipaVolOpsM3: 77403, ipaVolDistLd: 12, ipaVolDistM3: 393752, jamOperasi: 8760, ipaAnggaranPemel: 0, ipaKondisiRbTd: 0, reservoirUnit: 1, reservoirKapM3: 18, reservoirAnggaran: 0, reservoirKondisiRbTd: 0, reservoirSistem: 'Gravitasi', distribusiPanjangM: 23235, distribusiAnggaran: 0, distribusiKondisiRbTd: 0, distribusiSistem: 'Gravitasi' },
        { id: 'at-6', namaUnit: 'Unit Rao', wilayahPelayanan: 'Kecamatan Rao dan Kecamatan Rao Selatan', namaSumberAir: 'Sumber Mudik Tampang dan Sumber Air Jilatang', sistemPengaliranAirBaku: 'Gravitasi', kapAirBakuLd: 570, debitAirBakuLd: 50, anggaranAirBaku: 0, kondisiAirBakuRbTd: 0, transmisiPanjangM: 3024, transmisiAnggaran: 0, transmisiKondisiRbTd: 0, ipaKapTerpasangLd: 50, ipaKapTerpasangM3: 1576800, ipaKapDimanfaatkanLd: 48, ipaKapDimanfaatkanM3: 1497960, ipaKapTakTerpakaiLd: 3, ipaKapTakTerpakaiM3: 78840, ipaProduksiLd: 47, ipaProduksiM3: 1489968, ipaIdleLd: 0, ipaIdleM3: 7992, ipaVolOpsLd: 9, ipaVolOpsM3: 270251, ipaVolDistLd: 39, ipaVolDistM3: 1219717, jamOperasi: 8258, ipaAnggaranPemel: 0, ipaKondisiRbTd: 0, reservoirUnit: 2, reservoirKapM3: 500, reservoirAnggaran: 0, reservoirKondisiRbTd: 0, reservoirSistem: 'Gravitasi', distribusiPanjangM: 56923, distribusiAnggaran: 0, distribusiKondisiRbTd: 0, distribusiSistem: 'Gravitasi' },
        { id: 'at-7', namaUnit: 'Unit Cubadak', wilayahPelayanan: 'Kecamatan Duo Koto', namaSumberAir: 'Sumber Paraman Kakar', sistemPengaliranAirBaku: 'Gravitasi', kapAirBakuLd: 35, debitAirBakuLd: 5, anggaranAirBaku: 0, kondisiAirBakuRbTd: 0, transmisiPanjangM: 0, transmisiAnggaran: 0, transmisiKondisiRbTd: 0, ipaKapTerpasangLd: 5, ipaKapTerpasangM3: 157680, ipaKapDimanfaatkanLd: 5, ipaKapDimanfaatkanM3: 149796, ipaKapTakTerpakaiLd: 0, ipaKapTakTerpakaiM3: 7884, ipaProduksiLd: 2, ipaProduksiM3: 63072, ipaIdleLd: 3, ipaIdleM3: 86724, ipaVolOpsLd: 1, ipaVolOpsM3: 28376, ipaVolDistLd: 1, ipaVolDistM3: 34696, jamOperasi: 8760, ipaAnggaranPemel: 0, ipaKondisiRbTd: 0, reservoirUnit: 1, reservoirKapM3: 18, reservoirAnggaran: 0, reservoirKondisiRbTd: 0, reservoirSistem: 'Gravitasi', distribusiPanjangM: 7809, distribusiAnggaran: 0, distribusiKondisiRbTd: 0, distribusiSistem: 'Gravitasi' },
        { id: 'at-8', namaUnit: 'Unit Petok', wilayahPelayanan: 'Kecamatan Panti', namaSumberAir: 'Sumber Batang Petok', sistemPengaliranAirBaku: 'Gravitasi', kapAirBakuLd: 250, debitAirBakuLd: 10, anggaranAirBaku: 0, kondisiAirBakuRbTd: 0, transmisiPanjangM: 30, transmisiAnggaran: 0, transmisiKondisiRbTd: 0, ipaKapTerpasangLd: 10, ipaKapTerpasangM3: 315360, ipaKapDimanfaatkanLd: 9, ipaKapDimanfaatkanM3: 268056, ipaKapTakTerpakaiLd: 2, ipaKapTakTerpakaiM3: 47304, ipaProduksiLd: 6, ipaProduksiM3: 204422, ipaIdleLd: 2, ipaIdleM3: 63634, ipaVolOpsLd: 3, ipaVolOpsM3: 95827, ipaVolDistLd: 3, ipaVolDistM3: 108595, jamOperasi: 8760, ipaAnggaranPemel: 30000000, ipaKondisiRbTd: 0, reservoirUnit: 1, reservoirKapM3: 24, reservoirAnggaran: 0, reservoirKondisiRbTd: 0, reservoirSistem: 'Gravitasi', distribusiPanjangM: 13800, distribusiAnggaran: 0, distribusiKondisiRbTd: 0, distribusiSistem: 'Gravitasi' },
        { id: 'at-9', namaUnit: 'Unit Sontang', wilayahPelayanan: 'Kecamatan Padang Gelugur dan Kecamatan Rao Selatan', namaSumberAir: 'Sumber Hulu Sontang', sistemPengaliranAirBaku: 'Gravitasi', kapAirBakuLd: 800, debitAirBakuLd: 15, anggaranAirBaku: 0, kondisiAirBakuRbTd: 0, transmisiPanjangM: 950, transmisiAnggaran: 0, transmisiKondisiRbTd: 0, ipaKapTerpasangLd: 15, ipaKapTerpasangM3: 473040, ipaKapDimanfaatkanLd: 15, ipaKapDimanfaatkanM3: 473040, ipaKapTakTerpakaiLd: 0, ipaKapTakTerpakaiM3: 0, ipaProduksiLd: 15, ipaProduksiM3: 471744, ipaIdleLd: 0, ipaIdleM3: 1296, ipaVolOpsLd: 4, ipaVolOpsM3: 111383, ipaVolDistLd: 11, ipaVolDistM3: 360361, jamOperasi: 8760, ipaAnggaranPemel: 0, ipaKondisiRbTd: 0, reservoirUnit: 1, reservoirKapM3: 200, reservoirAnggaran: 0, reservoirKondisiRbTd: 0, reservoirSistem: 'Gravitasi', distribusiPanjangM: 38965, distribusiAnggaran: 0, distribusiKondisiRbTd: 0, distribusiSistem: 'Gravitasi' },
        { id: 'at-10', namaUnit: 'Unit Tigo Nagari', wilayahPelayanan: 'Kecamatan Tigo Nagari', namaSumberAir: 'Sumber Batang Landu dan Sumber Air Tanang', sistemPengaliranAirBaku: 'Gravitasi', kapAirBakuLd: 430, debitAirBakuLd: 40, anggaranAirBaku: 0, kondisiAirBakuRbTd: 0, transmisiPanjangM: 3665, transmisiAnggaran: 0, transmisiKondisiRbTd: 0, ipaKapTerpasangLd: 40, ipaKapTerpasangM3: 1261440, ipaKapDimanfaatkanLd: 38, ipaKapDimanfaatkanM3: 1206317, ipaKapTakTerpakaiLd: 2, ipaKapTakTerpakaiM3: 55123, ipaProduksiLd: 23, ipaProduksiM3: 721008, ipaIdleLd: 15, ipaIdleM3: 485309, ipaVolOpsLd: 12, ipaVolOpsM3: 379785, ipaVolDistLd: 11, ipaVolDistM3: 341223, jamOperasi: 8745, ipaAnggaranPemel: 0, ipaKondisiRbTd: 0, reservoirUnit: 2, reservoirKapM3: 600, reservoirAnggaran: 0, reservoirKondisiRbTd: 0, reservoirSistem: 'Gravitasi', distribusiPanjangM: 63138, distribusiAnggaran: 0, distribusiKondisiRbTd: 0, distribusiSistem: 'Gravitasi' },
      ];

  const statusPengelolaanUnits: EvkinStatusPengelolaanUnitRow[] = blank
    ? []
    : [
        { id: 'sp-1', namaUnit: 'Unit Lubuk Sikaping', wilayah: 'Kecamatan Lubuk Sikaping', intakeDikelola: 6, intakePengembangan: 0, transmisiDikelola: 6, transmisiPengembangan: 0, ipaDikelola: 6, ipaPengembangan: 0, reservoirDikelola: 5, reservoirPengembangan: 0, distribusiDikelola: 6, distribusiPengembangan: 0 },
        { id: 'sp-2', namaUnit: 'Unit Kumpulan', wilayah: 'Kecamatan Bonjol', intakeDikelola: 2, intakePengembangan: 0, transmisiDikelola: 2, transmisiPengembangan: 0, ipaDikelola: 2, ipaPengembangan: 0, reservoirDikelola: 0, reservoirPengembangan: 0, distribusiDikelola: 2, distribusiPengembangan: 0 },
        { id: 'sp-3', namaUnit: 'Unit Simpati', wilayah: 'Kecamatan Simpati', intakeDikelola: 3, intakePengembangan: 0, transmisiDikelola: 3, transmisiPengembangan: 0, ipaDikelola: 3, ipaPengembangan: 0, reservoirDikelola: 2, reservoirPengembangan: 0, distribusiDikelola: 3, distribusiPengembangan: 0 },
        { id: 'sp-4', namaUnit: 'Unit Bonjol', wilayah: 'Kecamatan Bonjol', intakeDikelola: 2, intakePengembangan: 0, transmisiDikelola: 2, transmisiPengembangan: 0, ipaDikelola: 2, ipaPengembangan: 0, reservoirDikelola: 2, reservoirPengembangan: 0, distribusiDikelola: 2, distribusiPengembangan: 0 },
        { id: 'sp-5', namaUnit: 'Unit Panti', wilayah: 'Kecamatan Panti', intakeDikelola: 1, intakePengembangan: 0, transmisiDikelola: 1, transmisiPengembangan: 0, ipaDikelola: 1, ipaPengembangan: 0, reservoirDikelola: 1, reservoirPengembangan: 0, distribusiDikelola: 1, distribusiPengembangan: 0 },
        { id: 'sp-6', namaUnit: 'Unit Rao', wilayah: 'Kecamatan Rao & Rao Selatan', intakeDikelola: 2, intakePengembangan: 0, transmisiDikelola: 2, transmisiPengembangan: 0, ipaDikelola: 2, ipaPengembangan: 0, reservoirDikelola: 2, reservoirPengembangan: 0, distribusiDikelola: 2, distribusiPengembangan: 0 },
        { id: 'sp-7', namaUnit: 'Unit Cubadak', wilayah: 'Kecamatan Duo Koto', intakeDikelola: 1, intakePengembangan: 0, transmisiDikelola: 1, transmisiPengembangan: 0, ipaDikelola: 1, ipaPengembangan: 0, reservoirDikelola: 1, reservoirPengembangan: 0, distribusiDikelola: 1, distribusiPengembangan: 0 },
        { id: 'sp-8', namaUnit: 'Unit Petok', wilayah: 'Kecamatan Panti', intakeDikelola: 1, intakePengembangan: 0, transmisiDikelola: 1, transmisiPengembangan: 0, ipaDikelola: 1, ipaPengembangan: 0, reservoirDikelola: 1, reservoirPengembangan: 0, distribusiDikelola: 1, distribusiPengembangan: 0 },
        { id: 'sp-9', namaUnit: 'Unit Sontang', wilayah: 'Kecamatan Padang Gelugur & Rao Selatan', intakeDikelola: 1, intakePengembangan: 0, transmisiDikelola: 1, transmisiPengembangan: 0, ipaDikelola: 1, ipaPengembangan: 0, reservoirDikelola: 1, reservoirPengembangan: 0, distribusiDikelola: 1, distribusiPengembangan: 0 },
        { id: 'sp-10', namaUnit: 'Unit Tigo Nagari', wilayah: 'Kecamatan Tigo Nagari', intakeDikelola: 2, intakePengembangan: 0, transmisiDikelola: 2, transmisiPengembangan: 0, ipaDikelola: 2, ipaPengembangan: 0, reservoirDikelola: 2, reservoirPengembangan: 0, distribusiDikelola: 2, distribusiPengembangan: 0 },
      ];

  return {
    manajerialDocs: [
      { id: 'md-1', no: 1, uraian: 'Dokumen RPJMD', informasi: blank ? 'Belum Ada' : 'Ada', masa: `${year} - ${year + 4}`, keteranganPenetapan: blank ? '' : '27 November 2025' },
      { id: 'md-2', no: 2, uraian: 'Dokumen Kebijakan Strategi Daerah (Jakstrada) SPAM', informasi: blank ? 'Belum Ada' : 'Sedang Proses', masa: '-', keteranganPenetapan: '' },
      { id: 'md-3', no: 3, uraian: 'Dokumen Rencana Induk Pengembangan SPAM (RISPAM)', informasi: blank ? 'Belum Ada' : 'Sedang Proses', masa: '-', keteranganPenetapan: '' },
      { id: 'md-4', no: 4, uraian: 'Corporate Plan / Business Plan', informasi: blank ? 'Belum Ada' : 'Ada', masa: `${year}-${year + 4}`, keteranganPenetapan: blank ? '' : '30 Desember 2024' },
      { id: 'md-5', no: 5, uraian: 'Kebijakan Manajemen Aset', informasi: blank ? 'Belum Ada' : 'Ada', masa: '-', keteranganPenetapan: blank ? '' : 'SK Direktur No. 75A/2025' },
      { id: 'md-6', no: 6, uraian: 'SOP Manajemen dan Teknis', informasi: blank ? 'Belum Ada' : 'Ada', masa: '-', keteranganPenetapan: '' },
      { id: 'md-7', no: 7, uraian: 'Dokumen Rencana Pengamanan Air Minum (RPAM)', informasi: 'Tidak Ada', masa: '-', keteranganPenetapan: '' },
    ],
    kontribusiFiskalItems: [
      { label: '1. Dividen', nilaiRp: 0 },
      { label: '2. Pajak Air Permukaan / Air Tanah', nilaiRp: z(42000900) },
      { label: '3. Pajak Penghasilan (PPh)', nilaiRp: z(82462193) },
      { label: '4. Pajak Pertambahan Nilai (PPN)', nilaiRp: 0 },
      { label: '5. PBB, Pajak dan Retribusi Daerah Lainnya', nilaiRp: z(4198058) },
      { label: '6. Corporate Social Responsibility (CSR)', nilaiRp: z(11915000) },
    ],
    targetRenbis: {
      tingkatKesehatan: blank ? '' : '4 (Sehat)',
      cakupanAdminPct: z(30.17),
      jumlahSrDomestik: z(26941),
      kapasitasIpaLd: z(564),
      nrwPct: z(26.53),
    },
    targetRpjmdCakupanAdminPct: z(89),
    pegawaiSertifikat,
    aspekTeknisUnits,
    statusPengelolaanUnits,
  };
}

// ==========================================
// LAMPIRAN 16: RINCIAN PRODUKSI AIR MINUM
// ==========================================
export function buildLampiran16Produksi2025(blank = false): EvkinLampiran16Produksi {
  const z = (v: number) => (blank ? 0 : v);
  return {
    kapTerpasangM3: z(9902304),
    kapTakDapatDimanfaatkanM3: z(354741),
    kapMenganggurM3: z(1510877),
    volKehilanganProduksiM3: z(2254395),
    volAirTerjualM3: z(4204381),
    kapRiilM3: 0,
    volProduksiRiilM3: 0,
    volDidistribusikanM3: 0,
    volNrwDistribusiM3: 0,
    persenKebocoranProduksi: 0,
    persenKebocoranDistribusi: 0,
    penyebabTakDapatDigunakan: [
      { id: 'c1-1', label: '1. Instalasi pengolahan air rusak berat', checked: false },
      { id: 'c1-2', label: '2. Tidak ada sumber air', checked: false },
      { id: 'c1-3', label: '3. Debit sumber air menurun', checked: !blank },
      { id: 'c1-4', label: '4. Keterbatasan pompa', checked: false },
      { id: 'c1-5', label: '5. Keterbatasan listrik', checked: false },
    ],
    penyebabTakDapatDigunakanLainnya: '',
    penyebabMenganggur: [
      { id: 'c2-1', label: '1. Pelanggan tidak ada', checked: false },
      { id: 'c2-2', label: '2. Jaringan pipa belum ada', checked: !blank },
      { id: 'c2-3', label: '3. Jaringan pipa yang ada rusak berat', checked: !blank },
      { id: 'c2-4', label: '4. Keterbatasan pompa', checked: false },
      { id: 'c2-5', label: '5. Keterbatasan listrik', checked: false },
      { id: 'c2-6', label: '6. Air tanah penduduk cukup baik', checked: !blank },
    ],
    penyebabMenganggurLainnya: '',
    penyebabKehilanganProduksi: [
      { id: 'c3-1', label: '1. Pembersihan sedimentasi', checked: !blank },
      { id: 'c3-2', label: '2. Pencucian Filter', checked: !blank },
      { id: 'c3-3', label: '3. Air masih keruh', checked: !blank },
    ],
    penyebabKehilanganProduksiLainnya: '',
    penyebabKebocoranDistribusi: [
      { id: 'c4-1', label: '1. Water meter pelanggan rusak', checked: !blank },
      { id: 'c4-2', label: '2. Instalasi distribusi rusak berat', checked: false },
      { id: 'c4-3', label: '3. Pencurian air', checked: !blank },
      { id: 'c4-4', label: '4. Kesalahan pencatatan meter air', checked: !blank },
      { id: 'c4-5', label: '5. Water meter induk tidak berfungsi', checked: !blank },
      { id: 'c4-6', label: '6. Pemakaian sendiri', checked: !blank },
    ],
    penyebabKebocoranDistribusiLainnya: blank ? '' : 'Pipa distribusi keropos',
  };
}

// ==========================================
// LAMPIRAN 17: KERJA SAMA PENYELENGGARAAN SPAM
// ==========================================
export function buildLampiran17Kerjasama2025(blank = false): EvkinLampiran17Kerjasama {
  if (blank) return { items: [] };
  return {
    items: [
      {
        id: 'ks-1',
        rekanan: 'BPSPAMS Jorong Sungai Raya',
        alamat: 'Jorong Sungai Raya Nagari Padang Matinggi Kec. Rao',
        asalNegara: 'Indonesia',
        nomorPerjanjian: 'Um.01.01/PKS/P-Tirta Saiyo/Pas/01-2025',
        tanggalPerjanjian: '14 Agustus 2025',
        uraianPerjanjian: 'Pemakaian Air Minum PDAM sebagai Sumber Air Baku (Tapping) dalam Program Penyediaan Sarana Air Minum dan Sanitasi Berbasis Masyarakat (PAMSIMAS)',
        masaPeriode: '1 Tahun dan dapat diperpanjang dengan persetujuan tertulis',
        bentukKerjasama: 'Kerjasama Operasi (KSO)',
        nilaiPerjanjianRp: 17330400,
        hakRekanan: 'Mendapatkan Pelayanan Air Baku dari PDAM secara berkelanjutan',
        kewajibanRekanan: '1. Membayar Tagihan tepat waktu kepada PDAM; 2. Menjaga keamanan dan keutuhan meter induk, box meter serta perangkat yang ada di area box meter; 3. Mengganti biaya perbaikan atau penggantian meter jika rusak/hilang, disengaja atau tidak; 4. Berkoordinasi dengan PDAM dalam menambah pelanggan baru.',
        hakPdam: '1. Membaca meter paling lama pada tanggal 8 setiap bulannya dan membuat berita acara; 2. Menagih pembayaran sesuai volume terukur dan tarif yang berlaku; 3. Memegang kendali penuh terhadap meteran, kunci Box meter serta segala perangkat sambungan.',
        kewajibanPdam: 'Menyediakan pelayanan air minum untuk BPSPAMS sesuai dengan kemampuan dan ketersediaan jaringan.',
        infoLainnya: 'Menjadi Pelanggan PDAM di golongan sosial per 1 Januari 2026.',
      },
      {
        id: 'ks-2',
        rekanan: 'BUMNAG Talago Saiyo',
        alamat: 'Nagari Tanjuang Baringin Selatan Kec. Lubuk Sikaping',
        asalNegara: 'Indonesia',
        nomorPerjanjian: 'Um.01.01/PKS/P-TirtaSaiyo/Pas/03-2025',
        tanggalPerjanjian: '18 September 2025',
        uraianPerjanjian: 'Pemakaian Air Baku Perumda Air Minum Tirta Saiyo sebagai Sumber Air Baku (Tapping) dalam Program PAMSIMAS Nagari Tanjuang Baringin Selatan Kecamatan Lubuk Sikaping Tahun 2025',
        masaPeriode: '1 Tahun dan Dapat diperpanjang dengan persetujuan tertulis',
        bentukKerjasama: 'Kerjasama Operasi (KSO)',
        nilaiPerjanjianRp: 20000,
        hakRekanan: 'Mendapatkan Pelayanan Air Baku dari PDAM secara berkelanjutan',
        kewajibanRekanan: '1. Membayar Tagihan tepat waktu kepada PDAM; 2. Menjaga keamanan dan keutuhan meter induk, box meter serta perangkat yang ada di area box meter; 3. Mengganti biaya perbaikan atau penggantian meter jika rusak/hilang, disengaja atau tidak; 4. Berkoordinasi dengan PDAM dalam menambah pelanggan baru.',
        hakPdam: '1. Membaca meter paling lama pada tanggal 8 setiap bulannya dan membuat berita acara; 2. Menagih pembayaran sesuai volume terukur dan tarif yang berlaku; 3. Memegang kendali penuh terhadap meteran, kunci Box meter serta segala perangkat sambungan.',
        kewajibanPdam: 'Menyediakan pelayanan air minum untuk BPSPAMS/BUMNAG sesuai dengan kemampuan dan ketersediaan jaringan.',
        infoLainnya: 'Baru didaftarkan sebagai pelanggan PDAM Golongan Sosial Khusus pada 23 Desember 2025, baru penerimaan beban, dengan jumlah 64 SR.',
      },
    ],
  };
}

// ==========================================
// LAMPIRAN 18: GCG, MR, SPI & 25 SUB-UNSUR SPIP
// ==========================================
export function buildSpip25SubElements(blank = false): EvkinSpipSubElement[] {
  const defs: Array<[string, string]> = [
    ['Lingkungan Pengendalian', '1.1 Penegakan Integritas dan Nilai Etika'],
    ['Lingkungan Pengendalian', '1.2 Komitmen terhadap Kompetensi'],
    ['Lingkungan Pengendalian', '1.3 Kepemimpinan yang Kondusif'],
    ['Lingkungan Pengendalian', '1.4 Pembentukan Struktur Organisasi yang Sesuai Kebutuhan'],
    ['Lingkungan Pengendalian', '1.5 Pendelegasian Wewenang dan Tanggung Jawab yang Tepat'],
    ['Lingkungan Pengendalian', '1.6 Penyusunan dan Penerapan Kebijakan Pembinaan SDM'],
    ['Lingkungan Pengendalian', '1.7 Perwujudan Peran APIP / SPI yang Efektif'],
    ['Lingkungan Pengendalian', '1.8 Hubungan Kerja yang Baik dengan Instansi Terkait'],
    ['Penilaian Risiko', '2.1 Identifikasi Risiko'],
    ['Penilaian Risiko', '2.2 Analisis Risiko'],
    ['Kegiatan Pengendalian', '3.1 Reviu atas Kinerja Instansi / BUMD'],
    ['Kegiatan Pengendalian', '3.2 Pembinaan Sumber Daya Manusia'],
    ['Kegiatan Pengendalian', '3.3 Pengendalian atas Pengelolaan Sistem Informasi'],
    ['Kegiatan Pengendalian', '3.4 Pengendalian Fisik atas Aset'],
    ['Kegiatan Pengendalian', '3.5 Penetapan dan Reviu atas Indikator dan Ukuran Kinerja'],
    ['Kegiatan Pengendalian', '3.6 Pemisahan Fungsi'],
    ['Kegiatan Pengendalian', '3.7 Otorisasi atas Transaksi dan Kejadian Penting'],
    ['Kegiatan Pengendalian', '3.8 Pencatatan yang Akurat dan Tepat Waktu'],
    ['Kegiatan Pengendalian', '3.9 Pembatasan Akses atas Sumber Daya dan Pencatatannya'],
    ['Kegiatan Pengendalian', '3.10 Akuntabilitas terhadap Sumber Daya dan Pencatatannya'],
    ['Kegiatan Pengendalian', '3.11 Dokumentasi yang Baik atas SPI serta Transaksi Penting'],
    ['Informasi dan Komunikasi', '4.1 Informasi yang Relevan dan Andal'],
    ['Informasi dan Komunikasi', '4.2 Komunikasi yang Efektif (Internal & Eksternal)'],
    ['Pemantauan Pengendalian Intern', '5.1 Pemantauan Berkelanjutan'],
    ['Pemantauan Pengendalian Intern', '5.2 Evaluasi Terpisah & Penyelesaian Tindak Lanjut Audit'],
  ];
  return defs.map(([unsur, subUnsur], idx) => ({
    id: `spip-${idx + 1}`,
    unsur,
    subUnsur,
    level: blank ? 1 : idx < 8 ? 3 : idx < 10 ? 2 : idx < 21 ? 3 : 2,
    bukti: blank ? '' : 'Terintegrasi dengan kebijakan operasional, PKPT, dan dokumentasi SPI SMART.',
  }));
}

export function buildLampiran18GcgMrSpi2025(blank = false): EvkinLampiran18GcgMrSpi {
  return {
    gcg: {
      keberadaanKebijakan: 'Belum Ada',
      codeOfCorporateGovernance: 'Belum Ada',
      codeOfConduct: 'Belum Ada',
      boardManual: 'Belum Ada',
      internalAuditCharter: 'Belum Ada',
      committeeAuditCharter: 'Belum Ada',
      jumlahDireksi: blank ? 0 : 1,
      jumlahDewas: blank ? 0 : 1,
      skor: '-',
      predikat: 'Belum Ada Penilaian',
      areaOfImprovement: blank ? '' : 'Perlu penetapan Pedoman GCG, Board Manual, Code of Conduct, dan pengisian kekosongan Dewan Pengawas.',
    },
    mr: {
      komitePengelolaRisiko: blank ? 'Belum Ada' : 'Ada',
      kebijakanMr: 'Belum Ada',
      riskRegister: 'Belum Ada',
      pelaksanaanMitigasi: 'Tidak Dilakukan',
      rencanaMitigasi: 'Belum Ada',
      jumlahPengelolaRisiko: 0,
      jumlahSertifikasiMr: 0,
      maturitasMr: 'Belum Pernah Dinilai',
      skorMaturitas: '-',
    },
    spi: {
      piagamInternalAudit: 'Belum Ada',
      jasaAuditKepatuhan: false,
      jasaSelfAssessmentGcg: false,
      jasaTujuanTertentu: false,
      jasaPenjaminanLainnya: false,
      jasaAudit3E: false,
      jasaOpiniTataKelola: false,
      jasaAgenPerubahan: false,
      auditUniverse: 'Belum Ada',
      perencanaanBerbasisRisiko: 'Belum Ada',
      levelKapabilitasSpi: 'Belum Pernah Dinilai',
      jumlahPersonilSpi: blank ? 0 : 2,
      kebijakanSdmSpi: 'Belum Ada',
      aksesInformasiPdam: 'Belum Ada Kebijakan',
      skorKapabilitasSpi: '-',
    },
    spipSubElements: buildSpip25SubElements(blank),
  };
}

// ==========================================
// LAMPIRAN 19: ANALISA SPRINGATE (8 TAHUN)
// ==========================================
export function buildLampiran19Springate2025(year: number, blank = false): EvkinLampiran19Springate {
  if (blank) {
    const startYear = year - 7;
    const rows: EvkinSpringateYearRow[] = Array.from({ length: 8 }, (_, idx) => ({
      id: `spr-${idx + 1}`,
      tahun: startYear + idx,
      totalAset: 0,
      aktivaLancar: 0,
      hutangLancar: 0,
      labaBruto: 0,
      labaBersih: 0,
      pendapatanOperasional: 0,
      x1: 0,
      x2: 0,
      x3: 0,
      x4: 0,
      skor: 0,
      status: 'NEGATIF',
    }));
    return { rows };
  }

  const raw: Array<[number, number, number, number, number, number, number]> = [
    [2018, 66595712971, 7029078642, 412668700, -6573662074, -6782989074, 12312511876],
    [2019, 71158772767, 6258761400, 302703772, -4453300720, -4649288670, 12412518110],
    [2020, 80270118890, 7243385567, 172006906, -5254397554, -5459619632, 13813389620],
    [2021, 75895730472, 7952320197, 689520570, -3749348159, -3749348159, 13933956506],
    [2022, 49912403613, 7388299766, 238644782, -2459050481, -2459050481, 14231694040],
    [2023, 49937816723, 7346856882, 865005374, -2440271327, -2440271327, 14116546452],
    [2024, 46672484002, 6675092820, 278193312, -2180366887, -2180366887, 14770279036],
    [2025, 44632454008, 7304008064, 201493269, -1893856051, -2194377265, 15990635319],
  ];

  const rows: EvkinSpringateYearRow[] = raw.map((r, idx) => ({
    id: `spr-${idx + 1}`,
    tahun: r[0],
    totalAset: r[1],
    aktivaLancar: r[2],
    hutangLancar: r[3],
    labaBruto: r[4],
    labaBersih: r[5],
    pendapatanOperasional: r[6],
    x1: 0,
    x2: 0,
    x3: 0,
    x4: 0,
    skor: 0,
    status: 'NEGATIF',
  }));
  return { rows };
}

// ==========================================
// MAIN REPORT BUILDERS
// ==========================================

export function createEvkin2025TemplateReport(
  year = 2025,
  periodType: EvkinPeriodType = 'TAHUNAN',
  periodIndex = 0,
  createdBy = 'Admin SPI'
): EvkinReport {
  const now = new Date().toISOString();
  const periodLabel = buildEvkinPeriodLabel(year, periodType, periodIndex);
  const id = buildEvkinDocId(year, periodType, periodIndex);

  const report: EvkinReport = {
    id,
    year,
    periodType,
    periodIndex,
    periodLabel,
    status: 'Draft',
    textAlignment: 'justify',
    cover: buildEvkin2025Cover(year, periodLabel),
    bab1: buildEvkin2025Bab1(periodLabel),
    bab2: buildEvkin2025Bab2(year),
    lampiran1: buildLampiran1Neraca2025(year, false),
    lampiran2: buildLampiran2LabaRugi2025(year, false),
    lampiran3: buildLampiran3Ekuitas2025(year, false),
    lampiran4: buildLampiran4ArusKas2025(false),
    lampiran5: buildLampiran5Pupr2025(false),
    lampiran6: buildLampiran6Kepmendagri2025(false),
    lampiran7: buildLampiran7UtangPusat2025(year),
    lampiran8: buildLampiran8Penyertaan2025(false),
    lampiran9: buildLampiran9Bpybds2025(false),
    lampiran10: buildLampiran10Cakupan2025(false),
    lampiran11: buildLampiran11KualitasAir2025(false),
    lampiran12: buildLampiran12PendapatanTarif2025(false),
    lampiran13: buildLampiran13Fcr2025(false),
    lampiran14: buildLampiran14BebanUsaha2025(false),
    lampiran15: buildLampiran15ManajerialTeknis2025(year, false),
    lampiran16: buildLampiran16Produksi2025(false),
    lampiran17: buildLampiran17Kerjasama2025(false),
    lampiran18: buildLampiran18GcgMrSpi2025(false),
    lampiran19: buildLampiran19Springate2025(year, false),
    createdBy,
    createdAt: now,
    updatedAt: now,
  };

  return recalculateEvkinReport(report);
}

export function createBlankEvkinReport(
  year: number,
  periodType: EvkinPeriodType = 'TAHUNAN',
  periodIndex = 0,
  createdBy = 'Admin SPI'
): EvkinReport {
  const now = new Date().toISOString();
  const periodLabel = buildEvkinPeriodLabel(year, periodType, periodIndex);
  const id = buildEvkinDocId(year, periodType, periodIndex);
  const baseBab2 = buildEvkin2025Bab2(year);

  const report: EvkinReport = {
    id,
    year,
    periodType,
    periodIndex,
    periodLabel,
    status: 'Draft',
    textAlignment: 'justify',
    cover: buildEvkin2025Cover(year, periodLabel),
    bab1: {
      introParagraph: `Berdasarkan hasil Evaluasi Kinerja Penyelenggaraan SPAM Perpipaan Perkotaan BUMD Air Minum pada Perumda Air Minum Tirta Saiyo Kabupaten Pasaman untuk periode ${periodLabel}, Satuan Pengawasan Intern (SPI) merangkum simpulan dan rekomendasi sebagai berikut:`,
      simpulanPoints: [
        { no: 1, title: 'Capaian Target Kegiatan Prioritas Nasional Penyediaan Akses Air Minum', content: '' },
        { no: 2, title: 'Capaian Target Proyek Prioritas Nasional Penyediaan Akses Air Minum', content: '' },
        { no: 3, title: 'Penyelenggaraan SPAM Jaringan Perpipaan Perkotaan', content: '' },
        { no: 4, title: 'Penyusunan dan Pelaksanaan RKA BUMD Air Minum', content: '' },
        { no: 5, title: 'Penyertaan Modal, Subsidi, dan Hibah Pemerintah Daerah', content: '' },
        { no: 6, title: 'Bantuan Pemerintah yang Belum Ditetapkan Statusnya (BPYBDS)', content: '' },
        { no: 7, title: 'Kontribusi Fiskal/Laba kepada Pemerintah Pusat dan Pemerintah Daerah', content: '' },
        { no: 8, title: 'Kerja Sama Penyelenggaraan SPAM', content: '' },
        { no: 9, title: 'Pengelolaan Aset dan Penyelesaian Utang kepada Pemerintah Pusat', content: '' },
        { no: 10, title: 'Hal-Hal Lainnya yang Perlu Mendapat Perhatian', content: '' },
      ],
      rekomendasiIntro: `Terhadap hasil evaluasi kinerja periode ${periodLabel}, Satuan Pengawasan Intern (SPI) merekomendasikan kepada Direktur Perumda Air Minum Tirta Saiyo Kabupaten Pasaman langkah perbaikan sebagai berikut:`,
      rekomendasiItems: [],
      rekomendasiClosing: 'Upaya tersebut diharapkan dapat meningkatkan kinerja pelayanan air minum serta tata kelola perusahaan secara berkelanjutan.',
    },
    bab2: {
      ...baseBab2,
      hasilEvaluasi: {
        ...baseBab2.hasilEvaluasi,
        sub1Intro: '',
        sub1RtPerpipaan: '',
        sub1RtAman: '',
        sub1PuprNarasi: '',
        sub1KepmendagriNarasi: '',
        sub2RpjmnRows: [],
        sub2RpjmnNarasi: '',
        sub2NrwCategories: [],
        sub2FcrNarasi: '',
        sub3SpamIntro: '',
        sub3PembiayaanRows: [],
        sub3PembiayaanNarasi: '',
        sub3UnitAirBakuIzinNarasi: '',
        sub3BakuMutuRows: [],
        sub3UnitIntakeRows: [],
        sub3PotensiAirBakuNarasi: '',
        sub3UnitProduksiRows: [],
        sub3UnitProduksiNarasi: '',
        sub3PengembanganRows: [],
        sub3UnitDistribusiRows: [],
        sub3ReservoirRows: [],
        sub3NrwProduksiRows: [],
        sub3SebaranDistribusiRows: [],
        sub3DistribusiNarasi: '',
        sub3UnitPelayananNarasi: '',
        sub4RkaPenyusunanNarasi: '',
        sub4RkaCompareRows: [],
        sub4RkaPelaksanaanNarasi: '',
        sub5DukunganPemdaRows: [],
        sub5DukunganNarasi: '',
        sub6BpybdsNarasi: '',
        sub7FiskalRows: [
          { id: 'fk-1', kode: '1', uraian: 'Dividen', tahunMinus3: 0, tahunMinus2: 0, tahunMinus1: 0, tahunIni: 0 },
          { id: 'fk-2', kode: '2a', uraian: 'Pajak Pertambahan Nilai (PPN)', tahunMinus3: 0, tahunMinus2: 0, tahunMinus1: 0, tahunIni: 0 },
          { id: 'fk-3', kode: '2b', uraian: 'Pajak Penghasilan (PPh)', tahunMinus3: 0, tahunMinus2: 0, tahunMinus1: 0, tahunIni: 0 },
          { id: 'fk-4', kode: '3a', uraian: 'Pajak Air Permukaan', tahunMinus3: 0, tahunMinus2: 0, tahunMinus1: 0, tahunIni: 0 },
          { id: 'fk-5', kode: '3b', uraian: 'PBB, Pajak, dan Retribusi Daerah Lainnya', tahunMinus3: 0, tahunMinus2: 0, tahunMinus1: 0, tahunIni: 0 },
        ],
        sub7FiskalNarasi: '',
        sub8KerjasamaNarasi: '',
        sub9AsetUtangNarasi: '',
        sub10GcgMrSpiNarasi: '',
        sub10FraudNarasi: '',
        sub10Tren5TahunRows: [],
        sub10GoingConcernNarasi: '',
        sub10PeristiwaPentingNarasi: '',
        sub10TlrIntro: '',
        sub10TlrPrevRows: [],
      },
      customTables: [],
    },
    lampiran1: buildLampiran1Neraca2025(year, true),
    lampiran2: buildLampiran2LabaRugi2025(year, true),
    lampiran3: buildLampiran3Ekuitas2025(year, true),
    lampiran4: buildLampiran4ArusKas2025(true),
    lampiran5: buildLampiran5Pupr2025(true),
    lampiran6: buildLampiran6Kepmendagri2025(true),
    lampiran7: buildLampiran7UtangPusat2025(year),
    lampiran8: buildLampiran8Penyertaan2025(true),
    lampiran9: buildLampiran9Bpybds2025(true),
    lampiran10: buildLampiran10Cakupan2025(true),
    lampiran11: buildLampiran11KualitasAir2025(true),
    lampiran12: buildLampiran12PendapatanTarif2025(true),
    lampiran13: buildLampiran13Fcr2025(true),
    lampiran14: buildLampiran14BebanUsaha2025(true),
    lampiran15: buildLampiran15ManajerialTeknis2025(year, true),
    lampiran16: buildLampiran16Produksi2025(true),
    lampiran17: buildLampiran17Kerjasama2025(true),
    lampiran18: buildLampiran18GcgMrSpi2025(true),
    lampiran19: buildLampiran19Springate2025(year, true),
    createdBy,
    createdAt: now,
    updatedAt: now,
  };

  return recalculateEvkinReport(report);
}
