import type { Metadata } from 'next';
import { JetBrains_Mono, Poppins } from 'next/font/google';
import type { ReactNode } from 'react';
import { Header } from '@/components/composed/header';
import Footer from '@/components/landing/footer-2';
import { Providers } from '@/components/providers';
import { APP_NAME } from '@/config';
import './globals.css';

const poppins = Poppins({ variable: '--font-poppins', subsets: ['latin'], weight: ['400', '500', '600'] });
const mono = JetBrains_Mono({ variable: '--font-jetbrains', subsets: ['latin'] });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  title: { default: `${APP_NAME}: free books in the United States`, template: `%s | ${APP_NAME}` },
  description: 'Give and receive books for free. Order, track each shipment, and meet or mail.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${poppins.variable} ${mono.variable}`}>
      <head>
        {/* Switzer is served by Fontshare, which is how its free licence is normally used. */}
        <link rel="preconnect" href="https://cdn.fontshare.com" crossOrigin="anonymous" />
        <link rel="stylesheet" href="https://api.fontshare.com/v2/css?f[]=switzer@400,500,600&display=swap" />
      </head>
      <body className="flex min-h-dvh flex-col">
        <Providers>
          <Header />
          <main className="flex-1">{children}</main>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
