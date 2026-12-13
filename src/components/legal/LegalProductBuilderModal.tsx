import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Eye,
  FileText,
  ListChecks,
  Paperclip,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  LegalAttachment,
  LegalChapterBlock,
  LegalContentTable,
  LegalDictumItem,
  LegalPasalItem,
  LegalProductCategory,
  LegalProductDocument,
  LegalProductStatus,
  LegalStructureMode,
} from '../../types/legalProduct';
import {
  getLegalCategoryMeta,
  LEGAL_PRODUCT_CATEGORIES,
} from '../../lib/legalProductEngine';
import { LegalProductDocumentView } from './LegalProductDocumentView';
import { LegalPasalTablesEditor } from './LegalPasalTablesEditor';
import { parseClipboardTableData } from '../../lib/legalTableParser';

interface LegalProductBuilderModalProps {
  initialDoc: LegalProductDocument;
  isNew: boolean;
  onClose: () => void;
  onSave: (docData: LegalProductDocument) => Promise<void>;
}

type BuilderTab = 'kop' | 'konsiderans' | 'batang' | 'lampiran';

const DIKTUM_ORDINALS = [
  'KESATU',
  'KEDUA',
  'KETIGA',
  'KEEMPAT',
  'KELIMA',
  'KEENAM',
  'KETUJUH',
  'KEDELAPAN',
];

const ROMAN_NUMERALS = [
  'I',
  'II',
  'III',
  'IV',
  'V',
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI',
  'XII',
  'XIII',
  'XIV',
  'XV',
];

export const LegalProductBuilderModal: React.FC<LegalProductBuilderModalProps> = ({
  initialDoc,
  isNew,
  onClose,
  onSave,
}) => {
  const cloneTables = (tables?: LegalContentTable[]): LegalContentTable[] | undefined =>
    Array.isArray(tables)
      ? tables.map((t) => ({
          ...t,
          headers: [...(t.headers || [])],
          rows: (t.rows || []).map((r) => ({ cells: [...(r.cells || [])] })),
        }))
      : undefined;

  const [draft, setDraft] = useState<LegalProductDocument>(() => ({
    ...initialDoc,
    menimbang: [...(initialDoc.menimbang || [])],
    ...(Array.isArray(initialDoc.menimbangTables)
      ? { menimbangTables: cloneTables(initialDoc.menimbangTables) }
      : {}),
    mengingat: [...(initialDoc.mengingat || [])],
    ...(Array.isArray(initialDoc.mengingatTables)
      ? { mengingatTables: cloneTables(initialDoc.mengingatTables) }
      : {}),
    memperhatikan: [...(initialDoc.memperhatikan || [])],
    ...(Array.isArray(initialDoc.memperhatikanTables)
      ? { memperhatikanTables: cloneTables(initialDoc.memperhatikanTables) }
      : {}),
    ...(Array.isArray(initialDoc.menetapkanTables)
      ? { menetapkanTables: cloneTables(initialDoc.menetapkanTables) }
      : {}),
    ...(Array.isArray(initialDoc.plainTextTables)
      ? { plainTextTables: cloneTables(initialDoc.plainTextTables) }
      : {}),
    chapters: (initialDoc.chapters || []).map((c) => ({
      ...c,
      pasals: (c.pasals || []).map((p) => ({
        ...p,
        ...(Array.isArray(p.tables) ? { tables: cloneTables(p.tables) } : {}),
      })),
    })),
    dictums: (initialDoc.dictums || []).map((d) => ({
      ...d,
      ...(Array.isArray(d.tables) ? { tables: cloneTables(d.tables) } : {}),
    })),
    attachments: (initialDoc.attachments || []).map((a) => ({
      ...a,
      rows: (a.rows || []).map((r) => ({ ...r })),
      ...(Array.isArray(a.tables) ? { tables: cloneTables(a.tables) } : {}),
    })),
  }));

  const [activeTab, setActiveTab] = useState<BuilderTab>('kop');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const tryPasteClipboardTable = (
    e: React.ClipboardEvent<HTMLTextAreaElement>,
    currentText: string,
    currentTables: LegalContentTable[],
    onApply: (nextText: string, nextTables: LegalContentTable[]) => void
  ) => {
    const html = e.clipboardData?.getData('text/html') || '';
    const plain = e.clipboardData?.getData('text/plain') || '';
    if (html.includes('<table') || (plain.includes('\n') && plain.includes('\t'))) {
      const parsedTbl = parseClipboardTableData(html, plain);
      if (parsedTbl) {
        e.preventDefault();
        const token = `[[TABEL_${currentTables.length + 1}]]`;
        const el = e.currentTarget;
        const start = el.selectionStart ?? currentText.length;
        const end = el.selectionEnd ?? currentText.length;
        const prefix = currentText.slice(0, start).trimEnd();
        const suffix = currentText.slice(end).trimStart();
        const nextText = [prefix, token, suffix].filter(Boolean).join('\n');
        const nextTables: LegalContentTable[] = [
          ...currentTables,
          {
            id: `tbl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            caption: '',
            placement: 'after_text',
            headers: parsedTbl.headers,
            rows: parsedTbl.rows,
          },
        ];
        onApply(nextText, nextTables);
      }
    }
  };

  const insertTokenIntoArrayField = (
    field: 'menimbang' | 'mengingat' | 'memperhatikan',
    token: string
  ) => {
    setDraft((prev) => {
      const list = [...(prev[field] || [])];
      if (list.some((item) => item.includes(token))) return prev;
      if (list.length === 0) {
        return { ...prev, [field]: [token] };
      }
      const lastIdx = list.length - 1;
      const trimmed = (list[lastIdx] || '').trimEnd();
      list[lastIdx] = trimmed ? `${trimmed}\n${token}` : token;
      return { ...prev, [field]: list };
    });
  };

  const handleCategoryChange = (cat: LegalProductCategory) => {
    const meta = getLegalCategoryMeta(cat);
    setDraft((prev) => ({
      ...prev,
      category: cat,
      documentHeading: meta.defaultHeading,
      structureMode: meta.defaultStructure,
      menetapkanText:
        meta.defaultStructure === 'TEKS_ASLI'
          ? ''
          : `${meta.defaultHeading} ${prev.institutionTitleLine} TENTANG ${prev.titleSubject}.`,
    }));
  };

  const handleStructureModeChange = (mode: LegalStructureMode) => {
    setDraft((prev) => {
      if (mode === 'BAB_PASAL' && prev.chapters.length === 0) {
        return {
          ...prev,
          structureMode: mode,
          chapters: [
            {
              id: `bab-${Date.now()}`,
              babNumber: 'I',
              babTitle: 'KETENTUAN UMUM',
              pasals: [
                {
                  id: `p-${Date.now()}`,
                  pasalNumber: '1',
                  bodyText: 'Dalam Peraturan ini yang dimaksud dengan:\n1. ...',
                },
              ],
            },
          ],
        };
      }
      if (mode === 'DIKTUM' && prev.dictums.length === 0) {
        return {
          ...prev,
          structureMode: mode,
          dictums: [
            {
              id: `dik-${Date.now()}-1`,
              label: 'KESATU',
              bodyText: 'Menetapkan ...',
            },
            {
              id: `dik-${Date.now()}-2`,
              label: 'KEDUA',
              bodyText: 'Keputusan ini mulai berlaku sejak tanggal ditetapkan.',
            },
          ],
        };
      }
      return { ...prev, structureMode: mode };
    });
  };

  // String array helpers for Menimbang / Mengingat / Memperhatikan
  const updateArrayField = (
    field: 'menimbang' | 'mengingat' | 'memperhatikan',
    idx: number,
    val: string
  ) => {
    setDraft((prev) => {
      const list = [...(prev[field] || [])];
      list[idx] = val;
      return { ...prev, [field]: list };
    });
  };

  const addArrayItem = (field: 'menimbang' | 'mengingat' | 'memperhatikan') => {
    setDraft((prev) => ({
      ...prev,
      [field]: [...(prev[field] || []), ''],
    }));
  };

  const removeArrayItem = (
    field: 'menimbang' | 'mengingat' | 'memperhatikan',
    idx: number
  ) => {
    setDraft((prev) => ({
      ...prev,
      [field]: (prev[field] || []).filter((_, i) => i !== idx),
    }));
  };

  // BAB & Pasal helpers
  const addChapter = () => {
    setDraft((prev) => {
      const nextRoman = ROMAN_NUMERALS[prev.chapters.length] || String(prev.chapters.length + 1);
      const nextPasalNum =
        prev.chapters.reduce((acc, c) => acc + c.pasals.length, 0) + 1;
      const newBab: LegalChapterBlock = {
        id: `bab-${Date.now()}`,
        babNumber: nextRoman,
        babTitle: 'KETENTUAN BARU',
        pasals: [
          {
            id: `p-${Date.now()}`,
            pasalNumber: String(nextPasalNum),
            bodyText: '(1) ...',
          },
        ],
      };
      return { ...prev, chapters: [...prev.chapters, newBab] };
    });
  };

  const updateChapter = (babId: string, patch: Partial<LegalChapterBlock>) => {
    setDraft((prev) => ({
      ...prev,
      chapters: prev.chapters.map((c) => (c.id === babId ? { ...c, ...patch } : c)),
    }));
  };

  const removeChapter = (babId: string) => {
    setDraft((prev) => ({
      ...prev,
      chapters: prev.chapters.filter((c) => c.id !== babId),
    }));
  };

  const addPasal = (babId: string) => {
    setDraft((prev) => {
      const totalPasals = prev.chapters.reduce((acc, c) => acc + c.pasals.length, 0);
      const newPasal: LegalPasalItem = {
        id: `p-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        pasalNumber: String(totalPasals + 1),
        bodyText: '(1) ...',
      };
      return {
        ...prev,
        chapters: prev.chapters.map((c) =>
          c.id === babId ? { ...c, pasals: [...c.pasals, newPasal] } : c
        ),
      };
    });
  };

  const updatePasal = (
    babId: string,
    pasalId: string,
    patch: Partial<LegalPasalItem>
  ) => {
    setDraft((prev) => ({
      ...prev,
      chapters: prev.chapters.map((c) =>
        c.id === babId
          ? {
              ...c,
              pasals: c.pasals.map((p) => (p.id === pasalId ? { ...p, ...patch } : p)),
            }
          : c
      ),
    }));
  };

  const removePasal = (babId: string, pasalId: string) => {
    setDraft((prev) => ({
      ...prev,
      chapters: prev.chapters.map((c) =>
        c.id === babId
          ? { ...c, pasals: c.pasals.filter((p) => p.id !== pasalId) }
          : c
      ),
    }));
  };

  // Diktum helpers (SK Direktur)
  const addDictum = () => {
    setDraft((prev) => {
      const label =
        DIKTUM_ORDINALS[prev.dictums.length] || `DIKTUM ${prev.dictums.length + 1}`;
      const newDik: LegalDictumItem = {
        id: `dik-${Date.now()}`,
        label,
        bodyText: '...',
      };
      return { ...prev, dictums: [...prev.dictums, newDik] };
    });
  };

  const updateDictum = (id: string, patch: Partial<LegalDictumItem>) => {
    setDraft((prev) => ({
      ...prev,
      dictums: prev.dictums.map((d) => (d.id === id ? { ...d, ...patch } : d)),
    }));
  };

  const moveDictum = (idx: number, dir: -1 | 1) => {
    setDraft((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.dictums.length) return prev;
      const copy = [...prev.dictums];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return { ...prev, dictums: copy };
    });
  };

  const removeDictum = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      dictums: prev.dictums.filter((d) => d.id !== id),
    }));
  };

  // Lampiran helpers
  const addAttachment = () => {
    const newAtt: LegalAttachment = {
      id: `att-${Date.now()}`,
      headingTitle: 'DAFTAR LAMPIRAN RESMI',
      rows: [{ label: '1. Butir Pertama', value: 'Keterangan nilai / uraian' }],
    };
    setDraft((prev) => ({ ...prev, attachments: [...prev.attachments, newAtt] }));
  };

  const updateAttachment = (attId: string, patch: Partial<LegalAttachment>) => {
    setDraft((prev) => ({
      ...prev,
      attachments: prev.attachments.map((a) => (a.id === attId ? { ...a, ...patch } : a)),
    }));
  };

  const addAttachmentRow = (attId: string) => {
    setDraft((prev) => ({
      ...prev,
      attachments: prev.attachments.map((a) =>
        a.id === attId
          ? {
              ...a,
              rows: [
                ...a.rows,
                { label: `${a.rows.length + 1}. ...`, value: '...' },
              ],
            }
          : a
      ),
    }));
  };

  const updateAttachmentRow = (
    attId: string,
    rIdx: number,
    field: 'label' | 'value',
    val: string
  ) => {
    setDraft((prev) => ({
      ...prev,
      attachments: prev.attachments.map((a) =>
        a.id === attId
          ? {
              ...a,
              rows: a.rows.map((r, i) => (i === rIdx ? { ...r, [field]: val } : r)),
            }
          : a
      ),
    }));
  };

  const removeAttachmentRow = (attId: string, rIdx: number) => {
    setDraft((prev) => ({
      ...prev,
      attachments: prev.attachments.map((a) =>
        a.id === attId
          ? { ...a, rows: a.rows.filter((_, i) => i !== rIdx) }
          : a
      ),
    }));
  };

  const removeAttachment = (attId: string) => {
    setDraft((prev) => ({
      ...prev,
      attachments: prev.attachments.filter((a) => a.id !== attId),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!draft.titleSubject.trim()) {
      setErrorMsg('Judul / Pokok Materi Produk Hukum wajib diisi.');
      setActiveTab('kop');
      return;
    }
    if (draft.structureMode !== 'TEKS_ASLI' && !draft.numberLineDisplay.trim()) {
      setErrorMsg('Nomor Naskah wajib diisi untuk format Bab/Pasal atau Diktum.');
      setActiveTab('kop');
      return;
    }
    if (draft.structureMode === 'TEKS_ASLI' && !(draft.convertedPlainText || '').trim()) {
      setErrorMsg('Isi teks dokumen tidak boleh kosong.');
      setActiveTab('batang');
      return;
    }

    setIsSaving(true);
    try {
      const cleaned: LegalProductDocument = {
        ...draft,
        docNumber: draft.docNumber.trim() || '-',
        menimbang:
          draft.structureMode === 'TEKS_ASLI'
            ? []
            : draft.menimbang.map((x) => x.trim()).filter(Boolean),
        mengingat:
          draft.structureMode === 'TEKS_ASLI'
            ? []
            : draft.mengingat.map((x) => x.trim()).filter(Boolean),
        memperhatikan:
          draft.structureMode === 'TEKS_ASLI'
            ? []
            : (draft.memperhatikan || []).map((x) => x.trim()).filter(Boolean),
        updatedAt: new Date().toISOString(),
        ...(draft.status === 'Berlaku / Disahkan' && !draft.approvedAt
          ? { approvedAt: new Date().toISOString() }
          : {}),
      };
      await onSave(cleaned);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan produk hukum.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const tabsList =
    draft.structureMode === 'TEKS_ASLI'
      ? [
          { id: 'kop' as const, label: '1. Hirarki, Judul & Status', icon: FileText },
          { id: 'batang' as const, label: '2. Isi Teks Asli (Tanpa Pasal)', icon: BookOpen },
          { id: 'lampiran' as const, label: '3. Pratinjau Dokumen Teks', icon: Eye },
        ]
      : [
          { id: 'kop' as const, label: '1. Kop, Judul & Status', icon: FileText },
          { id: 'konsiderans' as const, label: '2. Menimbang & Mengingat', icon: ListChecks },
          {
            id: 'batang' as const,
            label:
              draft.structureMode === 'BAB_PASAL'
                ? `3. Bab & Pasal (${draft.chapters.length} Bab)`
                : `3. Diktum Keputusan (${draft.dictums.length})`,
            icon: BookOpen,
          },
          {
            id: 'lampiran' as const,
            label: '4. Penetapan, Lampiran & Pratinjau',
            icon: Eye,
          },
        ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl shadow-2xl w-full max-w-6xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50/70">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-700">
              Tata Naskah &amp; Hirarki Produk Hukum
            </div>
            <h3 className="text-base font-bold text-slate-900 truncate">
              {isNew
                ? 'Buat Produk Hukum Baru'
                : `Sunting: ${draft.titleSubject}`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 py-2 border-b border-slate-200 bg-white flex flex-wrap items-center gap-1.5">
          {tabsList.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <div className="mx-5 mt-3 px-3.5 py-2 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium flex items-center justify-between">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)}>
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto flex flex-col">
          <div className="p-5 flex-1 space-y-5 text-xs">
            {activeTab === 'kop' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Hirarki / Penggolongan Produk Hukum *
                  </label>
                  <select
                    value={draft.category}
                    onChange={(e) =>
                      handleCategoryChange(e.target.value as LegalProductCategory)
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold bg-white"
                  >
                    {LEGAL_PRODUCT_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.order}. {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Format Struktur Dokumen
                  </label>
                  <select
                    value={draft.structureMode}
                    onChange={(e) =>
                      handleStructureModeChange(e.target.value as LegalStructureMode)
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold bg-white"
                  >
                    <option value="TEKS_ASLI">
                      Teks Asli / Pedoman (Sesuai Margin Tanpa Pasal)
                    </option>
                    <option value="BAB_PASAL">
                      BAB &amp; Pasal (UU / PP / Perda / Perdir)
                    </option>
                    <option value="DIKTUM">
                      Diktum KESATU, KEDUA, dst. (SK Direktur / Instruksi)
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Status Publikasi *
                  </label>
                  <select
                    value={draft.status}
                    onChange={(e) =>
                      setDraft({ ...draft, status: e.target.value as LegalProductStatus })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold bg-white"
                  >
                    <option value="Draft">Draft (Hanya Superuser)</option>
                    <option value="Review">Review / Pembahasan</option>
                    <option value="Berlaku / Disahkan">
                      Berlaku / Disahkan (Terlihat oleh Semua Pengguna & Karyawan)
                    </option>
                    <option value="Dicabut / Diarsipkan">Dicabut / Diarsipkan</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tanggal Efektif Berlaku
                  </label>
                  <input
                    type="date"
                    value={draft.effectiveDate || ''}
                    onChange={(e) =>
                      setDraft({ ...draft, effectiveDate: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>

                {/* Kop Surat */}
                <div className="md:col-span-2 border-t border-slate-200 pt-3">
                  <div className="font-bold text-slate-900 mb-2">
                    Identitas Kop Surat Resmi (Format Perumda Tirta Saiyo)
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        Kop Baris 1 (Pemda)
                      </label>
                      <input
                        type="text"
                        value={draft.kopLine1}
                        onChange={(e) => setDraft({ ...draft, kopLine1: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        Kop Baris 2 (Nama Perusahaan)
                      </label>
                      <input
                        type="text"
                        value={draft.kopLine2}
                        onChange={(e) => setDraft({ ...draft, kopLine2: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        Alamat, Telepon & Fax Kop
                      </label>
                      <input
                        type="text"
                        value={draft.kopAddress}
                        onChange={(e) =>
                          setDraft({ ...draft, kopAddress: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-600 mb-1">
                        Kota Kop
                      </label>
                      <input
                        type="text"
                        value={draft.kopCity}
                        onChange={(e) => setDraft({ ...draft, kopCity: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>
                </div>

                {/* Judul Naskah */}
                <div className="md:col-span-2 border-t border-slate-200 pt-3 grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tajuk Naskah (Baris 1)
                    </label>
                    <input
                      type="text"
                      value={draft.documentHeading}
                      onChange={(e) =>
                        setDraft({ ...draft, documentHeading: e.target.value })
                      }
                      placeholder="PERATURAN DIREKTUR / KEPUTUSAN DIREKTUR"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg uppercase font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nomor Dokumen (Singkat)
                    </label>
                    <input
                      type="text"
                      value={draft.docNumber}
                      onChange={(e) => setDraft({ ...draft, docNumber: e.target.value })}
                      placeholder="01 atau 012/KPTS-DIR/..."
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Tahun Terbit
                    </label>
                    <input
                      type="number"
                      value={draft.year}
                      onChange={(e) =>
                        setDraft({ ...draft, year: Number(e.target.value) || 2026 })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Baris Penomoran Lengkap {draft.structureMode !== 'TEKS_ASLI' ? '*' : '(Opsional)'}
                    </label>
                    <input
                      type="text"
                      required={draft.structureMode !== 'TEKS_ASLI'}
                      value={draft.numberLineDisplay}
                      onChange={(e) =>
                        setDraft({ ...draft, numberLineDisplay: e.target.value })
                      }
                      placeholder="NOMOR  01  TAHUN  2023"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono font-bold"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Instansi di Bawah Tajuk
                    </label>
                    <input
                      type="text"
                      value={draft.institutionTitleLine}
                      onChange={(e) =>
                        setDraft({ ...draft, institutionTitleLine: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg uppercase"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <label className="block font-semibold text-slate-700 mb-1">
                      TENTANG (Judul Pokok Produk Hukum) *
                    </label>
                    <input
                      type="text"
                      required
                      value={draft.titleSubject}
                      onChange={(e) =>
                        setDraft({ ...draft, titleSubject: e.target.value })
                      }
                      placeholder="Contoh: KEPEGAWAIAN"
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg font-bold uppercase"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">
                      Jabatan Penetap (sebelum Menimbang)
                    </label>
                    <input
                      type="text"
                      value={draft.enactingOfficerHeading}
                      onChange={(e) =>
                        setDraft({ ...draft, enactingOfficerHeading: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg uppercase"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Ringkasan Pencarian
                    </label>
                    <input
                      type="text"
                      value={draft.summaryNote}
                      onChange={(e) =>
                        setDraft({ ...draft, summaryNote: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'konsiderans' && (
              <div className="space-y-5">
                {/* Menimbang */}
                <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-900">Menimbang (Huruf a, b, c...)</div>
                      <div className="text-[11px] text-slate-500">
                        Awali uraian dengan kata "bahwa ..." dan akhiri titik koma (;).
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => addArrayItem('menimbang')}
                      className="px-2.5 py-1.5 bg-slate-900 text-white rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Poin
                    </button>
                  </div>
                  {draft.menimbang.map((item, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="pt-2 font-mono font-bold text-slate-500 w-5">
                        {String.fromCharCode(97 + idx)}.
                      </span>
                      <textarea
                        rows={2}
                        value={item}
                        onChange={(e) => updateArrayField('menimbang', idx, e.target.value)}
                        onPaste={(e) =>
                          tryPasteClipboardTable(
                            e,
                            item,
                            draft.menimbangTables || [],
                            (nextText, nextTables) => {
                              setDraft((prev) => {
                                const list = [...prev.menimbang];
                                list[idx] = nextText;
                                return { ...prev, menimbang: list, menimbangTables: nextTables };
                              });
                            }
                          )
                        }
                        className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => removeArrayItem('menimbang', idx)}
                        className="p-1.5 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  <LegalPasalTablesEditor
                    tables={draft.menimbangTables || []}
                    contextLabel="Menimbang"
                    onChange={(nextTables) =>
                      setDraft((prev) => ({ ...prev, menimbangTables: nextTables }))
                    }
                    onInsertTokenInText={(token) =>
                      insertTokenIntoArrayField('menimbang', token)
                    }
                  />
                </div>

                {/* Mengingat */}
                <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-900">Mengingat (Angka 1, 2, 3...)</div>
                      <div className="text-[11px] text-slate-500">
                        Cantumkan landasan hukum secara hierarkis (UU, PP, Permendagri, Perda, Perdir terkait).
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => addArrayItem('mengingat')}
                      className="px-2.5 py-1.5 bg-slate-900 text-white rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Landasan
                    </button>
                  </div>
                  {draft.mengingat.map((item, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="pt-2 font-mono font-bold text-slate-500 w-5">
                        {idx + 1}.
                      </span>
                      <textarea
                        rows={2}
                        value={item}
                        onChange={(e) => updateArrayField('mengingat', idx, e.target.value)}
                        onPaste={(e) =>
                          tryPasteClipboardTable(
                            e,
                            item,
                            draft.mengingatTables || [],
                            (nextText, nextTables) => {
                              setDraft((prev) => {
                                const list = [...prev.mengingat];
                                list[idx] = nextText;
                                return { ...prev, mengingat: list, mengingatTables: nextTables };
                              });
                            }
                          )
                        }
                        className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => removeArrayItem('mengingat', idx)}
                        className="p-1.5 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  <LegalPasalTablesEditor
                    tables={draft.mengingatTables || []}
                    contextLabel="Mengingat"
                    onChange={(nextTables) =>
                      setDraft((prev) => ({ ...prev, mengingatTables: nextTables }))
                    }
                    onInsertTokenInText={(token) =>
                      insertTokenIntoArrayField('mengingat', token)
                    }
                  />
                </div>

                {/* Memperhatikan */}
                <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/40 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-900">
                        Memperhatikan (Opsional — Lazim pada SK Direktur)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => addArrayItem('memperhatikan')}
                      className="px-2.5 py-1.5 border border-slate-300 bg-white text-slate-800 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah
                    </button>
                  </div>
                  {(draft.memperhatikan || []).map((item, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="pt-2 font-mono font-bold text-slate-500 w-5">
                        {idx + 1}.
                      </span>
                      <textarea
                        rows={2}
                        value={item}
                        onChange={(e) =>
                          updateArrayField('memperhatikan', idx, e.target.value)
                        }
                        onPaste={(e) =>
                          tryPasteClipboardTable(
                            e,
                            item,
                            draft.memperhatikanTables || [],
                            (nextText, nextTables) => {
                              setDraft((prev) => {
                                const list = [...(prev.memperhatikan || [])];
                                list[idx] = nextText;
                                return {
                                  ...prev,
                                  memperhatikan: list,
                                  memperhatikanTables: nextTables,
                                };
                              });
                            }
                          )
                        }
                        className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => removeArrayItem('memperhatikan', idx)}
                        className="p-1.5 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  <LegalPasalTablesEditor
                    tables={draft.memperhatikanTables || []}
                    contextLabel="Memperhatikan"
                    onChange={(nextTables) =>
                      setDraft((prev) => ({ ...prev, memperhatikanTables: nextTables }))
                    }
                    onInsertTokenInText={(token) =>
                      insertTokenIntoArrayField('memperhatikan', token)
                    }
                  />
                </div>

                {/* Diktum Menetapkan */}
                <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/40 space-y-2.5">
                  <label className="block font-bold text-slate-800">
                    Rumusan Kalimat &quot;Menetapkan :&quot;
                  </label>
                  <textarea
                    rows={2}
                    value={draft.menetapkanText}
                    onChange={(e) =>
                      setDraft({ ...draft, menetapkanText: e.target.value })
                    }
                    onPaste={(e) =>
                      tryPasteClipboardTable(
                        e,
                        draft.menetapkanText || '',
                        draft.menetapkanTables || [],
                        (nextText, nextTables) =>
                          setDraft((prev) => ({
                            ...prev,
                            menetapkanText: nextText,
                            menetapkanTables: nextTables,
                          }))
                      )
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white uppercase font-semibold text-xs"
                  />
                  <LegalPasalTablesEditor
                    tables={draft.menetapkanTables || []}
                    contextLabel="Menetapkan"
                    onChange={(nextTables) =>
                      setDraft((prev) => ({ ...prev, menetapkanTables: nextTables }))
                    }
                    onInsertTokenInText={(token) => {
                      if ((draft.menetapkanText || '').includes(token)) return;
                      const trimmed = (draft.menetapkanText || '').trimEnd();
                      setDraft((prev) => ({
                        ...prev,
                        menetapkanText: trimmed ? `${trimmed}\n${token}` : token,
                      }));
                    }}
                  />
                </div>
              </div>
            )}

            {activeTab === 'batang' && draft.structureMode === 'BAB_PASAL' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">
                      Susunan BAB & Pasal (Format Peraturan Direktur)
                    </div>
                          <div className="text-[11px] text-slate-500">
                            Gunakan awalan baris "(1)", "a.", atau "1." agar indentasi naskah otomatis rapi seperti PDF resmi. Anda juga bisa menambah tabel atau langsung tempel (Ctrl+V) tabel dari MS Word/Excel.
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={addChapter}
                          className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <Plus className="w-4 h-4" /> Tambah BAB
                        </button>
                      </div>

                      {draft.chapters.map((bab) => (
                        <div
                          key={bab.id}
                          className="border border-slate-300 rounded-xl overflow-hidden bg-white"
                        >
                          <div className="p-3.5 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                            <div className="sm:col-span-2">
                              <label className="block text-[10px] font-bold text-slate-500">
                                BAB Ke-
                              </label>
                              <input
                                type="text"
                                value={bab.babNumber}
                                onChange={(e) =>
                                  updateChapter(bab.id, { babNumber: e.target.value })
                                }
                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-bold uppercase"
                              />
                            </div>
                            <div className="sm:col-span-5">
                              <label className="block text-[10px] font-bold text-slate-500">
                                Judul BAB
                              </label>
                              <input
                                type="text"
                                value={bab.babTitle}
                                onChange={(e) =>
                                  updateChapter(bab.id, { babTitle: e.target.value })
                                }
                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white font-bold uppercase"
                              />
                            </div>
                            <div className="sm:col-span-4">
                              <label className="block text-[10px] font-bold text-slate-500">
                                Bagian (Opsional)
                              </label>
                              <input
                                type="text"
                                value={bab.bagianLabel || ''}
                                onChange={(e) =>
                                  updateChapter(bab.id, { bagianLabel: e.target.value })
                                }
                                placeholder="Bagian Kesatu - ..."
                                className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                              />
                            </div>
                            <div className="sm:col-span-1 flex justify-end pt-3">
                              <button
                                type="button"
                                onClick={() => removeChapter(bab.id)}
                                className="p-1.5 text-slate-400 hover:text-rose-600"
                                title="Hapus BAB"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <div className="p-3.5 space-y-3">
                            {bab.pasals.map((pasal) => (
                              <div
                                key={pasal.id}
                                className="border border-slate-200 rounded-lg p-3 bg-slate-50/40 space-y-2"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-slate-700">Pasal</span>
                                    <input
                                      type="text"
                                      value={pasal.pasalNumber}
                                      onChange={(e) =>
                                        updatePasal(bab.id, pasal.id, {
                                          pasalNumber: e.target.value,
                                        })
                                      }
                                      className="w-16 px-2 py-1 border border-slate-300 rounded bg-white font-bold text-center"
                                    />
                                    <input
                                      type="text"
                                      value={pasal.pasalTitle || ''}
                                      onChange={(e) =>
                                        updatePasal(bab.id, pasal.id, {
                                          pasalTitle: e.target.value,
                                        })
                                      }
                                      placeholder="Subjudul Pasal (opsional)..."
                                      className="px-2 py-1 border border-slate-200 rounded bg-white text-xs w-56"
                                    />
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => removePasal(bab.id, pasal.id)}
                                    className="p-1 text-slate-400 hover:text-rose-600"
                                    title="Hapus Pasal"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <textarea
                                  rows={4}
                                  value={pasal.bodyText}
                                  onChange={(e) =>
                                    updatePasal(bab.id, pasal.id, { bodyText: e.target.value })
                                  }
                                  onPaste={(e) => {
                                    const html = e.clipboardData?.getData('text/html') || '';
                                    const plain = e.clipboardData?.getData('text/plain') || '';
                                    if (
                                      html.includes('<table') ||
                                      (plain.includes('\n') && plain.includes('\t'))
                                    ) {
                                      const parsedTbl = parseClipboardTableData(html, plain);
                                      if (parsedTbl) {
                                        e.preventDefault();
                                        const currentTables = pasal.tables || [];
                                        const token = `[[TABEL_${currentTables.length + 1}]]`;
                                        const el = e.currentTarget;
                                        const start = el.selectionStart ?? pasal.bodyText.length;
                                        const end = el.selectionEnd ?? pasal.bodyText.length;
                                        const prefix = pasal.bodyText.slice(0, start).trimEnd();
                                        const suffix = pasal.bodyText.slice(end).trimStart();
                                        const nextBody = [prefix, token, suffix]
                                          .filter(Boolean)
                                          .join('\n');
                                        updatePasal(bab.id, pasal.id, {
                                          bodyText: nextBody,
                                          tables: [
                                            ...currentTables,
                                            {
                                              id: `tbl-${Date.now()}-${Math.random()
                                                .toString(36)
                                                .slice(2, 6)}`,
                                              caption: '',
                                              placement: 'after_text',
                                              headers: parsedTbl.headers,
                                              rows: parsedTbl.rows,
                                            },
                                          ],
                                        });
                                      }
                                    }
                                  }}
                                  placeholder="(1) Ketentuan ayat pertama...&#10;a. poin huruf a...&#10;b. poin huruf b..."
                                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs leading-relaxed"
                                />
                                <LegalPasalTablesEditor
                                  tables={pasal.tables || []}
                                  contextLabel={`Pasal ${pasal.pasalNumber}`}
                                  onChange={(nextTables) =>
                                    updatePasal(bab.id, pasal.id, { tables: nextTables })
                                  }
                                  onInsertTokenInText={(token) => {
                                    if (pasal.bodyText.includes(token)) return;
                                    const trimmed = pasal.bodyText.trimEnd();
                                    updatePasal(bab.id, pasal.id, {
                                      bodyText: trimmed ? `${trimmed}\n${token}` : token,
                                    });
                                  }}
                                />
                              </div>
                            ))}

                      <button
                        type="button"
                        onClick={() => addPasal(bab.id)}
                        className="px-3 py-1.5 border border-dashed border-teal-400 text-teal-800 bg-teal-50/60 hover:bg-teal-50 rounded-lg text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Tambah Pasal di BAB {bab.babNumber}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'batang' && draft.structureMode === 'DIKTUM' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900">
                      Diktum Keputusan (KESATU, KEDUA, KETIGA, ...)
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Digunakan pada Keputusan Direktur (SK Direktur), Instruksi Direktur, dan Surat Edaran.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={addDictum}
                    className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Tambah Diktum
                  </button>
                </div>

                {draft.dictums.map((dik, idx) => (
                  <div
                    key={dik.id}
                    className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/40 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={dik.label}
                          onChange={(e) =>
                            updateDictum(dik.id, { label: e.target.value })
                          }
                          className="w-36 px-2.5 py-1 border border-slate-300 rounded bg-white font-bold uppercase"
                        />
                        <input
                          type="text"
                          value={dik.title || ''}
                          onChange={(e) =>
                            updateDictum(dik.id, { title: e.target.value })
                          }
                          placeholder="Judul singkat diktum (opsional)..."
                          className="w-64 px-2.5 py-1 border border-slate-200 rounded bg-white"
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveDictum(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 rounded hover:bg-slate-200 disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveDictum(idx, 1)}
                          disabled={idx === draft.dictums.length - 1}
                          className="p-1 rounded hover:bg-slate-200 disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeDictum(dik.id)}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={3}
                      value={dik.bodyText}
                      onChange={(e) =>
                        updateDictum(dik.id, { bodyText: e.target.value })
                      }
                      onPaste={(e) =>
                        tryPasteClipboardTable(
                          e,
                          dik.bodyText,
                          dik.tables || [],
                          (nextText, nextTables) =>
                            updateDictum(dik.id, { bodyText: nextText, tables: nextTables })
                        )
                      }
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs"
                    />
                    <LegalPasalTablesEditor
                      tables={dik.tables || []}
                      contextLabel={dik.label}
                      onChange={(nextTables) =>
                        updateDictum(dik.id, { tables: nextTables })
                      }
                      onInsertTokenInText={(token) => {
                        if (dik.bodyText.includes(token)) return;
                        const trimmed = dik.bodyText.trimEnd();
                        updateDictum(dik.id, {
                          bodyText: trimmed ? `${trimmed}\n${token}` : token,
                        });
                      }}
                    />
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'batang' && draft.structureMode === 'TEKS_ASLI' && (
              <div className="space-y-3">
                <div>
                  <div className="font-bold text-slate-900">
                    Naskah Teks Asli Sesuai Margin (Tanpa Penambahan Pasal)
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Spasi indentasi, margin baris, dan susunan paragraf dipertahankan persis seperti dokumen sumber. Anda juga dapat menambahkan atau menempel (Ctrl+V) tabel Word/Excel.
                  </div>
                </div>
                <textarea
                  rows={18}
                  value={draft.convertedPlainText || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, convertedPlainText: e.target.value })
                  }
                  onPaste={(e) =>
                    tryPasteClipboardTable(
                      e,
                      draft.convertedPlainText || '',
                      draft.plainTextTables || [],
                      (nextText, nextTables) =>
                        setDraft((prev) => ({
                          ...prev,
                          convertedPlainText: nextText,
                          plainTextTables: nextTables,
                        }))
                    )
                  }
                  className="w-full px-3.5 py-3 border border-slate-300 rounded-xl bg-slate-50/40 font-mono text-xs leading-relaxed text-slate-900"
                />
                <LegalPasalTablesEditor
                  tables={draft.plainTextTables || []}
                  contextLabel="Naskah Teks Asli"
                  onChange={(nextTables) =>
                    setDraft((prev) => ({ ...prev, plainTextTables: nextTables }))
                  }
                  onInsertTokenInText={(token) => {
                    const current = draft.convertedPlainText || '';
                    if (current.includes(token)) return;
                    const trimmed = current.trimEnd();
                    setDraft((prev) => ({
                      ...prev,
                      convertedPlainText: trimmed ? `${trimmed}\n${token}` : token,
                    }));
                  }}
                />
              </div>
            )}

            {activeTab === 'lampiran' && (
              <div className="space-y-5">
                {/* Penetapan & Penandatangan */}
                <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/40 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Ditetapkan di
                    </label>
                    <input
                      type="text"
                      value={draft.closingLocation}
                      onChange={(e) =>
                        setDraft({ ...draft, closingLocation: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Pada Tanggal
                    </label>
                    <input
                      type="text"
                      value={draft.closingDateText}
                      onChange={(e) =>
                        setDraft({ ...draft, closingDateText: e.target.value })
                      }
                      placeholder="April 2023 atau 12 Januari 2026"
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Jabatan Penandatangan
                    </label>
                    <input
                      type="text"
                      value={draft.signerPositionLabel}
                      onChange={(e) =>
                        setDraft({ ...draft, signerPositionLabel: e.target.value })
                      }
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white uppercase"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Nama Pejabat Penandatangan
                    </label>
                    <input
                      type="text"
                      value={draft.signerName}
                      onChange={(e) => setDraft({ ...draft, signerName: e.target.value })}
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white uppercase font-semibold"
                    />
                  </div>
                </div>

                {/* Kelola Lampiran */}
                <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-bold text-slate-900">
                      <Paperclip className="w-4 h-4 text-teal-700" />
                      Lampiran Naskah ({draft.attachments.length})
                    </div>
                    <button
                      type="button"
                      onClick={addAttachment}
                      className="px-3 py-1.5 bg-slate-900 text-white rounded-lg text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Lampiran
                    </button>
                  </div>

                  {draft.attachments.map((att, aIdx) => (
                    <div
                      key={att.id}
                      className="border border-slate-200 rounded-lg p-3.5 bg-slate-50/50 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={att.headingTitle}
                          onChange={(e) =>
                            updateAttachment(att.id, { headingTitle: e.target.value })
                          }
                          placeholder={`Judul Lampiran ${aIdx + 1}`}
                          className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded bg-white font-bold uppercase"
                        />
                        <button
                          type="button"
                          onClick={() => removeAttachment(att.id)}
                          className="p-1.5 text-slate-400 hover:text-rose-600"
                          title="Hapus Lampiran"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Catatan Pengantar Lampiran (Opsional)
                        </label>
                        <input
                          type="text"
                          value={att.introNote || ''}
                          onChange={(e) =>
                            updateAttachment(att.id, { introNote: e.target.value })
                          }
                          placeholder="Pengantar singkat sebelum daftar / tabel lampiran..."
                          className="w-full px-2.5 py-1.5 border border-slate-300 rounded bg-white text-xs"
                        />
                      </div>

                      <div className="space-y-1.5">
                        {att.rows.map((row, rIdx) => (
                          <div key={rIdx} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={row.label}
                              onChange={(e) =>
                                updateAttachmentRow(att.id, rIdx, 'label', e.target.value)
                              }
                              placeholder="1. Pangkat / Jabatan"
                              className="w-64 px-2 py-1 border border-slate-300 rounded bg-white"
                            />
                            <span className="text-slate-500 font-bold">:</span>
                            <input
                              type="text"
                              value={row.value}
                              onChange={(e) =>
                                updateAttachmentRow(att.id, rIdx, 'value', e.target.value)
                              }
                              placeholder="Golongan / Uraian"
                              className="flex-1 px-2 py-1 border border-slate-300 rounded bg-white"
                            />
                            <button
                              type="button"
                              onClick={() => removeAttachmentRow(att.id, rIdx)}
                              className="p-1 text-slate-400 hover:text-rose-600"
                              title="Hapus Baris"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() => addAttachmentRow(att.id)}
                          className="text-[11px] font-semibold text-teal-700 hover:underline"
                        >
                          + Tambah Baris Lampiran
                        </button>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Uraian / Teks Bebas Lampiran (Opsional — mendukung Ctrl+V tabel Word/Excel &amp; penanda [[TABEL_1]])
                        </label>
                        <textarea
                          rows={3}
                          value={att.freeBodyText || ''}
                          onChange={(e) =>
                            updateAttachment(att.id, { freeBodyText: e.target.value })
                          }
                          onPaste={(e) =>
                            tryPasteClipboardTable(
                              e,
                              att.freeBodyText || '',
                              att.tables || [],
                              (nextText, nextTables) =>
                                updateAttachment(att.id, {
                                  freeBodyText: nextText,
                                  tables: nextTables,
                                })
                            )
                          }
                          placeholder="Tambahkan penjelasan, ketentuan teknis, atau tempel tabel Word/Excel langsung di sini..."
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs leading-relaxed"
                        />
                      </div>

                      <LegalPasalTablesEditor
                        tables={att.tables || []}
                        contextLabel={`Lampiran ${aIdx + 1}`}
                        onChange={(nextTables) =>
                          updateAttachment(att.id, { tables: nextTables })
                        }
                        onInsertTokenInText={(token) => {
                          const current = att.freeBodyText || '';
                          if (current.includes(token)) return;
                          const trimmed = current.trimEnd();
                          updateAttachment(att.id, {
                            freeBodyText: trimmed ? `${trimmed}\n${token}` : token,
                          });
                        }}
                      />
                    </div>
                  ))}
                </div>

                {/* Pratinjau Output Resmi */}
                <div className="border-t border-slate-200 pt-4">
                  <div className="font-bold text-slate-900 mb-3">
                    Pratinjau Output Resmi Naskah Hukum
                  </div>
                  <LegalProductDocumentView docItem={draft} />
                </div>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Save className="w-4 h-4" />
              {isSaving ? 'Menyimpan...' : 'Simpan Produk Hukum'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
