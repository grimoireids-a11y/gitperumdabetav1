import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import {
  BookOpen,
  CheckCircle2,
  Copy,
  Edit3,
  FolderKanban,
  Lock,
  Plus,
  Printer,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { SOPDocument, SOPGroup, SOPStatus } from '../../types/sop';
import {
  createBlankSopDraft,
  deleteSopDocument,
  duplicateSopDocument,
  saveSopDocument,
  seedOfficialSopPresets,
  SOP_GROUPS,
  updateSopStatus,
} from '../../lib/sopEngine';
import { SOPPermenpanView } from './SOPPermenpanView';
import { SOPBuilderModal } from './SOPBuilderModal';
import { DocumentPrintPreviewModal } from '../common/DocumentPrintPreviewModal';

export const SOPManagementModule: React.FC = () => {
  const { userProfile } = useAuth();
  const canManageSop =
    userProfile?.role === 'KEPALA_SPI' || userProfile?.role === 'ADMIN_SISTEM';
  const actorName = userProfile?.displayName || 'Pengguna';
  const actorRole = userProfile?.role || 'VIEWER';

  const [sopList, setSopList] = useState<SOPDocument[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedGroup, setSelectedGroup] = useState<'ALL' | SOPGroup>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<'ALL' | SOPStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSopId, setSelectedSopId] = useState<string | null>(null);

  const [builderState, setBuilderState] = useState<{
    isOpen: boolean;
    isNew: boolean;
    sop: SOPDocument | null;
  }>({ isOpen: false, isNew: false, sop: null });

  const [confirmDeleteSop, setConfirmDeleteSop] = useState<SOPDocument | null>(null);
  const [printSop, setPrintSop] = useState<SOPDocument | null>(null);
  const [isSeeding, setIsSeeding] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, 'sop_documents'),
      (snap) => {
        const docs = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SOPDocument, 'id'>),
        })) as SOPDocument[];
        docs.sort((a, b) => a.sopNumber.localeCompare(b.sopNumber));
        setSopList(docs);
        setIsLoading(false);
      },
      (err) => {
        console.error('Failed to subscribe sop_documents:', err);
        setIsLoading(false);
      }
    );
    return () => unsub();
  }, []);

  // Role-based visibility: non-admin/non-Kepala SPI only view published SOPs
  const roleVisibleSops = useMemo(() => {
    if (canManageSop) return sopList;
    return sopList.filter((s) => s.status === 'Berlaku / Disahkan');
  }, [sopList, canManageSop]);

  const countsByGroup = useMemo(() => {
    const map = new Map<SOPGroup, number>();
    SOP_GROUPS.forEach((g) => map.set(g.id, 0));
    roleVisibleSops.forEach((s) => {
      map.set(s.group, (map.get(s.group) || 0) + 1);
    });
    return map;
  }, [roleVisibleSops]);

  const filteredSops = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return roleVisibleSops.filter((sop) => {
      if (selectedGroup !== 'ALL' && sop.group !== selectedGroup) return false;
      if (canManageSop && selectedStatus !== 'ALL' && sop.status !== selectedStatus) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        sop.sopNumber,
        sop.title,
        sop.group,
        sop.ownerUnit,
        sop.summaryObjective,
        ...(sop.legalBasis || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [roleVisibleSops, selectedGroup, selectedStatus, searchQuery, canManageSop]);

  const activeSop = useMemo(() => {
    if (selectedSopId) {
      const found = filteredSops.find((s) => s.id === selectedSopId);
      if (found) return found;
    }
    return filteredSops[0] || null;
  }, [filteredSops, selectedSopId]);

  const showToast = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => {
      setFeedback((curr) => (curr?.text === text ? null : curr));
    }, 5000);
  };

  const handleCreateNew = (groupOverride?: SOPGroup) => {
    if (!canManageSop) return;
    const targetGroup: SOPGroup =
      groupOverride || (selectedGroup !== 'ALL' ? selectedGroup : 'SOP SATUAN PENGAWAS INTERN');
    const groupCount = sopList.filter((s) => s.group === targetGroup).length;
    const draft = createBlankSopDraft(targetGroup, actorName, actorRole, groupCount);
    setBuilderState({ isOpen: true, isNew: true, sop: draft });
  };

  const handleEditSop = (sop: SOPDocument) => {
    if (!canManageSop) return;
    setBuilderState({ isOpen: true, isNew: false, sop });
  };

  const handleSaveSop = async (docData: SOPDocument) => {
    await saveSopDocument(docData);
    setSelectedSopId(docData.id);
    setBuilderState({ isOpen: false, isNew: false, sop: null });
    showToast('success', `Dokumen ${docData.sopNumber} berhasil disimpan.`);
  };

  const handleSeedPresets = async () => {
    if (!canManageSop || isSeeding) return;
    setIsSeeding(true);
    try {
      const res = await seedOfficialSopPresets(actorName);
      if (res.created > 0) {
        showToast(
          'success',
          `${res.created} contoh SOP standar PermenPAN-RB 35/2012 untuk seluruh 6 kelompok berhasil dimuat.`
        );
      } else {
        showToast('success', 'Seluruh 6 template SOP standar sudah tersedia di database.');
      }
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Gagal memuat paket template SOP.'
      );
    } finally {
      setIsSeeding(false);
    }
  };

  const handleTogglePublish = async (sop: SOPDocument, nextStatus: SOPStatus) => {
    if (!canManageSop) return;
    try {
      await updateSopStatus(sop, nextStatus, actorName);
      showToast('success', `Status ${sop.sopNumber} diperbarui menjadi "${nextStatus}".`);
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Gagal memperbarui status SOP.'
      );
    }
  };

  const handleDuplicate = async (sop: SOPDocument) => {
    if (!canManageSop) return;
    try {
      const groupCount = sopList.filter((s) => s.group === sop.group).length;
      const cloned = await duplicateSopDocument(sop, actorName, actorRole, groupCount);
      setSelectedSopId(cloned.id);
      showToast('success', `Salinan SOP dibuat dengan nomor ${cloned.sopNumber}.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal menduplikasi SOP.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!canManageSop || !confirmDeleteSop) return;
    try {
      const deletedNum = confirmDeleteSop.sopNumber;
      await deleteSopDocument(confirmDeleteSop.id);
      if (selectedSopId === confirmDeleteSop.id) {
        setSelectedSopId(null);
      }
      setConfirmDeleteSop(null);
      showToast('success', `Dokumen ${deletedNum} telah dihapus.`);
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Gagal menghapus dokumen SOP.');
    }
  };

  const getStatusClass = (status: SOPStatus) => {
    switch (status) {
      case 'Berlaku / Disahkan':
        return 'text-emerald-700';
      case 'Review Kepala SPI':
        return 'text-amber-700';
      case 'Draft':
        return 'text-slate-600';
      case 'Diarsipkan':
        return 'text-rose-700';
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-teal-700 uppercase tracking-wider">
            <BookOpen className="w-4 h-4" />
            Standar PermenPAN-RB Nomor 35 Tahun 2012
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            {canManageSop
              ? 'Penyusunan & Repositori SOP Terpadu (6 Kelompok)'
              : 'Direktori Resmi SOP Perusahaan (6 Kelompok)'}
          </h2>
          <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
            {canManageSop
              ? 'Kelola dokumen Standar Operasional Prosedur lengkap dengan Identitas Baku, 6 Unsur Kualifikasi, Flowchart Swimlane 5 Simbol, dan Mutu Baku. Hanya Kepala SPI & Admin Sistem yang memiliki hak buat/sunting.'
              : 'Pusat akses Standar Operasional Prosedur (SOP) resmi yang telah disahkan dan berlaku pada seluruh unit kerja Perumda Air Minum Tirta Saiyo.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {canManageSop ? (
            <>
              <button
                type="button"
                onClick={handleSeedPresets}
                disabled={isSeeding}
                className="px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-teal-700" />
                {isSeeding ? 'Memuat...' : 'Muat 6 Contoh SOP Resmi'}
              </button>
              <button
                type="button"
                onClick={() => handleCreateNew()}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Buat SOP Baru
              </button>
            </>
          ) : (
            <div className="px-3 py-2 border border-slate-200 bg-slate-50 rounded-lg text-xs text-slate-600 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <Lock className="w-3.5 h-3.5 text-slate-500" />
              Mode Baca Resmi (Penyusunan khusus Kepala SPI & Superadmin)
            </div>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center justify-between ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold underline ml-4"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 6 Kelompok SOP Wajib Directory */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        {SOP_GROUPS.map((grp) => {
          const isSelected = selectedGroup === grp.id;
          const count = countsByGroup.get(grp.id) || 0;
          return (
            <button
              key={grp.id}
              type="button"
              onClick={() =>
                setSelectedGroup((curr) => (curr === grp.id ? 'ALL' : grp.id))
              }
              className={`text-left border rounded-xl p-3.5 transition-colors flex flex-col justify-between gap-2 ${
                isSelected
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-white border-slate-200 hover:border-slate-300 text-slate-900'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span
                  className={`text-[10px] font-mono font-bold ${
                    isSelected ? 'text-teal-300' : 'text-teal-700'
                  }`}
                >
                  {grp.order}. {grp.codePrefix}
                </span>
                <span
                  className={`text-sm font-bold tabular-nums ${
                    isSelected ? 'text-white' : 'text-slate-900'
                  }`}
                >
                  {count}
                </span>
              </div>
              <div>
                <div className="text-xs font-bold leading-snug">{grp.id}</div>
                <div
                  className={`mt-1 text-[11px] leading-snug line-clamp-2 ${
                    isSelected ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {grp.description}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
          <div className="relative flex-1 max-w-md min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nomor SOP, nama SOP, unit, atau dasar hukum..."
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
            />
          </div>

          <button
            type="button"
            onClick={() => setSelectedGroup('ALL')}
            className={`px-3 py-2 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 border ${
              selectedGroup === 'ALL'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            Semua Kelompok ({roleVisibleSops.length})
          </button>
        </div>

        {canManageSop && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-500">Status:</span>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as 'ALL' | SOPStatus)}
              className="px-2.5 py-1.5 border border-slate-300 rounded-lg text-xs font-medium bg-white"
            >
              <option value="ALL">Semua Status</option>
              <option value="Berlaku / Disahkan">Berlaku / Disahkan</option>
              <option value="Review Kepala SPI">Review Kepala SPI</option>
              <option value="Draft">Draft</option>
              <option value="Diarsipkan">Diarsipkan</option>
            </select>
          </div>
        )}
      </div>

      {/* Main Content: Repository List + PermenPAN-RB 35/2012 Document Viewer */}
      {isLoading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
          Memuat repositori dokumen SOP...
        </div>
      ) : filteredSops.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <FolderKanban className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="text-sm font-bold text-slate-800">
            {roleVisibleSops.length === 0
              ? 'Belum ada dokumen SOP yang tersedia'
              : 'Tidak ada SOP yang cocok dengan filter pencarian'}
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {canManageSop
              ? 'Klik "Muat 6 Contoh SOP Resmi" untuk langsung mengisi template standar pada semua 6 kelompok, atau buat SOP baru dari awal.'
              : 'Dokumen SOP yang telah disahkan oleh Kepala SPI / Pimpinan akan tampil otomatis pada halaman ini berdasarkan 6 kelompok.'}
          </p>
          {canManageSop && roleVisibleSops.length === 0 && (
            <div className="pt-2 flex justify-center gap-2">
              <button
                type="button"
                onClick={handleSeedPresets}
                disabled={isSeeding}
                className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Muat 6 Contoh SOP Resmi
              </button>
              <button
                type="button"
                onClick={() => handleCreateNew()}
                className="px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                Buat SOP Kosong
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Left Rail: Daftar SOP */}
          <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <div className="text-xs font-bold text-slate-900">
                Daftar Dokumen SOP ({filteredSops.length})
              </div>
              {selectedGroup !== 'ALL' && (
                <span className="text-[11px] font-medium text-teal-700 truncate max-w-[180px]">
                  {selectedGroup}
                </span>
              )}
            </div>

            <div className="divide-y divide-slate-200 max-h-[760px] overflow-y-auto">
              {filteredSops.map((sop) => {
                const isActive = activeSop?.id === sop.id;
                return (
                  <div
                    key={sop.id}
                    onClick={() => setSelectedSopId(sop.id)}
                    className={`p-3.5 cursor-pointer transition-colors ${
                      isActive ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono font-bold text-slate-900">
                        {sop.sopNumber}
                      </span>
                      <span className={`font-semibold ${getStatusClass(sop.status)}`}>
                        {sop.status}
                      </span>
                    </div>

                    <div className="mt-1 text-xs font-bold text-slate-900 leading-snug">
                      {sop.title}
                    </div>

                    <div className="mt-1.5 text-[11px] text-slate-600">
                      {sop.group} · {sop.steps?.length || 0} Langkah · Rev.{' '}
                      {sop.revisionNumber || '00'}
                    </div>

                    {canManageSop && (
                      <div
                        className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap items-center gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => handleEditSop(sop)}
                          className="px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 border border-slate-200 rounded inline-flex items-center gap-1"
                        >
                          <Edit3 className="w-3 h-3" /> Sunting
                        </button>
                        {sop.status !== 'Berlaku / Disahkan' && (
                          <button
                            type="button"
                            onClick={() =>
                              handleTogglePublish(sop, 'Berlaku / Disahkan')
                            }
                            className="px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 border border-emerald-200 rounded inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Sahkan
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDuplicate(sop)}
                          className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 border border-slate-200 rounded inline-flex items-center gap-1"
                          title="Duplikasi menjadi SOP baru"
                        >
                          <Copy className="w-3 h-3" /> Duplikasi
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSop(sop)}
                          className="px-2 py-1 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 border border-rose-200 rounded inline-flex items-center gap-1 ml-auto"
                        >
                          <Trash2 className="w-3 h-3" /> Hapus
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Pane: Lembar PermenPAN-RB Nomor 35 Tahun 2012 Lengkap */}
          <div className="xl:col-span-8 space-y-3">
            {activeSop && (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500 font-medium">
                      {activeSop.group} · Efektif {activeSop.effectiveDate || '-'}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 truncate">
                      {activeSop.sopNumber} — {activeSop.title}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canManageSop && (
                      <button
                        type="button"
                        onClick={() => handleEditSop(activeSop)}
                        className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Sunting SOP
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setPrintSop(activeSop)}
                      className="px-3.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                    >
                      <Printer className="w-3.5 h-3.5" /> Cetak / PDF Resmi
                    </button>
                  </div>
                </div>

                <div className="p-4 sm:p-5">
                  <SOPPermenpanView sop={activeSop} />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal Builder SOP (Hanya Kepala SPI & Admin Sistem) */}
      {canManageSop && builderState.isOpen && builderState.sop && (
        <SOPBuilderModal
          initialSop={builderState.sop}
          isNew={builderState.isNew}
          existingCountInGroup={
            sopList.filter((s) => s.group === builderState.sop!.group).length
          }
          actorName={actorName}
          onClose={() => setBuilderState({ isOpen: false, isNew: false, sop: null })}
          onSave={handleSaveSop}
        />
      )}

      {/* Modal Konfirmasi Hapus SOP (Tanpa window.confirm) */}
      {canManageSop && confirmDeleteSop && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-rose-50 text-rose-700 shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">Hapus Dokumen SOP?</h4>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  Anda akan menghapus dokumen{' '}
                  <span className="font-mono font-bold text-slate-900">
                    {confirmDeleteSop.sopNumber}
                  </span>{' '}
                  ({confirmDeleteSop.title}). Tindakan ini tidak dapat dibatalkan.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteSop(null)}
                className="px-3.5 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-rose-700 hover:bg-rose-800 text-white rounded-lg text-xs font-semibold"
              >
                Ya, Hapus SOP
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print / PDF Preview Modal Standar Tata Naskah Dinas */}
      {printSop && (
        <DocumentPrintPreviewModal
          isOpen={true}
          onClose={() => setPrintSop(null)}
          documentTitle={`STANDAR OPERASIONAL PROSEDUR (${printSop.group})`}
          documentSubtitle={printSop.title}
          documentNumber={printSop.sopNumber}
          initialSignatory1Role="Kepala Satuan Pengawasan Intern"
          initialSignatory2Role="Direktur Perumda Air Minum Tirta Saiyo"
          defaultShowSignatory2={true}
        >
          {() => (
            <div className="space-y-6">
              <div className="text-center border-b-2 border-slate-900 pb-3">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  STANDAR OPERASIONAL PROSEDUR (PERMENPAN-RB NOMOR 35 TAHUN 2012)
                </div>
                <div className="text-base font-bold text-slate-900 mt-1">
                  {printSop.title}
                </div>
                <div className="text-xs font-mono font-semibold text-slate-700 mt-0.5">
                  Nomor: {printSop.sopNumber} · Kelompok: {printSop.group}
                </div>
              </div>

              <SOPPermenpanView sop={printSop} compactForPrint={true} />
            </div>
          )}
        </DocumentPrintPreviewModal>
      )}
    </div>
  );
};
