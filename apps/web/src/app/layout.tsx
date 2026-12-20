import type { Metadata, Viewport } from 'next';
import { Instrument_Serif, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const instrumentSerif = Instrument_Serif({
  subsets: ['latin'],
  weight: ['400'],
  style: ['normal', 'italic'],
  variable: '--font-display',
  display: 'swap',
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'TurnBack — Alpine Black-Ice & Turn-Back Planner',
  description:
    'Elevation-downscaled winter black-ice forecasts, custom mountain routing with Copernicus 90m DEM, interactive 3D topographic relief, and Safe Turn-Back Clock in IST.',
};

export const viewport: Viewport = {
  themeColor: '#F4F2EC',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${instrumentSerif.variable} ${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen bg-[#F4F2EC] font-sans text-[#111418] antialiased selection:bg-[#0369A1]/18 selection:text-[#111418]">
        {children}
      </body>
    </html>
  );
}
