import { GeistSans } from 'geist/font/sans';
import {
  IBM_Plex_Mono,
  IBM_Plex_Sans,
  Inter,
  Inter_Tight,
  JetBrains_Mono,
  Orbitron,
  Roboto,
  Source_Code_Pro,
  Source_Sans_3,
  Space_Mono,
} from 'next/font/google';
import localFont from 'next/font/local';

const glide = localFont({
  src: [
    {
      path: './fonts/glide-variable.woff2',
      weight: '100 950',
      style: 'normal',
    },
    {
      path: './fonts/glide-variable-italic.woff2',
      weight: '100 950',
      style: 'italic',
    },
  ],
  variable: '--font-glide',
  display: 'swap',
  preload: false,
});

const geistMono = localFont({
  src: '../node_modules/geist/dist/fonts/geist-mono/GeistMono-Variable.woff2',
  variable: '--font-geist-mono',
  adjustFontFallback: false,
  fallback: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
  weight: '100 900',
  preload: false,
});

const glideMono = localFont({
  src: './fonts/glide-mono.woff2',
  weight: '400',
  style: 'normal',
  variable: '--font-glide-mono',
  display: 'swap',
  preload: false,
});

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
  preload: false,
});

const interTight = Inter_Tight({
  subsets: ['latin'],
  variable: '--font-inter-tight',
  display: 'swap',
  preload: false,
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
  preload: false,
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
  weight: ['500', '600'],
  preload: false,
});

const sourceCodePro = Source_Code_Pro({
  subsets: ['latin'],
  variable: '--font-source-code-pro',
  display: 'swap',
  weight: 'variable',
  preload: false,
});

const spaceMono = Space_Mono({
  subsets: ['latin'],
  variable: '--font-space-mono',
  display: 'swap',
  weight: ['400', '700'],
  preload: false,
});

const ibmPlexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  variable: '--font-ibm-plex-sans',
  display: 'swap',
  weight: 'variable',
  preload: false,
});

const sourceSans = Source_Sans_3({
  subsets: ['latin'],
  variable: '--font-source-sans',
  display: 'swap',
  weight: 'variable',
  preload: false,
});

const roboto = Roboto({
  subsets: ['latin'],
  variable: '--font-roboto',
  display: 'swap',
  weight: 'variable',
  preload: false,
});

const commitMono = localFont({
  src: [
    { path: './fonts/commit-mono-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/commit-mono-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/commit-mono-600.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-commit-mono',
  display: 'swap',
  preload: false,
});

const orbitron = Orbitron({
  subsets: ['latin'],
  variable: '--font-orbitron',
  display: 'swap',
  weight: 'variable',
  preload: true,
});

export const fontVariables = [
  GeistSans.variable,
  geistMono.variable,
  glide.variable,
  glideMono.variable,
  inter.variable,
  interTight.variable,
  jetBrainsMono.variable,
  ibmPlexMono.variable,
  sourceCodePro.variable,
  spaceMono.variable,
  ibmPlexSans.variable,
  sourceSans.variable,
  roboto.variable,
  commitMono.variable,
  orbitron.variable,
].join(' ');
