import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  MoreVertical,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallCardProps {
  variant?: 'login' | 'navbar';
  appName?: string;
}

export const PWAInstallCard: React.FC<PWAInstallCardProps> = ({
  variant = 'login',
  appName = 'SPI SMART',
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [installFeedback, setInstallFeedback] = useState<string>('');

  // Suppress prompt when already running inside installed standalone Android/Desktop app
  if (isInstalled) {
    return null;
  }

  const currentUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const isEmbeddedFrame =
    typeof window !== 'undefined' ? window.self !== window.top : false;

  const handleInstallAction = async () => {
    setInstallFeedback('');
    if (isInstallable) {
      const outcome = await install();
      if (outcome === 'accepted') {
        setInstallFeedback(
          'Aplikasi berhasil dipasang! Buka ikon SPI SMART di layar utama HP Anda.'
        );
        return;
      }
      if (outcome === 'dismissed') {
        setInstallFeedback('Pemasangan dibatalkan. Anda dapat memasang kembali kapan saja.');
        return;
      }
    }
    setShowGuideModal(true);
  };

  const handleCopyUrl = async () => {
    if (!currentUrl) return;
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 3000);
    } catch {
      // ignore clipboard errors
    }
  };

  const guideModal = showGuideModal && (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-slate-900">
        <div className="px-5 py-4 bg-gradient-to-r from-[#0a2f1c] to-emerald-800 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/pwa-192x192.png"
              alt={appName}
              className="w-9 h-9 rounded-xl border border-emerald-400/40 shrink-0"
            />
            <div>
              <h3 className="text-sm font-bold leading-tight">
                Download &amp; Pasang Aplikasi Android
              </h3>
              <p className="text-[11px] text-emerald-200">
                {appName} · Progressive Web App (PWA)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowGuideModal(false)}
            className="text-emerald-200 hover:text-white cursor-pointer"
            aria-label="Tutup panduan instalasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {isEmbeddedFrame && (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded-xl text-amber-950 leading-relaxed">
              <p className="font-bold">Catatan Tampilan Preview / Frame:</p>
              <p className="mt-0.5 text-[11px]">
                Tombol instal otomatis Android bekerja saat alamat aplikasi dibuka langsung di browser{' '}
                <strong>Google Chrome</strong> pada HP Android Anda. Salin tautan di bawah lalu buka di Chrome HP.
              </p>
            </div>
          )}

          {!isIOS ? (
            <div className="space-y-2.5">
              <p className="font-bold text-slate-900 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-emerald-700" />
                <span>Langkah Pasang di HP Android (Google Chrome / Edge):</span>
              </p>
              <ol className="space-y-2 text-[11.5px] text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3.5 list-decimal list-inside">
                <li>
                  Buka aplikasi ini melalui browser <strong>Google Chrome</strong> di HP Android Anda.
                </li>
                <li>
                  Ketuk ikon menu{' '}
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-white border border-slate-300 rounded font-bold text-slate-800">
                    <MoreVertical className="w-3 h-3" /> Titik Tiga
                  </span>{' '}
                  di pojok kanan atas Chrome.
                </li>
                <li>
                  Pilih menu <strong>Instal Aplikasi</strong> atau{' '}
                  <strong>Tambahkan ke Layar Utama (Add to Home screen)</strong>.
                </li>
                <li>
                  Ketuk <strong>Instal</strong> — ikon <strong>{appName}</strong> otomatis muncul di menu aplikasi Android Anda dan berjalan layar penuh tanpa bar browser.
                </li>
              </ol>
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="font-bold text-slate-900 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-emerald-700" />
                <span>Langkah Pasang di iPhone / iPad (Safari):</span>
              </p>
              <ol className="space-y-2 text-[11.5px] text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3.5 list-decimal list-inside">
                <li>
                  Pastikan aplikasi dibuka lewat browser <strong>Safari</strong>.
                </li>
                <li>
                  Ketuk tombol{' '}
                  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-white border border-slate-300 rounded font-bold text-slate-800">
                    <Share className="w-3 h-3" /> Bagikan (Share)
                  </span>{' '}
                  di bilah bawah Safari.
                </li>
                <li>
                  Gulir ke bawah lalu pilih <strong>Tambah ke Layar Utama</strong>, kemudian ketuk{' '}
                  <strong>Tambah</strong>.
                </li>
              </ol>
            </div>
          )}

          {currentUrl && (
            <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-2">
              <p className="text-[11px] font-bold text-emerald-950">
                Tautan Resmi Aplikasi Android / PWA:
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={currentUrl}
                  className="flex-1 px-2.5 py-1.5 text-[11px] font-mono bg-white border border-emerald-300 rounded-lg text-slate-700 select-all"
                />
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer shrink-0"
                >
                  {copiedUrl ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Tersalin</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Salin Link</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2 font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              Tutup
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (variant === 'navbar') {
    return (
      <>
        <button
          type="button"
          onClick={handleInstallAction}
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-bold text-emerald-950 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors shadow-2xs cursor-pointer whitespace-nowrap shrink-0"
          title="Download & Pasang Aplikasi Android / Desktop (PWA)"
        >
          <Download className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
          <span className="hidden md:inline">
            {isInstallable ? 'Pasang Aplikasi' : 'App Android'}
          </span>
        </button>
        {guideModal}
      </>
    );
  }

  // Login Page Variant
  return (
    <>
      <div className="rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-teal-50 p-3.5 shadow-2xs space-y-2.5">
        <div className="flex items-center gap-3">
          <img
            src="/pwa-192x192.png"
            alt={`Ikon ${appName}`}
            className="w-11 h-11 rounded-xl border border-emerald-300 shadow-xs shrink-0"
          />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-extrabold text-emerald-950 truncate">
                Aplikasi Android ({appName})
              </p>
              <span className="px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider rounded bg-emerald-700 text-white shrink-0">
                PWA
              </span>
            </div>
            <p className="text-[11px] text-slate-600 leading-snug mt-0.5">
              Pasang di HP Android untuk absensi koordinat GPS &amp; akses cepat tanpa browser.
            </p>
          </div>
        </div>

        {installFeedback && (
          <div className="p-2 text-[11px] font-semibold text-emerald-900 bg-emerald-100/80 border border-emerald-300 rounded-lg">
            {installFeedback}
          </div>
        )}

        <button
          type="button"
          onClick={handleInstallAction}
          className="w-full flex items-center justify-center gap-2 py-2 px-3.5 text-xs font-bold text-white bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-800 hover:to-teal-800 rounded-lg shadow-xs transition-all cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>
            {isInstallable
              ? isAndroid
                ? 'Download & Instal Aplikasi Android'
                : 'Pasang Aplikasi (PWA) Sekarang'
              : isIOS
              ? 'Pasang Aplikasi di iPhone / iPad'
              : 'Download Aplikasi Android (PWA)'}
          </span>
        </button>
      </div>
      {guideModal}
    </>
  );
};
