import type { Verdict } from '@turnback/contracts';

export interface VerdictStyle {
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  accentHex: string;
  tintBg: string;
}

export const VERDICT_STYLES: Record<Verdict, VerdictStyle> = {
  GO: {
    badgeBg: 'bg-[#EBF5EE]',
    badgeText: 'text-[#15803D]',
    badgeBorder: 'border-[#15803D]/30',
    accentHex: '#15803D',
    tintBg: 'bg-[#EBF5EE]/70',
  },
  CAUTION: {
    badgeBg: 'bg-[#FCF3E6]',
    badgeText: 'text-[#9A4A06]',
    badgeBorder: 'border-[#B45309]/35',
    accentHex: '#B45309',
    tintBg: 'bg-[#FCF3E6]/75',
  },
  '4X4_ONLY': {
    badgeBg: 'bg-[#FCEFE8]',
    badgeText: 'text-[#B9380C]',
    badgeBorder: 'border-[#C2410C]/35',
    accentHex: '#C2410C',
    tintBg: 'bg-[#FCEFE8]/75',
  },
  DO_NOT_CROSS: {
    badgeBg: 'bg-[#FDECEC]',
    badgeText: 'text-[#B91C1C]',
    badgeBorder: 'border-[#B91C1C]/35',
    accentHex: '#B91C1C',
    tintBg: 'bg-[#FDECEC]/80',
  },
};
