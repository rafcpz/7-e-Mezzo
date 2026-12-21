import React, { useEffect, useState } from 'react';

interface Props {
  text: string;
  size?: number;
}

const QUIET = 4; // white border, in modules

// The QR code as plain <rect>s in an <svg>: dark on white, full contrast. The library loads on demand.
export const QrCode: React.FC<Props> = ({ text, size = 200 }) => {
  const [modules, setModules] = useState<boolean[][] | null>(null);

  useEffect(() => {
    let cancelled = false;
    setModules(null);
    import('qrcode-generator').then(
      ({ default: qrcode }) => {
        if (cancelled) return;
        try {
          const qr = qrcode(0, 'M');
          qr.addData(text);
          qr.make();
          const n = qr.getModuleCount();
          setModules(Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c))));
        } catch {
          // too long to encode: the link is still shown as text
        }
      },
      () => { /* chunk failed to load: the link is still shown as text */ },
    );
    return () => { cancelled = true; };
  }, [text]);

  if (!modules) return <div style={{ width: size, height: size }} aria-hidden="true" />;
  const total = modules.length + QUIET * 2;
  return (
    <svg
      role="img"
      aria-label="Codice QR del link alla partita"
      viewBox={`0 0 ${total} ${total}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
    >
      <rect width={total} height={total} fill="#fff" />
      {modules.flatMap((row, r) =>
        row.map((dark, c) => (dark ? <rect key={`${r}-${c}`} x={c + QUIET} y={r + QUIET} width={1} height={1} fill="#000" /> : null)),
      )}
    </svg>
  );
};
