import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { BroadcastToaster } from '@/components/BroadcastToaster';
import { MotionProvider } from '@/components/MotionProvider';
import { PwaRegistrar } from '@/components/PwaRegistrar';
import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'PitchBoss — Web Football Manager',
  description:
    'Game manajemen sepak bola berbasis web cepat dengan 47 negara AFC, ACLE/ACL2/ACGL, dan fitur karier lengkap.',
  appleWebApp: {
    capable: true,
    title: 'PitchBoss',
    statusBarStyle: 'black-translucent',
  },
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="id"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col font-sans" suppressHydrationWarning>
        <MotionProvider>
          <PwaRegistrar />
          {children}
          <BroadcastToaster />
        </MotionProvider>
      </body>
    </html>
  );
}
