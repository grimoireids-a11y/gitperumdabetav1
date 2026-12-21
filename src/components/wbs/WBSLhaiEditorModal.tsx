import React, { useEffect, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Check,
  FileText,
  Plus,
  Sparkles,
  Table as TableIcon,
  Trash2,
  X,
} from 'lucide-react';
import {
  FindingRiskLevel,
  WBSAssignment,
  WBSRecommendationRow,
  WBSReport,
  WBSResultReport,
  WBSTextAlign,
  WBSWorkPaper,
} from '../../types/audit';
import { LegalContentTable } from '../../types/legalProduct';
import { LegalPasalTablesEditor } from '../legal/LegalPasalTablesEditor';
import { AuditLegalAiCrossRefPanel } from '../audit/AuditLegalAiCrossRefPanel';
import { formatRupiahId } from '../../lib/riskAnalytics';

interface WBSLhaiEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingResult: WBSResultReport | null;
  prefillKka?: WBSWorkPaper;
  reports: WBSReport[];
  assignments: WBSAssignment[];
  workPapers: WBSWorkPaper[];
  resultsCount: number;
  selectedYear: number;
  currentUserName: string;
  institutionName: string;
  onSave: (payload: WBSResultReport, autoSyncTo5C: boolean) => Promise<void>;
}

type EditorTab =
  | 'cover'
  | 'bab1'
  | 'bab2'
  | 'bab3'
  | 'bab4'
  | 'bab5'
  | 'closing';

const formatDateId = (iso?: string): string => {
  if (!iso) return '-';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
};

const getTextareaAlignClass = (align: WBSTextAlign): string => {
  if (align === 'left') return 'text-left';
  if (align === 'center') return 'text-center';
  if (align === 'right') return 'text-right';
  return 'text-justify';
};

const InlineAlignControls: React.FC<{
  value?: WBSTextAlign;
  globalAlign: WBSTextAlign;
  onChange: (next: WBSTextAlign) => void;
}> = ({ value, globalAlign, onChange }) => {
  const effective = value || globalAlign;
  return (
    <div className="inline-flex items-center gap-0.5 bg-slate-100 border border-slate-200 rounded-md p-0.5">
      {(
        [
          { id: 'justify', title: 'Rata Kiri-Kanan (Justify)', icon: AlignJustify },
          { id: 'left', title: 'Rata Kiri', icon: AlignLeft },
          { id: 'center', title: 'Rata Tengah', icon: AlignCenter },
          { id: 'right', title: 'Rata Kanan', icon: AlignRight },
        ] as const
      ).map((opt) => {
        const Icon = opt.icon;
        const active = effective === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            title={opt.title}
            className={`p-1 rounded transition-colors cursor-pointer ${
              active
                ? 'bg-emerald-700 text-white'
                : 'text-slate-500 hover:text-slate-900 hover:bg-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
          </button>
        );
      })}
    </div>
  );
};

export const WBSLhaiEditorModal: React.FC<WBSLhaiEditorModalProps> = ({
  isOpen,
  onClose,
  editingResult,
  prefillKka,
  reports,
  assignments,
  workPapers,
  resultsCount,
  selectedYear,
  currentUserName,
  institutionName,
  onSave,
}) => {
  const [activeTab, setActiveTab] = useState<EditorTab>('cover');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // References & Cover attributes
  const [kkaId, setKkaId] = useState('');
  const [reportId, setReportId] = useState('');
  const [reportNumber, setReportNumber] = useState('');
  const [reportDate, setReportDate] = useState('');
  const [title, setTitle] = useState('');
  const [documentClassification, setDocumentClassification] = useState(
    'RAHASIA — DISTRIBUSI TERBATAS'
  );
  const [addressedTo, setAddressedTo] = useState('');
  const [proofConclusion, setProofConclusion] = useState<
    WBSResultReport['proofConclusion']
  >('Terbukti - Menjadi Temuan 5C');
  const [isFinding, setIsFinding] = useState(true);
  const [riskLevel, setRiskLevel] = useState<FindingRiskLevel>('Tinggi');
  const [potentialLoss, setPotentialLoss] = useState<number>(0);
  const [status, setStatus] = useState<WBSResultReport['status']>(
    'Final / Disahkan Kepala SPI'
  );

  // Formatting & Alignment
  const [textAlignment, setTextAlignment] = useState<WBSTextAlign>('justify');
  const [tableCellAlignment, setTableCellAlignment] = useState<
    'auto' | WBSTextAlign
  >('auto');
  const [chapterPageBreaks, setChapterPageBreaks] = useState<boolean>(true);
  const [sectionAlignments, setSectionAlignments] = useState<
    Record<string, WBSTextAlign>
  >({});

  // BAB I
  const [executiveSummary, setExecutiveSummary] = useState('');
  const [executiveSummaryTables, setExecutiveSummaryTables] = useState<
    LegalContentTable[]
  >([]);

  // BAB II
  const [legalBasis, setLegalBasis] = useState('');
  const [objectiveAndScope, setObjectiveAndScope] = useState('');
  const [methodologyAndScopeLimitation, setMethodologyAndScopeLimitation] =
    useState('');
  const [teamAndConfidentiality, setTeamAndConfidentiality] = useState('');
  const [bab2Tables, setBab2Tables] = useState<LegalContentTable[]>([]);

  // BAB III
  const [chronology5W1H, setChronology5W1H] = useState('');
  const [examinationFacts, setExaminationFacts] = useState('');
  const [examinationTables, setExaminationTables] = useState<
    LegalContentTable[]
  >([]);
  const [patternAnalysis, setPatternAnalysis] = useState('');
  const [patternAnalysisTables, setPatternAnalysisTables] = useState<
    LegalContentTable[]
  >([]);

  // BAB IV
  const [condition, setCondition] = useState('');
  const [criteria, setCriteria] = useState('');
  const [cause, setCause] = useState('');
  const [consequence, setConsequence] = useState('');
  const [auditorAnalysis, setAuditorAnalysis] = useState('');
  const [bab4Tables, setBab4Tables] = useState<LegalContentTable[]>([]);

  // BAB V
  const [conclusions, setConclusions] = useState('');
  const [recommendationRows, setRecommendationRows] = useState<
    WBSRecommendationRow[]
  >([]);
  const [bab5Tables, setBab5Tables] = useState<LegalContentTable[]>([]);
  const [recommendationPic, setRecommendationPic] = useState('');
  const [recommendationTargetDate, setRecommendationTargetDate] = useState('');
  const [recommendationIndicator, setRecommendationIndicator] = useState('');

  // Closing, Attachments & CC
  const [closingStatement, setClosingStatement] = useState('');
  const [teamLeaderName, setTeamLeaderName] = useState('');
  const [attachmentList, setAttachmentList] = useState<string[]>([]);
  const [ccRecipients, setCcRecipients] = useState<string[]>([]);

  const applyStandardTemplateFromContext = (
    rep?: WBSReport,
    kka?: WBSWorkPaper,
    st?: WBSAssignment
  ) => {
    const inst =
      institutionName ||
      'Perusahaan Umum Daerah Air Minum Tirta Saiyo Kabupaten Pasaman';
    const unitName = rep?.reportedUnitName || st?.unitName || 'Unit Kerja Terkait';
    const reportedParty = rep?.reportedParty || 'Pihak Terlapor';
    const stNum = st?.letterNumber || rep?.linkedAssignmentNumber || 'ST-WBS/.../SPI/...';
    const stDateStr = st?.letterDate ? formatDateId(st.letterDate) : formatDateId(new Date().toISOString());
    const ticket = rep?.ticketNumber || 'WBS-...';
    const ticketDate = rep?.createdAt ? formatDateId(rep.createdAt) : formatDateId(new Date().toISOString());
    const kkaNum = kka?.kkaNumber || 'KKA-WBS/.../2026';
    const lossVal = kka?.indicatedLoss || rep?.estimatedLoss || 0;

    setAddressedTo(`Direktur ${inst}`);
    setDocumentClassification('RAHASIA — DISTRIBUSI TERBATAS');

    // BAB I
    setExecutiveSummary(
      `Berdasarkan Surat Perintah Tugas Nomor ${stNum} tanggal ${stDateStr}, Satuan Pengawasan Intern (SPI) telah melaksanakan audit investigatif atas pengaduan *Whistleblowing System* (WBS) Nomor Tiket ${ticket} mengenai ${rep?.title || 'dugaan penyimpangan'} pada ${unitName}.\n\nHasil pengujian menunjukkan bahwa dugaan penyimpangan ${kka?.conclusion ? kka.conclusion.toUpperCase() : 'TERBUKTI (INDIKASI KUAT)'}. ${kka?.testResult || rep?.chronology || ''}\n\nSPI merekomendasikan kepada Direktur agar segera melaksanakan klarifikasi formal (Berita Acara Klarifikasi/BAK), mengambil langkah penegakan disiplin sesuai peraturan kepegawaian yang berlaku, serta membenahi mekanisme pengendalian intern pada ${unitName}.`
    );

    // BAB II
    setLegalBasis(
      `Pelaksanaan audit investigatif ini berpedoman pada peraturan perundang-undangan dan ketentuan internal sebagai berikut:\n1. Undang-Undang Nomor 23 Tahun 2014 tentang Pemerintahan Daerah sebagaimana telah diubah terakhir dengan Peraturan Pemerintah Pengganti Undang-Undang Nomor 2 Tahun 2022 tentang Cipta Kerja;\n2. Peraturan Pemerintah Nomor 54 Tahun 2017 tentang Badan Usaha Milik Daerah;\n3. Peraturan Menteri Dalam Negeri Nomor 23 Tahun 2024 tentang Organ dan Kepegawaian Perusahaan Daerah Air Minum;\n4. Peraturan Daerah tentang Pendirian ${inst};\n5. Peraturan Direktur ${inst} tentang Kepegawaian dan Disiplin Pegawai;\n6. Pedoman *Whistleblowing System* (WBS) ${inst};\n7. Laporan Pengaduan WBS Nomor Tiket ${ticket} tanggal ${ticketDate} beserta Resume Pengaduan Nomor LAMP-ST/${ticket};\n8. Surat Perintah Tugas Penanganan WBS Nomor ${stNum} tanggal ${stDateStr}.`
    );

    setObjectiveAndScope(
      `Audit investigatif ini dilaksanakan dengan tujuan dan batasan ruang lingkup sebagai berikut:\n1. Tujuan: ${st?.objective || `Memverifikasi kebenaran bukti permulaan pengaduan WBS, menguji kesesuaian data transaksi/operasional pada ${unitName}, mengkuantifikasi nilai indikasi kerugian/penyimpangan keuangan perusahaan, serta merumuskan simpulan keterbuktian dan rekomendasi tindak lanjut yang objektif.`}\n2. Objek dan Lokasi Pemeriksaan: ${st?.scope || `${unitName} (${rep?.incidentLocation || 'Lokasi Kejadian'})`}.\n3. Pihak Terlapor: ${reportedParty}.\n4. Periode Pelaksanaan Tugas: ${st ? `${formatDateId(st.startDate)} s.d. ${formatDateId(st.endDate)}` : 'Sesuai jadwal Surat Perintah Tugas'}${rep?.slaDeadlineDate ? ` (batas SLA telaah WBS: ${formatDateId(rep.slaDeadlineDate)})` : ''}.`
    );

    setMethodologyAndScopeLimitation(
      `Tim pemeriksa melaksanakan prosedur audit yang meliputi ${kka?.procedure || 'verifikasi keabsahan bukti permulaan, penghimpunan dan pengujian dokumen transaksi/rekaman pembanding dari unit terkait, serta analisis komparatif antara data bukti lapangan dan data resmi sistem perusahaan.'}\n\nSebagai catatan pembatasan ruang lingkup (*scope limitation*), apabila pada tahap penyusunan ${kkaNum} belum dilaksanakan klarifikasi langsung (wawancara/BAP) kepada Pihak Terlapor, maka sebelum penerbitan keputusan sanksi disiplin berat tetap wajib dilengkapi Berita Acara Klarifikasi (BAK) dan keterangan saksi sesuai ketentuan peraturan kepegawaian.`
    );

    setTeamAndConfidentiality(
      `Sesuai Surat Perintah Tugas Nomor ${stNum}, susunan tim pemeriksa terdiri dari:\n1. Pengendali Mutu: ${st?.supervisor || 'Kepala Satuan Pengawasan Intern'}\n2. Ketua Tim Pemeriksa: ${st?.teamLeader || kka?.preparer || currentUserName}\n3. Anggota Tim: ${st?.teamMembers || 'Tidak ada (penugasan mandiri di bawah supervisi Pengendali Mutu)'}\n4. Perlindungan Pelapor: Identitas pelapor bersifat DIRAHASIAKAN (${rep?.identityMode === 'ANONIM' ? 'Pelapor Anonim' : 'Dilindungi Kebijakan WBS'}) yang masuk melalui ${rep?.sourceChannel || 'Portal WBS Publik'}${rep?.messages?.length ? ` dengan ${rep.messages.length} komunikasi klarifikasi` : ''}.`
    );

    // BAB III
    setChronology5W1H(
      `1. *What* (Apa yang terjadi): ${rep?.title || 'Dugaan penyimpangan sesuai pengaduan WBS'}. ${rep?.chronology || ''}\n2. *Who* (Siapa yang terlibat): Terlapor adalah ${reportedParty} pada ${unitName}. Pihak terkait lainnya dalam mekanisme pengendalian meliputi atasan langsung dan pejabat unit terkait.\n3. *Where* (Di mana kejadian berlangsung): ${rep?.incidentLocation || unitName}.\n4. *When* (Kapan kejadian berlangsung): Kejadian diidentifikasi pada ${rep?.incidentDate ? formatDateId(rep.incidentDate) : '-'} dan pengaduan masuk ke Register WBS pada ${ticketDate}.\n5. *Why* (Mengapa terjadi): Adanya indikasi ketidakpatuhan terhadap SOP dan lemahnya pengawasan harian serta verifikasi berjenjang pada ${unitName}.\n6. *How* (Bagaimana modus operandi dilakukan): ${kka?.testResult || rep?.chronology || 'Sebagaimana terurai pada bukti permulaan dan hasil pengujian dokumen.'}`
    );

    setExaminationFacts(
      `Tim Pemeriksa telah menguji bukti permulaan dan data pembanding pada ${unitName} dengan rincian hasil pengujian sebagai berikut:\n\n${kka?.evidenceVerified || ''}${kka?.testResult ? `\n\n${kka.testResult}` : ''}`
    );

    setPatternAnalysis(
      `Pengelompokan data hasil pengujian memperlihatkan pola penyimpangan yang perlu menjadi perhatian manajemen. Gunakan tombol *Tambah Tabel* atau *Tempel Tabel Word / Excel* di bawah ini untuk menampilkan rekapitulasi distribusi penyimpangan beserta analisis kunci.`
    );

    // BAB IV
    setCondition(kka?.testResult || rep?.chronology || '');
    setCriteria(
      `Perbuatan Terlapor bertentangan dengan ketentuan internal perusahaan dan peraturan perundang-undangan sebagai berikut:\n1. Peraturan Direktur ${inst} tentang Kepegawaian (Kewajiban dan Larangan Pegawai).\n2. Standar Operasional Prosedur (SOP) terkait pengelolaan tugas dan pengendalian intern pada ${unitName}.`
    );
    setCause(
      `Terjadinya penyimpangan ini disebabkan oleh faktor utama berikut:\n1. Faktor Individu (Integritas dan Kepatuhan): Rendahnya kepatuhan Terlapor terhadap SOP dan etika pengelolaan tugas/keuangan perusahaan.\n2. Faktor Pengendalian Intern: Belum optimalnya verifikasi harian dan pengawasan berjenjang oleh atasan langsung pada ${unitName}.`
    );
    setConsequence(
      `Penyimpangan tersebut menimbulkan dampak finansial maupun non-finansial bagi perusahaan:\n1. Dampak Finansial: Terdapat indikasi penyimpangan/potensi kerugian sebesar ${formatRupiahId(lossVal)}.\n2. Dampak Operasional dan Reputasi: Berpotensi mengganggu keandalan data layanan serta menurunkan kepercayaan pelanggan terhadap integritas ${inst}.`
    );
    setAuditorAnalysis(
      kka?.auditorAnalysis ||
        `Berdasarkan hasil pengujian bukti dokumenter dalam ${kkaNum} serta ketentuan Peraturan Direktur tentang Kepegawaian, perbuatan Terlapor memenuhi unsur pelanggaran disiplin. Sebelum penerbitan Keputusan Direktur terkait penjatuhan sanksi disiplin, disarankan melengkapi Berita Acara Klarifikasi (BAK) dan keterangan minimal 2 (dua) orang saksi guna memenuhi syarat pembuktian formil dan asas *due process*.`
    );

    // BAB V
    setConclusions(
      `1. Pengaduan WBS Nomor Tiket ${ticket} terkait ${rep?.title || 'dugaan penyimpangan'} oleh ${reportedParty} pada ${unitName} dinyatakan ${kka?.conclusion ? kka.conclusion.toUpperCase() : 'TERBUKTI (INDIKASI KUAT)'}.\n2. Nilai indikasi kerugian/penyimpangan keuangan yang teridentifikasi adalah sebesar ${formatRupiahId(lossVal)}.\n3. Perbuatan Terlapor memenuhi unsur pelanggaran disiplin sesuai ketentuan Peraturan Direktur tentang Kepegawaian dan memerlukan langkah perbaikan pengendalian intern pada ${unitName}.`
    );

    setRecommendationRows([
      {
        id: `rec-row-${Date.now()}-1`,
        pic: `Direktur, Kabid Umum & Keuangan, serta SPI`,
        description: `Melaksanakan pemanggilan dan klarifikasi tertutup terhadap Terlapor (${reportedParty}) dituangkan dalam Berita Acara Klarifikasi (BAK), serta mengambil keterangan tertulis dari minimal 2 (dua) orang saksi guna memenuhi syarat formil pembuktian dan asas *due process*.`,
        legalBasis: `Peraturan Direktur tentang Kepegawaian; ${stNum}`,
        targetTimeline: 'Maks. 3 hari kerja',
      },
      {
        id: `rec-row-${Date.now()}-2`,
        pic: 'Direktur (berdasarkan rekomendasi)',
        description: `Menjatuhkan sanksi disiplin yang objektif dan proporsional kepada ${reportedParty} melalui Keputusan Direktur setelah mempertimbangkan hasil BAK dan bukti pendukung.`,
        legalBasis: 'Peraturan Direktur tentang Kepegawaian',
        targetTimeline: 'Maks. 7 hari kerja setelah BAK',
      },
      {
        id: `rec-row-${Date.now()}-3`,
        pic: `Kepala ${unitName} & Bidang Terkait`,
        description: `Memperketat pelaksanaan SOP, melakukan rekonsiliasi harian yang diparaf atasan langsung, serta memastikan tidak ada pelanggan atau keuangan perusahaan yang dirugikan.`,
        legalBasis: 'Prinsip Pengendalian Intern & SOP Perusahaan',
        targetTimeline: 'Maks. 30 hari kalender',
      },
      {
        id: `rec-row-${Date.now()}-4`,
        pic: 'Tim Pemeriksa SPI & Manajemen',
        description:
          'Menjaga kerahasiaan mutlak dokumen LHAI dan identitas Pelapor serta memastikan tidak adanya tindakan balasan (*retaliation*) terhadap pihak mana pun yang diduga sebagai pelapor.',
        legalBasis: 'Ketentuan Kerahasiaan WBS & Kode Etik Auditor Intern',
        targetTimeline: 'Berkelanjutan',
      },
    ]);

    setTeamLeaderName(st?.teamLeader || kka?.preparer || currentUserName);
    setClosingStatement(
      `Demikian Laporan Hasil Audit Investigatif ini disusun secara objektif, independen, dan dapat dipertanggungjawabkan untuk menjadi bahan pertimbangan pengambilan keputusan Direktur ${inst}. Seluruh isi laporan bersifat RAHASIA dan hanya diperuntukkan bagi pihak yang berwenang.`
    );
    setAttachmentList([
      `Lampiran 1: Surat Perintah Tugas Penanganan WBS Nomor ${stNum} tanggal ${stDateStr}.`,
      `Lampiran 2: Resume Laporan Pengaduan WBS Nomor LAMP-ST/${ticket}.`,
      `Lampiran 3: Kertas Kerja Pemeriksaan WBS Nomor ${kkaNum} (Status: ${kka?.status || 'Disetujui & Dikunci'}).`,
      `Lampiran 4: Rekapitulasi Pengujian Komparatif Data dan Bukti Pemeriksaan pada ${unitName}.`,
    ]);
    setCcRecipients(['Dewan Pengawas']);
  };

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab('cover');
    if (editingResult) {
      setKkaId(editingResult.wbsWorkPaperId || '');
      setReportId(editingResult.wbsReportId);
      setReportNumber(editingResult.reportNumber);
      setReportDate(editingResult.reportDate);
      setTitle(editingResult.title);
      setDocumentClassification(
        editingResult.documentClassification || 'RAHASIA — DISTRIBUSI TERBATAS'
      );
      setAddressedTo(
        editingResult.addressedTo ||
          `Direktur ${institutionName || 'Perusahaan Umum Daerah Air Minum Tirta Saiyo Kabupaten Pasaman'}`
      );
      setProofConclusion(editingResult.proofConclusion);
      setIsFinding(editingResult.isFinding);
      setRiskLevel(editingResult.riskLevel);
      setPotentialLoss(editingResult.potentialLoss || 0);
      setStatus(editingResult.status);
      setTextAlignment(editingResult.textAlignment || 'justify');
      setTableCellAlignment(editingResult.tableCellAlignment || 'auto');
      setChapterPageBreaks(editingResult.chapterPageBreaks !== false);
      setSectionAlignments(editingResult.sectionAlignments || {});

      setExecutiveSummary(editingResult.executiveSummary || '');
      setExecutiveSummaryTables(editingResult.executiveSummaryTables || []);

      setLegalBasis(editingResult.legalBasis || '');
      setObjectiveAndScope(editingResult.objectiveAndScope || '');
      setMethodologyAndScopeLimitation(
        editingResult.methodologyAndScopeLimitation || ''
      );
      setTeamAndConfidentiality(editingResult.teamAndConfidentiality || '');
      setBab2Tables(editingResult.bab2Tables || []);

      setChronology5W1H(editingResult.chronology5W1H || '');
      setExaminationFacts(editingResult.examinationFacts || '');
      setExaminationTables(editingResult.examinationTables || []);
      setPatternAnalysis(editingResult.patternAnalysis || '');
      setPatternAnalysisTables(editingResult.patternAnalysisTables || []);

      setCondition(editingResult.condition || '');
      setCriteria(editingResult.criteria || '');
      setCause(editingResult.cause || '');
      setConsequence(editingResult.consequence || '');
      setAuditorAnalysis(editingResult.auditorAnalysis || '');
      setBab4Tables(editingResult.bab4Tables || []);

      setConclusions(editingResult.conclusions || '');
      setRecommendationRows(
        editingResult.recommendationRows && editingResult.recommendationRows.length > 0
          ? editingResult.recommendationRows
          : editingResult.recommendationText
          ? [
              {
                id: 'rec-existing-1',
                pic: editingResult.recommendationPic || editingResult.unitName,
                description: editingResult.recommendationText,
                legalBasis: 'Ketentuan Internal & SOP Perusahaan',
                targetTimeline: editingResult.recommendationTargetDate || 'Segera',
              },
            ]
          : []
      );
      setBab5Tables(editingResult.bab5Tables || []);
      setRecommendationPic(editingResult.recommendationPic || '');
      setRecommendationTargetDate(
        editingResult.recommendationTargetDate ||
          new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
      );
      setRecommendationIndicator(editingResult.recommendationIndicator || '');

      setClosingStatement(editingResult.closingStatement || '');
      setTeamLeaderName(editingResult.teamLeaderName || editingResult.preparedBy || currentUserName);
      setAttachmentList(editingResult.attachmentList || []);
      setCcRecipients(editingResult.ccRecipients || ['Dewan Pengawas']);
    } else {
      const kka = prefillKka || workPapers[0];
      const rep =
        reports.find((r) => r.id === kka?.wbsReportId) || reports[0];
      const st = assignments.find(
        (a) =>
          a.id === kka?.wbsAssignmentId ||
          a.id === rep?.linkedAssignmentId ||
          a.wbsReportId === rep?.id
      );
      const yr =
        kka?.year ||
        rep?.year ||
        (selectedYear > 0 ? selectedYear : new Date().getFullYear());
      const seq = String(resultsCount + 1).padStart(3, '0');
      const isProv = !kka || kka.conclusion !== 'Tidak Terbukti';

      setKkaId(kka?.id || '');
      setReportId(rep?.id || '');
      setReportNumber(`LHAI-WBS/${seq}/SPI/${yr}`);
      setReportDate(new Date().toISOString().slice(0, 10));
      setTitle(
        rep?.title || kka?.title || 'Dugaan Penyimpangan Pengaduan WBS'
      );
      setProofConclusion(
        isProv ? 'Terbukti - Menjadi Temuan 5C' : 'Tidak Terbukti / Selesai'
      );
      setIsFinding(isProv);
      setRiskLevel(rep?.urgencyLevel === 'Kritis' ? 'Kritis' : 'Tinggi');
      setPotentialLoss(kka?.indicatedLoss || rep?.estimatedLoss || 0);
      setStatus('Final / Disahkan Kepala SPI');
      setTextAlignment('justify');
      setTableCellAlignment('auto');
      setChapterPageBreaks(true);
      setSectionAlignments({});
      setExecutiveSummaryTables([]);
      setBab2Tables([]);
      setExaminationTables([]);
      setPatternAnalysisTables([]);
      setBab4Tables([]);
      setBab5Tables([]);
      setRecommendationPic(rep?.reportedUnitName || 'Direktur & Kepala Unit Terkait');
      setRecommendationTargetDate(
        new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
      );
      setRecommendationIndicator(
        'Berita Acara Klarifikasi (BAK), keputusan tindak lanjut disiplin, pemulihan kerugian, dan perbaikan SOP diverifikasi SPI 100%.'
      );

      applyStandardTemplateFromContext(rep, kka, st);
    }
  }, [isOpen, editingResult, prefillKka]);

  if (!isOpen) return null;

  const selectedRep = reports.find((r) => r.id === reportId);
  const selectedKka = workPapers.find((w) => w.id === kkaId);
  const selectedSt = assignments.find(
    (a) =>
      a.id === selectedKka?.wbsAssignmentId ||
      a.id === selectedRep?.linkedAssignmentId ||
      a.wbsReportId === selectedRep?.id
  );

  const setSecAlign = (key: string, align: WBSTextAlign) => {
    setSectionAlignments((prev) => ({ ...prev, [key]: align }));
  };

  const getEffAlign = (key: string): WBSTextAlign =>
    sectionAlignments[key] || textAlignment;

  const insertPresetComparativeTable = () => {
    const newTbl: LegalContentTable = {
      id: `tbl-comp-${Date.now()}`,
      caption: 'Tabel Rekapitulasi Pengujian Komparatif Transaksi dan Bukti',
      placement: 'after_text',
      headers: [
        'No',
        'Kode Bukti',
        'Nama / Objek Transaksi',
        'Tanggal Bukti',
        'Nilai Kwitansi (Rp)',
        'Nilai Real Sistem (Rp)',
        'Selisih (Rp)',
        'Tgl Setor / Realisasi',
        'Keterangan',
      ],
      rows: [
        { cells: ['1', 'B-001', '', '', '', '', '0', '', ''] },
        { cells: ['Total', '', '', '', '', '', '0', '', ''] },
      ],
    };
    setExaminationTables((prev) => [...prev, newTbl]);
  };

  const insertPresetPatternTable = () => {
    const newTbl: LegalContentTable = {
      id: `tbl-pat-${Date.now()}`,
      caption: 'Distribusi Pola Penyimpangan dan Keterlambatan Penyetoran',
      placement: 'after_text',
      headers: [
        'Tanggal Penagihan',
        'Lama Penundaan Setor',
        'Jumlah Rekening',
        'Kode Bukti',
        'Subtotal Nilai Kwitansi (Rp)',
        'Subtotal Nilai Real (Rp)',
        'Selisih (Rp)',
      ],
      rows: [
        { cells: ['', '', '', '', '', '', '0'] },
        { cells: ['Total', '', '', '', '', '', '0'] },
      ],
    };
    setPatternAnalysisTables((prev) => [...prev, newTbl]);
  };

  const handleSubmitInternal = async (
    e: React.FormEvent,
    autoSyncTo5C: boolean
  ) => {
    e.preventDefault();
    if (!selectedRep) return;
    setIsSubmitting(true);
    try {
      const nowIso = new Date().toISOString();
      const id = editingResult?.id || `wbs-lhai-${Date.now()}`;
      const willConvert = autoSyncTo5C && isFinding;

      // Summarize recommendation rows for 5C sync compatibility
      const compiledRecText =
        recommendationRows.length > 0
          ? recommendationRows
              .map(
                (r, idx) =>
                  `${idx + 1}. [${r.pic || '-'}] ${r.description}${r.targetTimeline ? ` (Target: ${r.targetTimeline})` : ''}`
              )
              .join('\n')
          : '';

      const payload: WBSResultReport = {
        id,
        wbsReportId: selectedRep.id,
        ticketNumber: selectedRep.ticketNumber,
        wbsAssignmentId:
          selectedKka?.wbsAssignmentId || selectedRep.linkedAssignmentId || '',
        wbsAssignmentNumber:
          selectedKka?.wbsAssignmentNumber ||
          selectedRep.linkedAssignmentNumber ||
          selectedSt?.letterNumber ||
          '',
        wbsWorkPaperId: selectedKka?.id || selectedRep.linkedWorkPaperId || '',
        wbsWorkPaperNumber: selectedKka?.kkaNumber || editingResult?.wbsWorkPaperNumber || '',
        year: selectedRep.year,
        reportNumber: reportNumber.trim(),
        reportDate,
        title: title.trim(),
        unitId: selectedRep.reportedUnitId || '',
        unitName: selectedRep.reportedUnitName,
        category: selectedRep.category,
        documentClassification: documentClassification.trim() || 'RAHASIA — DISTRIBUSI TERBATAS',
        addressedTo: addressedTo.trim(),
        textAlignment,
        tableCellAlignment,
        chapterPageBreaks,
        sectionAlignments,
        executiveSummary: executiveSummary.trim(),
        executiveSummaryTables,
        legalBasis: legalBasis.trim(),
        objectiveAndScope: objectiveAndScope.trim(),
        methodologyAndScopeLimitation: methodologyAndScopeLimitation.trim(),
        teamAndConfidentiality: teamAndConfidentiality.trim(),
        bab2Tables,
        chronology5W1H: chronology5W1H.trim(),
        examinationFacts: examinationFacts.trim(),
        examinationTables,
        patternAnalysis: patternAnalysis.trim(),
        patternAnalysisTables,
        proofConclusion,
        isFinding,
        riskLevel,
        condition: condition.trim(),
        criteria: criteria.trim(),
        cause: cause.trim(),
        consequence: consequence.trim(),
        potentialLoss: Number(potentialLoss) || 0,
        auditorAnalysis: auditorAnalysis.trim(),
        bab4Tables,
        conclusions: conclusions.trim(),
        recommendationRows,
        bab5Tables,
        recommendationText: compiledRecText,
        recommendationPic:
          recommendationPic.trim() ||
          recommendationRows[0]?.pic ||
          selectedRep.reportedUnitName,
        recommendationTargetDate,
        recommendationIndicator: recommendationIndicator.trim(),
        closingStatement: closingStatement.trim(),
        attachmentList: attachmentList.filter((a) => a.trim().length > 0),
        ccRecipients: ccRecipients.filter((c) => c.trim().length > 0),
        teamLeaderName: teamLeaderName.trim() || currentUserName,
        status: willConvert ? 'Final / Disahkan Kepala SPI' : status,
        ...(editingResult?.syncedToFindingId
          ? {
              syncedToFindingId: editingResult.syncedToFindingId,
              syncedFindingNumber: editingResult.syncedFindingNumber,
              syncedRecommendationId: editingResult.syncedRecommendationId,
              syncedAt: editingResult.syncedAt,
            }
          : {}),
        preparedBy: teamLeaderName.trim() || editingResult?.preparedBy || currentUserName,
        approvedBy:
          willConvert || status === 'Final / Disahkan Kepala SPI'
            ? currentUserName
            : editingResult?.approvedBy,
        createdAt: editingResult?.createdAt || nowIso,
        updatedAt: nowIso,
      };

      await onSave(payload, autoSyncTo5C);
    } finally {
      setIsSubmitting(false);
    }
  };

  const editorTabs: Array<{ id: EditorTab; label: string }> = [
    { id: 'cover', label: 'Sampul & Atribut' },
    { id: 'bab1', label: 'BAB I · Ringkasan' },
    { id: 'bab2', label: 'BAB II · Pendahuluan' },
    { id: 'bab3', label: 'BAB III · Fakta & Tabel' },
    { id: 'bab4', label: 'BAB IV · Temuan 5C' },
    { id: 'bab5', label: 'BAB V · Simpulan & Rekomendasi' },
    { id: 'closing', label: 'Penutup & Lampiran' },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <form
        onSubmit={(e) => handleSubmitInternal(e, false)}
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden"
      >
        {/* Modal Header */}
        <div className="px-6 py-4 bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2">
              <FileText className="w-4 h-4 text-emerald-400" />
              <span>
                {editingResult
                  ? 'Edit Laporan Hasil Audit Investigatif (LHAI WBS)'
                  : 'Susun Laporan Hasil Audit Investigatif (LHAI WBS — Standar 5 BAB)'}
              </span>
            </h3>
            <p className="text-[11px] text-slate-300 mt-0.5">
              Format standar LHAI WBS lengkap dengan input tabel, tempel tabel Word/Excel, perataan kiri-kanan, dan sinkronisasi otomatis Temuan 5C.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                applyStandardTemplateFromContext(selectedRep, selectedKka, selectedSt)
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-slate-700 rounded-lg cursor-pointer whitespace-nowrap"
              title="Isi otomatis struktur 5 BAB standar LHAI dari data Register WBS, ST, dan KKA yang dipilih"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Isi Template Standar 5 BAB</span>
            </button>

            <AuditLegalAiCrossRefPanel
              reportType="WBS_RESULT"
              reportTitle={title || 'Laporan Hasil Audit Investigatif (LHAI WBS)'}
              reportNumber={reportNumber}
              unitName={selectedRep?.reportedUnitName || ''}
              contextSummary={[
                `Kesimpulan Pembuktian: ${proofConclusion} | Risiko: ${riskLevel} | Potensi Kerugian: Rp ${potentialLoss.toLocaleString('id-ID')}`,
                `Ringkasan Eksekutif: ${executiveSummary}`,
                `Fakta Pemeriksaan: ${examinationFacts}`,
                `Kategori Aduan: ${selectedRep?.category || '-'}`,
                `Uraian Aduan: ${selectedRep?.chronology || '-'}`,
              ]
                .filter(Boolean)
                .join('\n')}
              findingsSummary={[
                `Condition: ${condition}`,
                `Criteria Saat Ini: ${criteria}`,
                `Cause: ${cause}`,
                `Consequence: ${consequence}`,
              ]
                .filter(Boolean)
                .join('\n')}
              buttonLabel="AI Produk Hukum & SOP"
              buttonVariant="secondary"
              legalBasisLabel="4.2 Kriteria (SOP/Aturan)"
              analysisLabel="4.5 Analisis Yuridis & Fakta"
              executiveSummaryLabel="BAB I Ringkasan Eksekutif"
              recommendationsLabel="5.2 Rekomendasi Tambahan"
              onApplyLegalBasis={(text) =>
                setCriteria((prev) => (prev.trim() ? `${prev.trim()}\n\n${text}` : text))
              }
              onApplyAnalysis={(text) =>
                setAuditorAnalysis((prev) => (prev.trim() ? `${prev.trim()}\n\n${text}` : text))
              }
              onApplyExecutiveSummary={(text) =>
                setExecutiveSummary((prev) => (prev.trim() ? `${prev.trim()}\n\n${text}` : text))
              }
              onApplyRecommendations={(text) =>
                setRecommendationRows((prev) => [
                  ...prev,
                  {
                    id: `rec-ai-${Date.now()}`,
                    pic: selectedRep?.reportedUnitName || 'Direktur & Kepala Unit Terkait',
                    description: text,
                    legalBasis: 'Hasil Analisis Kepatuhan Produk Hukum & SOP',
                    targetTimeline: 'Maks. 14 hari kerja',
                  },
                ])
              }
              onApplyAll={(payload) => {
                setCriteria((prev) =>
                  prev.trim()
                    ? `${prev.trim()}\n\n${payload.legalBasisNarrative}`
                    : payload.legalBasisNarrative
                );
                const analysisWithMatrix = `${payload.enrichedAnalysis}${
                  payload.complianceMatrixText ? `\n\n${payload.complianceMatrixText}` : ''
                }`;
                setAuditorAnalysis((prev) =>
                  prev.trim() ? `${prev.trim()}\n\n${analysisWithMatrix}` : analysisWithMatrix
                );
                setExecutiveSummary((prev) =>
                  prev.trim()
                    ? `${prev.trim()}\n\n${payload.executiveSummaryAddition}`
                    : payload.executiveSummaryAddition
                );
                if (payload.strategicRecommendations?.trim()) {
                  setRecommendationRows((prev) => [
                    ...prev,
                    {
                      id: `rec-ai-all-${Date.now()}`,
                      pic: selectedRep?.reportedUnitName || 'Direktur & Unit Terkait',
                      description: payload.strategicRecommendations,
                      legalBasis: 'Produk Hukum & SOP Perusahaan',
                      targetTimeline: 'Maks. 30 hari kalender',
                    },
                  ]);
                }
              }}
            />

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-300 hover:text-white rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Global Alignment & Formatting Bar */}
        <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-semibold text-slate-700">Perataan Paragraf Utama:</span>
            <div className="inline-flex items-center gap-0.5 bg-white border border-slate-300 rounded-lg p-0.5">
              {(
                [
                  { id: 'justify', label: 'Rata Kiri-Kanan', icon: AlignJustify },
                  { id: 'left', label: 'Rata Kiri', icon: AlignLeft },
                  { id: 'center', label: 'Tengah', icon: AlignCenter },
                  { id: 'right', label: 'Kanan', icon: AlignRight },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = textAlignment === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTextAlignment(opt.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            <select
              value={tableCellAlignment}
              onChange={(e) =>
                setTableCellAlignment(e.target.value as 'auto' | WBSTextAlign)
              }
              className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-[11px] font-semibold text-slate-700"
            >
              <option value="auto">Sel Tabel: Otomatis (Teks Justify, Angka Kanan)</option>
              <option value="justify">Sel Tabel: Semua Rata Kiri-Kanan</option>
              <option value="left">Sel Tabel: Semua Rata Kiri</option>
              <option value="center">Sel Tabel: Semua Rata Tengah</option>
              <option value="right">Sel Tabel: Semua Rata Kanan</option>
            </select>

            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer whitespace-nowrap">
              <input
                type="checkbox"
                checked={chapterPageBreaks}
                onChange={(e) => setChapterPageBreaks(e.target.checked)}
                className="rounded border-slate-300 text-emerald-700"
              />
              <span>Pisah Halaman per BAB</span>
            </label>
          </div>

          <span className="text-[11px] text-slate-500">
            Tips: <code className="px-1 bg-slate-200/70 rounded">*miring*</code> ·{' '}
            <code className="px-1 bg-slate-200/70 rounded">**tebal**</code> ·{' '}
            <code className="px-1 bg-slate-200/70 rounded">1. Daftar</code> ·{' '}
            <code className="px-1 bg-slate-200/70 rounded">[[TABEL_1]]</code>
          </span>
        </div>

        {/* Chapter Navigation Tabs */}
        <div className="px-6 py-2 bg-white border-b border-slate-200 flex items-center gap-1 overflow-x-auto">
          {editorTabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Scrollable Tab Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
          {/* TAB 1: SAMPUL & ATRIBUT DOKUMEN */}
          {activeTab === 'cover' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Referensi Kertas Kerja WBS (KKA)
                  </label>
                  <select
                    value={kkaId}
                    onChange={(e) => {
                      const k = workPapers.find((w) => w.id === e.target.value);
                      setKkaId(e.target.value);
                      if (k) setReportId(k.wbsReportId);
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  >
                    <option value="">-- Pilih KKA WBS (Opsional) --</option>
                    {workPapers.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.kkaNumber} ({k.ticketNumber}) · {k.status}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tiket Register Pengaduan WBS *
                  </label>
                  <select
                    required
                    value={reportId}
                    onChange={(e) => setReportId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  >
                    <option value="">-- Pilih Tiket WBS --</option>
                    {reports.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.ticketNumber} · {r.reportedUnitName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Nomor Laporan (LHAI-WBS) *
                  </label>
                  <input
                    required
                    type="text"
                    value={reportNumber}
                    onChange={(e) => setReportNumber(e.target.value)}
                    placeholder="LHAI-WBS/001/SPI/2026"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tanggal Laporan *
                  </label>
                  <input
                    required
                    type="date"
                    value={reportDate}
                    onChange={(e) => setReportDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Status Pengesahan Laporan
                  </label>
                  <select
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as WBSResultReport['status'])
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  >
                    <option value="Draft">Draft</option>
                    <option value="Final / Disahkan Kepala SPI">
                      Final / Disahkan Kepala SPI
                    </option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Judul Pokok Laporan (Tampil pada Sampul: &quot;ATAS ...&quot;) *
                </label>
                <input
                  required
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Dugaan Penahanan Dana Penagihan pada Unit Pelayanan Rao"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Klasifikasi Dokumen
                  </label>
                  <input
                    type="text"
                    value={documentClassification}
                    onChange={(e) => setDocumentClassification(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold text-red-700"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Ditujukan Kepada
                  </label>
                  <input
                    type="text"
                    value={addressedTo}
                    onChange={(e) => setAddressedTo(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Kesimpulan Pembuktian / Status Penanganan
                  </label>
                  <select
                    value={proofConclusion}
                    onChange={(e) => {
                      const val = e.target.value as WBSResultReport['proofConclusion'];
                      setProofConclusion(val);
                      setIsFinding(val !== 'Tidak Terbukti / Selesai');
                    }}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Terbukti - Menjadi Temuan 5C">
                      Terbukti - Menjadi Temuan 5C
                    </option>
                    <option value="Terbukti - Pelanggaran Administratif/Disiplin">
                      Terbukti - Pelanggaran Administratif/Disiplin
                    </option>
                    <option value="Tidak Terbukti / Selesai">
                      Tidak Terbukti / Selesai
                    </option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tingkat Risiko Temuan
                  </label>
                  <select
                    value={riskLevel}
                    onChange={(e) =>
                      setRiskLevel(e.target.value as FindingRiskLevel)
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Rendah">Rendah</option>
                    <option value="Sedang">Sedang</option>
                    <option value="Tinggi">Tinggi</option>
                    <option value="Kritis">Kritis</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Estimasi Indikasi Kerugian (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={potentialLoss}
                    onChange={(e) => setPotentialLoss(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono tabular-nums"
                  />
                </div>

                <label className="sm:col-span-3 flex items-center gap-2 font-semibold text-emerald-900 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isFinding}
                    onChange={(e) => setIsFinding(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700"
                  />
                  <span>
                    Tetapkan sebagai Temuan Audit (5C) yang siap disinkronkan ke Matriks Temuan 5C &amp; Tindak Lanjut Rekomendasi
                  </span>
                </label>
              </div>
            </div>
          )}

          {/* TAB 2: BAB I RINGKASAN EKSEKUTIF */}
          {activeTab === 'bab1' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold text-slate-900">BAB I — RINGKASAN EKSEKUTIF</h4>
                  <p className="text-[11px] text-slate-500">
                    Uraikan dasar penugasan, inti hasil pengujian, nilai penyimpangan, pelanggaran ketentuan, serta ringkasan rekomendasi utama (pisahkan paragraf dengan Enter 2x).
                  </p>
                </div>
                <InlineAlignControls
                  value={sectionAlignments['bab1']}
                  globalAlign={textAlignment}
                  onChange={(a) => setSecAlign('bab1', a)}
                />
              </div>

              <textarea
                rows={10}
                value={executiveSummary}
                onChange={(e) => setExecutiveSummary(e.target.value)}
                placeholder="Berdasarkan Surat Perintah Tugas Nomor ..., Satuan Pengawasan Intern (SPI) telah melaksanakan audit investigatif..."
                className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-lg leading-relaxed ${getTextareaAlignClass(
                  getEffAlign('bab1')
                )}`}
              />

              <div className="border-t border-slate-200 pt-3">
                <LegalPasalTablesEditor
                  tables={executiveSummaryTables}
                  onChange={setExecutiveSummaryTables}
                  onInsertTokenInText={(token) =>
                    setExecutiveSummary((prev) => `${prev.trim()}\n\n${token}\n`)
                  }
                  contextLabel="BAB I Ringkasan Eksekutif"
                />
              </div>
            </div>
          )}

          {/* TAB 3: BAB II PENDAHULUAN */}
          {activeTab === 'bab2' && (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-900">
                    2.1 Dasar Hukum dan Dasar Penugasan
                  </label>
                  <InlineAlignControls
                    value={sectionAlignments['bab2_legal']}
                    globalAlign={textAlignment}
                    onChange={(a) => setSecAlign('bab2_legal', a)}
                  />
                </div>
                <textarea
                  rows={6}
                  value={legalBasis}
                  onChange={(e) => setLegalBasis(e.target.value)}
                  className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-lg leading-relaxed ${getTextareaAlignClass(
                    getEffAlign('bab2_legal')
                  )}`}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-900">
                    2.2 Tujuan dan Ruang Lingkup Audit
                  </label>
                  <InlineAlignControls
                    value={sectionAlignments['bab2_scope']}
                    globalAlign={textAlignment}
                    onChange={(a) => setSecAlign('bab2_scope', a)}
                  />
                </div>
                <textarea
                  rows={5}
                  value={objectiveAndScope}
                  onChange={(e) => setObjectiveAndScope(e.target.value)}
                  className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-lg leading-relaxed ${getTextareaAlignClass(
                    getEffAlign('bab2_scope')
                  )}`}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-900">
                    2.3 Metodologi, Prosedur, dan Pembatasan Ruang Lingkup (Scope Limitation)
                  </label>
                  <InlineAlignControls
                    value={sectionAlignments['bab2_method']}
                    globalAlign={textAlignment}
                    onChange={(a) => setSecAlign('bab2_method', a)}
                  />
                </div>
                <textarea
                  rows={5}
                  value={methodologyAndScopeLimitation}
                  onChange={(e) =>
                    setMethodologyAndScopeLimitation(e.target.value)
                  }
                  className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-lg leading-relaxed ${getTextareaAlignClass(
                    getEffAlign('bab2_method')
                  )}`}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-900">
                    2.4 Susunan Tim Pemeriksa dan Kerahasiaan
                  </label>
                  <InlineAlignControls
                    value={sectionAlignments['bab2_team']}
                    globalAlign={textAlignment}
                    onChange={(a) => setSecAlign('bab2_team', a)}
                  />
                </div>
                <textarea
                  rows={5}
                  value={teamAndConfidentiality}
                  onChange={(e) => setTeamAndConfidentiality(e.target.value)}
                  className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-lg leading-relaxed ${getTextareaAlignClass(
                    getEffAlign('bab2_team')
                  )}`}
                />
              </div>

              <div className="border-t border-slate-200 pt-3">
                <LegalPasalTablesEditor
                  tables={bab2Tables}
                  onChange={setBab2Tables}
                  contextLabel="BAB II Pendahuluan"
                />
              </div>
            </div>
          )}

          {/* TAB 4: BAB III URAIAN FAKTA, KRONOLOGI & TABEL PENGUJIAN */}
          {activeTab === 'bab3' && (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-900">
                    3.1 Kronologi Pengaduan dan Fakta Lapangan (5W1H)
                  </label>
                  <InlineAlignControls
                    value={sectionAlignments['bab3_chrono']}
                    globalAlign={textAlignment}
                    onChange={(a) => setSecAlign('bab3_chrono', a)}
                  />
                </div>
                <textarea
                  rows={7}
                  value={chronology5W1H}
                  onChange={(e) => setChronology5W1H(e.target.value)}
                  className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-lg leading-relaxed ${getTextareaAlignClass(
                    getEffAlign('bab3_chrono')
                  )}`}
                />
              </div>

              {/* 3.2 Hasil Pengujian Komparatif + Tabel */}
              <div className="space-y-2.5 pt-4 border-t border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-bold text-slate-900">
                    3.2 Hasil Pengujian Komparatif Data Pembayaran / Bukti &amp; Tabel Pengujian
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={insertPresetComparativeTable}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-md cursor-pointer whitespace-nowrap"
                    >
                      <TableIcon className="w-3.5 h-3.5" />
                      <span>+ Template Tabel Komparatif (3.2)</span>
                    </button>
                    <InlineAlignControls
                      value={sectionAlignments['bab3_facts']}
                      globalAlign={textAlignment}
                      onChange={(a) => setSecAlign('bab3_facts', a)}
                    />
                  </div>
                </div>
                <textarea
                  rows={4}
                  value={examinationFacts}
                  onChange={(e) => setExaminationFacts(e.target.value)}
                  placeholder="Tim Pemeriksa telah menguji transaksi dengan rincian perbandingan nilai kwitansi, nilai real sistem, tanggal penagihan, dan realisasi penyetoran sebagai berikut:"
                  className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-lg leading-relaxed ${getTextareaAlignClass(
                    getEffAlign('bab3_facts')
                  )}`}
                />
                <LegalPasalTablesEditor
                  tables={examinationTables}
                  onChange={setExaminationTables}
                  onInsertTokenInText={(token) =>
                    setExaminationFacts((prev) => `${prev.trim()}\n\n${token}\n`)
                  }
                  contextLabel="Sub-Bab 3.2 Pengujian Komparatif"
                />
              </div>

              {/* 3.3 Analisis Pola Penyimpangan + Tabel Distribusi */}
              <div className="space-y-2.5 pt-4 border-t border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-bold text-slate-900">
                    3.3 Analisis Pola Penyimpangan dan Distribusi Keterlambatan / Anomali
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={insertPresetPatternTable}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-md cursor-pointer whitespace-nowrap"
                    >
                      <TableIcon className="w-3.5 h-3.5" />
                      <span>+ Template Tabel Pola Keterlambatan (3.3)</span>
                    </button>
                    <InlineAlignControls
                      value={sectionAlignments['bab3_pattern']}
                      globalAlign={textAlignment}
                      onChange={(a) => setSecAlign('bab3_pattern', a)}
                    />
                  </div>
                </div>
                <textarea
                  rows={6}
                  value={patternAnalysis}
                  onChange={(e) => setPatternAnalysis(e.target.value)}
                  placeholder="Pengelompokan data berdasarkan tanggal penagihan memperlihatkan pola penyimpangan yang sistematis... (Sisipkan [[TABEL_1]] di tempat tabel diinginkan)"
                  className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-lg leading-relaxed ${getTextareaAlignClass(
                    getEffAlign('bab3_pattern')
                  )}`}
                />
                <LegalPasalTablesEditor
                  tables={patternAnalysisTables}
                  onChange={setPatternAnalysisTables}
                  onInsertTokenInText={(token) =>
                    setPatternAnalysis((prev) => `${prev.trim()}\n\n${token}\n`)
                  }
                  contextLabel="Sub-Bab 3.3 Analisis Pola"
                />
              </div>
            </div>
          )}

          {/* TAB 5: BAB IV PEMBAHASAN TEMUAN AUDIT (KERANGKA 5C) */}
          {activeTab === 'bab4' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-900">
                    4.1 Kondisi (Condition) *
                  </label>
                  <InlineAlignControls
                    value={sectionAlignments['bab4_cond']}
                    globalAlign={textAlignment}
                    onChange={(a) => setSecAlign('bab4_cond', a)}
                  />
                </div>
                <textarea
                  required={isFinding}
                  rows={4}
                  value={condition}
                  onChange={(e) => setCondition(e.target.value)}
                  className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-lg leading-relaxed ${getTextareaAlignClass(
                    getEffAlign('bab4_cond')
                  )}`}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-900">
                    4.2 Kriteria (Criteria / Peraturan &amp; SOP) *
                  </label>
                  <InlineAlignControls
                    value={sectionAlignments['bab4_crit']}
                    globalAlign={textAlignment}
                    onChange={(a) => setSecAlign('bab4_crit', a)}
                  />
                </div>
                <textarea
                  required={isFinding}
                  rows={6}
                  value={criteria}
                  onChange={(e) => setCriteria(e.target.value)}
                  className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-lg leading-relaxed ${getTextareaAlignClass(
                    getEffAlign('bab4_crit')
                  )}`}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-900">
                    4.3 Sebab (Cause / Akar Masalah) *
                  </label>
                  <InlineAlignControls
                    value={sectionAlignments['bab4_cause']}
                    globalAlign={textAlignment}
                    onChange={(a) => setSecAlign('bab4_cause', a)}
                  />
                </div>
                <textarea
                  required={isFinding}
                  rows={4}
                  value={cause}
                  onChange={(e) => setCause(e.target.value)}
                  className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-lg leading-relaxed ${getTextareaAlignClass(
                    getEffAlign('bab4_cause')
                  )}`}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-900">
                    4.4 Akibat (Effect / Dampak Finansial, Operasional &amp; Reputasi) *
                  </label>
                  <InlineAlignControls
                    value={sectionAlignments['bab4_effect']}
                    globalAlign={textAlignment}
                    onChange={(a) => setSecAlign('bab4_effect', a)}
                  />
                </div>
                <textarea
                  required={isFinding}
                  rows={5}
                  value={consequence}
                  onChange={(e) => setConsequence(e.target.value)}
                  className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-lg leading-relaxed ${getTextareaAlignClass(
                    getEffAlign('bab4_effect')
                  )}`}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-900">
                    4.5 Analisis Yuridis Pembuktian dan Opsi Sanksi
                  </label>
                  <InlineAlignControls
                    value={sectionAlignments['bab4_legal']}
                    globalAlign={textAlignment}
                    onChange={(a) => setSecAlign('bab4_legal', a)}
                  />
                </div>
                <textarea
                  rows={6}
                  value={auditorAnalysis}
                  onChange={(e) => setAuditorAnalysis(e.target.value)}
                  className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-lg leading-relaxed ${getTextareaAlignClass(
                    getEffAlign('bab4_legal')
                  )}`}
                />
              </div>

              <div className="border-t border-slate-200 pt-3">
                <LegalPasalTablesEditor
                  tables={bab4Tables}
                  onChange={setBab4Tables}
                  onInsertTokenInText={(token) =>
                    setAuditorAnalysis((prev) => `${prev.trim()}\n\n${token}\n`)
                  }
                  contextLabel="BAB IV Pembahasan 5C"
                />
              </div>
            </div>
          )}

          {/* TAB 6: BAB V SIMPULAN & TABEL REKOMENDASI */}
          {activeTab === 'bab5' && (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-900">
                    5.1 Simpulan Audit Investigatif
                  </label>
                  <InlineAlignControls
                    value={sectionAlignments['bab5_conc']}
                    globalAlign={textAlignment}
                    onChange={(a) => setSecAlign('bab5_conc', a)}
                  />
                </div>
                <textarea
                  rows={6}
                  value={conclusions}
                  onChange={(e) => setConclusions(e.target.value)}
                  className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-lg leading-relaxed ${getTextareaAlignClass(
                    getEffAlign('bab5_conc')
                  )}`}
                />
              </div>

              {/* 5.2 Tabel Rekomendasi Terstruktur */}
              <div className="space-y-2.5 pt-3 border-t border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-slate-900">
                      5.2 Tabel Rekomendasi Tindak Lanjut (Format Standar LHAI)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Seluruh baris rekomendasi di bawah ini dicetak sebagai tabel resmi 5 kolom dan otomatis disinkronkan ke Tindak Lanjut Rekomendasi (TLR) saat dikonversi ke Temuan 5C.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setRecommendationRows((prev) => [
                        ...prev,
                        {
                          id: `rec-row-${Date.now()}`,
                          pic: '',
                          description: '',
                          legalBasis: '',
                          targetTimeline: '',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Baris Rekomendasi</span>
                  </button>
                </div>

                <div className="overflow-x-auto border border-slate-300 rounded-lg">
                  <table className="w-full border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-800">
                        <th className="border-b border-r border-slate-300 p-2 w-10 text-center">
                          No
                        </th>
                        <th className="border-b border-r border-slate-300 p-2 w-44 text-left">
                          Sasaran / Pihak Penanggung Jawab
                        </th>
                        <th className="border-b border-r border-slate-300 p-2 text-left">
                          Uraian Rekomendasi Tindak Lanjut
                        </th>
                        <th className="border-b border-r border-slate-300 p-2 w-44 text-left">
                          Dasar Acuan
                        </th>
                        <th className="border-b border-r border-slate-300 p-2 w-36 text-left">
                          Target Waktu
                        </th>
                        <th className="border-b border-slate-300 p-2 w-10 text-center">
                          Aksi
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {recommendationRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="p-4 text-center text-slate-500 italic"
                          >
                            Belum ada baris rekomendasi. Klik &quot;Tambah Baris Rekomendasi&quot;.
                          </td>
                        </tr>
                      ) : (
                        recommendationRows.map((row, idx) => (
                          <tr key={row.id} className="align-top border-b border-slate-200">
                            <td className="border-r border-slate-200 p-2 text-center font-mono font-bold">
                              {idx + 1}
                            </td>
                            <td className="border-r border-slate-200 p-1.5">
                              <textarea
                                rows={3}
                                value={row.pic}
                                onChange={(e) =>
                                  setRecommendationRows((prev) =>
                                    prev.map((r) =>
                                      r.id === row.id
                                        ? { ...r, pic: e.target.value }
                                        : r
                                    )
                                  )
                                }
                                placeholder="Direktur, Kabid, Kepala Unit..."
                                className="w-full px-2 py-1 border border-slate-200 rounded text-[11px]"
                              />
                            </td>
                            <td className="border-r border-slate-200 p-1.5">
                              <textarea
                                rows={3}
                                value={row.description}
                                onChange={(e) =>
                                  setRecommendationRows((prev) =>
                                    prev.map((r) =>
                                      r.id === row.id
                                        ? { ...r, description: e.target.value }
                                        : r
                                    )
                                  )
                                }
                                placeholder="Uraian langkah tindak lanjut terukur..."
                                className={`w-full px-2 py-1 border border-slate-200 rounded text-[11px] ${getTextareaAlignClass(
                                  textAlignment
                                )}`}
                              />
                            </td>
                            <td className="border-r border-slate-200 p-1.5">
                              <textarea
                                rows={3}
                                value={row.legalBasis}
                                onChange={(e) =>
                                  setRecommendationRows((prev) =>
                                    prev.map((r) =>
                                      r.id === row.id
                                        ? { ...r, legalBasis: e.target.value }
                                        : r
                                    )
                                  )
                                }
                                placeholder="Pasal / Perdir / SOP..."
                                className="w-full px-2 py-1 border border-slate-200 rounded text-[11px]"
                              />
                            </td>
                            <td className="border-r border-slate-200 p-1.5">
                              <textarea
                                rows={3}
                                value={row.targetTimeline}
                                onChange={(e) =>
                                  setRecommendationRows((prev) =>
                                    prev.map((r) =>
                                      r.id === row.id
                                        ? { ...r, targetTimeline: e.target.value }
                                        : r
                                    )
                                  )
                                }
                                placeholder="Maks. 3 hari kerja..."
                                className="w-full px-2 py-1 border border-slate-200 rounded text-[11px]"
                              />
                            </td>
                            <td className="p-1.5 text-center">
                              <button
                                type="button"
                                onClick={() =>
                                  setRecommendationRows((prev) =>
                                    prev.filter((r) => r.id !== row.id)
                                  )
                                }
                                className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                                title="Hapus Baris"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Metadata Sinkronisasi TLR */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      PIC Utama Tindak Lanjut (TLR)
                    </label>
                    <input
                      type="text"
                      value={recommendationPic}
                      onChange={(e) => setRecommendationPic(e.target.value)}
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Batas Tanggal Target (TLR)
                    </label>
                    <input
                      type="date"
                      value={recommendationTargetDate}
                      onChange={(e) =>
                        setRecommendationTargetDate(e.target.value)
                      }
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Indikator Keberhasilan (TLR)
                    </label>
                    <input
                      type="text"
                      value={recommendationIndicator}
                      onChange={(e) =>
                        setRecommendationIndicator(e.target.value)
                      }
                      className="w-full px-3 py-1.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3">
                <LegalPasalTablesEditor
                  tables={bab5Tables}
                  onChange={setBab5Tables}
                  contextLabel="BAB V Tambahan"
                />
              </div>
            </div>
          )}

          {/* TAB 7: PENUTUP, PENGESAHAN, DAFTAR LAMPIRAN & TEMBUSAN */}
          {activeTab === 'closing' && (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="font-bold text-slate-900">
                    Paragraf Penutup &amp; Lembar Pengesahan
                  </label>
                  <InlineAlignControls
                    value={sectionAlignments['closing']}
                    globalAlign={textAlignment}
                    onChange={(a) => setSecAlign('closing', a)}
                  />
                </div>
                <textarea
                  rows={4}
                  value={closingStatement}
                  onChange={(e) => setClosingStatement(e.target.value)}
                  className={`w-full px-3.5 py-2.5 border border-slate-300 rounded-lg leading-relaxed ${getTextareaAlignClass(
                    getEffAlign('closing')
                  )}`}
                />
              </div>

              <div>
                <label className="block font-bold text-slate-900 mb-1">
                  Ketua Tim Pemeriksa (Disusun Oleh)
                </label>
                <input
                  type="text"
                  value={teamLeaderName}
                  onChange={(e) => setTeamLeaderName(e.target.value)}
                  placeholder="Contoh: Olivilia Zarsi, A.Md. Stat"
                  className="w-full sm:max-w-md px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>

              {/* Daftar Lampiran */}
              <div className="space-y-2 pt-3 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-900">
                    Daftar Lampiran (Tampil di Bawah Lembar Pengesahan)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setAttachmentList((prev) => [
                        ...prev,
                        `Lampiran ${prev.length + 1}: `,
                      ])
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-md cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Lampiran</span>
                  </button>
                </div>
                <div className="space-y-2">
                  {attachmentList.map((item, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="font-mono text-slate-500 w-6 text-right">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        value={item}
                        onChange={(e) =>
                          setAttachmentList((prev) =>
                            prev.map((v, i) => (i === idx ? e.target.value : v))
                          )
                        }
                        className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setAttachmentList((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Tembusan */}
              <div className="space-y-2 pt-3 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-900">Tembusan</label>
                  <button
                    type="button"
                    onClick={() => setCcRecipients((prev) => [...prev, ''])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold border border-slate-300 bg-white hover:bg-slate-50 rounded-md cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Tembusan</span>
                  </button>
                </div>
                <div className="space-y-2">
                  {ccRecipients.map((cc, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="font-mono text-slate-500 w-6 text-right">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        value={cc}
                        onChange={(e) =>
                          setCcRecipients((prev) =>
                            prev.map((v, i) => (i === idx ? e.target.value : v))
                          )
                        }
                        placeholder="Dewan Pengawas"
                        className="flex-1 sm:max-w-md px-3 py-1.5 border border-slate-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setCcRecipients((prev) =>
                            prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[11px] text-slate-500">
            {editingResult?.syncedFindingNumber
              ? `Sudah tersinkron ke Temuan 5C: ${editingResult.syncedFindingNumber}`
              : 'Pastikan data Sampul & BAB I–V lengkap sebelum mencetak atau mengonversi ke Temuan 5C.'}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer disabled:opacity-60"
            >
              {isSubmitting ? 'Menyimpan...' : 'Simpan LHAI WBS'}
            </button>
            {isFinding && !editingResult?.syncedToFindingId && (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={(e) => handleSubmitInternal(e, true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer disabled:opacity-60"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Simpan &amp; Otomatis Masuk ke Temuan 5C</span>
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};
