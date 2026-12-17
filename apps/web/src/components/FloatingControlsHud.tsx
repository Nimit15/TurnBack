'use client';

import type { VehicleClass } from '@turnback/contracts';
import { Clock, Eye, Link2, RotateCcw } from 'lucide-react';
import { UI_COPY } from '../lib/i18n';
import type { CameraPreset, Language } from '../lib/types';

interface FloatingControlsHudProps {
  vehicle: VehicleClass;
  onChangeVehicle: (vehicle: VehicleClass) => void;
  snowChains: boolean;
  onToggleChains: (chains: boolean) => void;
  departHour: string;
  onChangeDepartHour: (hhmm: string) => void;
  viewMode: '3d' | '2d';
  onChangeViewMode: (mode: '3d' | '2d') => void;
  cameraPreset: CameraPreset;
  onSelectCameraPreset: (preset: CameraPreset) => void;
  onResetView: () => void;
  lang: Language;
  className?: string;
}

const VEHICLES: readonly VehicleClass[] = ['2WD_HATCH', '2WD_SUV', 'AWD_4X4'];
const CAMERA_PRESETS: readonly CameraPreset[] = ['overview', 'freeze', 'summit'];
const DEPART_HOURS = Array.from({ length: 13 }, (_, idx) => {
  const hh = String(6 + idx).padStart(2, '0');
  return `${hh}:00`;
});

export function FloatingControlsHud({
  vehicle,
  onChangeVehicle,
  snowChains,
  onToggleChains,
  departHour,
  onChangeDepartHour,
  viewMode,
  onChangeViewMode,
  cameraPreset,
  onSelectCameraPreset,
  onResetView,
  lang,
  className = '',
}: FloatingControlsHudProps) {
  const copy = UI_COPY[lang];

  return (
    <section
      aria-label="Trip & Stage Controls"
      className={`flex flex-wrap items-center justify-end gap-1.5 rounded-xl border border-white/[0.08] bg-[#0B0F14]/75 p-1.5 backdrop-blur-md ${className}`}
    >
      <div className="flex items-center rounded-lg border border-white/[0.06] bg-black/30 p-0.5">
        {VEHICLES.map((v) => {
          const active = vehicle === v;
          return (
            <button
              key={v}
              type="button"
              onClick={() => onChangeVehicle(v)}
              className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                active ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {copy.vehiclesShort[v]}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => onToggleChains(!snowChains)}
        aria-pressed={snowChains}
        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
          snowChains
            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
            : 'border-white/[0.06] bg-black/30 text-slate-400 hover:text-slate-200'
        }`}
      >
        <Link2 className="h-3 w-3" />
        {copy.chainsShort}
      </button>

      <label className="inline-flex items-center gap-1 rounded-lg border border-white/[0.06] bg-black/30 px-2 py-1 text-[11px] text-slate-400">
        <Clock className="h-3 w-3" />
        <select
          value={departHour}
          onChange={(e) => onChangeDepartHour(e.target.value)}
          aria-label={copy.departLabel}
          className="font-mono tabular-nums bg-transparent text-[11px] font-semibold text-slate-100 focus:outline-none"
        >
          {DEPART_HOURS.map((hhmm) => (
            <option key={hhmm} value={hhmm} className="bg-[#0D1117] text-slate-100">
              {hhmm}
            </option>
          ))}
        </select>
      </label>

      <div
        className="inline-flex rounded-lg border border-white/[0.06] bg-black/30 p-0.5"
        role="group"
        aria-label="Terrain View Mode"
      >
        {(['3d', '2d'] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onChangeViewMode(m)}
            className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold uppercase transition ${
              viewMode === m
                ? 'bg-white/[0.12] text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {m}
          </button>
        ))}
      </div>

      {viewMode === '3d' ? (
        <div
          className="flex items-center gap-0.5 rounded-lg border border-white/[0.06] bg-black/30 p-0.5"
          role="group"
          aria-label="Camera Presets"
        >
          <Eye className="mx-1 h-3 w-3 text-slate-400" />
          {CAMERA_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => onSelectCameraPreset(preset)}
              className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                cameraPreset === preset
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {copy.cameraPresets[preset]}
            </button>
          ))}
          <button
            type="button"
            onClick={onResetView}
            title={copy.resetView}
            aria-label={copy.resetView}
            className="rounded-md px-1.5 py-1 text-slate-400 transition hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        </div>
      ) : null}
    </section>
  );
}
