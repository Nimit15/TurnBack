import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'TurnBack — Himalayan Black-Ice & Turn-Back Planner',
  description:
    'Deterministic Himalayan black-ice risk, hourly 0°C freezing-level scrubber, and Safe Turn-Back Clock in IST.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0B1117] text-slate-100 antialiased">{children}</body>
    </html>
  );
}
