import type { CorridorDefinition } from '@turnback/contracts';
import { UI_COPY, VERDICT_SHORT_LABELS } from './i18n';
import type { EvaluateApiResponse, Language } from './types';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const HEX_BY_VERDICT = {
  GO: '#10B981',
  CAUTION: '#F59E0B',
  '4X4_ONLY': '#F97316',
  DO_NOT_CROSS: '#EF4444',
} as const;

export function buildPocketCardHtml(
  corridor: CorridorDefinition,
  evaluation: EvaluateApiResponse,
  lang: Language,
): string {
  const copy = UI_COPY[lang];
  const color = HEX_BY_VERDICT[evaluation.verdict];
  const departSlot =
    evaluation.hourlyTimeline.find((s) => s.timeIst === evaluation.departHourIst) ??
    evaluation.hourlyTimeline[0];

  const turnBackText = evaluation.turnBackTimeIst
    ? `${evaluation.turnBackTimeIst.slice(11, 16)} IST`
    : copy.doNotProceed;
  const summaryText = lang === 'hi' ? evaluation.turnBackSummaryHi : evaluation.turnBackSummaryEn;
  const verdictLabel = lang === 'hi' ? evaluation.verdictLabelHi : evaluation.verdictLabelEn;

  const rowsHtml = corridor.checkpoints
    .map((cp) => {
      const cpEval = departSlot?.checkpoints.find((c) => c.checkpointId === cp.id);
      const cpTelemetry = evaluation.telemetryByCheckpoint?.[cp.id]?.find(
        (t) => t.timeIst === departSlot?.timeIst,
      );
      const cpColor = cpEval ? HEX_BY_VERDICT[cpEval.verdict] : '#94A3B8';
      const name = lang === 'hi' ? cp.nameHi : cp.name;
      const signalBadge = cp.hasMobileNetwork
        ? '<span style="color:#10B981;">Signal OK</span>'
        : '<span style="color:#F59E0B;font-weight:700;">DEAD ZONE</span>';
      const tempText = cpTelemetry ? `${cpTelemetry.temperature2m.toFixed(1)}°C` : '—';
      const soilText = cpTelemetry ? `${cpTelemetry.soilTemperature0cm.toFixed(1)}°C` : '—';

      return `<tr>
        <td><strong>${escapeHtml(name)}</strong><br><small style="color:#94A3B8;">Shelter: ${escapeHtml(cp.shelterTown)}</small></td>
        <td class="num">${cp.elevationM} m</td>
        <td>${signalBadge}</td>
        <td class="num">${escapeHtml(tempText)} / ${escapeHtml(soilText)}</td>
        <td class="num">${cpEval ? cpEval.riskScore : '—'}/100</td>
        <td><span class="pill" style="border-color:${cpColor};color:${cpColor};">${cpEval ? escapeHtml(VERDICT_SHORT_LABELS[lang][cpEval.verdict]) : '—'}</span></td>
      </tr>`;
    })
    .join('\n');

  const altHtml = evaluation.safeAlternative
    ? `<div class="box" style="border-color:#10B981;">
        <strong>${escapeHtml(copy.safeAlternativePrefix)}:</strong>
        ${escapeHtml(evaluation.safeAlternative.checkpointName)} (${evaluation.safeAlternative.elevationM}m)
        ${evaluation.safeAlternative.safeUntilIst ? `${escapeHtml(copy.safeUntil)} ${escapeHtml(evaluation.safeAlternative.safeUntilIst.slice(11, 16))} IST` : ''}
      </div>`
    : '';

  const replayBanner = evaluation.isHistoricalReplay
    ? `<div class="banner">⚠ ${escapeHtml(copy.replayBannerTitle)} — ${escapeHtml(copy.replayBannerDetail)}</div>`
    : '';

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>TurnBack Offline Card — ${escapeHtml(corridor.name)}</title>
<style>
  body { margin:0; padding:16px; background:#0B1117; color:#E6EDF3; font-family:system-ui,-apple-system,sans-serif; line-height:1.45; }
  .card { max-width:720px; margin:0 auto; background:#131B24; border:1px solid #263241; border-radius:12px; padding:18px; }
  .num { font-variant-numeric:tabular-nums; white-space:nowrap; }
  .banner { background:#78350F; color:#FDE68A; border:1px solid #F59E0B; border-radius:8px; padding:8px 12px; font-weight:700; margin-bottom:12px; font-size:13px; }
  .hero { display:flex; flex-wrap:wrap; justify-content:space-between; gap:12px; border-bottom:1px solid #263241; padding-bottom:14px; margin-bottom:14px; }
  .pill { display:inline-block; padding:3px 9px; border-radius:999px; border:1px solid; font-size:12px; font-weight:700; }
  .clock { font-size:28px; font-weight:800; margin:4px 0; }
  .box { border:1px solid #263241; background:#0E151D; border-radius:8px; padding:10px 12px; margin-bottom:12px; font-size:13px; }
  table { width:100%; border-collapse:collapse; font-size:13px; margin-top:8px; }
  th, td { text-align:left; padding:8px 6px; border-bottom:1px solid #1E2936; }
  th { color:#94A3B8; font-size:11px; text-transform:uppercase; }
  .footer { margin-top:14px; font-size:11px; color:#94A3B8; border-top:1px solid #263241; padding-top:10px; }
  @media print {
    @page { margin: 12mm; }
    * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body { margin:0; padding:0; background:#fff; color:#111827; }
    .card { max-width:none; background:#fff; border:1px solid #cbd5e1; box-shadow:none; break-inside:avoid; }
    .hero { border-bottom-color:#cbd5e1; }
    .box { background:#f8fafc; color:#111827; border-color:#cbd5e1; break-inside:avoid; }
    .banner { background:#fef3c7; color:#78350f; border-color:#d97706; break-inside:avoid; }
    th { color:#334155; border-bottom-color:#94a3b8; }
    td { color:#111827; border-bottom-color:#e2e8f0; }
    tr { break-inside:avoid; }
    small, .footer { color:#475569 !important; border-top-color:#cbd5e1; }
  }
</style>
</head>
<body>
  <div class="card">
    ${replayBanner}
    <div class="hero">
      <div>
        <div style="font-size:12px;color:#94A3B8;">TURNBACK OFFLINE DEAD-ZONE POCKET CARD</div>
        <h1 style="margin:4px 0 2px;font-size:20px;">${escapeHtml(lang === 'hi' ? corridor.nameHi : corridor.name)}</h1>
        <div style="font-size:12px;color:#94A3B8;">${escapeHtml(corridor.state)} · ${escapeHtml(copy.vehicles[evaluation.vehicle])} · Chains: ${evaluation.snowChains ? 'ON' : 'OFF'} · Depart: ${escapeHtml(evaluation.departHourIst.slice(11, 16))} IST</div>
      </div>
      <div style="text-align:right;">
        <span class="pill" style="border-color:${color};color:${color};">${escapeHtml(verdictLabel)}</span>
        <div class="clock num" style="color:${color};">${escapeHtml(turnBackText)}</div>
      </div>
    </div>
    <div class="box">${escapeHtml(summaryText)}</div>
    ${altHtml}
    <div class="box">
      <strong>Emergency Helplines:</strong> National <strong>${escapeHtml(corridor.emergencyHelplines.national)}</strong> · ${escapeHtml(corridor.emergencyHelplines.localLabel)}: <strong class="num">${escapeHtml(corridor.emergencyHelplines.localNumber)}</strong>
    </div>
    <table>
      <thead>
        <tr>
          <th>Checkpoint</th><th>Elev</th><th>Signal</th><th>Air / Road</th><th>Risk</th><th>Verdict</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="footer">
      Generated: ${escapeHtml(evaluation.evaluatedAtUtc)} · Cache age: ${evaluation.dataFreshness.ageMinutes}m<br>
      ${escapeHtml(copy.footerDisclaimer)}
    </div>
  </div>
</body>
</html>`;
}

export function downloadPocketCard(
  corridor: CorridorDefinition,
  evaluation: EvaluateApiResponse,
  lang: Language,
): void {
  const html = buildPocketCardHtml(corridor, evaluation, lang);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `turnback-pocket-card-${corridor.id}.html`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
