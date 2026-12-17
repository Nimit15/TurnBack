'use client';

import type { VehicleClass } from '@turnback/contracts';
import { Car, Clock, Link2 } from 'lucide-react';
import { UI_COPY } from '../lib/i18n';
import type { Language } from '../lib/types';

interface TripControlBarProps {
  vehicle: VehicleClass;
  onChangeVehicle: (vehicle: VehicleClass) => void;
  snowChains: boolean;
  onToggleChains: (chains: boolean) => void;
  departHour: string;
  onChangeDepartHour: (hhmm: string) => void;
  lang: Language;
}

const VEHICLES: readonly VehicleClass[] = ['2WD_HATCH', '2WD_SUV', 'AWD_4X4'];
const DEPART_HOURS = Array.from({ length: 13 }, (_, idx) => {
  const hh = String(6 + idx).padStart(2, '0');
  return `${hh}:00`;
});

export function TripControlBar({
  vehicle,
  onChangeVehicle,
  snowChains,
  onToggleChains,
  departHour,
  onChangeDepartHour,
  lang,
}: TripControlBarProps) {
  const copy = UI_COPY[lang];

  return (
    <section
      className="rounded-xl border border-slate-800 bg-[#131B24] p-3"
      aria-label="Trip Parameters"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400">
            <Car className="h-3.5 w-3.5 text-slate-400" />
            {copy.vehicleLabel}:
          </span>
          <div className="flex flex-wrap gap-1">
            {VEHICLES.map((v) => {
              const active = vehicle === v;
              return (
                <button
                  key={v}
                  type="button"
                  onClick={() => onChangeVehicle(v)}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-sky-500/60 bg-sky-500/15 text-sky-200'
                      : 'border-slate-800 bg-[#0B1117] text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {copy.vehicles[v]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => onToggleChains(!snowChains)}
            aria-pressed={snowChains}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              snowChains
                ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-800 bg-[#0B1117] text-slate-400 hover:border-slate-700 hover:text-slate-200'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            {copy.chainsLabel}: {snowChains ? copy.chainsOn : copy.chainsOff}
          </button>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-400">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            <span>{copy.departLabel}</span>
            <select
              value={departHour}
              onChange={(e) => onChangeDepartHour(e.target.value)}
              className="tabular-nums rounded-lg border border-slate-700 bg-[#0B1117] px-2.5 py-1.5 text-xs font-semibold text-slate-100 focus:border-sky-500 focus:outline-none"
            >
              {DEPART_HOURS.map((hhmm) => (
                <option key={hhmm} value={hhmm}>
                  {hhmm} IST
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </section>
  );
}
