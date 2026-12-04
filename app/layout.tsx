import type { Metadata } from 'next';
import { EB_Garamond, Source_Serif_4 } from 'next/font/google';
import Link from 'next/link';
import './globals.css';

// Display / heading face — a strong oldstyle serif
const displayFont = EB_Garamond({
  subsets: ['latin'],
  weight: ['700'],
  variable: '--font-display',
  display: 'swap',
});

// Body copy — a readable slab serif that pairs well
const bodyFont = Source_Serif_4({
  subsets: ['latin'],
  weight: ['400', '600'],
  variable: '--font-body',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'Exhume', template: '%s | Exhume' },
  description:
    'Search lapsed, expired, and abandoned software patents. Understand why they died and find the gaps they left behind.',
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${displayFont.variable} ${bodyFont.variable}`}>
      <body>
        <header className="site-header" role="banner">
          <div className="site-header__inner">
            <Link href="/" className="site-header__wordmark" aria-label="Exhume home">
              Exhume
            </Link>
            <nav className="site-header__nav" aria-label="Main navigation">
              <Link href="/graveyard">Graveyard</Link>
            </nav>
          </div>
        </header>
        <main className="main-content" id="main-content">
          {children}
        </main>
      </body>
    </html>
  );
}
