import { encode } from 'uqr';

/**
 * Scanbarer QR-Code als SVG (Kodierung: uqr). Fehlerkorrektur M und Ruhezone von
 * 4 Modulen nach ISO/IEC 18004, damit auch ein Smartphone vom Bildschirm sicher liest.
 */
function qrModules(value: string) {
  const { data, size } = encode(value, { ecc: 'M', border: 4 });
  let d = '';
  data.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (dark) d += `M${x} ${y}h1v1h-1z`;
    }),
  );
  return { d, size };
}

/** Eigenständige SVG-Datei (z. B. zum Herunterladen und Drucken). */
export function qrSvgMarkup(value: string): string {
  const { d, size } = qrModules(value);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size * 10}" height="${size * 10}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

export function QrCode({ value, label }: { value: string; label: string }) {
  const { d, size } = qrModules(value);
  return (
    <svg className="qr-code" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="#fff" />
      <path d={d} fill="#000" />
    </svg>
  );
}
