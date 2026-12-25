import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  GitBranch,
  Link2,
  Target,
  X,
  Check,
  Building2,
} from 'lucide-react';
import {
  BSC_PERSPECTIVE_ORDER,
  BscObjective,
  BscPerspectiveId,
  BscScorecard,
  BscTrafficLight,
} from '../../types/bsc';
import { formatBscNumber } from '../../lib/bscEngine';

interface Props {
  scorecard: BscScorecard;
  canEdit: boolean;
  onUpdateObjectiveLinks: (objectiveId: string, causalParentIds: string[]) => void;
  onSelectObjectiveForEdit?: (objective: BscObjective) => void;
}

interface ArrowSegment {
  id: string;
  fromId: string;
  toId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

const TIER_META: Record<
  BscPerspectiveId,
  { tierNo: string; label: string; subtitle: string; bandClass: string; headerText: string }
> = {
  KEUANGAN: {
    tierNo: '01',
    label: 'Keuangan',
    subtitle: 'Hasil Finansial & Keberlanjutan',
    bandClass: 'bg-white border-slate-200',
    headerText: 'text-emerald-800',
  },
  PELANGGAN: {
    tierNo: '02',
    label: 'Pelanggan & Pelayanan',
    subtitle: 'Akses, Kepuasan & Mutu 4K',
    bandClass: 'bg-slate-50/70 border-slate-200',
    headerText: 'text-sky-800',
  },
  PROSES_INTERNAL: {
    tierNo: '03',
    label: 'Proses Bisnis Internal',
    subtitle: 'Produksi, NRW & Kepatuhan SPAM',
    bandClass: 'bg-white border-slate-200',
    headerText: 'text-amber-800',
  },
  PEMBELAJARAN_PERTUMBUHAN: {
    tierNo: '04',
    label: 'Pembelajaran & Pertumbuhan',
    subtitle: 'SDM, Digitalisasi & Tata Kelola',
    bandClass: 'bg-slate-50/70 border-slate-200',
    headerText: 'text-indigo-800',
  },
};

function statusLabelText(status: BscTrafficLight): { label: string; colorClass: string } {
  switch (status) {
    case 'HIJAU':
      return { label: 'Tercapai', colorClass: 'text-emerald-700' };
    case 'KUNING':
      return { label: 'Perhatian', colorClass: 'text-amber-700' };
    case 'MERAH':
      return { label: 'Kritis', colorClass: 'text-rose-700' };
    default:
      return { label: 'Belum Diisi', colorClass: 'text-slate-500' };
  }
}

export const BscStrategyMapView: React.FC<Props> = ({
  scorecard,
  canEdit,
  onUpdateObjectiveLinks,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const nodeRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [selectedId, setSelectedId] = useState<string | null>(
    scorecard.objectives[0]?.id || null
  );
  const [editingLinks, setEditingLinks] = useState(false);
  const [arrows, setArrows] = useState<ArrowSegment[]>([]);
  const [svgSize, setSvgSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });

  const selectedObjective = useMemo(
    () => scorecard.objectives.find((o) => o.id === selectedId) || null,
    [scorecard.objectives, selectedId]
  );

  const relatedMaps = useMemo(() => {
    const parents = new Set<string>();
    const children = new Set<string>();
    if (!selectedId) return { parents, children };

    const sel = scorecard.objectives.find((o) => o.id === selectedId);
    if (sel) {
      sel.causalParentIds.forEach((pid) => parents.add(pid));
    }
    scorecard.objectives.forEach((o) => {
      if (o.causalParentIds.includes(selectedId)) {
        children.add(o.id);
      }
    });
    return { parents, children };
  }, [scorecard.objectives, selectedId]);

  const computeArrows = useCallback(() => {
    const container = mapContainerRef.current;
    if (!container) return;
    const cRect = container.getBoundingClientRect();
    setSvgSize({ width: container.scrollWidth, height: container.scrollHeight });

    const nextArrows: ArrowSegment[] = [];
    scorecard.objectives.forEach((targetObj) => {
      const targetEl = nodeRefs.current[targetObj.id];
      if (!targetEl) return;
      const tRect = targetEl.getBoundingClientRect();

      targetObj.causalParentIds.forEach((parentId) => {
        const parentEl = nodeRefs.current[parentId];
        if (!parentEl) return;
        const pRect = parentEl.getBoundingClientRect();

        // Anchor from top-center of parent (lower tier) to bottom-center of target (upper tier)
        const isParentBelow = pRect.top >= tRect.top;
        const x1 = pRect.left - cRect.left + pRect.width / 2;
        const y1 = isParentBelow
          ? pRect.top - cRect.top
          : pRect.bottom - cRect.top;
        const x2 = tRect.left - cRect.left + tRect.width / 2;
        const y2 = isParentBelow
          ? tRect.bottom - cRect.top
          : tRect.top - cRect.top;

        nextArrows.push({
          id: `${parentId}__${targetObj.id}`,
          fromId: parentId,
          toId: targetObj.id,
          x1,
          y1,
          x2,
          y2,
        });
      });
    });

    setArrows(nextArrows);
  }, [scorecard.objectives]);

  useLayoutEffect(() => {
    computeArrows();
    const container = mapContainerRef.current;
    if (!container) return;
    const ro = new ResizeObserver(() => {
      computeArrows();
    });
    ro.observe(container);
    window.addEventListener('resize', computeArrows);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', computeArrows);
    };
  }, [computeArrows]);

  const handleToggleParentLink = (targetObj: BscObjective, candidateParentId: string) => {
    if (!canEdit) return;
    const exists = targetObj.causalParentIds.includes(candidateParentId);
    const next = exists
      ? targetObj.causalParentIds.filter((id) => id !== candidateParentId)
      : [...targetObj.causalParentIds, candidateParentId];
    onUpdateObjectiveLinks(targetObj.id, next);
  };

  const selectedMeasures = useMemo(
    () =>
      selectedObjective
        ? scorecard.measures.filter((m) => m.objectiveId === selectedObjective.id)
        : [],
    [scorecard.measures, selectedObjective]
  );

  const selectedInitiatives = useMemo(
    () =>
      selectedObjective
        ? scorecard.initiatives.filter((i) => i.objectiveId === selectedObjective.id)
        : [],
    [scorecard.initiatives, selectedObjective]
  );

  return (
    <div className="space-y-4">
      {/* Vision Anchor Bar */}
      <div className="bg-slate-900 text-white rounded-xl px-5 py-4 border border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              Visi Strategis Korporat · {scorecard.strategicHorizon}
            </p>
            <p className="text-base font-semibold text-white mt-0.5 leading-snug">
              “{scorecard.vision}”
            </p>
          </div>
          <div className="text-xs text-slate-300 shrink-0 md:text-right">
            <div>Alur Sebab-Akibat: Bawah ke Atas</div>
            <div className="text-slate-400 mt-0.5">
              Klik sasaran strategis untuk menyorot pendorong &amp; dampaknya
            </div>
          </div>
        </div>
      </div>

      {scorecard.objectives.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Target className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h3 className="text-sm font-semibold text-slate-800">
            Peta Strategi Belum Memiliki Sasaran Strategis
          </h3>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Gunakan tombol &ldquo;Muat Templat BUMD&rdquo; di bagian atas atau tambahkan sasaran strategis pada tab Matriks Scorecard &amp; KPI.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          {/* Interactive 4-Tier Strategy Map Canvas */}
          <div className="xl:col-span-8 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 overflow-x-auto">
            <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Peta Strategi 4 Perspektif (Kaplan &amp; Norton)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {scorecard.objectives.length} sasaran strategis · {arrows.length} relasi sebab-akibat aktif
                </p>
              </div>
              <div className="flex items-center gap-4 text-[11px] text-slate-600 shrink-0">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-emerald-600 inline-block" />
                  Pendorong (Driver)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-0.5 bg-sky-600 inline-block" />
                  Dampak (Outcome)
                </span>
              </div>
            </div>

            <div ref={mapContainerRef} className="relative min-w-[660px] space-y-6">
              {/* SVG Cause-and-Effect Arrows Layer */}
              <svg
                width={svgSize.width}
                height={svgSize.height}
                className="absolute inset-0 pointer-events-none z-10 overflow-visible"
              >
                <defs>
                  <marker
                    id="bsc-arrow-muted"
                    markerWidth="7"
                    markerHeight="7"
                    refX="6"
                    refY="3.5"
                    orient="auto"
                  >
                    <path d="M0,0.5 L6.5,3.5 L0,6.5 Z" fill="#cbd5e1" />
                  </marker>
                  <marker
                    id="bsc-arrow-driver"
                    markerWidth="8"
                    markerHeight="8"
                    refX="6.5"
                    refY="4"
                    orient="auto"
                  >
                    <path d="M0,0.5 L7.5,4 L0,7.5 Z" fill="#059669" />
                  </marker>
                  <marker
                    id="bsc-arrow-impact"
                    markerWidth="8"
                    markerHeight="8"
                    refX="6.5"
                    refY="4"
                    orient="auto"
                  >
                    <path d="M0,0.5 L7.5,4 L0,7.5 Z" fill="#0284c7" />
                  </marker>
                </defs>
                {arrows.map((a) => {
                  const isDriverEdge = selectedId !== null && a.toId === selectedId;
                  const isImpactEdge = selectedId !== null && a.fromId === selectedId;
                  const isHighlighted = isDriverEdge || isImpactEdge;

                  const dy = Math.abs(a.y2 - a.y1);
                  const ctrlOffset = Math.max(24, Math.min(72, dy * 0.45));
                  const c1y = a.y1 > a.y2 ? a.y1 - ctrlOffset : a.y1 + ctrlOffset;
                  const c2y = a.y1 > a.y2 ? a.y2 + ctrlOffset : a.y2 - ctrlOffset;
                  const pathD = `M ${a.x1} ${a.y1} C ${a.x1} ${c1y}, ${a.x2} ${c2y}, ${a.x2} ${a.y2}`;

                  const stroke = isDriverEdge
                    ? '#059669'
                    : isImpactEdge
                    ? '#0284c7'
                    : '#cbd5e1';
                  const marker = isDriverEdge
                    ? 'url(#bsc-arrow-driver)'
                    : isImpactEdge
                    ? 'url(#bsc-arrow-impact)'
                    : 'url(#bsc-arrow-muted)';

                  return (
                    <path
                      key={a.id}
                      d={pathD}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={isHighlighted ? 2.2 : 1.2}
                      strokeOpacity={selectedId ? (isHighlighted ? 0.95 : 0.35) : 0.7}
                      markerEnd={marker}
                    />
                  );
                })}
              </svg>

              {/* 4 Perspective Horizontal Tiers */}
              {BSC_PERSPECTIVE_ORDER.map((pid) => {
                const pConfig = scorecard.perspectives.find((p) => p.id === pid);
                const tierMeta = TIER_META[pid];
                const tierObjectives = scorecard.objectives.filter(
                  (o) => o.perspectiveId === pid
                );

                return (
                  <div
                    key={pid}
                    className={`relative rounded-xl border ${tierMeta.bandClass} p-3.5`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex items-baseline gap-2">
                        <span className="text-[11px] font-mono font-bold text-slate-400">
                          {tierMeta.tierNo}
                        </span>
                        <span className={`text-xs font-bold uppercase tracking-wide ${tierMeta.headerText}`}>
                          {pConfig?.shortName || tierMeta.label}
                        </span>
                        <span className="text-xs text-slate-500">
                          · {tierMeta.subtitle}
                        </span>
                      </div>
                      <div className="text-xs tabular-nums text-slate-600 font-medium">
                        Bobot {pConfig?.weightPct ?? 25}% · Skor{' '}
                        <span className="font-bold text-slate-900">
                          {pConfig?.status === 'BELUM_DIISI'
                            ? '—'
                            : formatBscNumber(pConfig?.computedScore ?? 0, 1)}
                        </span>
                      </div>
                    </div>

                    {tierObjectives.length === 0 ? (
                      <div className="text-xs text-slate-400 py-4 text-center">
                        Belum ada sasaran strategis pada perspektif ini.
                      </div>
                    ) : (
                      <div
                        className="grid gap-3 relative z-20"
                        style={{
                          gridTemplateColumns: `repeat(${Math.min(
                            Math.max(tierObjectives.length, 1),
                            4
                          )}, minmax(0, 1fr))`,
                        }}
                      >
                        {tierObjectives.map((obj) => {
                          const isSelected = obj.id === selectedId;
                          const isParent = relatedMaps.parents.has(obj.id);
                          const isChild = relatedMaps.children.has(obj.id);
                          const st = statusLabelText(obj.status);
                          const measureCount = scorecard.measures.filter(
                            (m) => m.objectiveId === obj.id
                          ).length;

                          let ringClass = 'border-slate-200 bg-white hover:border-slate-400';
                          if (isSelected) {
                            ringClass =
                              'border-emerald-600 bg-emerald-50/40 ring-2 ring-emerald-500/20';
                          } else if (isParent) {
                            ringClass = 'border-emerald-500 bg-white';
                          } else if (isChild) {
                            ringClass = 'border-sky-500 bg-white';
                          }

                          return (
                            <button
                              key={obj.id}
                              type="button"
                              ref={(el) => {
                                nodeRefs.current[obj.id] = el;
                              }}
                              onClick={() => {
                                setSelectedId(obj.id);
                                setEditingLinks(false);
                              }}
                              className={`text-left rounded-lg border p-3 transition-colors cursor-pointer ${ringClass}`}
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-mono font-bold text-slate-700">
                                  {obj.code}
                                </span>
                                <span className={`font-semibold tabular-nums ${st.colorClass}`}>
                                  {obj.status === 'BELUM_DIISI'
                                    ? 'Belum Diisi'
                                    : `${formatBscNumber(obj.computedScore, 1)} · ${st.label}`}
                                </span>
                              </div>
                              <div className="text-xs font-semibold text-slate-900 mt-1.5 leading-snug line-clamp-2">
                                {obj.title}
                              </div>
                              <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                                <span className="truncate max-w-[140px]">
                                  {obj.ownerUnitName}
                                </span>
                                <span className="shrink-0 tabular-nums">
                                  {measureCount} IK
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right-Hand Objective Inspector Panel */}
          <div className="xl:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            {selectedObjective ? (
              <>
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div>
                    <div className="text-[11px] font-mono font-semibold text-slate-500">
                      {selectedObjective.code} · {TIER_META[selectedObjective.perspectiveId].label}
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 mt-1 leading-snug">
                      {selectedObjective.title}
                    </h4>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-lg font-bold tabular-nums text-slate-900">
                      {selectedObjective.status === 'BELUM_DIISI'
                        ? '—'
                        : formatBscNumber(selectedObjective.computedScore, 1)}
                    </div>
                    <div
                      className={`text-[11px] font-semibold ${
                        statusLabelText(selectedObjective.status).colorClass
                      }`}
                    >
                      {statusLabelText(selectedObjective.status).label}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">
                  {selectedObjective.description || 'Belum ada uraian sasaran strategis.'}
                </p>

                <div className="text-xs text-slate-600 space-y-1.5 pt-1">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="text-slate-500">Pemilik:</span>
                    <span className="font-medium text-slate-800">
                      {selectedObjective.ownerUnitName}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <GitBranch className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="text-slate-500">Tema:</span>
                    <span className="font-medium text-slate-800">
                      {selectedObjective.strategicTheme || '—'}
                    </span>
                  </div>
                </div>

                {/* Cause-and-Effect Links Section */}
                <div className="pt-3 border-t border-slate-100">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h5 className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-emerald-700" />
                      Pendorong Sebab-Akibat ({selectedObjective.causalParentIds.length})
                    </h5>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => setEditingLinks((v) => !v)}
                        className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {editingLinks ? 'Selesai' : 'Ubah Relasi'}
                      </button>
                    )}
                  </div>

                  {editingLinks && canEdit ? (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      <p className="text-[11px] text-slate-500 mb-1">
                        Pilih sasaran strategis pendorong (driver) yang berkontribusi mencapai{' '}
                        <strong>{selectedObjective.code}</strong>:
                      </p>
                      {scorecard.objectives
                        .filter((cand) => cand.id !== selectedObjective.id)
                        .map((cand) => {
                          const checked = selectedObjective.causalParentIds.includes(cand.id);
                          return (
                            <button
                              key={cand.id}
                              type="button"
                              onClick={() => handleToggleParentLink(selectedObjective, cand.id)}
                              className={`w-full text-left flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                                checked
                                  ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                                  : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                              }`}
                            >
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                  checked
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'border-slate-300 bg-white'
                                }`}
                              >
                                {checked && <Check className="w-3 h-3" />}
                              </span>
                              <span className="font-mono font-semibold shrink-0">
                                {cand.code}
                              </span>
                              <span className="truncate">{cand.title}</span>
                            </button>
                          );
                        })}
                    </div>
                  ) : selectedObjective.causalParentIds.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      Sasaran fondasi (tidak memiliki sasaran pendorong di bawahnya).
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {selectedObjective.causalParentIds.map((pid) => {
                        const parentObj = scorecard.objectives.find((o) => o.id === pid);
                        if (!parentObj) return null;
                        return (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => setSelectedId(parentObj.id)}
                            className="w-full text-left flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-xs transition-colors cursor-pointer"
                          >
                            <span className="truncate text-slate-700">
                              <span className="font-mono font-semibold text-emerald-700 mr-1.5">
                                {parentObj.code}
                              </span>
                              {parentObj.title}
                            </span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Linked Measures */}
                <div className="pt-3 border-t border-slate-100">
                  <h5 className="text-xs font-bold text-slate-800 mb-2">
                    Indikator Ukuran Terkait ({selectedMeasures.length})
                  </h5>
                  {selectedMeasures.length === 0 ? (
                    <p className="text-xs text-slate-400">Belum ada indikator ukuran.</p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {selectedMeasures.map((m) => {
                        const st = statusLabelText(m.status);
                        return (
                          <div key={m.id} className="py-2 first:pt-0 last:pb-0">
                            <div className="flex items-start justify-between gap-2">
                              <div className="text-xs font-medium text-slate-800 leading-snug">
                                <span className="font-mono text-slate-500 mr-1.5">{m.code}</span>
                                {m.name}
                              </div>
                              <span
                                className={`text-xs font-bold tabular-nums shrink-0 ${st.colorClass}`}
                              >
                                {m.status === 'BELUM_DIISI'
                                  ? '—'
                                  : formatBscNumber(m.score, 1)}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                              Target: {formatBscNumber(m.target, 2)} {m.unit} · Realisasi:{' '}
                              <span className="font-semibold text-slate-700">
                                {m.actual !== null
                                  ? `${formatBscNumber(m.actual, 2)} ${m.unit}`
                                  : 'Belum diisi'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Linked Initiatives */}
                <div className="pt-3 border-t border-slate-100">
                  <h5 className="text-xs font-bold text-slate-800 mb-2">
                    Inisiatif Strategis Pendukung ({selectedInitiatives.length})
                  </h5>
                  {selectedInitiatives.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      Belum ada inisiatif strategis tertaut ke sasaran ini.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {selectedInitiatives.map((init) => (
                        <div
                          key={init.id}
                          className="text-xs border border-slate-200 rounded-lg p-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-semibold text-slate-500">
                              {init.code} · {init.status}
                            </span>
                            <span className="font-bold tabular-nums text-emerald-700">
                              {init.progressPct}%
                            </span>
                          </div>
                          <div className="font-medium text-slate-800 mt-0.5 leading-snug">
                            {init.title}
                          </div>
                          <div className="w-full bg-slate-100 h-1.5 rounded-full mt-2 overflow-hidden">
                            <div
                              className="bg-emerald-600 h-full rounded-full"
                              style={{ width: `${Math.min(100, Math.max(0, init.progressPct))}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="py-10 text-center text-xs text-slate-400">
                Pilih salah satu sasaran strategis pada Peta Strategi untuk melihat rincian indikator, inisiatif, dan hubungan sebab-akibat.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
