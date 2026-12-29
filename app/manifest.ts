import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'PitchBoss — Web Football Manager',
    short_name: 'PitchBoss',
    description:
      'Game manajemen sepak bola cepat berbasis web dengan 47 negara AFC dan kompetisi kontinental. Dapat dimainkan offline.',
    start_url: '/',
    display: 'standalone',
    background_color: '#0B0D10',
    theme_color: '#059669',
    orientation: 'portrait-primary',
    icons: [
      {
        src: '/icons/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'maskable',
      },
    ],
  };
}
