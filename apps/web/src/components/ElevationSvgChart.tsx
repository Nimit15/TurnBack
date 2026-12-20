'use client';

import type { CorridorDefinition, HourlyTimelineSlot } from '@turnback/contracts';
import { UI_COPY } from '../lib/i18n';
import type { Language } from '../lib/types';
import { VERDICT_STYLES } from '../lib/verdictTheme';

interface ElevationSvgChartProps {
  corridor: CorridorDefinition;
  activeSlot: HourlyTimelineSlot;
  selectedCheckpointId: string;
  onSelectCheckpoint: (id: string) => void;
  minEl: number;
  elSpan: number;
  lang: Language;
}

const SVG_W = 840;
const SVG_H = 310;
const PAD = { top: 44, right: 56, bottom: 52, left: 68 };
const PLOT_W = SVG_W - PAD.left - PAD.right;
const PLOT_H = SVG_H - PAD.top - PAD.bottom;

export function ElevationSvgChart({
  corridor,
  activeSlot,
  selectedCheckpointId,
  onSelectCheckpoint,
  minEl,
  elSpan,
  lang,
}: ElevationSvgChartProps) {
  const copy = UI_COPY[lang];
  const checkpoints = corridor.checkpoints;
  const maxDist = Math.max(1, checkpoints[checkpoints.length - 1]?.distanceFromStartKm ?? 1);

  const xOf = (distKm: number): number => PAD.left + (distKm / maxDist) * PLOT_W;
  const yOf = (elevM: number): number => {
    const ratio = (elevM - minEl) / elSpan;
    return PAD.top + PLOT_H - Math.max(0, Math.min(1, ratio)) * PLOT_H;
  };

  const ridgePoints = checkpoints.map(
    (cp) => `${xOf(cp.distanceFromStartKm).toFixed(1)},${yOf(cp.elevationM).toFixed(1)}`,
  );
  const areaPoints = [
    `${PAD.left},${PAD.top + PLOT_H}`,
    ...ridgePoints,
    `${PAD.left + PLOT_W},${PAD.top + PLOT_H}`,
  ].join(' ');

  const freezingM = activeSlot.corridorFreezingLevelM;
  const freezingY = yOf(freezingM);
  const gridSteps = [0, 0.33, 0.66, 1].map((t) => Math.round(minEl + t * elSpan));

  return (
    <div className="hidden sm:block">
      <svg
        viewBox={`0 0 ${SVG_W} ${SVG_H}`}
        className="h-auto w-full select-none"
        role="img"
        aria-label="Corridor elevation and freezing level cross-section"
      >
        <defs>
          <linearGradient id="alpinePaperRidgeFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9B9586" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#DDD8CD" stopOpacity="0.16" />
          </linearGradient>
        </defs>

        {gridSteps.map((elev) => {
          const gy = yOf(elev);
          return (
            <g key={elev}>
              <line
                x1={PAD.left}
                y1={gy}
                x2={PAD.left + PLOT_W}
                y2={gy}
                stroke="rgba(17,20,24,0.12)"
                strokeWidth="1"
              />
              <text
                x={PAD.left - 10}
                y={gy + 4}
                textAnchor="end"
                className="fill-[#5A6068] font-mono text-[10px] tabular-nums"
              >
                {elev.toLocaleString()}m
              </text>
            </g>
          );
        })}

        <polygon points={areaPoints} fill="url(#alpinePaperRidgeFill)" />
        <polyline
          points={ridgePoints.join(' ')}
          fill="none"
          stroke="#111418"
          strokeWidth="2"
          strokeLinejoin="round"
        />

        <g>
          <line
            x1={PAD.left}
            y1={freezingY}
            x2={PAD.left + PLOT_W}
            y2={freezingY}
            stroke="#0369A1"
            strokeWidth="1.5"
            strokeDasharray="6 4"
          />
          <rect
            x={PAD.left + 8}
            y={Math.max(4, freezingY - 22)}
            width="192"
            height="18"
            rx="3"
            fill="#FAF9F5"
            stroke="#0369A1"
            strokeWidth="1"
          />
          <text
            x={PAD.left + 104}
            y={Math.max(16, freezingY - 10)}
            textAnchor="middle"
            className="fill-[#0369A1] font-mono text-[10px] font-semibold tabular-nums"
          >
            0°C Freezing Level: {freezingM.toLocaleString()}m
          </text>
        </g>

        {checkpoints.map((cp, idx) => {
          const cx = xOf(cp.distanceFromStartKm);
          const cy = yOf(cp.elevationM);
          const cpEval = activeSlot.checkpoints.find((c) => c.checkpointId === cp.id);
          const style = VERDICT_STYLES[cpEval?.verdict ?? 'GO'];
          const isSelected = cp.id === selectedCheckpointId;
          const pulse = cpEval?.blackIceLikely === true || cpEval?.verdict === 'DO_NOT_CROSS';
          const labelAbove = idx % 2 === 0;
          const labelY = labelAbove ? Math.max(20, cy - 28) : Math.min(SVG_H - 22, cy + 24);
          const anchor = idx === 0 ? 'start' : idx === checkpoints.length - 1 ? 'end' : 'middle';

          return (
            <g
              key={cp.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelectCheckpoint(cp.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectCheckpoint(cp.id);
                }
              }}
              className="cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0369A1]"
            >
              {pulse ? (
                <circle
                  cx={cx}
                  cy={cy}
                  r="11"
                  fill={style.accentHex}
                  opacity="0.3"
                  className="alpine-node-pulse"
                />
              ) : null}
              {isSelected ? (
                <circle cx={cx} cy={cy} r="11" fill="none" stroke="#0369A1" strokeWidth="2" />
              ) : null}
              <circle
                cx={cx}
                cy={cy}
                r="6.5"
                fill={style.accentHex}
                stroke="#FAF9F5"
                strokeWidth="2"
              />
              <text
                x={cx}
                y={labelY}
                textAnchor={anchor}
                className="fill-[#111418] text-[11px] font-semibold"
              >
                {lang === 'hi' ? cp.nameHi : cp.name}
              </text>
              <text
                x={cx}
                y={labelY + 12}
                textAnchor={anchor}
                className="fill-[#5A6068] font-mono text-[10px] tabular-nums"
              >
                {cp.elevationM.toLocaleString()}m{!cp.hasMobileNetwork ? ` · ${copy.noSignal}` : ''}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
