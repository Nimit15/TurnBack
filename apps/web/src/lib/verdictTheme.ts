import type { Verdict } from '@turnback/contracts';

export interface VerdictStyle {
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  accentHex: string;
  glowBg: string;
}

export const VERDICT_STYLES: Record<Verdict, VerdictStyle> = {
  GO: {
    badgeBg: 'bg-emerald-500/15',
    badgeText: 'text-emerald-300',
    badgeBorder: 'border-emerald-500/40',
    accentHex: '#10B981',
    glowBg: 'from-emerald-500/10 to-transparent',
  },
  CAUTION: {
    badgeBg: 'bg-amber-500/15',
    badgeText: 'text-amber-300',
    badgeBorder: 'border-amber-500/40',
    accentHex: '#F59E0B',
    glowBg: 'from-amber-500/10 to-transparent',
  },
  '4X4_ONLY': {
    badgeBg: 'bg-orange-500/15',
    badgeText: 'text-orange-300',
    badgeBorder: 'border-orange-500/40',
    accentHex: '#F97316',
    glowBg: 'from-orange-500/10 to-transparent',
  },
  DO_NOT_CROSS: {
    badgeBg: 'bg-red-500/15',
    badgeText: 'text-red-300',
    badgeBorder: 'border-red-500/40',
    accentHex: '#EF4444',
    glowBg: 'from-red-500/10 to-transparent',
  },
};
