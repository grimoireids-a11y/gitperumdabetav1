import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Link2,
  Printer,
  ShieldCheck,
  UploadCloud,
  UserCheck,
  X,
} from 'lucide-react';
import { db } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { useRolePermissions } from '../../context/RolePermissionsContext';
import {
  Finding,
  FollowUp,
  Recommendation,
  RecommendationStatus,
} from '../../types/audit';
import { Employee } from '../../types/hr';
import { DocumentPrintPreviewModal } from '../common/DocumentPrintPreviewModal';

export const MyEmployeeFindingsModule: React.FC = () => {
  const { userProfile } = useAuth();
  const { canEditFeature } = useRolePermissions();
  const canEditMyFindings = canEditFeature('my_findings');
  const [findings, setFindings] = useState<Finding[]>([]);
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);

  const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
  const [activeRec, setActiveRec] = useState<Recommendation | null>(null);
  const [actionSteps, setActionSteps] = useState('');
  const [responseNotes, setResponseNotes] = useState('');
  const [progressPercent, setProgressPercent] = useState<number>(100);
  const [actionDate, setActionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [evidenceFileName, setEvidenceFileName] = useState('Dokumen / Bukti Tindak Lanjut Karyawan');
  const [evidenceFileUrl, setEvidenceFileUrl] = useState('');
  const [notice, setNotice] = useState<string>('');

  const [printFinding, setPrintFinding] = useState<Finding | null>(null);

  useEffect(() => {
    const unsubFindings = onSnapshot(collection(db, 'findings'), (snap) => {
      setFindings(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Finding)));
    });
    const unsubRecs = onSnapshot(collection(db, 'recommendations'), (snap) => {
      setRecommendations(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Recommendation)));
    });
    const unsubFu = onSnapshot(collection(db, 'follow_ups'), (snap) => {
      setFollowUps(snap.docs.map((d) => ({ id: d.id, ...d.data() } as FollowUp)));
    });
    const unsubEmp = onSnapshot(collection(db, 'hr_employees'), (snap) => {
      setEmployees(snap.docs.map((d) => ({ id: d.id, ...d.data() } as Employee)));
    });

    return () => {
      unsubFindings();
      unsubRecs();
      unsubFu();
      unsubEmp();
    };
  }, []);

  const linkedEmployee = useMemo(() => {
    if (!userProfile) return undefined;
    return (
      employees.find((e) => userProfile.employeeId && e.id === userProfile.employeeId) ||
      employees.find((e) => e.linkedUserUid && e.linkedUserUid === userProfile.uid) ||
      employees.find(
        (e) =>
          userProfile.username &&
          e.linkedUsername?.toLowerCase() === userProfile.username.toLowerCase()
      ) ||
      employees.find((e) => userProfile.nip && e.nip === userProfile.nip)
    );
  }, [employees, userProfile]);

  const myFindingIdsFromRecs = useMemo(() => {
    const set = new Set<string>();
    recommendations.forEach((r) => {
      const matchUid = userProfile?.uid && r.targetEmployeeUserId === userProfile.uid;
      const matchEmp = linkedEmployee && r.targetEmployeeId === linkedEmployee.id;
      if (matchUid || matchEmp) {
        set.add(r.findingId);
      }
    });
    return set;
  }, [recommendations, userProfile?.uid, linkedEmployee]);

  const myFindings = useMemo(() => {
    if (!userProfile) return [];
    return findings
      .filter((f) => {
        const matchUid = f.targetEmployeeUserIds?.includes(userProfile.uid);
        const matchEmp =
          linkedEmployee && f.targetEmployeeIds?.includes(linkedEmployee.id);
        const matchRec = myFindingIdsFromRecs.has(f.id);
        return Boolean(matchUid || matchEmp || matchRec);
      })
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [findings, userProfile, linkedEmployee, myFindingIdsFromRecs]);

  const openSubmitModal = (rec: Recommendation) => {
    if (!canEditMyFindings) return;
    setActiveRec(rec);
    setActionSteps('');
    setResponseNotes('');
    setProgressPercent(100);
    setActionDate(new Date().toISOString().slice(0, 10));
    setEvidenceFileName('Dokumen Bukti Penyelesaian Karyawan');
    setEvidenceFileUrl('');
    setIsSubmitModalOpen(true);
  };

  const handleSubmitFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditMyFindings || !activeRec || !userProfile) return;

    let formattedUrl = evidenceFileUrl.trim();
    if (
      formattedUrl &&
      !formattedUrl.startsWith('http://') &&
      !formattedUrl.startsWith('https://')
    ) {
      formattedUrl = 'https://' + formattedUrl;
    }

    const followUpId = `fu-${Date.now()}`;
    const newFu: FollowUp = {
      id: followUpId,
      recommendationId: activeRec.id,
      unitId: activeRec.unitId || userProfile.unitId || '',
      unitName: activeRec.unitName || userProfile.unitName || '',
      responseNotes: responseNotes.trim(),
      actionSteps: actionSteps.trim(),
      progressPercent: Number(progressPercent) || 100,
      actionDate,
      picName: userProfile.displayName,
      evidenceFileName: evidenceFileName.trim() || 'Tautan Bukti Tindak Lanjut',
      evidenceFileUrl: formattedUrl || undefined,
      submittedBy: userProfile.displayName,
      submittedAt: new Date().toISOString(),
      status: 'Diajukan',
    };

    try {
      await setDoc(doc(db, 'follow_ups', followUpId), newFu);
      const nextStatus: RecommendationStatus =
        progressPercent >= 100 ? 'Menunggu Verifikasi' : 'Dalam Proses';
      await updateDoc(doc(db, 'recommendations', activeRec.id), {
        status: nextStatus,
      });
      setIsSubmitModalOpen(false);
      setNotice(
        `Tanggapan dan bukti tindak lanjut untuk ${activeRec.recNumber} berhasil dikirim untuk diverifikasi.`
      );
      window.setTimeout(() => setNotice(''), 5000);
    } catch (err) {
      console.error('Error submitting employee follow-up:', err);
      alert('Gagal mengirim tanggapan tindak lanjut.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Scope Card */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-emerald-700" />
            <span>Temuan &amp; Rekomendasi yang Diarahkan ke Akun Saya</span>
          </h2>
          <p className="text-xs text-slate-600">
            Menampilkan temuan audit dan rekomendasi tindak lanjut yang secara khusus ditujukan kepada{' '}
            <strong className="text-slate-900">{userProfile?.displayName}</strong>
            {userProfile?.unitName ? ` (${userProfile.unitName})` : ''}.
          </p>
        </div>

        <div className="px-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-right shrink-0">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Temuan Tertuju
          </p>
          <p className="text-lg font-black font-mono tabular-nums text-emerald-800">
            {myFindings.length}
          </p>
        </div>
      </div>

      {notice && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-300 rounded-xl text-xs font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {myFindings.length === 0 ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-2">
          <UserCheck className="w-9 h-9 text-emerald-600 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900">
            Tidak Ada Temuan yang Diarahkan ke Akun Anda
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Saat ini belum ada temuan audit 5C atau butir rekomendasi yang ditugaskan secara pribadi kepada akun Anda.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {myFindings.map((f) => {
            const recs = recommendations.filter((r) => {
              if (r.findingId !== f.id) return false;
              const isFindingTargetedToMe =
                (userProfile?.uid && f.targetEmployeeUserIds?.includes(userProfile.uid)) ||
                (linkedEmployee && f.targetEmployeeIds?.includes(linkedEmployee.id));
              if (isFindingTargetedToMe) return true;
              return (
                (userProfile?.uid && r.targetEmployeeUserId === userProfile.uid) ||
                (linkedEmployee && r.targetEmployeeId === linkedEmployee.id)
              );
            });

            return (
              <div
                key={f.id}
                className="bg-white rounded-xl border border-slate-200 overflow-hidden"
              >
                <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-black text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                        {f.findingNumber}
                      </span>
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-slate-100 text-slate-800 border border-slate-200">
                        Risiko {f.riskLevel}
                      </span>
                      <span className="text-xs text-slate-500">{f.category}</span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">{f.title}</h3>
                    <p className="text-xs text-slate-600">
                      Unit: <strong>{f.unitName}</strong>
                      {f.potentialLoss > 0 && (
                        <span className="ml-3 font-mono font-bold text-rose-700">
                          Potensi Kerugian: Rp {f.potentialLoss.toLocaleString('id-ID')}
                        </span>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPrintFinding(f)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer shrink-0"
                  >
                    <Printer className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Cetak Lembar 5C</span>
                  </button>
                </div>

                {/* 5C Details */}
                <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50/60 text-xs">
                  <div className="bg-white p-3 rounded-lg border border-slate-200">
                    <p className="font-bold text-emerald-900 mb-1">1. Kondisi / Fakta:</p>
                    <p className="text-slate-700 whitespace-pre-line">{f.condition}</p>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200">
                    <p className="font-bold text-blue-900 mb-1">2. Kriteria / SOP:</p>
                    <p className="text-slate-700">{f.criteria}</p>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200">
                    <p className="font-bold text-amber-900 mb-1">3. Sebab:</p>
                    <p className="text-slate-700">{f.cause}</p>
                  </div>
                  <div className="bg-white p-3 rounded-lg border border-slate-200">
                    <p className="font-bold text-rose-900 mb-1">4. Akibat / Dampak:</p>
                    <p className="text-slate-700">{f.consequence}</p>
                  </div>
                </div>

                {/* Recommendations directed to employee */}
                <div className="p-5 border-t border-slate-200 space-y-3">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <FileCheck2 className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Rekomendasi &amp; Tindak Lanjut ({recs.length})</span>
                  </h4>

                  {recs.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      Belum ada butir rekomendasi terpisah untuk temuan ini.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {recs.map((rec) => {
                        const recFus = followUps
                          .filter((fu) => fu.recommendationId === rec.id)
                          .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));

                        return (
                          <div
                            key={rec.id}
                            className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 space-y-2.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono font-bold text-emerald-900">
                                {rec.recNumber}
                              </span>
                              <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-white border border-slate-300 text-slate-800">
                                {rec.status}
                              </span>
                            </div>

                            <p className="font-medium text-slate-900">{rec.description}</p>
                            <p className="text-[11px] text-slate-600">
                              Target Selesai: <strong className="font-mono">{rec.targetDate}</strong> · Indikator:{' '}
                              <strong>{rec.successIndicator}</strong>
                            </p>

                            {recFus.length > 0 && (
                              <div className="space-y-2 pt-1">
                                {recFus.map((fu) => (
                                  <div
                                    key={fu.id}
                                    className="p-2.5 bg-white rounded-lg border border-slate-200 space-y-1 text-[11px]"
                                  >
                                    <div className="flex items-center justify-between text-slate-500">
                                      <strong className="text-slate-800">{fu.submittedBy}</strong>
                                      <span className="font-mono">{fu.actionDate} ({fu.progressPercent ?? 100}%)</span>
                                    </div>
                                    <p className="text-slate-700">{fu.responseNotes}</p>
                                    {fu.evidenceFileUrl && (
                                      <a
                                        href={fu.evidenceFileUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 font-bold text-emerald-800 underline"
                                      >
                                        <ExternalLink className="w-3 h-3" />
                                        <span>{fu.evidenceFileName || 'Lihat Bukti'}</span>
                                      </a>
                                    )}
                                    {fu.verificationNotes && (
                                      <p className="text-emerald-900 bg-emerald-50 border border-emerald-200 rounded p-1.5 mt-1">
                                        <ShieldCheck className="w-3 h-3 inline mr-1 text-emerald-700" />
                                        Verifikasi ({fu.verifier}): {fu.verificationNotes}
                                      </p>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}

                            {canEditMyFindings && rec.status !== 'Selesai' && (
                              <div className="pt-1 flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => openSubmitModal(rec)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                                >
                                  <UploadCloud className="w-3.5 h-3.5" />
                                  <span>Laporkan Tindak Lanjut Saya</span>
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Submit Employee Follow-Up Modal */}
      {isSubmitModalOpen && activeRec && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">Laporkan Tindak Lanjut ({activeRec.recNumber})</h3>
              <button
                type="button"
                onClick={() => setIsSubmitModalOpen(false)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitFollowUp} className="p-6 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Langkah Perbaikan yang Dilakukan *
                </label>
                <textarea
                  rows={2}
                  required
                  value={actionSteps}
                  onChange={(e) => setActionSteps(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Uraian Hasil / Penjelasan *
                </label>
                <textarea
                  rows={2}
                  required
                  value={responseNotes}
                  onChange={(e) => setResponseNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Progres (%)</label>
                  <select
                    value={progressPercent}
                    onChange={(e) => setProgressPercent(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-bold"
                  >
                    <option value={25}>25%</option>
                    <option value={50}>50%</option>
                    <option value={75}>75%</option>
                    <option value={100}>100% (Selesai)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Tanggal Aksi</label>
                  <input
                    type="date"
                    required
                    value={actionDate}
                    onChange={(e) => setActionDate(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Nama Dokumen Bukti *
                </label>
                <input
                  type="text"
                  required
                  value={evidenceFileName}
                  onChange={(e) => setEvidenceFileName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Tautan Bukti Foto / Dokumen *
                </label>
                <div className="relative">
                  <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    value={evidenceFileUrl}
                    onChange={(e) => setEvidenceFileUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsSubmitModalOpen(false)}
                  className="px-4 py-2 font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
                >
                  Kirim Tindak Lanjut
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Print Preview */}
      {printFinding && (
        <DocumentPrintPreviewModal
          isOpen={Boolean(printFinding)}
          onClose={() => setPrintFinding(null)}
          documentTitle="LEMBAR TEMUAN PEMERIKSAAN (5C)"
          documentSubtitle={`Kepada: ${userProfile?.displayName || 'Karyawan'} (${printFinding.unitName})`}
          documentNumber={printFinding.findingNumber}
          initialSignatory1Role="Ketua Tim Pemeriksa / Auditor Muda SPI"
          initialSignatory2Role="Kepala Satuan Pengawasan Intern"
          defaultShowSignatory2={true}
        >
          {() => (
            <div className="space-y-3 text-xs font-serif">
              <p className="font-sans font-bold text-sm">{printFinding.title}</p>
              <div className="p-2.5 border border-slate-300 rounded">
                <strong>1. Kondisi:</strong> {printFinding.condition}
              </div>
              <div className="p-2.5 border border-slate-300 rounded">
                <strong>2. Kriteria:</strong> {printFinding.criteria}
              </div>
              <div className="p-2.5 border border-slate-300 rounded">
                <strong>3. Sebab:</strong> {printFinding.cause}
              </div>
              <div className="p-2.5 border border-slate-300 rounded">
                <strong>4. Akibat:</strong> {printFinding.consequence}
              </div>
            </div>
          )}
        </DocumentPrintPreviewModal>
      )}
    </div>
  );
};
