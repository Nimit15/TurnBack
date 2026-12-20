'use client';

import type { VehicleClass } from '@turnback/contracts';
import { RotateCcw } from 'lucide-react';
import { UI_COPY } from '../lib/i18n';
import type { CameraPreset, Language } from '../lib/types';

interface TripControlsBarProps {
  vehicle: VehicleClass;
  onChangeVehicle: (v: VehicleClass) => void;
  snowChains: boolean;
  onToggleChains: (next: boolean) => void;
  departHour: string;
  onChangeDepartHour: (h: string) => void;
  viewMode: '3d' | '2d';
  onChangeViewMode: (m: '3d' | '2d') => void;
  cameraPreset: CameraPreset;
  onSelectCameraPreset: (p: CameraPreset) => void;
  onResetView: () => void;
  lang: Language;
}

const VEHICLES: readonly VehicleClass[] = ['2WD_HATCH', '2WD_SUV', 'AWD_4X4'];
const CAMERA_PRESETS: readonly CameraPreset[] = ['overview', 'freeze', 'summit'];
const DEPART_HOURS = Array.from({ length: 13 }, (_, i) => `${String(i + 6).padStart(2, '0')}:00`);

export function TripControlsBar({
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
}: TripControlsBarProps) {
  const copy = UI_COPY[lang];

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#111418]/12 bg-[#ECE9E0]/65 px-4 py-2 sm:px-5">
      <div className="flex flex-wrap items-center gap-2">
        <div
          role="group"
          aria-label={copy.vehicleLabel}
          className="inline-flex overflow-hidden rounded border border-[#111418]/15 bg-[#FAF9F5]"
        >
          {VEHICLES.map((v) => {
            const active = v === vehicle;
            return (
              <button
                key={v}
                type="button"
                onClick={() => onChangeVehicle(v)}
                aria-pressed={active}
                className={`px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none ${
                  active
                    ? 'bg-[#111418] text-[#FAF9F5]'
                    : 'text-[#474D54] hover:bg-[#ECE9E0] hover:text-[#111418]'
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
          className={`rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none ${
            snowChains
              ? 'border-[#0369A1]/50 bg-[#E6F1F8] text-[#0369A1]'
              : 'border-[#111418]/15 bg-[#FAF9F5] text-[#474D54] hover:text-[#111418]'
          }`}
        >
          {copy.chainsShort}: {snowChains ? copy.chainsOn : copy.chainsOff}
        </button>

        <label className="inline-flex items-center gap-1.5 text-[11px] text-[#5A6068]">
          <span>{copy.departShort}</span>
          <select
            value={departHour}
            onChange={(e) => onChangeDepartHour(e.target.value)}
            className="rounded border border-[#111418]/15 bg-[#FAF9F5] px-2 py-1 font-mono text-[11px] font-medium text-[#111418] tabular-nums focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none"
          >
            {DEPART_HOURS.map((h) => (
              <option key={h} value={h}>
                {h} IST
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {viewMode === '3d' ? (
          <div
            role="group"
            aria-label="Camera angle"
            className="inline-flex overflow-hidden rounded border border-[#111418]/15 bg-[#FAF9F5]"
          >
            {CAMERA_PRESETS.map((preset) => {
              const active = preset === cameraPreset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => onSelectCameraPreset(preset)}
                  aria-pressed={active}
                  className={`px-2 py-1 text-[11px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none ${
                    active
                      ? 'bg-[#E6F1F8] font-semibold text-[#0369A1]'
                      : 'text-[#474D54] hover:bg-[#ECE9E0] hover:text-[#111418]'
                  }`}
                >
                  {copy.cameraPresets[preset]}
                </button>
              );
            })}
            <button
              type="button"
              onClick={onResetView}
              aria-label={copy.resetView}
              className="border-l border-[#111418]/12 px-2 py-1 text-[#474D54] transition-colors hover:bg-[#ECE9E0] hover:text-[#111418] focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        <div
          role="group"
          aria-label="Visualization mode"
          className="inline-flex overflow-hidden rounded border border-[#111418]/15 bg-[#FAF9F5]"
        >
          {(['3d', '2d'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onChangeViewMode(m)}
              aria-pressed={viewMode === m}
              className={`px-2 py-1 font-mono text-[11px] font-semibold uppercase transition-colors focus-visible:ring-2 focus-visible:ring-[#0369A1] focus-visible:outline-none ${
                viewMode === m
                  ? 'bg-[#111418] text-[#FAF9F5]'
                  : 'text-[#474D54] hover:bg-[#ECE9E0] hover:text-[#111418]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
