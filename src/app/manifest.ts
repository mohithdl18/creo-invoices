import type { MetadataRoute } from 'next';

// Lets you "Add to Home Screen" on a phone and open the app full screen with the CREO icon.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'CREO Invoices', short_name: 'CREO Invoices',
    description: 'Invoices and bills for CREO CREATORS LLP',
    start_url: '/', scope: '/', display: 'standalone', orientation: 'portrait',
    background_color: '#e8e8e5', theme_color: '#121212',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
