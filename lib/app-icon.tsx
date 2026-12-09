// PWA uygulama ikonu: derleme sırasında PNG olarak üretilir (harici görsel dosyasına gerek yok).
import { ImageResponse } from 'next/og';

export function renderAppIcon(size: number): ImageResponse {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#1d4ed8',
        }}
      >
        <svg width={size} height={size} viewBox="0 0 512 512">
          <polygon points="256,116 392,184 256,252 120,184" fill="#ffffff" />
          <polygon points="120,184 256,252 256,404 120,336" fill="#bfdbfe" />
          <polygon points="392,184 256,252 256,404 392,336" fill="#60a5fa" />
          <polygon points="172,158 204,142 340,210 308,226" fill="#f59e0b" />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
