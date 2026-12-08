/**
 * Kopiert Text in die Zwischenablage. Über http (z. B. Smartphone im lokalen Netz) fehlt die
 * Clipboard-API, dann über ein kurz eingefügtes Textfeld.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.opacity = '0';
    document.body.appendChild(field);
    field.select();
    const ok = document.execCommand('copy');
    field.remove();
    return ok;
  }
}

/** Bietet Text als Datei zum Speichern an (nur im Browser, keine Übertragung). */
export function saveFile(fileName: string, content: string, type: string): void {
  const href = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = href;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(href);
}
