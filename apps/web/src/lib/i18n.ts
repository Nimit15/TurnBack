import type { ReportType, SurfaceHazard, VehicleClass, Verdict } from '@turnback/contracts';
import type { DemoMode, Language } from './types';

export const UI_COPY: Record<
  Language,
  {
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
    resetView: string;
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
> = {
  en: {
    subtitle: 'Himalayan Black-Ice & Turn-Back Planner',
    demoBarLabel: 'Scenario',
    modes: {
      live: 'Live Telemetry (Dec 2026)',
      dec6_replay: 'Dec 6 Atal Tunnel Replay',
      barrier_demo: 'Barrier + Idempotency Demo',
    },
    modesShort: {
      live: 'Live',
      dec6_replay: 'Dec 6 Replay',
      barrier_demo: 'Barrier Demo',
    },
    replayBannerTitle: 'HISTORICAL REPLAY',
    replayBannerDetail:
      'Dec 6, 2026 Atal Tunnel afternoon black-ice freeze simulation (not live weather).',
    vehicleLabel: 'Vehicle Class',
    vehicles: {
      '2WD_HATCH': '2WD Hatchback / Sedan',
      '2WD_SUV': '2WD SUV',
      AWD_4X4: '4×4 / AWD',
    },
    vehiclesShort: {
      '2WD_HATCH': '2WD Hatch',
      '2WD_SUV': '2WD SUV',
      AWD_4X4: '4×4',
    },
    chainsLabel: 'Snow Chains',
    chainsShort: 'Chains',
    chainsOn: 'ON',
    chainsOff: 'OFF',
    departLabel: 'Departure (IST)',
    departShort: 'Depart',
    turnBackHeading: 'Safe Turn-Back Time (IST)',
    peakRiskLabel: 'Peak Risk',
    updatedAgo: (mins: number) => `Updated ${mins}m ago`,
    doNotProceed: 'DO NOT PROCEED',
    safeAlternativePrefix: 'Safe alternative',
    safeUntil: 'until',
    downloadCard: 'Download Offline Dead-Zone Card',
    offlineCardShort: 'Offline Card',
    offlineReady: 'Offline Cache Ready',
    resetView: 'Reset View',
    browserOffline: 'Offline Mode — Using Cached Evaluation',
    elevationTitle: 'Corridor Elevation Profile & 0°C Freezing-Level Scrubber',
    freezingLevelLabel: '0°C Freezing Level',
    scrubberHourLabel: 'Inspect Hour (IST)',
    playLabel: 'Play Day',
    pauseLabel: 'Pause',
    noSignal: 'No Signal',
    tempLabel: 'Air Temp',
    soilTempLabel: 'Road / Soil 0cm',
    snowfallLabel: 'Snowfall',
    visibilityLabel: 'Visibility',
    hazardLabel: 'Surface Hazard',
    riskScoreLabel: 'Risk Score',
    tabs: {
      reports: 'Field Reports',
      advisor: 'TurnBack Advisor',
      inspector: 'AWS & Safety Inspector',
    },
    reportFormTitle: 'Log Checkpoint Field Report',
    checkpointLabel: 'Checkpoint',
    reportTypeLabel: 'Condition',
    notePlaceholder: 'Optional brief note (e.g., skid near culvert)...',
    submitReport: 'Submit Report',
    retryDuplicate: 'Test Duplicate Retry (Same Key)',
    ignoredForSafety: 'Ignored for safety clearance',
    noReports: 'No field reports logged for this corridor yet.',
    advisorOfflineTitle: 'Advisor offline (Step 4) — deterministic Turn-Back Clock remains active',
    advisorAskBtn: 'Ask Advisor',
    advisorInputPlaceholder: 'Ask about this corridor, chains, or safe snow stops...',
    footerDisclaimer:
      'Weather data by Open-Meteo (CC BY 4.0) · Meteorological black-ice risk estimate, not an asphalt sensor. Police barricades and on-ground road conditions always supersede.',
  },
  hi: {
    subtitle: 'हिमालयी ब्लैक-आइस और सुरक्षित वापसी योजनाकार',
    demoBarLabel: 'मोड',
    modes: {
      live: 'लाइव मौसम (दिसंबर 2026)',
      dec6_replay: '6 दिसंबर अटल टनल रीप्ले',
      barrier_demo: 'बैरिकेड + इडेम्पोटेंसी डेमो',
    },
    modesShort: {
      live: 'लाइव',
      dec6_replay: '6 दिसं रीप्ले',
      barrier_demo: 'बैरिकेड डेमो',
    },
    replayBannerTitle: 'ऐतिहासिक रीप्ले (HISTORICAL REPLAY)',
    replayBannerDetail: '6 दिसंबर 2026 अटल टनल ब्लैक-आइस घटना का सिमुलेशन (लाइव मौसम नहीं)।',
    vehicleLabel: 'वाहन श्रेणी',
    vehicles: {
      '2WD_HATCH': '2WD हैचबैक / सेडान',
      '2WD_SUV': '2WD एसयूवी',
      AWD_4X4: '4×4 / AWD',
    },
    vehiclesShort: {
      '2WD_HATCH': '2WD हैच',
      '2WD_SUV': '2WD SUV',
      AWD_4X4: '4×4',
    },
    chainsLabel: 'स्नो चेन',
    chainsShort: 'चेन',
    chainsOn: 'चालू',
    chainsOff: 'बंद',
    departLabel: 'प्रस्थान समय (IST)',
    departShort: 'प्रस्थान',
    turnBackHeading: 'सुरक्षित वापसी समय (IST)',
    peakRiskLabel: 'शीर्ष जोखिम',
    updatedAgo: (mins: number) => `${mins} मिनट पहले अपडेट`,
    doNotProceed: 'आगे न बढ़ें',
    safeAlternativePrefix: 'सुरक्षित विकल्प',
    safeUntil: 'तक सुरक्षित',
    downloadCard: 'ऑफ़लाइन डेड-ज़ोन कार्ड डाउनलोड करें',
    offlineCardShort: 'ऑफ़लाइन कार्ड',
    offlineReady: 'ऑफ़लाइन कैश तैयार',
    resetView: 'व्यू रीसेट',
    browserOffline: 'ऑफ़लाइन मोड — कैश डेटा सक्रिय',
    elevationTitle: 'ऊंचाई प्रोफ़ाइल और 0°C फ़्रीज़िंग-लेवल स्क्रबर',
    freezingLevelLabel: '0°C फ़्रीज़िंग स्तर',
    scrubberHourLabel: 'समय देखें (IST)',
    playLabel: 'दिन चलाएं',
    pauseLabel: 'रोकें',
    noSignal: 'नेटवर्क नहीं',
    tempLabel: 'हवा तापमान',
    soilTempLabel: 'सड़क / मिट्टी 0cm',
    snowfallLabel: 'बर्फबारी',
    visibilityLabel: 'दृश्यता',
    hazardLabel: 'सतह जोखिम',
    riskScoreLabel: 'जोखिम स्कोर',
    tabs: {
      reports: 'फ़ील्ड रिपोर्ट',
      advisor: 'सलाहकार (Advisor)',
      inspector: 'AWS व सुरक्षा निरीक्षक',
    },
    reportFormTitle: 'चेकपोस्ट फ़ील्ड रिपोर्ट दर्ज करें',
    checkpointLabel: 'चेकपोस्ट',
    reportTypeLabel: 'स्थिति',
    notePlaceholder: 'संक्षिप्त टिप्पणी (वैकल्पिक)...',
    submitReport: 'रिपोर्ट भेजें',
    retryDuplicate: 'डुप्लिकेट रीट्राई टेस्ट (वही कुंजी)',
    ignoredForSafety: 'सुरक्षा कारणों से अनदेखा',
    noReports: 'इस मार्ग के लिए अभी कोई फ़ील्ड रिपोर्ट नहीं है।',
    advisorOfflineTitle: 'सलाहकार ऑफ़लाइन (Step 4) — सटीक टर्न-बैक क्लॉक सक्रिय है',
    advisorAskBtn: 'सलाह पूछें',
    advisorInputPlaceholder: 'सुरक्षित स्टॉप या स्नो चेन के बारे में पूछें...',
    footerDisclaimer:
      'मौसम डेटा Open-Meteo (CC BY 4.0) द्वारा · यह मौसम-आधारित ब्लैक-आइस अनुमान है, सड़क सेंसर नहीं। पुलिस बैरिकेड और स्थानीय प्रशासन के निर्देश हमेशा सर्वोपरि हैं।',
  },
};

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
