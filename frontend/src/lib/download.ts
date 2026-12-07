/** Bietet Text als Datei zum Speichern an (nur im Browser, keine Übertragung). */
export function saveFile(fileName: string, content: string, type: string): void {
  const href = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = href;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(href);
}
