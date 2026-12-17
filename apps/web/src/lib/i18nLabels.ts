import type { ReportType, SurfaceHazard, VehicleClass, Verdict } from '@turnback/contracts';
import type { CameraPreset, DemoMode, Language } from './types';

export interface UiCopyShape {
  subtitle: string;
  demoBarLabel: string;
  modes: Record<DemoMode, string>;
  modesShort: Record<DemoMode, string>;
  replayBannerTitle: string;
  replayBannerDetail: string;
  vehicleLabel: string;
  vehicles: Record<VehicleClass, string>;
  vehiclesShort: Record<VehicleClass, string>;
  chainsLabel: string;
  chainsShort: string;
  chainsOn: string;
  chainsOff: string;
  departLabel: string;
  departShort: string;
  turnBackHeading: string;
  peakRiskLabel: string;
  updatedAgo: (mins: number) => string;
  doNotProceed: string;
  safeAlternativePrefix: string;
  safeUntil: string;
  downloadCard: string;
  offlineCardShort: string;
  offlineReady: string;
  copyLink: string;
  linkCopied: string;
  resetView: string;
  cameraPresets: Record<CameraPreset, string>;
  turnBackTickLabel: string;
  browserOffline: string;
  elevationTitle: string;
  freezingLevelLabel: string;
  scrubberHourLabel: string;
  playLabel: string;
  pauseLabel: string;
  noSignal: string;
  tempLabel: string;
  soilTempLabel: string;
  snowfallLabel: string;
  visibilityLabel: string;
  hazardLabel: string;
  riskScoreLabel: string;
  tabs: {
    reports: string;
    advisor: string;
    inspector: string;
  };
  reportFormTitle: string;
  checkpointLabel: string;
  reportTypeLabel: string;
  notePlaceholder: string;
  submitReport: string;
  retryDuplicate: string;
  ignoredForSafety: string;
  noReports: string;
  advisorOfflineTitle: string;
  advisorAskBtn: string;
  advisorInputPlaceholder: string;
  footerDisclaimer: string;
}

export const REPORT_TYPE_LABELS: Record<Language, Record<ReportType, string>> = {
  en: {
    POLICE_4X4_ONLY: 'Police 4×4 / Chains Checkpost',
    BLACK_ICE_SKID: 'Black Ice / Vehicle Skid',
    ROAD_BLOCKED: 'Road Blocked / Closed',
    ROAD_OPEN: 'Road Open / Clear',
  },
  hi: {
    POLICE_4X4_ONLY: 'पुलिस 4×4 / चेन बैरिकेड',
    BLACK_ICE_SKID: 'ब्लैक आइस / फिसलन',
    ROAD_BLOCKED: 'सड़क बंद / अवरुद्ध',
    ROAD_OPEN: 'सड़क खुली है',
  },
};

export const SURFACE_HAZARD_LABELS: Record<SurfaceHazard, string> = {
  DRY: 'Dry Surface',
  WET_SLIPPERY: 'Wet / Frost Slippery',
  MELT_REFREEZE_BLACK_ICE: 'Melt-Refreeze Black Ice',
  HARD_SNOWPACK_ICE: 'Hard Sub-Zero Snowpack',
  HEAVY_SNOW_LOW_VIS: 'Heavy Snow / Low Vis',
};

export const VERDICT_SHORT_LABELS: Record<Language, Record<Verdict, string>> = {
  en: {
    GO: 'GO',
    CAUTION: 'CAUTION',
    '4X4_ONLY': '4×4 ONLY',
    DO_NOT_CROSS: 'DO NOT CROSS',
  },
  hi: {
    GO: 'सुरक्षित (GO)',
    CAUTION: 'सावधान (CAUTION)',
    '4X4_ONLY': 'केवल 4×4',
    DO_NOT_CROSS: 'पार न करें',
  },
};
