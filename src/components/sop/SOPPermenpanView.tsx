import React, { useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { SOPDocument, SOPStep, SOPSymbolType } from '../../types/sop';
import { computeTotalDurationSummary } from '../../lib/sopEngine';

interface SOPPermenpanViewProps {
  sop: SOPDocument;
  compactForPrint?: boolean;
  showIdentitySection?: boolean;
  showFlowchartSection?: boolean;
  showDistributionSection?: boolean;
}

const ACTOR_COL_WIDTH = 86;

interface RowMetric {
  centerY: number;
  topY: number;
  bottomY: number;
}

function getSymbolHalfHeight(type: SOPSymbolType): number {
  switch (type) {
    case 'START_END':
      return 12;
    case 'PROCESS':
      return 13;
    case 'DECISION':
      return 17;
    case 'OFF_PAGE':
      return 14;
  }
}

function getSymbolHalfWidth(type: SOPSymbolType): number {
  switch (type) {
    case 'START_END':
      return 25;
    case 'PROCESS':
      return 26;
    case 'DECISION':
      return 24;
    case 'OFF_PAGE':
      return 16;
  }
}

export const SOPSymbolLegend: React.FC = () => {
  return (
    <div className="border border-slate-300 bg-slate-50/70 rounded-lg px-3 py-2.5 text-[11px] text-slate-700">
      <div className="font-semibold text-slate-900 mb-2 uppercase tracking-wide text-[10px]">
        Keterangan 5 Simbol Baku Flowchart (PermenPAN-RB Nomor 35 Tahun 2012)
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        <div className="flex items-center gap-2">
          <svg width="38" height="22" viewBox="0 0 38 22" className="shrink-0">
            <rect x="3" y="3" width="32" height="16" rx="8" fill="#ecfdf5" stroke="#047857" strokeWidth="1.5" />
          </svg>
          <div>
            <span className="font-semibold text-slate-900">Kapsul:</span> Mulai / Selesai
          </div>
        </div>
        <div className="flex items-center gap-2">
          <svg width="38" height="22" viewBox="0 0 38 22" className="shrink-0">
            <rect x="3" y="3" width="32" height="16" rx="1.5" fill="#eff6ff" stroke="#1d4ed8" strokeWidth="1.5" />
          </svg>
          <div>
            <span className="font-semibold text-slate-900">Kotak:</span> Proses / Aktivitas
          </div>
        </div>
        <div className="flex items-center gap-2">
          <svg width="38" height="22" viewBox="0 0 38 22" className="shrink-0">
            <polygon points="19,2 35,11 19,20 3,11" fill="#fffbeb" stroke="#b45309" strokeWidth="1.5" />
          </svg>
          <div>
            <span className="font-semibold text-slate-900">Belah Ketupat:</span> Keputusan
          </div>
        </div>
        <div className="flex items-center gap-2">
          <svg width="38" height="22" viewBox="0 0 38 22" className="shrink-0">
            <polygon points="8,2 30,2 30,13 19,20 8,13" fill="#f5f3ff" stroke="#6d28d9" strokeWidth="1.5" />
          </svg>
          <div>
            <span className="font-semibold text-slate-900">Segi Lima:</span> Sambungan Halaman
          </div>
        </div>
        <div className="flex items-center gap-2">
          <svg width="38" height="22" viewBox="0 0 38 22" className="shrink-0">
            <line x1="3" y1="11" x2="29" y2="11" stroke="#334155" strokeWidth="1.5" />
            <polygon points="28,7 36,11 28,15" fill="#334155" />
          </svg>
          <div>
            <span className="font-semibold text-slate-900">Panah:</span> Arah Aliran Proses
          </div>
        </div>
      </div>
    </div>
  );
};

export const SOPPermenpanView: React.FC<SOPPermenpanViewProps> = ({
  sop,
  compactForPrint = false,
  showIdentitySection = true,
  showFlowchartSection = true,
  showDistributionSection = true,
}) => {
  const uid = useId().replace(/:/g, '');
  const arrowDefaultId = `sop-arrow-default-${uid}`;
  const arrowYesId = `sop-arrow-yes-${uid}`;
  const arrowNoId = `sop-arrow-no-${uid}`;
  const sortedActors = useMemo(
    () => [...(sop.actors || [])].sort((a, b) => a.order - b.order),
    [sop.actors]
  );

  const sortedSteps = useMemo(
    () => [...(sop.steps || [])].sort((a, b) => a.stepNumber - b.stepNumber),
    [sop.steps]
  );

  const actorIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    sortedActors.forEach((a, idx) => map.set(a.id, idx));
    return map;
  }, [sortedActors]);

  const stepIndexByNumber = useMemo(() => {
    const map = new Map<number, number>();
    sortedSteps.forEach((s, idx) => map.set(s.stepNumber, idx));
    return map;
  }, [sortedSteps]);

  const tbodyRef = useRef<HTMLTableSectionElement | null>(null);
  const rowRefs = useRef<Array<HTMLTableRowElement | null>>([]);

  const [rowMetrics, setRowMetrics] = useState<RowMetric[]>([]);
  const [svgHeight, setSvgHeight] = useState<number>(Math.max(120, sortedSteps.length * 74));

  const measureGeometry = useCallback(() => {
    const tbody = tbodyRef.current;
    if (!tbody) return;
    const tbodyRect = tbody.getBoundingClientRect();
    if (tbodyRect.height <= 0) return;

    const metrics: RowMetric[] = sortedSteps.map((_, idx) => {
      const tr = rowRefs.current[idx];
      if (!tr) {
        const fallbackTop = idx * 74;
        return { topY: fallbackTop, centerY: fallbackTop + 37, bottomY: fallbackTop + 74 };
      }
      const trRect = tr.getBoundingClientRect();
      const topY = trRect.top - tbodyRect.top;
      const bottomY = trRect.bottom - tbodyRect.top;
      return {
        topY,
        bottomY,
        centerY: topY + trRect.height / 2,
      };
    });

    setRowMetrics(metrics);
    setSvgHeight(Math.max(80, Math.round(tbodyRect.height)));
  }, [sortedSteps]);

  useLayoutEffect(() => {
    measureGeometry();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => measureGeometry()) : null;
    if (ro && tbodyRef.current) {
      ro.observe(tbodyRef.current);
      rowRefs.current.forEach((tr) => {
        if (tr) ro.observe(tr);
      });
    }
    window.addEventListener('resize', measureGeometry);
    window.addEventListener('beforeprint', measureGeometry);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', measureGeometry);
      window.removeEventListener('beforeprint', measureGeometry);
    };
  }, [measureGeometry]);

  const totalSwimlaneWidth = Math.max(ACTOR_COL_WIDTH, sortedActors.length * ACTOR_COL_WIDTH);
  const totalSlaLabel = sop.estimatedTotalDurationLabel || computeTotalDurationSummary(sortedSteps);

  const getStepCenter = (idx: number): { x: number; y: number } => {
    const step = sortedSteps[idx];
    const actorIdx = step ? actorIndexMap.get(step.actorId) ?? 0 : 0;
    const x = (actorIdx + 0.5) * ACTOR_COL_WIDTH;
    const y = rowMetrics[idx]?.centerY ?? idx * 74 + 37;
    return { x, y };
  };

  const renderConnectors = () => {
    if (sortedSteps.length === 0 || sortedActors.length === 0) return null;

    const paths: React.ReactNode[] = [];

    sortedSteps.forEach((step: SOPStep, idx: number) => {
      const from = getStepCenter(idx);
      const fromHalfH = getSymbolHalfHeight(step.symbolType);
      const fromHalfW = getSymbolHalfWidth(step.symbolType);

      if (step.symbolType === 'DECISION') {
        // 1) Branch YA (default to next step)
        const yesTargetNum = step.branchYesTarget ?? step.stepNumber + 1;
        const yesIdx = stepIndexByNumber.get(yesTargetNum);
        if (yesIdx !== undefined && yesIdx !== idx) {
          const to = getStepCenter(yesIdx);
          const toHalfH = getSymbolHalfHeight(sortedSteps[yesIdx].symbolType);
          const startY = from.y + fromHalfH;
          const endY = to.y - toHalfH - 2;
          const d =
            Math.abs(from.x - to.x) < 1 && yesIdx > idx
              ? `M ${from.x} ${startY} L ${to.x} ${endY}`
              : (() => {
                  const midY =
                    rowMetrics[idx] && yesIdx > idx
                      ? rowMetrics[idx].bottomY - 6
                      : startY + 10;
                  return `M ${from.x} ${startY} L ${from.x} ${midY} L ${to.x} ${midY} L ${to.x} ${endY}`;
                })();

          paths.push(
            <g key={`yes-${step.id}`}>
              <path
                d={d}
                fill="none"
                stroke="#0f766e"
                strokeWidth="1.5"
                markerEnd={`url(#${arrowYesId})`}
              />
              <rect
                x={from.x + 4}
                y={startY + 1}
                width={Math.max(18, (step.branchYesLabel || 'Ya').length * 6 + 6)}
                height={13}
                rx={2}
                fill="#ffffff"
                fillOpacity="0.92"
              />
              <text
                x={from.x + 7}
                y={startY + 10}
                fontSize="9"
                fontWeight="700"
                fill="#0f766e"
              >
                {step.branchYesLabel || 'Ya'}
              </text>
            </g>
          );
        }

        // 2) Branch TIDAK (loop back or forward skip)
        if (step.branchNoTarget !== undefined) {
          const noIdx = stepIndexByNumber.get(step.branchNoTarget);
          if (noIdx !== undefined && noIdx !== idx) {
            const to = getStepCenter(noIdx);
            const toHalfW = getSymbolHalfWidth(sortedSteps[noIdx].symbolType);
            const toHalfH = getSymbolHalfHeight(sortedSteps[noIdx].symbolType);
            const goLeft = to.x < from.x;
            const channelShift = 8 + (idx % 3) * 5;

            let d = '';
            let labelX = from.x;
            let labelY = from.y - 4;

            if (noIdx < idx) {
              // Loop back upwards along side edge so it never crosses symbol text
              if (goLeft) {
                const startX = from.x - fromHalfW;
                const turnX = Math.max(6, to.x - toHalfW - channelShift);
                const targetX = to.x - toHalfW - 2;
                d = `M ${startX} ${from.y} L ${turnX} ${from.y} L ${turnX} ${to.y} L ${targetX} ${to.y}`;
                labelX = startX - 28;
              } else {
                const startX = from.x + fromHalfW;
                const turnX = Math.min(totalSwimlaneWidth - 6, Math.max(from.x, to.x) + toHalfW + channelShift);
                const targetX = to.x + toHalfW + 2;
                d = `M ${startX} ${from.y} L ${turnX} ${from.y} L ${turnX} ${to.y} L ${targetX} ${to.y}`;
                labelX = startX + 4;
              }
            } else {
              // Jump forward
              if (goLeft) {
                const startX = from.x - fromHalfW;
                const endY = to.y - toHalfH - 2;
                d = `M ${startX} ${from.y} L ${to.x} ${from.y} L ${to.x} ${endY}`;
                labelX = startX - 28;
              } else {
                const startX = from.x + fromHalfW;
                const endY = to.y - toHalfH - 2;
                d = `M ${startX} ${from.y} L ${to.x} ${from.y} L ${to.x} ${endY}`;
                labelX = startX + 4;
              }
            }

            const noLabel = step.branchNoLabel || 'Tidak';
            paths.push(
              <g key={`no-${step.id}`}>
                <path
                  d={d}
                  fill="none"
                  stroke="#be123c"
                  strokeWidth="1.4"
                  strokeDasharray={noIdx < idx ? '4 2' : undefined}
                  markerEnd={`url(#${arrowNoId})`}
                />
                <rect
                  x={labelX}
                  y={labelY - 10}
                  width={Math.max(24, noLabel.length * 5.5 + 6)}
                  height={12}
                  rx={2}
                  fill="#ffffff"
                  fillOpacity="0.92"
                />
                <text x={labelX + 3} y={labelY - 1} fontSize="8.5" fontWeight="700" fill="#be123c">
                  {noLabel}
                </text>
              </g>
            );
          }
        }
        return;
      }

      // Standard sequential step -> next step
      if (idx < sortedSteps.length - 1) {
        const nextIdx = idx + 1;
        const to = getStepCenter(nextIdx);
        const toHalfH = getSymbolHalfHeight(sortedSteps[nextIdx].symbolType);
        const startY = from.y + fromHalfH;
        const endY = to.y - toHalfH - 2;

        const d =
          Math.abs(from.x - to.x) < 1
            ? `M ${from.x} ${startY} L ${to.x} ${endY}`
            : (() => {
                const midY = rowMetrics[idx] ? rowMetrics[idx].bottomY : (startY + endY) / 2;
                return `M ${from.x} ${startY} L ${from.x} ${midY} L ${to.x} ${midY} L ${to.x} ${endY}`;
              })();

        paths.push(
          <path
            key={`seq-${step.id}`}
            d={d}
            fill="none"
            stroke="#334155"
            strokeWidth="1.5"
            markerEnd={`url(#${arrowDefaultId})`}
          />
        );
      }
    });

    return paths;
  };

  const renderSymbolNode = (step: SOPStep, idx: number) => {
    const { x, y } = getStepCenter(idx);
    const labelText = String(step.stepNumber);

    switch (step.symbolType) {
      case 'START_END':
        return (
          <g key={`sym-${step.id}`}>
            <rect
              x={x - 25}
              y={y - 12}
              width={50}
              height={24}
              rx={12}
              fill="#ecfdf5"
              stroke="#047857"
              strokeWidth="1.6"
            />
            <text
              x={x}
              y={y + 3.5}
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="700"
              fill="#065f46"
            >
              {idx === 0 ? 'Mulai' : idx === sortedSteps.length - 1 ? 'Selesai' : labelText}
            </text>
          </g>
        );
      case 'PROCESS':
        return (
          <g key={`sym-${step.id}`}>
            <rect
              x={x - 26}
              y={y - 13}
              width={52}
              height={26}
              rx={2}
              fill="#eff6ff"
              stroke="#1d4ed8"
              strokeWidth="1.6"
            />
            <text
              x={x}
              y={y + 3.5}
              textAnchor="middle"
              fontSize="9.5"
              fontWeight="700"
              fill="#1e3a8a"
            >
              Proses {labelText}
            </text>
          </g>
        );
      case 'DECISION':
        return (
          <g key={`sym-${step.id}`}>
            <polygon
              points={`${x},${y - 17} ${x + 24},${y} ${x},${y + 17} ${x - 24},${y}`}
              fill="#fffbeb"
              stroke="#b45309"
              strokeWidth="1.6"
            />
            <text
              x={x}
              y={y + 3.5}
              textAnchor="middle"
              fontSize="9"
              fontWeight="700"
              fill="#92400e"
            >
              Uji {labelText}
            </text>
          </g>
        );
      case 'OFF_PAGE':
        return (
          <g key={`sym-${step.id}`}>
            <polygon
              points={`${x - 16},${y - 13} ${x + 16},${y - 13} ${x + 16},${y + 4} ${x},${y + 14} ${x - 16},${y + 4}`}
              fill="#f5f3ff"
              stroke="#6d28d9"
              strokeWidth="1.6"
            />
            <text
              x={x}
              y={y + 2}
              textAnchor="middle"
              fontSize="9"
              fontWeight="700"
              fill="#5b21b6"
            >
              Hal.{labelText}
            </text>
          </g>
        );
    }
  };

  return (
    <div className="space-y-5 text-slate-900">
      {/* BLOK 1: IDENTITAS SOP STANDAR PERMENPAN-RB NO. 35 TAHUN 2012 */}
      {showIdentitySection && (
        <div className="border border-slate-800 bg-white">
          <div className="grid grid-cols-1 md:grid-cols-12 border-b border-slate-800">
            {/* Kolom Kiri Identitas Instansi */}
            <div className="md:col-span-5 p-3.5 border-b md:border-b-0 md:border-r border-slate-800 flex flex-col justify-between bg-slate-50/40">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  STANDAR OPERASIONAL PROSEDUR (PERMENPAN-RB 35/2012)
                </div>
                <div className="mt-1 text-xs font-bold uppercase text-slate-900 leading-snug">
                  {sop.institutionName || 'PERUMDA AIR MINUM TIRTA SAIYO KABUPATEN PASAMAN'}
                </div>
                <div className="mt-2 pt-2 border-t border-slate-300 text-xs">
                  <div className="text-[10px] uppercase font-semibold text-slate-500">
                    Kelompok SOP
                  </div>
                  <div className="font-bold text-slate-900">{sop.group}</div>
                </div>
                <div className="mt-1.5 text-xs">
                  <div className="text-[10px] uppercase font-semibold text-slate-500">
                    Unit Pengampu / Pemilik Proses
                  </div>
                  <div className="font-medium text-slate-800">{sop.ownerUnit}</div>
                </div>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-200 text-[11px] text-slate-600">
                Status Dokumen:{' '}
                <span className="font-semibold text-slate-900">{sop.status}</span>
                {' · '}
                Estimasi SLA: <span className="font-semibold text-slate-900">{totalSlaLabel}</span>
              </div>
            </div>

            {/* Kolom Kanan Matriks Nomor & Pengesahan */}
            <div className="md:col-span-7 text-xs">
              <div className="grid grid-cols-12 border-b border-slate-300">
                <div className="col-span-4 px-3 py-1.5 font-semibold bg-slate-50 border-r border-slate-300">
                  Nomor SOP
                </div>
                <div className="col-span-8 px-3 py-1.5 font-mono font-bold text-slate-900">
                  {sop.sopNumber}
                </div>
              </div>
              <div className="grid grid-cols-12 border-b border-slate-300">
                <div className="col-span-4 px-3 py-1.5 font-semibold bg-slate-50 border-r border-slate-300">
                  Tanggal Pembuatan
                </div>
                <div className="col-span-8 px-3 py-1.5 tabular-nums">{sop.createdDate}</div>
              </div>
              <div className="grid grid-cols-12 border-b border-slate-300">
                <div className="col-span-4 px-3 py-1.5 font-semibold bg-slate-50 border-r border-slate-300">
                  Tanggal Revisi / Revisi Ke-
                </div>
                <div className="col-span-8 px-3 py-1.5 tabular-nums">
                  {sop.revisionDate || '-'} (Rev. {sop.revisionNumber || '00'})
                </div>
              </div>
              <div className="grid grid-cols-12 border-b border-slate-300">
                <div className="col-span-4 px-3 py-1.5 font-semibold bg-slate-50 border-r border-slate-300">
                  Tanggal Efektif
                </div>
                <div className="col-span-8 px-3 py-1.5 tabular-nums">{sop.effectiveDate || '-'}</div>
              </div>
              <div className="grid grid-cols-12 border-b border-slate-300">
                <div className="col-span-4 px-3 py-2 font-semibold bg-slate-50 border-r border-slate-300">
                  Disahkan Oleh
                </div>
                <div className="col-span-8 px-3 py-2">
                  <div className="font-semibold text-slate-900">{sop.approvedByPosition}</div>
                  <div className="mt-1 text-slate-800">{sop.approvedByName}</div>
                  {sop.approvedByNip && (
                    <div className="text-[11px] text-slate-600 font-mono">
                      NIP. {sop.approvedByNip}
                    </div>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-12">
                <div className="col-span-4 px-3 py-2 font-semibold bg-slate-50 border-r border-slate-300">
                  Nama SOP
                </div>
                <div className="col-span-8 px-3 py-2 font-bold text-slate-900 text-[13px] leading-snug">
                  {sop.title}
                </div>
              </div>
            </div>
          </div>

          {sop.summaryObjective && (
            <div className="px-3.5 py-2.5 border-b border-slate-800 bg-slate-50/30 text-xs">
              <span className="font-bold uppercase text-[10px] text-slate-600 mr-2">
                Tujuan SOP:
              </span>
              <span className="text-slate-800">{sop.summaryObjective}</span>
            </div>
          )}

          {/* 6 KOMPONEN WAJIB PERMENPAN-RB 35/2012 */}
          <div className="grid grid-cols-1 md:grid-cols-2 text-xs">
            {/* Kiri: Dasar Hukum, Keterkaitan, Peringatan */}
            <div className="md:border-r border-slate-800 divide-y divide-slate-300">
              <div className="p-3">
                <div className="font-bold uppercase text-[11px] text-slate-900 mb-1.5">
                  1. Dasar Hukum
                </div>
                <ol className="list-decimal pl-4 space-y-1 text-slate-700 leading-relaxed">
                  {(sop.legalBasis || []).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ol>
              </div>
              <div className="p-3">
                <div className="font-bold uppercase text-[11px] text-slate-900 mb-1.5">
                  3. Keterkaitan
                </div>
                <ul className="list-disc pl-4 space-y-1 text-slate-700 leading-relaxed">
                  {(sop.relatedSops || []).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="p-3">
                <div className="font-bold uppercase text-[11px] text-slate-900 mb-1.5">
                  5. Peringatan
                </div>
                <p className="text-slate-700 leading-relaxed">{sop.warnings || '-'}</p>
              </div>
            </div>

            {/* Kanan: Kualifikasi Pelaksana, Peralatan/Perlengkapan, Pencatatan & Pendataan */}
            <div className="divide-y divide-slate-300 border-t md:border-t-0 border-slate-300">
              <div className="p-3">
                <div className="font-bold uppercase text-[11px] text-slate-900 mb-1.5">
                  2. Kualifikasi Pelaksana
                </div>
                <ol className="list-decimal pl-4 space-y-1 text-slate-700 leading-relaxed">
                  {(sop.executorQualifications || []).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ol>
              </div>
              <div className="p-3">
                <div className="font-bold uppercase text-[11px] text-slate-900 mb-1.5">
                  4. Peralatan / Perlengkapan
                </div>
                <ul className="list-disc pl-4 space-y-1 text-slate-700 leading-relaxed">
                  {(sop.equipmentAndTools || []).map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="p-3">
                <div className="font-bold uppercase text-[11px] text-slate-900 mb-1.5">
                  6. Pencatatan dan Pendataan
                </div>
                <p className="text-slate-700 leading-relaxed">{sop.recordingAndFiling || '-'}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BLOK 2: MATRIKS PROSEDUR & FLOWCHART SWIMLANE */}
      {showFlowchartSection && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Uraian Prosedur, Pelaksana (Flowchart Swimlane) & Mutu Baku
              </h4>
              <p className="text-[11px] text-slate-600">
                Format Matriks Standar PermenPAN-RB Nomor 35 Tahun 2012 · {sortedSteps.length} Langkah Aktivitas · {sortedActors.length} Aktor Pelaksana
              </p>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-800 bg-white">
            <div className="relative min-w-max">
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-100 text-slate-900 font-bold text-center">
                    <th
                      rowSpan={2}
                      className="border-b border-r border-slate-800 px-2 py-2 w-9 align-middle"
                    >
                      No
                    </th>
                    <th
                      rowSpan={2}
                      className="border-b border-r border-slate-800 px-2.5 py-2 min-w-[220px] max-w-[270px] align-middle text-left"
                    >
                      Aktivitas / Uraian Kegiatan
                    </th>
                    <th
                      colSpan={Math.max(1, sortedActors.length)}
                      className="border-b border-r border-slate-800 px-2 py-1.5"
                    >
                      Pelaksana
                    </th>
                    <th colSpan={3} className="border-b border-r border-slate-800 px-2 py-1.5">
                      Mutu Baku
                    </th>
                    <th
                      rowSpan={2}
                      className="border-b border-slate-800 px-2 py-2 min-w-[100px] max-w-[140px] align-middle"
                    >
                      Ket.
                    </th>
                  </tr>
                  <tr className="bg-slate-50 text-slate-800 font-semibold text-center text-[10px]">
                    {sortedActors.map((actor) => (
                      <th
                        key={actor.id}
                        style={{ width: ACTOR_COL_WIDTH, minWidth: ACTOR_COL_WIDTH, maxWidth: ACTOR_COL_WIDTH }}
                        className="border-b border-r border-slate-800 px-1 py-1.5 leading-tight"
                      >
                        {actor.shortLabel || actor.name}
                      </th>
                    ))}
                    <th className="border-b border-r border-slate-800 px-2 py-1.5 min-w-[115px] max-w-[150px]">
                      Kelengkapan
                    </th>
                    <th className="border-b border-r border-slate-800 px-2 py-1.5 w-[76px]">
                      Waktu
                    </th>
                    <th className="border-b border-r border-slate-800 px-2 py-1.5 min-w-[115px] max-w-[155px]">
                      Output
                    </th>
                  </tr>
                </thead>
                <tbody ref={tbodyRef}>
                  {sortedSteps.map((step, idx) => (
                    <tr
                      key={step.id}
                      ref={(el) => {
                        rowRefs.current[idx] = el;
                      }}
                      className="align-middle"
                    >
                      <td className="border-b border-r border-slate-300 px-2 py-3 text-center font-bold tabular-nums text-slate-800">
                        {step.stepNumber}
                      </td>
                      <td className="border-b border-r border-slate-300 px-2.5 py-3 text-slate-800 leading-relaxed min-w-[220px] max-w-[270px]">
                        {step.activity}
                      </td>

                      {/* Kolom Pelaksana: render overlay SVG di sel kolom pertama pelaksana */}
                      {sortedActors.map((actor, aIdx) => (
                        <td
                          key={`${step.id}-${actor.id}`}
                          style={{
                            width: ACTOR_COL_WIDTH,
                            minWidth: ACTOR_COL_WIDTH,
                            maxWidth: ACTOR_COL_WIDTH,
                            height: compactForPrint ? 68 : 74,
                          }}
                          className="border-b border-r border-slate-300 p-0 relative"
                        >
                          {idx === 0 && aIdx === 0 && (
                            <div
                              style={{
                                position: 'absolute',
                                top: 0,
                                left: 0,
                                width: totalSwimlaneWidth,
                                height: svgHeight,
                                pointerEvents: 'none',
                                zIndex: 10,
                              }}
                            >
                              <svg
                                width={totalSwimlaneWidth}
                                height={svgHeight}
                                viewBox={`0 0 ${totalSwimlaneWidth} ${svgHeight}`}
                                className="overflow-visible block"
                              >
                                <defs>
                                  <marker
                                    id={arrowDefaultId}
                                    markerWidth="7"
                                    markerHeight="7"
                                    refX="6"
                                    refY="3.5"
                                    orient="auto"
                                  >
                                    <polygon points="0,0.5 7,3.5 0,6.5" fill="#334155" />
                                  </marker>
                                  <marker
                                    id={arrowYesId}
                                    markerWidth="7"
                                    markerHeight="7"
                                    refX="6"
                                    refY="3.5"
                                    orient="auto"
                                  >
                                    <polygon points="0,0.5 7,3.5 0,6.5" fill="#0f766e" />
                                  </marker>
                                  <marker
                                    id={arrowNoId}
                                    markerWidth="7"
                                    markerHeight="7"
                                    refX="6"
                                    refY="3.5"
                                    orient="auto"
                                  >
                                    <polygon points="0,0.5 7,3.5 0,6.5" fill="#be123c" />
                                  </marker>
                                </defs>
                                {renderConnectors()}
                                {sortedSteps.map((s, sIdx) => renderSymbolNode(s, sIdx))}
                              </svg>
                            </div>
                          )}
                        </td>
                      ))}

                      <td className="border-b border-r border-slate-300 px-2 py-2.5 text-slate-700 leading-snug">
                        {step.mutuBaku?.kelengkapan || '-'}
                      </td>
                      <td className="border-b border-r border-slate-300 px-2 py-2.5 text-center font-medium tabular-nums text-slate-800 whitespace-nowrap">
                        {step.mutuBaku?.waktu || '-'}
                      </td>
                      <td className="border-b border-r border-slate-300 px-2 py-2.5 text-slate-700 leading-snug">
                        {step.mutuBaku?.output || '-'}
                      </td>
                      <td className="border-b border-slate-300 px-2 py-2.5 text-slate-600 leading-snug text-[10.5px]">
                        {step.notes || '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <SOPSymbolLegend />
        </div>
      )}

      {/* BLOK 3: DISTRIBUSI, FORMULIR TERKAIT & RIWAYAT REVISI */}
      {showDistributionSection && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <div className="border border-slate-200 rounded-lg p-3 bg-white">
            <div className="font-bold uppercase text-[10.5px] text-slate-700 mb-1.5">
              Unit Distribusi & Formulir Pendukung
            </div>
            <div className="text-slate-700 mb-2">
              <span className="font-semibold">Distribusi ke:</span>{' '}
              {(sop.distributionUnits || []).length > 0
                ? sop.distributionUnits.join(', ')
                : sop.ownerUnit}
            </div>
            <div className="text-slate-700">
              <span className="font-semibold">Kode Formulir / Lampiran:</span>{' '}
              {(sop.relatedFormCodes || []).length > 0 ? sop.relatedFormCodes.join(', ') : '-'}
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg p-3 bg-white">
            <div className="font-bold uppercase text-[10.5px] text-slate-700 mb-1.5">
              Riwayat Revisi Dokumen
            </div>
            {(sop.revisions || []).length === 0 ? (
              <div className="text-slate-500">Belum ada riwayat revisi.</div>
            ) : (
              <ul className="space-y-1 text-slate-700">
                {sop.revisions.slice(0, 4).map((rev) => (
                  <li key={rev.id} className="leading-snug">
                    <span className="font-mono font-semibold text-slate-900">
                      Rev.{rev.revisionNumber}
                    </span>{' '}
                    ({rev.date}) · {rev.summary}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
