import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
} from 'firebase/firestore';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  Calculator,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Layers,
  Loader2,
  Printer,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useFiscalYear } from '../../context/FiscalYearContext';
import { useAppBranding } from '../../context/AppBrandingContext';
import { useRolePermissions } from '../../context/RolePermissionsContext';
import {
  EvkinPeriodType,
  EvkinRekomendasiItem,
  EvkinReport,
  EvkinStatus,
  EvkinTextAlignment,
} from '../../types/evkin';
import {
  buildBpkpSummaryFromEvkin,
  buildEvkinDocId,
  buildEvkinPeriodLabel,
  EVKIN_MONTH_NAMES,
  EVKIN_QUARTER_LABELS,
  formatIdCurrency,
  formatIdInt,
  formatIdNumber,
  pullCrossModuleDataIntoEvkin,
  recalculateEvkinReport,
  sanitizeForFirestore,
} from '../../lib/evkinEngine';
import {
  createBlankEvkinReport,
  createEvkin2025TemplateReport,
} from '../../data/evkinTemplate2025Lampiran';
import {
  exportEvkinToExcel,
  exportEvkinToPrintPdf,
  exportEvkinToWord,
} from '../../lib/evkinExport';
import { EvkinCoverBab1Editor } from './EvkinCoverBab1Editor';
import { EvkinBab2Editor } from './EvkinBab2Editor';
import { EvkinLampiranPenilaianEditor } from './EvkinLampiranPenilaianEditor';
import { EvkinLampiranKeuanganEditor } from './EvkinLampiranKeuanganEditor';
import { EvkinLampiranTeknisGcgEditor } from './EvkinLampiranTeknisGcgEditor';
import { AuditLegalAiCrossRefPanel } from '../audit/AuditLegalAiCrossRefPanel';

type EvkinWorkspaceTab =
  | 'ringkasan'
  | 'cover_bab1'
  | 'bab2'
  | 'lamp5_6'
  | 'lamp_keu'
  | 'lamp_tek';

interface SavedEvkinMeta {
  id: string;
  year: number;
  periodType: EvkinPeriodType;
  periodIndex: number;
  periodLabel: string;
  status: EvkinStatus;
  puprScore: number;
  puprCategory: string;
  updatedAt: string;
}

interface BannerMessage {
  type: 'success' | 'info' | 'warning' | 'error';
  text: string;
}

const ALIGN_OPTIONS: {
  value: EvkinTextAlignment;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { value: 'justify', label: 'Rata Kiri-Kanan', icon: AlignJustify },
  { value: 'left', label: 'Rata Kiri', icon: AlignLeft },
  { value: 'center', label: 'Rata Tengah', icon: AlignCenter },
  { value: 'right', label: 'Rata Kanan', icon: AlignRight },
];

export const EvkinSpiModule: React.FC = () => {
  const { currentUser, userProfile } = useAuth();
  const { activeYear, setActiveYear, availableYears } = useFiscalYear();
  const { branding } = useAppBranding();
  const { canEditFeature } = useRolePermissions();

  const canEdit = canEditFeature('bpkp_assessment');
  const actorName = userProfile?.displayName || currentUser?.displayName || 'Auditor SPI';

  const [periodType, setPeriodType] = useState<EvkinPeriodType>('TAHUNAN');
  const [periodIndex, setPeriodIndex] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<EvkinWorkspaceTab>('ringkasan');

  const [report, setReport] = useState<EvkinReport>(() =>
    recalculateEvkinReport(createEvkin2025TemplateReport(activeYear, 'TAHUNAN', 0, actorName))
  );
  const [isSavedInDb, setIsSavedInDb] = useState<boolean>(false);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [convertingRecId, setConvertingRecId] = useState<string | null>(null);
  const [pendingResetMode, setPendingResetMode] = useState<'template2025' | 'blank' | null>(null);
  const [banner, setBanner] = useState<BannerMessage | null>(null);
  const [savedReports, setSavedReports] = useState<SavedEvkinMeta[]>([]);

  const loadSavedList = useCallback(async () => {
    try {
      const snap = await getDocs(collection(db, 'evkin_reports'));
      const list: SavedEvkinMeta[] = [];
      snap.forEach((docSnap) => {
        const d = docSnap.data() as Partial<EvkinReport>;
        if (d && d.year && d.periodType) {
          const pIdx = Number(d.periodIndex ?? (d.periodType === 'TAHUNAN' ? 0 : 1));
          list.push({
            id: docSnap.id,
            year: Number(d.year),
            periodType: d.periodType,
            periodIndex: pIdx,
            periodLabel: d.periodLabel || buildEvkinPeriodLabel(Number(d.year), d.periodType, pIdx),
            status: (d.status as EvkinStatus) || 'Draft',
            puprScore: Number(d.lampiran5?.aspectScores?.total || 0),
            puprCategory: d.lampiran5?.category || '-',
            updatedAt: d.updatedAt || '',
          });
        }
      });
      list.sort((a, b) => (b.year !== a.year ? b.year - a.year : a.periodLabel.localeCompare(b.periodLabel)));
      setSavedReports(list);
    } catch {
      // ignore initial list failure silently
    }
  }, []);

  useEffect(() => {
    loadSavedList();
  }, [loadSavedList]);

  useEffect(() => {
    let cancelled = false;
    const loadReport = async () => {
      setIsLoading(true);
      setBanner(null);
      setPendingResetMode(null);
      const docId = buildEvkinDocId(activeYear, periodType, periodIndex);
      try {
        const snap = await getDoc(doc(db, 'evkin_reports', docId));
        if (cancelled) return;
        if (snap.exists()) {
          const loaded = recalculateEvkinReport(snap.data() as EvkinReport);
          setReport(loaded);
          setIsSavedInDb(true);
          setIsDirty(false);
        } else {
          const fallback =
            activeYear === 2025 && periodType === 'TAHUNAN'
              ? createEvkin2025TemplateReport(activeYear, periodType, periodIndex, actorName)
              : createBlankEvkinReport(activeYear, periodType, periodIndex, actorName);
          setReport(recalculateEvkinReport(fallback));
          setIsSavedInDb(false);
          setIsDirty(false);
          setBanner({
            type: 'info',
            text:
              activeYear === 2025 && periodType === 'TAHUNAN'
                ? 'Memuat template lengkap LHP EVKIN SPI Tahun Buku 2025 (belum disimpan ke database). Klik "Simpan LHP" untuk menyimpan atau "Tarik Data Lintas Modul" untuk sinkronisasi live.'
                : `Belum ada dokumen EVKIN SPI tersimpan untuk ${buildEvkinPeriodLabel(activeYear, periodType, periodIndex)}. Anda dapat mulai mengisi, menarik data lintas modul, atau memuat Template 2025 sebagai referensi.`,
          });
        }
      } catch (err) {
        if (cancelled) return;
        const fallback =
          activeYear === 2025 && periodType === 'TAHUNAN'
            ? createEvkin2025TemplateReport(activeYear, periodType, periodIndex, actorName)
            : createBlankEvkinReport(activeYear, periodType, periodIndex, actorName);
        setReport(recalculateEvkinReport(fallback));
        setIsSavedInDb(false);
        setBanner({
          type: 'warning',
          text: `Gagal memuat dokumen dari database (${err instanceof Error ? err.message : 'koneksi bermasalah'}). Menampilkan draf lokal.`,
        });
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    loadReport();
    return () => {
      cancelled = true;
    };
  }, [activeYear, periodType, periodIndex, actorName]);

  const applyReportUpdate = useCallback((updater: (prev: EvkinReport) => EvkinReport) => {
    setReport((prev) => recalculateEvkinReport(updater(prev)));
    setIsDirty(true);
  }, []);

  const handleSaveReport = async () => {
    if (!canEdit) return;
    setIsSaving(true);
    setBanner(null);
    try {
      const nowIso = new Date().toISOString();
      const normalized = recalculateEvkinReport({
        ...report,
        id: buildEvkinDocId(activeYear, periodType, periodIndex),
        year: activeYear,
        periodType,
        periodIndex,
        periodLabel: buildEvkinPeriodLabel(activeYear, periodType, periodIndex),
        updatedAt: nowIso,
      });

      await setDoc(doc(db, 'evkin_reports', normalized.id), sanitizeForFirestore(normalized));

      // Keep backward-compatible summary in bpkp_assessments so Dashboard KPI & legacy widgets stay synchronized
      const summary = buildBpkpSummaryFromEvkin(normalized);
      await setDoc(doc(db, 'bpkp_assessments', summary.id), sanitizeForFirestore(summary), { merge: true });

      setReport(normalized);
      setIsSavedInDb(true);
      setIsDirty(false);
      await loadSavedList();
      setBanner({
        type: 'success',
        text: `LHP EVKIN SPI (${normalized.periodLabel}) berhasil disimpan dan ringkasan skor KemenPUPR (${formatIdNumber(normalized.lampiran5.aspectScores.total, 2)} — ${normalized.lampiran5.category}), Kepmendagri (${formatIdNumber(normalized.lampiran6.totalScoreCurrent, 2)} — ${normalized.lampiran6.categoryCurrent}), serta Maturitas SPIP disinkronkan ke Dashboard Pengawasan.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: `Gagal menyimpan LHP EVKIN SPI: ${err instanceof Error ? err.message : 'Terjadi kesalahan'}`,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSyncCrossModules = async () => {
    if (!canEdit) return;
    setIsSyncing(true);
    setBanner(null);
    try {
      const collectionNames = [
        'fin_accounts',
        'fin_journals',
        'fin_taxes',
        'fin_pdam_reports',
        'rka_items',
        'hr_employees',
        'risk_registers',
        'pkpt',
        'recommendations',
        'wbs_reports',
        'legal_products',
        'sop_documents',
        'signatories',
      ] as const;

      const settled = await Promise.allSettled(
        collectionNames.map((colName) => getDocs(collection(db, colName)))
      );

      const extractDocs = (idx: number): any[] => {
        const res = settled[idx];
        if (res.status !== 'fulfilled') return [];
        return res.value.docs.map((d) => ({ id: d.id, ...d.data() }));
      };

      const { report: syncedReport, syncedSummary } = pullCrossModuleDataIntoEvkin(report, {
        year: activeYear,
        periodType,
        periodIndex,
        actorName,
        finAccounts: extractDocs(0),
        finJournals: extractDocs(1),
        finTaxes: extractDocs(2),
        finPdamReports: extractDocs(3),
        rkaItems: extractDocs(4),
        hrEmployees: extractDocs(5),
        riskRegisters: extractDocs(6),
        pkpt: extractDocs(7),
        recommendations: extractDocs(8),
        wbsReports: extractDocs(9),
        legalProducts: extractDocs(10),
        sopDocuments: extractDocs(11),
        signatories: extractDocs(12),
        appBranding: branding,
      });

      setReport(syncedReport);
      setIsDirty(true);
      const pulledList = syncedSummary.length
        ? syncedSummary.join(' · ')
        : 'Data referensi dasar diperbarui';
      setBanner({
        type: 'success',
        text: `Sinkronisasi lintas modul selesai: ${pulledList}. Seluruh rasio KemenPUPR, Kepmendagri 47/1999, FCR, dan Springate telah dihitung ulang otomatis. Klik "Simpan LHP" untuk menyimpan.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: `Gagal menarik data lintas modul: ${err instanceof Error ? err.message : 'Terjadi kesalahan'}`,
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleConfirmReset = (mode: 'template2025' | 'blank') => {
    const next =
      mode === 'template2025'
        ? createEvkin2025TemplateReport(activeYear, periodType, periodIndex, actorName)
        : createBlankEvkinReport(activeYear, periodType, periodIndex, actorName);
    setReport(recalculateEvkinReport(next));
    setIsDirty(true);
    setPendingResetMode(null);
    setBanner({
      type: 'info',
      text:
        mode === 'template2025'
          ? `Template referensi lengkap 2025 (2 BAB & 19 Lampiran) berhasil dimuat ke periode ${buildEvkinPeriodLabel(activeYear, periodType, periodIndex)}. Seluruh isian dapat diedit, lalu klik "Simpan LHP".`
          : `Formulir kosong terstruktur 2 BAB & 19 Lampiran berhasil dibuat untuk periode ${buildEvkinPeriodLabel(activeYear, periodType, periodIndex)}.`,
    });
  };

  const handleConvertRecommendationTo5C = async (item: EvkinRekomendasiItem) => {
    if (!canEdit) return;
    setConvertingRecId(item.id);
    setBanner(null);
    try {
      const stamp = Date.now().toString().slice(-6);
      const findingId = `fnd-evkin-${report.year}-${stamp}`;
      const recId = `rec-evkin-${report.year}-${stamp}`;
      const subs = item.subItems || [];
      const subText = subs.length
        ? `\nRincian langkah tindak lanjut:\n${subs.map((sp: string, i: number) => `${String.fromCharCode(97 + i)}. ${sp}`).join('\n')}`
        : '';

      const findingDoc = sanitizeForFirestore({
        id: findingId,
        findingNumber: `TMN-EVKIN/${report.year}/${String(item.no).padStart(2, '0')}-${stamp.slice(-3)}`,
        year: report.year,
        assignmentId: report.id,
        unitId: 'korporat',
        unitName: item.targetParty || 'Direksi / Seluruh Unit Kerja',
        title: `Temuan EVKIN SPI #${item.no}: ${item.description.slice(0, 160)}`,
        category: 'Evaluasi Kinerja SPAM (EVKIN SPI)',
        riskLevel: 'Tinggi',
        condition: `Hasil Evaluasi Kinerja (LHP EVKIN SPI Nomor ${report.cover.reportNumber} periode ${report.periodLabel}) menunjukkan aspek kinerja yang memerlukan perbaikan: ${item.description}.${subText}`,
        criteria: `Indikator Kinerja Kementerian PUPR (Skor saat ini ${formatIdNumber(report.lampiran5.aspectScores.total, 2)} — ${report.lampiran5.category}), Kepmendagri No. 47 Tahun 1999 (Skor ${formatIdNumber(report.lampiran6.totalScoreCurrent, 2)} — ${report.lampiran6.categoryCurrent}), PP No. 54 Tahun 2017 tentang BUMD, serta Permenkes No. 2 Tahun 2023.${item.legalRef ? ` Acuan tambahan: ${item.legalRef}.` : ''}`,
        cause: 'Belum optimalnya pelaksanaan langkah pengendalian operasional, komersial, perizinan air baku, atau tata kelola sesuai target RKA/Renbis.',
        consequence: 'Berpotensi menghambat pencapaian target kinerja sehat berkelanjutan, cakupan layanan, kualitas air minum, dan efisiensi biaya operasional perusahaan.',
        potentialLoss: 0,
        auditorAnalysis: `Dikonversi langsung dari Rekomendasi BAB I.B Nomor ${item.no} LHP EVKIN SPI (${report.periodLabel}).`,
        auditeeResponse: '',
        status: 'Disetujui',
        sourceType: 'LHA',
        createdBy: actorName,
        createdByUid: currentUser?.uid || '',
        createdByRole: userProfile?.role || 'Auditor',
      });

      const recDoc = sanitizeForFirestore({
        id: recId,
        findingId,
        unitId: 'korporat',
        unitName: item.targetParty || 'Direksi / Seluruh Unit Kerja',
        sourceType: 'LHA',
        createdByUid: currentUser?.uid || '',
        recNumber: `REK-EVKIN/${report.year}/${String(item.no).padStart(2, '0')}`,
        description: `${item.description}${subText}`,
        pic: item.targetParty || 'Direktur Perumda Air Minum Tirta Saiyo',
        targetDate: item.targetTimeline || `${report.year + 1}-12-31`,
        successIndicator: `Tindak lanjut rekomendasi EVKIN SPI #${item.no} selesai diverifikasi SPI dan memperbaiki indikator terkait.`,
        status: 'Belum Ditindaklanjuti',
      });

      await setDoc(doc(db, 'findings', findingId), findingDoc);
      await setDoc(doc(db, 'recommendations', recId), recDoc);

      const nextReport = recalculateEvkinReport({
        ...report,
        bab1: {
          ...report.bab1,
          rekomendasiItems: report.bab1.rekomendasiItems.map((r) =>
            r.id === item.id
              ? { ...r, syncedFindingId: findingId, syncedRecId: recId }
              : r
          ),
        },
        updatedAt: new Date().toISOString(),
      });

      setReport(nextReport);
      if (isSavedInDb) {
        await setDoc(doc(db, 'evkin_reports', nextReport.id), sanitizeForFirestore(nextReport));
      } else {
        setIsDirty(true);
      }

      setBanner({
        type: 'success',
        text: `Rekomendasi #${item.no} berhasil dikonversi menjadi Temuan 5C (${findingDoc.findingNumber}) dan Rekomendasi Tindak Lanjut (${recDoc.recNumber}) di modul Temuan & Tindak Lanjut.`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: `Gagal mengonversi rekomendasi ke Temuan 5C: ${err instanceof Error ? err.message : 'Terjadi kesalahan'}`,
      });
    } finally {
      setConvertingRecId(null);
    }
  };

  // Computed executive metrics for Dashboard & AI Cross-Ref
  const execStats = useMemo(() => {
    const pupr = report.lampiran5;
    const kep = report.lampiran6;
    const fcr = report.lampiran13;
    const prod = report.lampiran16;
    const cak = report.lampiran10;
    const spipList = report.lampiran18.spipSubElements || [];
    const spipAvg = spipList.length
      ? spipList.reduce((acc: number, el) => acc + (Number(el.level) || 0), 0) / spipList.length
      : 0;
    const latestSpringate =
      report.lampiran19.rows[report.lampiran19.rows.length - 1] || null;
    const tlrList = report.bab2.hasilEvaluasi.sub10TlrPrevRows || [];
    const tlrYa = tlrList.filter((t) => t.statusTl === 'Ya').length;
    const tlrPct = tlrList.length ? (tlrYa / tlrList.length) * 100 : 0;
    const totalSrDomestik =
      (Number(cak.pelangganRumahTangga) || 0) +
      (Number(cak.pelangganNiagaKecilMenengah) || 0) +
      (Number(cak.pelangganHunianVertikal) || 0) +
      (Number(cak.pelangganHidranUmum) || 0) +
      (Number(cak.pelangganTidakAktifDomestik) || 0);

    return {
      pupr,
      kep,
      fcr,
      prod,
      cak,
      totalSrDomestik,
      spipAvg,
      latestSpringate,
      tlrYa,
      tlrTotal: tlrList.length,
      tlrPct,
    };
  }, [report]);

  const aiContextSummary = useMemo(() => {
    const l5 = report.lampiran5;
    const l6 = report.lampiran6;
    const l13 = report.lampiran13;
    const l16 = report.lampiran16;
    const l10 = report.lampiran10;
    const sp = execStats.latestSpringate;
    return [
      `LHP EVKIN SPI — ${report.cover.institutionHeader} (${report.periodLabel})`,
      `Nomor Laporan: ${report.cover.reportNumber}, Tanggal: ${report.cover.reportDate}`,
      `Skor KemenPUPR: ${formatIdNumber(l5.aspectScores.total, 2)} (${l5.category}) [Keuangan ${formatIdNumber(l5.aspectScores.keuangan, 2)}, Pelayanan ${formatIdNumber(l5.aspectScores.pelayanan, 2)}, Operasional ${formatIdNumber(l5.aspectScores.operasional, 2)}, SDM ${formatIdNumber(l5.aspectScores.sdm, 2)}].`,
      `Skor Kepmendagri 47/1999: ${formatIdNumber(l6.totalScoreCurrent, 2)} (${l6.categoryCurrent}) [Keuangan ${formatIdNumber(l6.keuanganScoreCurrent, 2)}, Operasional ${formatIdNumber(l6.operasionalScoreCurrent, 2)}, Administrasi ${formatIdNumber(l6.administrasiScoreCurrent, 2)}].`,
      `Cakupan Administratif: ${formatIdNumber(l10.cakupanAdminPct, 2)}%, Cakupan Teknis: ${formatIdNumber(l10.cakupanTeknisPct, 2)}%.`,
      `FCR: Tarif rata-rata Rp${formatIdNumber(l13.tarifRataRata, 2)}/m3 vs HPP NRW 25% Rp${formatIdNumber(l13.hppNrwStandar, 2)}/m3 (${formatIdNumber(l13.rasioFcrStandarPct, 2)}%), HPP NRW Riil Rp${formatIdNumber(l13.hppNrwRiil, 2)}/m3 (${formatIdNumber(l13.rasioFcrRiilPct, 2)}%).`,
      `NRW Produksi: ${formatIdNumber(l16.persenKebocoranProduksi, 2)}%, NRW Distribusi: ${formatIdNumber(l16.persenKebocoranDistribusi, 2)}%.`,
      `Maturitas SPIP (25 Sub-Unsur): Level ${formatIdNumber(execStats.spipAvg, 2)}.`,
      sp ? `Springate Z-Score (${sp.tahun}): ${formatIdNumber(sp.skor, 3)} (${sp.status}).` : '',
      `Tindak Lanjut Rekomendasi Tahun Lalu: ${execStats.tlrYa}/${execStats.tlrTotal} (${formatIdNumber(execStats.tlrPct, 2)}%).`,
    ]
      .filter(Boolean)
      .join('\n');
  }, [report, execStats]);

  const aiFindingsSummary = useMemo(() => {
    const simpulans = report.bab1.simpulanPoints
      .map((s) => `${s.no}. ${s.title}: ${s.content.slice(0, 260)}`)
      .join('\n');
    const reks = report.bab1.rekomendasiItems
      .map((r) => `- Rekomendasi #${r.no}: ${r.description}`)
      .join('\n');
    return `POIN SIMPULAN UTAMA:\n${simpulans}\n\nREKOMENDASI SPI:\n${reks}`;
  }, [report.bab1]);

  const handleApplyLegalBasis = (text: string) => {
    const extraLines = text
      .split(/\n+/)
      .map((l) => l.replace(/^\s*[\d•\-*]+[.)]?\s*/, '').trim())
      .filter((l) => l.length > 6);
    applyReportUpdate((prev) => ({
      ...prev,
      bab2: {
        ...prev.bab2,
        dasarEvaluasi: [...prev.bab2.dasarEvaluasi, ...extraLines],
      },
    }));
    setBanner({
      type: 'success',
      text: `${extraLines.length} butir Dasar Hukum/Evaluasi dari AI berhasil ditambahkan ke BAB II.A.`,
    });
  };

  const handleApplyAnalysis = (text: string) => {
    applyReportUpdate((prev) => ({
      ...prev,
      bab2: {
        ...prev.bab2,
        hasilEvaluasi: {
          ...prev.bab2.hasilEvaluasi,
          sub10GcgMrSpiNarasi: prev.bab2.hasilEvaluasi.sub10GcgMrSpiNarasi
            ? `${prev.bab2.hasilEvaluasi.sub10GcgMrSpiNarasi}\n\n[Analisis Keterkaitan Produk Hukum & SOP — AI SPI]\n${text}`
            : text,
        },
      },
    }));
    setBanner({
      type: 'success',
      text: 'Analisis Kepatuhan Hukum & SOP dari AI berhasil ditambahkan ke BAB II.D.10.',
    });
  };

  const handleApplyExecutiveSummary = (text: string) => {
    applyReportUpdate((prev) => ({
      ...prev,
      bab1: {
        ...prev.bab1,
        introParagraph: prev.bab1.introParagraph
          ? `${prev.bab1.introParagraph}\n\n${text}`
          : text,
      },
    }));
    setBanner({
      type: 'success',
      text: 'Ringkasan Eksekutif dari AI berhasil ditambahkan ke pengantar BAB I.A Simpulan.',
    });
  };

  const handleApplyRecommendations = (text: string) => {
    const items = text
      .split(/\n+/)
      .map((l) => l.replace(/^\s*[\d•\-*]+[.)]?\s*/, '').trim())
      .filter((l) => l.length > 10);
    if (!items.length) return;
    applyReportUpdate((prev) => {
      const startNo = prev.bab1.rekomendasiItems.length + 1;
      const added: EvkinRekomendasiItem[] = items.map((line, i) => ({
        id: `rek-ai-${Date.now()}-${i}`,
        no: startNo + i,
        targetParty: 'Direktur Perumda Air Minum Tirta Saiyo',
        description: line,
        subItems: [],
        targetTimeline: `${prev.year + 1}-12-31`,
      }));
      return {
        ...prev,
        bab1: {
          ...prev.bab1,
          rekomendasiItems: [...prev.bab1.rekomendasiItems, ...added],
        },
      };
    });
    setBanner({
      type: 'success',
      text: `${items.length} rekomendasi strategis dari AI berhasil ditambahkan ke BAB I.B Rekomendasi.`,
    });
  };

  const handleSelectSavedReport = (metaId: string) => {
    const found = savedReports.find((s) => s.id === metaId);
    if (!found) return;
    if (found.year !== activeYear) setActiveYear(found.year);
    setPeriodType(found.periodType);
    setPeriodIndex(found.periodIndex);
  };

  const puprChartData = [
    {
      label: 'Keuangan',
      curr: report.lampiran5.aspectScores.keuangan,
      prev: report.lampiran5.prevAspectScores.keuangan,
      max: 1.25,
    },
    {
      label: 'Pelayanan',
      curr: report.lampiran5.aspectScores.pelayanan,
      prev: report.lampiran5.prevAspectScores.pelayanan,
      max: 1.25,
    },
    {
      label: 'Operasional',
      curr: report.lampiran5.aspectScores.operasional,
      prev: report.lampiran5.prevAspectScores.operasional,
      max: 1.75,
    },
    {
      label: 'SDM',
      curr: report.lampiran5.aspectScores.sdm,
      prev: report.lampiran5.prevAspectScores.sdm,
      max: 0.75,
    },
  ];

  const springateRows = report.lampiran19.rows;
  const maxAbsSpringate = Math.max(
    1,
    ...springateRows.map((r) => Math.abs(Number(r.skor) || 0))
  );

  const tabs: {
    id: EvkinWorkspaceTab;
    label: string;
    short: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'ringkasan', label: 'Ringkasan & AI Hukum', short: 'Ringkasan', icon: BarChart3 },
    { id: 'cover_bab1', label: 'Sampul & BAB I', short: 'BAB I', icon: FileText },
    { id: 'bab2', label: 'BAB II Uraian', short: 'BAB II', icon: BookOpen },
    { id: 'lamp5_6', label: 'Lamp. 5–6 (Penilaian)', short: 'Lamp 5–6', icon: Award },
    { id: 'lamp_keu', label: 'Lamp. 1–4, 7–9, 12–14 (Keuangan)', short: 'Keuangan', icon: Calculator },
    { id: 'lamp_tek', label: 'Lamp. 10–11, 15–19 (Teknis & GCG)', short: 'Teknis & GCG', icon: Wrench },
  ];

  return (
    <div className="space-y-5">
      {/* Top Command Header */}
      <div className="bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 text-white rounded-2xl p-5 shadow-md border border-emerald-800/70">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 text-[11px] font-bold uppercase tracking-wider">
                <ShieldCheck className="w-3.5 h-3.5" />
                Satuan Pengawasan Intern (SPI)
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-white/10 text-emerald-100 text-[11px] font-semibold">
                2 BAB Lengkap + 19 Lampiran Kertas Kerja
              </span>
              {isSavedInDb ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-400/20 text-emerald-100 text-[11px] font-semibold">
                  <CheckCircle2 className="w-3 h-3" />
                  Tersimpan{isDirty ? ' (Ada perubahan belum disimpan)' : ''}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-400/20 text-amber-200 text-[11px] font-semibold">
                  <AlertTriangle className="w-3 h-3" />
                  Draf Belum Disimpan
                </span>
              )}
            </div>
            <h1 className="text-xl md:text-2xl font-extrabold tracking-tight text-white">
              Evaluasi Kinerja — LHP EVKIN SPI
            </h1>
            <p className="text-xs md:text-sm text-emerald-100/90 max-w-3xl">
              Laporan Hasil Evaluasi Penyelenggaraan SPAM Perpipaan Perkotaan{' '}
              <span className="font-semibold text-white">
                Perumda Air Minum Tirta Saiyo Kabupaten Pasaman
              </span>{' '}
              — {report.periodLabel} ({report.cover.reportNumber}).
            </p>
          </div>

          {/* Primary Export & Save Actions */}
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <button
                type="button"
                onClick={handleSyncCrossModules}
                disabled={isSyncing || isLoading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-60 text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
                title="Tarik data otomatis dari Keuangan, RKA, SDM, Risiko, PKPT, Tindak Lanjut, WBS, Produk Hukum & SOP"
              >
                {isSyncing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Database className="w-4 h-4" />
                )}
                <span>{isSyncing ? 'Menarik Data...' : 'Tarik Data Lintas Modul'}</span>
              </button>
            )}

            {canEdit && (
              <button
                type="button"
                onClick={handleSaveReport}
                disabled={isSaving || isLoading}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-emerald-950 text-xs font-extrabold shadow-sm transition-colors cursor-pointer"
              >
                {isSaving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{isSaving ? 'Menyimpan...' : 'Simpan LHP'}</span>
              </button>
            )}

            <div className="flex items-center gap-1.5 bg-white/10 p-1 rounded-xl border border-white/15">
              <button
                type="button"
                onClick={() => exportEvkinToPrintPdf(report, branding?.logoUrl)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white text-emerald-950 hover:bg-emerald-50 text-xs font-bold transition-colors cursor-pointer"
                title="Cetak / Simpan sebagai PDF resmi SPI (2 BAB + 19 Lampiran)"
              >
                <Printer className="w-3.5 h-3.5 text-emerald-700" />
                <span>PDF</span>
              </button>
              <button
                type="button"
                onClick={() => exportEvkinToWord(report, branding?.logoUrl)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-sky-100 text-sky-950 hover:bg-sky-200 text-xs font-bold transition-colors cursor-pointer"
                title="Unduh dokumen Word (.doc) lengkap 2 BAB + 19 Lampiran"
              >
                <Download className="w-3.5 h-3.5 text-sky-700" />
                <span>Word</span>
              </button>
              <button
                type="button"
                onClick={() => exportEvkinToExcel(report)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-100 text-emerald-950 hover:bg-emerald-200 text-xs font-bold transition-colors cursor-pointer"
                title="Unduh workbook Excel (.xlsx) multi-sheet seluruh Lampiran 1–19"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                <span>Excel</span>
              </button>
            </div>
          </div>
        </div>

        {/* Period, Status, Alignment & Template Bar */}
        <div className="mt-4 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Year Selector */}
            <div className="flex items-center gap-1.5 bg-emerald-950/60 border border-emerald-700/60 rounded-lg px-2.5 py-1.5">
              <span className="text-[11px] font-semibold text-emerald-300">Tahun:</span>
              <select
                value={activeYear}
                onChange={(e) => setActiveYear(Number(e.target.value))}
                className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr} className="text-slate-900">
                    {yr}
                  </option>
                ))}
              </select>
            </div>

            {/* Period Type */}
            <div className="flex items-center gap-1.5 bg-emerald-950/60 border border-emerald-700/60 rounded-lg px-2.5 py-1.5">
              <span className="text-[11px] font-semibold text-emerald-300">Periode:</span>
              <select
                value={periodType}
                onChange={(e) => {
                  const nextType = e.target.value as EvkinPeriodType;
                  setPeriodType(nextType);
                  setPeriodIndex(nextType === 'TAHUNAN' ? 0 : 1);
                }}
                className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer"
              >
                <option value="TAHUNAN" className="text-slate-900">
                  Tahunan
                </option>
                <option value="TRIWULAN" className="text-slate-900">
                  Triwulan
                </option>
                <option value="BULANAN" className="text-slate-900">
                  Bulanan
                </option>
              </select>
            </div>

            {/* Period Index for Triwulan / Bulanan */}
            {periodType === 'TRIWULAN' && (
              <div className="flex items-center gap-1.5 bg-emerald-950/60 border border-emerald-700/60 rounded-lg px-2.5 py-1.5">
                <select
                  value={periodIndex}
                  onChange={(e) => setPeriodIndex(Number(e.target.value))}
                  className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer"
                >
                  {EVKIN_QUARTER_LABELS.map((lbl, idx) => (
                    <option key={lbl} value={idx + 1} className="text-slate-900">
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {periodType === 'BULANAN' && (
              <div className="flex items-center gap-1.5 bg-emerald-950/60 border border-emerald-700/60 rounded-lg px-2.5 py-1.5">
                <select
                  value={periodIndex}
                  onChange={(e) => setPeriodIndex(Number(e.target.value))}
                  className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer"
                >
                  {EVKIN_MONTH_NAMES.map((m, idx) => (
                    <option key={m} value={idx + 1} className="text-slate-900">
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Status Selector */}
            <div className="flex items-center gap-1.5 bg-emerald-950/60 border border-emerald-700/60 rounded-lg px-2.5 py-1.5">
              <span className="text-[11px] font-semibold text-emerald-300">Status:</span>
              <select
                value={report.status}
                disabled={!canEdit}
                onChange={(e) =>
                  applyReportUpdate((prev) => ({
                    ...prev,
                    status: e.target.value as EvkinStatus,
                  }))
                }
                className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer disabled:opacity-60"
              >
                <option value="Draft" className="text-slate-900">
                  Draft
                </option>
                <option value="Review Kepala SPI" className="text-slate-900">
                  Review Kepala SPI
                </option>
                <option value="Final / Disahkan" className="text-slate-900">
                  Final / Disahkan
                </option>
              </select>
            </div>

            {/* Saved History Switcher */}
            {savedReports.length > 0 && (
              <div className="flex items-center gap-1.5 bg-emerald-950/60 border border-emerald-700/60 rounded-lg px-2.5 py-1.5">
                <FolderOpen className="w-3.5 h-3.5 text-emerald-300" />
                <select
                  value={savedReports.some((s) => s.id === report.id) ? report.id : ''}
                  onChange={(e) => {
                    if (e.target.value) handleSelectSavedReport(e.target.value);
                  }}
                  className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer max-w-[200px]"
                >
                  <option value="" className="text-slate-900">
                    Arsip EVKIN ({savedReports.length})
                  </option>
                  {savedReports.map((s) => (
                    <option key={s.id} value={s.id} className="text-slate-900">
                      {s.periodLabel} — PUPR {formatIdNumber(s.puprScore, 2)} ({s.status})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Right: Alignment & Template loaders */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Text Alignment */}
            <div
              className="flex items-center bg-emerald-950/60 border border-emerald-700/60 rounded-lg p-0.5"
              title="Perataan Teks Naskah Laporan (berlaku pada editor & hasil cetak PDF/Word)"
            >
              {ALIGN_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = report.textAlignment === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={!canEdit}
                    onClick={() =>
                      applyReportUpdate((prev) => ({
                        ...prev,
                        textAlignment: opt.value,
                      }))
                    }
                    className={`p-1.5 rounded-md transition-colors cursor-pointer disabled:opacity-50 ${
                      active
                        ? 'bg-emerald-500 text-white shadow-xs'
                        : 'text-emerald-200 hover:bg-white/10'
                    }`}
                    title={opt.label}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>

            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => setPendingResetMode('template2025')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-bold text-emerald-100 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>Muat Template 2025</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingResetMode('blank')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-bold text-emerald-100 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Laporan Kosong</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Inline Confirmation Banner for Template/Blank Reset */}
      {pendingResetMode && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950">
              <p className="font-bold">
                {pendingResetMode === 'template2025'
                  ? 'Konfirmasi Muat Template Referensi 2025'
                  : 'Konfirmasi Buat Laporan Kosong'}
              </p>
              <p className="text-amber-800 mt-0.5">
                {pendingResetMode === 'template2025'
                  ? 'Isian saat ini pada layar akan diganti dengan data lengkap referensi Tahun Buku 2025 (2 BAB + 19 Lampiran) yang dapat Anda ubah kembali sebelum disimpan.'
                  : 'Isian saat ini pada layar akan direset menjadi struktur kosong 2 BAB + 19 Lampiran untuk periode terpilih.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setPendingResetMode(null)}
              className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 text-xs font-bold hover:bg-amber-100 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => handleConfirmReset(pendingResetMode)}
              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-bold hover:bg-amber-700 cursor-pointer"
            >
              Ya, Lanjutkan
            </button>
          </div>
        </div>
      )}

      {/* Inline Notification Banner */}
      {banner && (
        <div
          className={`rounded-xl px-4 py-3 border text-xs flex items-start justify-between gap-3 ${
            banner.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : banner.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : banner.type === 'warning'
              ? 'bg-amber-50 border-amber-200 text-amber-900'
              : 'bg-sky-50 border-sky-200 text-sky-900'
          }`}
        >
          <span className="leading-relaxed font-medium">{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-[11px] font-bold opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Read-only Notice */}
      {!canEdit && (
        <div className="bg-slate-100 border border-slate-300 text-slate-700 rounded-xl px-4 py-2.5 text-xs font-medium">
          Mode Lihat Saja (Read-Only): Anda dapat meninjau seluruh 2 BAB, 19 Lampiran, dan mencetak/mengunduh PDF, Word, maupun Excel.
        </div>
      )}

      {/* Workspace Tab Navigation */}
      <div className="bg-white rounded-2xl border border-slate-200 p-1.5 shadow-2xs flex flex-wrap gap-1.5">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-emerald-800 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-emerald-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">{t.label}</span>
              <span className="md:hidden">{t.short}</span>
            </button>
          );
        })}
      </div>

      {/* Main Content Body */}
      {isLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-700" />
          <p className="text-sm font-semibold">
            Memuat LHP EVKIN SPI ({buildEvkinPeriodLabel(activeYear, periodType, periodIndex)})...
          </p>
        </div>
      ) : (
        <>
          {/* TAB 1: RINGKASAN EKSEKUTIF & AI HUKUM */}
          {activeTab === 'ringkasan' && (
            <div className="space-y-5">
              {/* Executive KPI Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                {/* Card 1: KemenPUPR */}
                <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Kinerja KemenPUPR
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                        execStats.pupr.category === 'SEHAT'
                          ? 'bg-emerald-100 text-emerald-800'
                          : execStats.pupr.category === 'KURANG SEHAT'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {execStats.pupr.category}
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-black text-emerald-900">
                      {formatIdNumber(execStats.pupr.aspectScores.total, 2)}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      (Thn Lalu: {formatIdNumber(execStats.pupr.prevAspectScores.total, 2)})
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    18 Indikator (Keuangan, Pelayanan, Operasional, SDM)
                  </p>
                </div>

                {/* Card 2: Kepmendagri 47/1999 */}
                <div className="bg-white rounded-2xl border border-sky-200 p-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Kepmendagri 47/1999
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-sky-100 text-sky-800">
                      {execStats.kep.categoryCurrent}
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-black text-sky-900">
                      {formatIdNumber(execStats.kep.totalScoreCurrent, 2)}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      (Thn Lalu: {formatIdNumber(execStats.kep.totalScorePrev, 2)})
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Keu {formatIdNumber(execStats.kep.keuanganScoreCurrent, 2)} · Ops{' '}
                    {formatIdNumber(execStats.kep.operasionalScoreCurrent, 2)} · Adm{' '}
                    {formatIdNumber(execStats.kep.administrasiScoreCurrent, 2)}
                  </p>
                </div>

                {/* Card 3: FCR & Tarif */}
                <div className="bg-white rounded-2xl border border-teal-200 p-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Full Cost Recovery (FCR)
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                        execStats.fcr.rasioFcrRiilPct >= 100
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {execStats.fcr.rasioFcrRiilPct >= 100 ? 'TERCAPAI' : 'BELUM FCR'}
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-black text-teal-900">
                      {formatIdNumber(execStats.fcr.rasioFcrStandarPct, 2)}%
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      Riil: {formatIdNumber(execStats.fcr.rasioFcrRiilPct, 2)}%
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Tarif Rp{formatIdNumber(execStats.fcr.tarifRataRata, 2)} vs HPP Rp
                    {formatIdNumber(execStats.fcr.hppNrwRiil, 2)}/m³
                  </p>
                </div>

                {/* Card 4: NRW & Cakupan */}
                <div className="bg-white rounded-2xl border border-amber-200 p-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      NRW Distribusi & Cakupan
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-100 text-amber-800">
                      Target ≤25%
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-black text-amber-900">
                      {formatIdNumber(execStats.prod.persenKebocoranDistribusi, 2)}%
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      Cak. Teknis: {formatIdNumber(execStats.cak.cakupanTeknisPct, 2)}%
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Cak. Adm: {formatIdNumber(execStats.cak.cakupanAdminPct, 2)}% ·{' '}
                    {formatIdInt(execStats.totalSrDomestik)} SR Domestik
                  </p>
                </div>

                {/* Card 5: Maturitas SPIP */}
                <div className="bg-white rounded-2xl border border-indigo-200 p-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Maturitas SPIP (25 Sub)
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-indigo-100 text-indigo-800">
                      Lampiran 18
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-black text-indigo-900">
                      Lv. {formatIdNumber(execStats.spipAvg, 2)}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      dari 5,00
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    GCG: {report.lampiran18.gcg.predikat || 'Belum Dinilai'} · MR:{' '}
                    {report.lampiran18.mr.maturitasMr || 'Belum Dinilai'}
                  </p>
                </div>

                {/* Card 6: Springate Z-Score */}
                <div className="bg-white rounded-2xl border border-rose-200 p-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Going Concern (Springate)
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                        (execStats.latestSpringate?.skor ?? -1) > 0.862
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {(execStats.latestSpringate?.skor ?? -1) > 0.862 ? 'POSITIF' : 'NEGATIF'}
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-black text-rose-800">
                      {execStats.latestSpringate
                        ? formatIdNumber(execStats.latestSpringate.skor, 3)
                        : '-'}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      Batas &gt; 0,862
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Tahun {execStats.latestSpringate?.tahun || report.year} · Tren 8 Tahun (Lamp. 19)
                  </p>
                </div>

                {/* Card 7: Pendapatan & Beban */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Pendapatan Air
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-slate-100 text-slate-700">
                      Lampiran 12
                    </span>
                  </div>
                  <div className="mt-2">
                    <span className="text-lg font-black text-slate-900">
                      {formatIdCurrency(execStats.fcr.pendapatanAir)}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Beban Usaha: {formatIdCurrency(execStats.fcr.totalBebanUsaha)}
                  </p>
                </div>

                {/* Card 8: Tindak Lanjut Rekomendasi */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Tindak Lanjut Rekomendasi
                    </span>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-100 text-emerald-800">
                      {execStats.tlrYa}/{execStats.tlrTotal}
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="text-2xl font-black text-slate-900">
                      {formatIdNumber(execStats.tlrPct, 2)}%
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      Tuntas
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Rekomendasi Aktif BAB I.B: {report.bab1.rekomendasiItems.length} butir
                  </p>
                </div>
              </div>

              {/* Charts Row: 4-Aspek KemenPUPR & 8-Tahun Springate (Pure Responsive SVG) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Chart 1: KemenPUPR 4-Aspek Comparison */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Perbandingan 4 Aspek Kinerja KemenPUPR
                      </h3>
                      <p className="text-xs text-slate-500">
                        Tahun {report.year} vs Tahun {report.year - 1} (Skor Maksimal 5,00)
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] font-semibold">
                      <span className="inline-flex items-center gap-1 text-emerald-800">
                        <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                        {report.year}
                      </span>
                      <span className="inline-flex items-center gap-1 text-slate-500">
                        <span className="w-2.5 h-2.5 rounded-xs bg-slate-300 inline-block" />
                        {report.year - 1}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-3.5 mt-4">
                    {puprChartData.map((row) => {
                      const currW = Math.min(100, Math.max(0, (row.curr / row.max) * 100));
                      const prevW = Math.min(100, Math.max(0, (row.prev / row.max) * 100));
                      const delta = row.curr - row.prev;
                      return (
                        <div key={row.label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-700">{row.label}</span>
                            <span className="font-semibold text-slate-600">
                              <span className="text-emerald-800 font-extrabold">
                                {formatIdNumber(row.curr, 2)}
                              </span>{' '}
                              / {formatIdNumber(row.max, 2)}{' '}
                              <span
                                className={`ml-1 text-[11px] font-bold ${
                                  delta > 0
                                    ? 'text-emerald-600'
                                    : delta < 0
                                    ? 'text-rose-600'
                                    : 'text-slate-400'
                                }`}
                              >
                                ({delta >= 0 ? '+' : ''}
                                {formatIdNumber(delta, 2)})
                              </span>
                            </span>
                          </div>
                          <svg
                            viewBox="0 0 400 18"
                            className="w-full h-4.5 block"
                            role="img"
                            aria-label={`${row.label}: ${row.curr}`}
                          >
                            <rect x="0" y="0" width="400" height="8" rx="4" className="fill-slate-100" />
                            <rect
                              x="0"
                              y="0"
                              width={Math.round((currW / 100) * 400)}
                              height="8"
                              rx="4"
                              className="fill-emerald-600"
                            />
                            <rect x="0" y="10" width="400" height="6" rx="3" className="fill-slate-100" />
                            <rect
                              x="0"
                              y="10"
                              width={Math.round((prevW / 100) * 400)}
                              height="6"
                              rx="3"
                              className="fill-slate-300"
                            />
                          </svg>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Chart 2: Springate 8-Year Trend */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Tren Analisis Going Concern (Springate Z-Score)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Ambang positif &gt; 0,862 · Lampiran 19 ({springateRows.length} tahun)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('lamp_tek')}
                      className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                    >
                      Edit Lamp. 19 →
                    </button>
                  </div>

                  <div className="mt-3 space-y-2">
                    {springateRows.map((r) => {
                      const val = Number(r.skor) || 0;
                      const ratio = Math.min(1, Math.abs(val) / maxAbsSpringate);
                      const positive = val > 0.862;
                      return (
                        <div key={r.tahun} className="grid grid-cols-12 items-center gap-2 text-xs">
                          <span className="col-span-2 font-bold text-slate-700">{r.tahun}</span>
                          <div className="col-span-7">
                            <svg
                              viewBox="0 0 280 12"
                              className="w-full h-3 block"
                              role="img"
                              aria-label={`Springate ${r.tahun}: ${val}`}
                            >
                              <rect x="0" y="1" width="280" height="10" rx="4" className="fill-slate-100" />
                              <rect
                                x="0"
                                y="1"
                                width={Math.max(8, Math.round(ratio * 280))}
                                height="10"
                                rx="4"
                                className={positive ? 'fill-emerald-500' : 'fill-rose-500'}
                              />
                            </svg>
                          </div>
                          <span
                            className={`col-span-3 text-right font-extrabold ${
                              positive ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            {formatIdNumber(val, 3)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Quick Navigation Grid to 2 BAB & 19 Lampiran */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-emerald-700" />
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Peta Struktur LHP EVKIN SPI (2 BAB &amp; 19 Lampiran)
                    </h3>
                  </div>
                  {report.syncMeta?.lastSyncedAt && (
                    <span className="text-[11px] text-slate-500">
                      Sinkron terakhir: {new Date(report.syncMeta.lastSyncedAt).toLocaleString('id-ID')} ({report.syncMeta.sourcesSummary?.length || 0} sumber)
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setActiveTab('cover_bab1')}
                    className="text-left p-3 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/50 transition-colors cursor-pointer"
                  >
                    <p className="font-extrabold text-emerald-900">Sampul &amp; BAB I</p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Surat Pengantar SPI, 10 Simpulan, Rekomendasi &amp; Konversi 5C
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('bab2')}
                    className="text-left p-3 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/50 transition-colors cursor-pointer"
                  >
                    <p className="font-extrabold text-emerald-900">BAB II Uraian</p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Dasar Evaluasi, Informasi Umum, SOTK, D.1–D.10 &amp; Tabel Kustom
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('lamp5_6')}
                    className="text-left p-3 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/50 transition-colors cursor-pointer"
                  >
                    <p className="font-extrabold text-emerald-900">Lampiran 5 &amp; 6</p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Penilaian 18 Indikator KemenPUPR &amp; 30 Indikator Kepmendagri 47/1999
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('lamp_keu')}
                    className="text-left p-3 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/50 transition-colors cursor-pointer"
                  >
                    <p className="font-extrabold text-emerald-900">Lampiran Keuangan</p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Lamp. 1–4 (LK), 7–9 (Utang/Modal/BPYBDS), 12–14 (Tarif/FCR/Beban)
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('lamp_tek')}
                    className="text-left p-3 rounded-xl border border-slate-200 hover:border-emerald-400 hover:bg-emerald-50/50 transition-colors cursor-pointer"
                  >
                    <p className="font-extrabold text-emerald-900">Lampiran Teknis &amp; GCG</p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Lamp. 10–11, 15–17 (SPAM/Diklat/KSO), 18 (GCG/MR/SPIP), 19 (Springate)
                    </p>
                  </button>
                </div>
              </div>

              {/* AI Legal Cross-Reference Panel */}
              <AuditLegalAiCrossRefPanel
                reportType="EVKIN_SPI"
                reportTitle={`LHP EVKIN SPI — ${report.periodLabel}`}
                reportNumber={report.cover.reportNumber}
                unitName="Perumda Air Minum Tirta Saiyo Kabupaten Pasaman"
                periodLabel={report.periodLabel}
                contextSummary={aiContextSummary}
                findingsSummary={aiFindingsSummary}
                legalBasisLabel="Tambahkan ke BAB II.A (Dasar Evaluasi)"
                analysisLabel="Tambahkan ke BAB II.D.10 (GCG/MR/SPI)"
                executiveSummaryLabel="Tambahkan ke BAB I.A (Simpulan)"
                recommendationsLabel="Tambahkan ke BAB I.B (Rekomendasi)"
                onApplyLegalBasis={canEdit ? (txt) => handleApplyLegalBasis(txt) : undefined}
                onApplyAnalysis={canEdit ? (txt) => handleApplyAnalysis(txt) : undefined}
                onApplyExecutiveSummary={canEdit ? (txt) => handleApplyExecutiveSummary(txt) : undefined}
                onApplyRecommendations={canEdit ? (txt) => handleApplyRecommendations(txt) : undefined}
                onApplyAll={
                  canEdit
                    ? (payload) => {
                        if (payload.legalBasisNarrative) handleApplyLegalBasis(payload.legalBasisNarrative);
                        if (payload.enrichedAnalysis) handleApplyAnalysis(payload.enrichedAnalysis);
                        if (payload.executiveSummaryAddition) handleApplyExecutiveSummary(payload.executiveSummaryAddition);
                        if (payload.strategicRecommendations) handleApplyRecommendations(payload.strategicRecommendations);
                      }
                    : undefined
                }
              />
            </div>
          )}

          {/* TAB 2: SAMPUL & BAB I */}
          {activeTab === 'cover_bab1' && (
            <EvkinCoverBab1Editor
              report={report}
              canEdit={canEdit}
              onChangeCover={(cover) => applyReportUpdate((prev) => ({ ...prev, cover }))}
              onChangeBab1={(bab1) => applyReportUpdate((prev) => ({ ...prev, bab1 }))}
              onConvertRecommendationTo5C={handleConvertRecommendationTo5C}
              convertingRecId={convertingRecId}
            />
          )}

          {/* TAB 3: BAB II URAIAN */}
          {activeTab === 'bab2' && (
            <EvkinBab2Editor
              bab2={report.bab2}
              textAlignment={report.textAlignment}
              canEdit={canEdit}
              onChange={(bab2) => applyReportUpdate((prev) => ({ ...prev, bab2 }))}
            />
          )}

          {/* TAB 4: LAMPIRAN 5 & 6 */}
          {activeTab === 'lamp5_6' && (
            <EvkinLampiranPenilaianEditor
              year={report.year}
              lampiran5={report.lampiran5}
              lampiran6={report.lampiran6}
              canEdit={canEdit}
              onChangeLampiran5={(lampiran5) =>
                applyReportUpdate((prev) => ({ ...prev, lampiran5 }))
              }
              onChangeLampiran6={(lampiran6) =>
                applyReportUpdate((prev) => ({ ...prev, lampiran6 }))
              }
            />
          )}

          {/* TAB 5: LAMPIRAN KEUANGAN (1-4, 7-9, 12-14) */}
          {activeTab === 'lamp_keu' && (
            <EvkinLampiranKeuanganEditor
              year={report.year}
              lampiran1={report.lampiran1}
              lampiran2={report.lampiran2}
              lampiran3={report.lampiran3}
              lampiran4={report.lampiran4}
              lampiran7={report.lampiran7}
              lampiran8={report.lampiran8}
              lampiran9={report.lampiran9}
              lampiran12={report.lampiran12}
              lampiran13={report.lampiran13}
              lampiran14={report.lampiran14}
              canEdit={canEdit}
              onChange={(patch) => applyReportUpdate((prev) => ({ ...prev, ...patch }))}
            />
          )}

          {/* TAB 6: LAMPIRAN TEKNIS & GCG (10-11, 15-19) */}
          {activeTab === 'lamp_tek' && (
            <EvkinLampiranTeknisGcgEditor
              year={report.year}
              lampiran10={report.lampiran10}
              lampiran11={report.lampiran11}
              lampiran15={report.lampiran15}
              lampiran16={report.lampiran16}
              lampiran17={report.lampiran17}
              lampiran18={report.lampiran18}
              lampiran19={report.lampiran19}
              canEdit={canEdit}
              onChange={(patch) => applyReportUpdate((prev) => ({ ...prev, ...patch }))}
            />
          )}
        </>
      )}
    </div>
  );
};
