import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '../styles/globals.css';

export const metadata: Metadata = {
  title: 'Prio Bangla | Community Arts',
  description: 'Prio Bangla - A non-profit community arts organization in Arlington, Virginia celebrating linguistic diversity and cultural heritage.',
  icons: {
    icon: '/images/prio-bangla-logo-cutout.png',
  },
  referrer: 'no-referrer',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#0E0E10',
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const scriptSrc = process.env.NODE_ENV === 'production'
    ? "script-src 'self' 'unsafe-inline'"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";

  return (
    <html lang="en">
      <head>
        <meta
          httpEquiv="Content-Security-Policy"
          content={`default-src 'self'; ${scriptSrc}; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-src 'self' blob: https://www.facebook.com; object-src 'none'; base-uri 'self'; form-action 'self'`}
        />
        <meta httpEquiv="x-dns-prefetch-control" content="off" />
      </head>
      <body>{children}</body>
    </html>
  );
}