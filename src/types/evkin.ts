export type EvkinPeriodType = 'TAHUNAN' | 'TRIWULAN' | 'BULANAN';
export type EvkinTextAlignment = 'justify' | 'left' | 'center' | 'right';
export type EvkinStatus = 'Draft' | 'Review Kepala SPI' | 'Final / Disahkan';

export type EvkinPuprCategory = 'SEHAT' | 'KURANG SEHAT' | 'SAKIT';
export type EvkinKepmendagriCategory =
  | 'BAIK SEKALI'
  | 'BAIK'
  | 'CUKUP'
  | 'KURANG'
  | 'TIDAK BAIK';

export interface EvkinCustomTable {
  id: string;
  title: string;
  headers: string[];
  rows: string[][];
}

export interface EvkinCoverAndLetter {
  institutionHeader: string;
  institutionSubHeader: string;
  spiUnitName: string;
  addressLine: string;
  contactLine: string;
  reportTitle: string;
  reportSubtitle: string;
  reportNumber: string;
  reportDate: string;
  attachmentNote: string;
  recipientLine: string;
  letterIntro: string;
  signerTitle: string;
  signerName: string;
  signerNip: string;
  reviewerName: string;
  teamLeaderName: string;
  teamMembers: string;
  assignmentLetterNumber: string;
  assignmentLetterDate: string;
  extensionLetterNumber: string;
  extensionLetterDate: string;
}

export interface EvkinSimpulanPoint {
  no: number;
  title: string;
  content: string;
}

export interface EvkinRekomendasiItem {
  id: string;
  no: number;
  targetParty: string;
  description: string;
  subItems?: string[];
  legalRef?: string;
  targetTimeline?: string;
  syncedFindingId?: string;
  syncedRecId?: string;
}

export interface EvkinBab1Data {
  introParagraph: string;
  simpulanPoints: EvkinSimpulanPoint[];
  rekomendasiIntro: string;
  rekomendasiItems: EvkinRekomendasiItem[];
  rekomendasiClosing: string;
}

export interface EvkinSotkRow {
  id: string;
  sotk: string;
  tetap: number;
  tidakTetap: number;
  teknis: number;
  nonTeknis: number;
}

export interface EvkinRpjmnRow {
  id: string;
  noGroup: string;
  proyekPrioritas: string;
  indikator: string;
  targetNasional: string;
  targetKabupaten: string;
  realisasiKabupaten: string;
  persenCapaian: string;
}

export interface EvkinNrwCategoryRow {
  id: string;
  kelompok: string;
  subKelompok: string;
  volumeM3: number;
  persenNrw: number;
}

export interface EvkinPembiayaanSpamRow {
  id: string;
  sumberPembiayaan: string;
  unitAirBaku: number;
  unitProduksi: number;
  unitDistribusi: number;
  unitPelayanan: number;
}

export interface EvkinBakuMutuRow {
  id: string;
  kategori: 'A. Air Permukaan' | 'B. Air Tanah';
  sumberAirBaku: string;
  jenisSumber: string;
  lokasiIntake: string;
  bakuMutuStatus: string;
  realisasiLd: number;
}

export interface EvkinUnitIntakeRow {
  id: string;
  namaIntake: string;
  kapTerpasangLd: number;
  sumberAirBaku: string;
  izinLd: string;
  realLd: number;
  persenIzin: string;
  ipaTujuan: string;
  ipaKapTerpasangLd: number;
  ipaKapRiilLd: number;
}

export interface EvkinUnitProduksiRow {
  id: string;
  namaUnit: string;
  tahun: string;
  terpasangLd: number;
  terpasangM3: number;
  idleSumberM3: number;
  riilM3: number;
  produksiM3: number;
  idleProduksiM3: number;
  hilangProduksiM3: number;
  distribusiM3: number;
}

export interface EvkinPengembanganSpamRow {
  id: string;
  uraian: string;
  nilaiRp: number;
}

export interface EvkinUnitDistribusiRow {
  id: string;
  unitDistribusi: string;
  volumeDistribusiM3: number;
  reservoirNama: string;
  reservoirUnit: number;
  reservoirM3: number;
  sistemPompa: boolean;
  sistemGravitasi: boolean;
  areaLokasi: string;
  areaSr: number;
  nrwM3: number;
  nrwPersen: number;
}

export interface EvkinReservoirRow {
  id: string;
  unitGroup: string;
  namaReservoir: string;
  jumlahUnit: number;
  kapTerpasangM3: number;
  kapRiilM3: number;
  tahun: string;
  kondisi: string;
  sistemPompa: boolean;
  sistemGravitasi: boolean;
  pompaUnit: number;
  pompaKondisi: string;
  wmUnit: number;
  wmKondisi: string;
}

export interface EvkinNrwProduksiRow {
  id: string;
  kelompok: string;
  volumeM3: number;
}

export interface EvkinSebaranDistribusiRow {
  id: string;
  unitArea: string;
  isNonWilayah?: boolean;
  volumeProduksiM3: number;
  nrwProduksiM3: number;
  volumeDistribusiM3: number;
  nrwDistribusiM3: number;
  terjualM3: number;
  jiwaPenduduk: number;
  jiwaTerlayani: number;
}

export interface EvkinRkaCompareRow {
  id: string;
  group: 'PENDAPATAN_AIR' | 'PENDAPATAN_NON_AIR' | 'BEBAN_OPERASI';
  uraian: string;
  anggaran: number;
  realisasi: number;
}

export interface EvkinDukunganPemdaRow {
  id: string;
  kategori: 'PENYERTAAN_MODAL' | 'HIBAH' | 'SUBSIDI';
  uraian: string;
  nomor: string;
  tanggal: string;
  target: number;
  realisasi: number;
  sisa: number;
  peruntukan: string;
}

export interface EvkinKontribusiFiskalRow {
  id: string;
  kode: string;
  uraian: string;
  tahunMinus3: number;
  tahunMinus2: number;
  tahunMinus1: number;
  tahunIni: number;
}

export interface EvkinTren5TahunRow {
  id: string;
  uraian: string;
  values: [string, string, string, string, string];
  simpulan: string;
}

export interface EvkinTlrPrevYearRow {
  id: string;
  no: number;
  rekomendasi: string;
  statusTl: 'Ya' | 'Sebagian' | 'Tidak';
  uraianTl: string;
  penyebabBelum: string;
}

export interface EvkinBab2Data {
  dasarEvaluasi: string[];
  tujuanEvaluasi: string[];
  ruangLingkupIntro: string;
  sasaranEvaluasi: string[];
  metodologiEvaluasi: string;
  infoUmum: {
    ringkasSpamKabupaten: string;
    pendirian: string;
    namaBumd: string;
    alamat: string;
    telepon: string;
    email: string;
    website: string;
    visi: string;
    misi: string[];
    tujuanPerusahaan: string[];
    fungsiPerusahaan: string;
    susunanOrganisasi: string;
    dewanPengawas: string;
    direksi: string;
    sotkRows: EvkinSotkRow[];
    keberadaanSpi: string;
    laporanKeuanganNarasi: string;
    opiniAuditor: string;
  };
  hasilEvaluasi: {
    sub1Intro: string;
    sub1RtPerpipaan: string;
    sub1RtAman: string;
    sub1PuprNarasi: string;
    sub1KepmendagriNarasi: string;
    sub2RpjmnRows: EvkinRpjmnRow[];
    sub2RpjmnNarasi: string;
    sub2NrwCategories: EvkinNrwCategoryRow[];
    sub2FcrNarasi: string;
    sub3SpamIntro: string;
    sub3PembiayaanRows: EvkinPembiayaanSpamRow[];
    sub3PembiayaanNarasi: string;
    sub3UnitAirBakuIzinNarasi: string;
    sub3BakuMutuRows: EvkinBakuMutuRow[];
    sub3UnitIntakeRows: EvkinUnitIntakeRow[];
    sub3PotensiAirBakuNarasi: string;
    sub3UnitProduksiRows: EvkinUnitProduksiRow[];
    sub3UnitProduksiNarasi: string;
    sub3PengembanganRows: EvkinPengembanganSpamRow[];
    sub3UnitDistribusiRows: EvkinUnitDistribusiRow[];
    sub3ReservoirRows: EvkinReservoirRow[];
    sub3NrwProduksiRows: EvkinNrwProduksiRow[];
    sub3SebaranDistribusiRows: EvkinSebaranDistribusiRow[];
    sub3DistribusiNarasi: string;
    sub3UnitPelayananNarasi: string;
    sub4RkaPenyusunanNarasi: string;
    sub4RkaCompareRows: EvkinRkaCompareRow[];
    sub4RkaPelaksanaanNarasi: string;
    sub5DukunganPemdaRows: EvkinDukunganPemdaRow[];
    sub5DukunganNarasi: string;
    sub6BpybdsNarasi: string;
    sub7FiskalYears: [number, number, number, number];
    sub7FiskalRows: EvkinKontribusiFiskalRow[];
    sub7FiskalNarasi: string;
    sub8KerjasamaNarasi: string;
    sub9AsetUtangNarasi: string;
    sub10GcgMrSpiNarasi: string;
    sub10FraudNarasi: string;
    sub10GoingConcernYears: [number, number, number, number, number];
    sub10Tren5TahunRows: EvkinTren5TahunRow[];
    sub10GoingConcernNarasi: string;
    sub10PeristiwaPentingNarasi: string;
    sub10TlrIntro: string;
    sub10TlrPrevRows: EvkinTlrPrevYearRow[];
  };
  customTables: EvkinCustomTable[];
}

// ==========================================
// LAMPIRAN 1 - 19 STRUCTURES
// ==========================================

export interface EvkinAccountLine {
  id: string;
  section: string;
  group: string;
  label: string;
  level: 0 | 1 | 2 | 3; // 0 = Main header/total, 1 = Subgroup, 2 = Item, 3 = Sub-item
  isSubtotal?: boolean;
  currentYear: number;
  prevYear: number;
}

export interface EvkinLampiran1Neraca {
  asOfDateCurrent: string;
  asOfDatePrev: string;
  lines: EvkinAccountLine[];
}

export interface EvkinLampiran2LabaRugi {
  periodLabelCurrent: string;
  periodLabelPrev: string;
  lines: EvkinAccountLine[];
}

export interface EvkinEkuitasRow {
  id: string;
  yearGroup: 'PREV' | 'CURRENT';
  uraian: string;
  isEnding?: boolean;
  kekayaanPemda: number;
  bpybds: number;
  modalLainnya: number;
  cadanganTujuan: number;
  cadanganUmum: number;
  saldoLabaDitahan: number;
}

export interface EvkinLampiran3Ekuitas {
  rows: EvkinEkuitasRow[];
}

export interface EvkinLampiran4ArusKas {
  lines: EvkinAccountLine[];
}

export interface EvkinPuprIndicator {
  id: string;
  code: string;
  aspect: 'KEUANGAN' | 'PELAYANAN' | 'OPERASIONAL' | 'SDM';
  name: string;
  formulaTop: string;
  formulaBottom: string;
  formulaSuffix: string; // 'X 100%' | '/ 12' | '/ 365' | ''
  numerator: number;
  denominator: number;
  weight: number;
  unit: '%' | 'ratio' | 'm3' | 'jam' | 'pegawai';
  // Computed fields (auto-calculated by evkinEngine)
  rawValue: number;
  score: number; // 1..5
  weightedScore: number; // bobot * score
  prevYearWeighted?: number;
  sourceModule?: string;
}

export interface EvkinLampiran5Pupr {
  indicators: EvkinPuprIndicator[];
  prevAspectScores: {
    keuangan: number;
    pelayanan: number;
    operasional: number;
    sdm: number;
    total: number;
  };
  // Computed totals
  aspectScores: {
    keuangan: number;
    pelayanan: number;
    operasional: number;
    sdm: number;
    total: number;
  };
  category: EvkinPuprCategory;
}

export interface EvkinKepmendagriIndicator {
  id: string;
  code: string;
  aspect: 'KEUANGAN' | 'OPERASIONAL' | 'ADMINISTRASI';
  name: string;
  formulaDesc: string;
  inputType: 'RATIO_PCT' | 'RATIO_DEC' | 'DELTA_PCT' | 'DAYS' | 'GRADE_ABCD' | 'YES_NO' | 'KUALITAS' | 'KONTINUITAS' | 'SAMB_BARU' | 'OPINI' | 'TLR';
  maxPoints: number;
  // Current year inputs
  numeratorCurrent: number;
  denominatorCurrent: number;
  gradeCurrent?: string; // e.g. 'A','B','C','D','MSAM','MSAB','TMS','Tepat Waktu','Unqualified','<= 6 hari', etc.
  // Prev year inputs
  numeratorPrev: number;
  denominatorPrev: number;
  gradePrev?: string;
  // Computed
  displayValueCurrent: string;
  pointsCurrent: number;
  displayValuePrev: string;
  pointsPrev: number;
}

export interface EvkinLampiran6Kepmendagri {
  indicators: EvkinKepmendagriIndicator[];
  // Computed summary
  keuanganPointsCurrent: number;
  keuanganScoreCurrent: number; // /60 * 45
  operasionalPointsCurrent: number;
  operasionalScoreCurrent: number; // /47 * 40
  administrasiPointsCurrent: number;
  administrasiScoreCurrent: number; // /36 * 15
  totalScoreCurrent: number;
  categoryCurrent: EvkinKepmendagriCategory;
  keuanganPointsPrev: number;
  keuanganScorePrev: number;
  operasionalPointsPrev: number;
  operasionalScorePrev: number;
  administrasiPointsPrev: number;
  administrasiScorePrev: number;
  totalScorePrev: number;
  categoryPrev: EvkinKepmendagriCategory;
}

export interface EvkinLampiran7UtangPusat {
  posisiTanggal: string;
  pokokHutang: number;
  bunga: number;
  tunggakanPokok: number;
  catatan: string;
}

export interface EvkinLampiran8Row {
  id: string;
  jenisPemberian: 'Penyertaan Modal' | 'Hibah' | 'Subsidi';
  namaPemberi: string;
  uraianAset: string;
  lokasi: string;
  tahunPerolehan: number;
  nilaiRp: number;
  sumberDana: string;
  unitPemberi: string;
  keterangan: string;
}

export interface EvkinLampiran8PenyertaanHibah {
  rows: EvkinLampiran8Row[];
}

export interface EvkinLampiran9Row {
  id: string;
  balanceSheetStatus: 'ON' | 'OFF';
  jenisPemberian: string;
  namaPemberi: string;
  uraianAset: string;
  satuan: string;
  jumlah: number;
  lokasi: string;
  tahunPerolehan: number;
  nilaiRp: number;
  sumberDana: string;
  unitPemberi: string;
  digunakan: boolean;
  keterangan: string;
}

export interface EvkinLampiran9Bpybds {
  rows: EvkinLampiran9Row[];
}

export interface EvkinKecamatanPelangganRow {
  id: string;
  kode: string;
  namaKecamatan: string;
  domNonAktif: number;
  domRumahTangga: number;
  domNiagaUkm: number;
  domKomunalVertikal: number;
  domHuTa: number;
  nonDomNonAktif: number;
  nonDomSosial: number;
  nonDomNiagaBesar: number;
  nonDomLain2: number;
}

export interface EvkinLampiran10Cakupan {
  pendudukAdmin: number;
  kkAdmin: number;
  kecDilayani: number;
  kecTotalAdmin: number;
  pendudukTeknis: number;
  kkTeknis: number;
  pelangganRumahTangga: number;
  pelangganNiagaKecilMenengah: number;
  pelangganHunianVertikal: number;
  pelangganHidranUmum: number;
  pelangganTidakAktifDomestik: number;
  // Computed
  rataJiwaAdmin: number;
  jiwaTerlayaniAdmin: number;
  cakupanAdminPct: number;
  rataJiwaTeknis: number;
  jiwaTerlayaniTeknis: number;
  cakupanTeknisPct: number;
  sebaranKecamatan: EvkinKecamatanPelangganRow[];
}

export interface EvkinKualitasAirBulanRow {
  bulanIndex: number; // 1..12
  bulanNama: string;
  sampelMinimal: number;
  // Daftar 1 (per parameter internal)
  fisikTerambil: number;
  fisikMemenuhi: number;
  mikroTerambil: number;
  mikroMemenuhi: number;
  kimiaWajibTerambil: number;
  kimiaWajibMemenuhi: number;
  kimiaKhususTerambil: number;
  kimiaKhususMemenuhi: number;
  // Daftar 2 & 3 (Internal & Eksternal)
  internTerambil: number;
  externTerambil: number;
  internMsam: number;
  internMsab: number;
  internTms: number;
  externMsam: number;
  externMsab: number;
  externTms: number;
  tempatUji: string;
}

export interface EvkinLampiran11KualitasAir {
  jumlahJiwaDilayani: number;
  minimalFisik: number;
  minimalMikro: number;
  minimalKimiaWajib: number;
  minimalKimiaKhusus: number;
  titikSampelMinimal: number;
  bulanan: EvkinKualitasAirBulanRow[];
}

export interface EvkinTarifGolonganRow {
  id: string;
  kelompok: 'DOMESTIK' | 'NON_DOMESTIK';
  namaGolongan: string;
  pemakaianAirM3: number;
  pendapatanAirRp: number;
  jumlahPelanggan: number;
}

export interface EvkinLampiran12PendapatanTarif {
  rataJiwaPerKk: number;
  rows: EvkinTarifGolonganRow[];
}

export interface EvkinFcrBebanItem {
  id: string;
  uraian: string;
  nilaiRp: number;
}

export interface EvkinLampiran13Fcr {
  bebanItems: EvkinFcrBebanItem[];
  volumeProduksiAir: number;
  volumeDidistribusikan: number;
  volumeAirDijual: number;
  pendapatanAir: number;
  nrwStandarPct: number; // default 25
  // Computed
  totalBebanUsaha: number;
  nrwM3: number;
  nrwRiilPct: number;
  tarifRataRata: number;
  hppNrwStandar: number;
  hppNrwRiil: number;
  selisihNrwStandar: number;
  rasioFcrStandarPct: number;
  selisihNrwRiil: number;
  rasioFcrRiilPct: number;
}

export interface EvkinBebanSektorItem {
  id: string;
  sektor: 'SUMBER_POMPA' | 'PENGOLAHAN' | 'TRANSMISI_DISTRIBUSI' | 'ADM_UMUM';
  uraian: string;
  nilaiRp: number;
}

export interface EvkinLampiran14BebanUsaha {
  items: EvkinBebanSektorItem[];
}

export interface EvkinAspekManajerialDocRow {
  id: string;
  no: number;
  uraian: string;
  informasi: string;
  masa: string;
  keteranganPenetapan: string;
}

export interface EvkinDiklatSertifikatRow {
  id: string;
  namaPegawai: string;
  jabatan: string;
  jenisPelatihan: string;
  tahunSertifikat: number;
  lembaga: string;
}

export interface EvkinAspekTeknisUnitRow {
  id: string;
  namaUnit: string;
  wilayahPelayanan: string;
  namaSumberAir: string;
  sistemPengaliranAirBaku: string;
  kapAirBakuLd: number;
  debitAirBakuLd: number;
  anggaranAirBaku: number;
  kondisiAirBakuRbTd: number;
  transmisiPanjangM: number;
  transmisiAnggaran: number;
  transmisiKondisiRbTd: number;
  ipaKapTerpasangLd: number;
  ipaKapTerpasangM3: number;
  ipaKapDimanfaatkanLd: number;
  ipaKapDimanfaatkanM3: number;
  ipaKapTakTerpakaiLd: number;
  ipaKapTakTerpakaiM3: number;
  ipaProduksiLd: number;
  ipaProduksiM3: number;
  ipaIdleLd: number;
  ipaIdleM3: number;
  ipaVolOpsLd: number;
  ipaVolOpsM3: number;
  ipaVolDistLd: number;
  ipaVolDistM3: number;
  jamOperasi: number;
  ipaAnggaranPemel: number;
  ipaKondisiRbTd: number;
  reservoirUnit: number;
  reservoirKapM3: number;
  reservoirAnggaran: number;
  reservoirKondisiRbTd: number;
  reservoirSistem: string;
  distribusiPanjangM: number;
  distribusiAnggaran: number;
  distribusiKondisiRbTd: number;
  distribusiSistem: string;
}

export interface EvkinStatusPengelolaanUnitRow {
  id: string;
  namaUnit: string;
  wilayah: string;
  intakeDikelola: number;
  intakePengembangan: number;
  transmisiDikelola: number;
  transmisiPengembangan: number;
  ipaDikelola: number;
  ipaPengembangan: number;
  reservoirDikelola: number;
  reservoirPengembangan: number;
  distribusiDikelola: number;
  distribusiPengembangan: number;
}

export interface EvkinLampiran15ManajerialTeknis {
  manajerialDocs: EvkinAspekManajerialDocRow[];
  kontribusiFiskalItems: { label: string; nilaiRp: number }[];
  targetRenbis: {
    tingkatKesehatan: string;
    cakupanAdminPct: number;
    jumlahSrDomestik: number;
    kapasitasIpaLd: number;
    nrwPct: number;
  };
  targetRpjmdCakupanAdminPct: number;
  pegawaiSertifikat: EvkinDiklatSertifikatRow[];
  aspekTeknisUnits: EvkinAspekTeknisUnitRow[];
  statusPengelolaanUnits: EvkinStatusPengelolaanUnitRow[];
}

export interface EvkinChecklistOption {
  id: string;
  label: string;
  checked: boolean;
}

export interface EvkinLampiran16Produksi {
  kapTerpasangM3: number;
  kapTakDapatDimanfaatkanM3: number;
  kapMenganggurM3: number;
  volKehilanganProduksiM3: number;
  volAirTerjualM3: number;
  // Computed (m3 and L/dtk)
  kapRiilM3: number;
  volProduksiRiilM3: number;
  volDidistribusikanM3: number;
  volNrwDistribusiM3: number;
  persenKebocoranProduksi: number;
  persenKebocoranDistribusi: number;
  penyebabTakDapatDigunakan: EvkinChecklistOption[];
  penyebabTakDapatDigunakanLainnya: string;
  penyebabMenganggur: EvkinChecklistOption[];
  penyebabMenganggurLainnya: string;
  penyebabKehilanganProduksi: EvkinChecklistOption[];
  penyebabKehilanganProduksiLainnya: string;
  penyebabKebocoranDistribusi: EvkinChecklistOption[];
  penyebabKebocoranDistribusiLainnya: string;
}

export interface EvkinKerjasamaItem {
  id: string;
  rekanan: string;
  alamat: string;
  asalNegara: string;
  nomorPerjanjian: string;
  tanggalPerjanjian: string;
  uraianPerjanjian: string;
  masaPeriode: string;
  bentukKerjasama: string;
  nilaiPerjanjianRp: number;
  hakRekanan: string;
  kewajibanRekanan: string;
  hakPdam: string;
  kewajibanPdam: string;
  infoLainnya: string;
}

export interface EvkinLampiran17Kerjasama {
  items: EvkinKerjasamaItem[];
}

export interface EvkinSpipSubElement {
  id: string;
  unsur: string;
  subUnsur: string;
  level: number; // 1..5
  bukti: string;
}

export interface EvkinLampiran18GcgMrSpi {
  gcg: {
    keberadaanKebijakan: string;
    codeOfCorporateGovernance: string;
    codeOfConduct: string;
    boardManual: string;
    internalAuditCharter: string;
    committeeAuditCharter: string;
    jumlahDireksi: number;
    jumlahDewas: number;
    skor: string;
    predikat: string;
    areaOfImprovement: string;
  };
  mr: {
    komitePengelolaRisiko: string;
    kebijakanMr: string;
    riskRegister: string;
    pelaksanaanMitigasi: string;
    rencanaMitigasi: string;
    jumlahPengelolaRisiko: number;
    jumlahSertifikasiMr: number;
    maturitasMr: string;
    skorMaturitas: string;
  };
  spi: {
    piagamInternalAudit: string;
    jasaAuditKepatuhan: boolean;
    jasaSelfAssessmentGcg: boolean;
    jasaTujuanTertentu: boolean;
    jasaPenjaminanLainnya: boolean;
    jasaAudit3E: boolean;
    jasaOpiniTataKelola: boolean;
    jasaAgenPerubahan: boolean;
    auditUniverse: string;
    perencanaanBerbasisRisiko: string;
    levelKapabilitasSpi: string;
    jumlahPersonilSpi: number;
    kebijakanSdmSpi: string;
    aksesInformasiPdam: string;
    skorKapabilitasSpi: string;
  };
  spipSubElements: EvkinSpipSubElement[];
}

export interface EvkinSpringateYearRow {
  id: string;
  tahun: number;
  totalAset: number;
  aktivaLancar: number;
  hutangLancar: number;
  labaBruto: number; // EBIT / EBT used in Lampiran 19
  labaBersih: number;
  pendapatanOperasional: number;
  // Computed
  x1: number;
  x2: number;
  x3: number;
  x4: number;
  skor: number;
  status: 'POSITIF' | 'NEGATIF';
}

export interface EvkinLampiran19Springate {
  rows: EvkinSpringateYearRow[];
}

export interface EvkinSyncMeta {
  lastSyncedAt?: string;
  syncedBy?: string;
  sourcesSummary?: string[];
}

export interface EvkinReport {
  id: string;
  year: number;
  periodType: EvkinPeriodType;
  periodIndex: number; // 0 for TAHUNAN, 1..4 for TRIWULAN, 1..12 for BULANAN
  periodLabel: string; // e.g., "Tahun Buku 2025", "Triwulan II Tahun 2026", "Mei 2026"
  status: EvkinStatus;
  textAlignment: EvkinTextAlignment;
  cover: EvkinCoverAndLetter;
  bab1: EvkinBab1Data;
  bab2: EvkinBab2Data;
  lampiran1: EvkinLampiran1Neraca;
  lampiran2: EvkinLampiran2LabaRugi;
  lampiran3: EvkinLampiran3Ekuitas;
  lampiran4: EvkinLampiran4ArusKas;
  lampiran5: EvkinLampiran5Pupr;
  lampiran6: EvkinLampiran6Kepmendagri;
  lampiran7: EvkinLampiran7UtangPusat;
  lampiran8: EvkinLampiran8PenyertaanHibah;
  lampiran9: EvkinLampiran9Bpybds;
  lampiran10: EvkinLampiran10Cakupan;
  lampiran11: EvkinLampiran11KualitasAir;
  lampiran12: EvkinLampiran12PendapatanTarif;
  lampiran13: EvkinLampiran13Fcr;
  lampiran14: EvkinLampiran14BebanUsaha;
  lampiran15: EvkinLampiran15ManajerialTeknis;
  lampiran16: EvkinLampiran16Produksi;
  lampiran17: EvkinLampiran17Kerjasama;
  lampiran18: EvkinLampiran18GcgMrSpi;
  lampiran19: EvkinLampiran19Springate;
  syncMeta?: EvkinSyncMeta;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}
