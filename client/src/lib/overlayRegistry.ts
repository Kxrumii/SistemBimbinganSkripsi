/**
 * Mencatat panel/dialog yang sedang terbuka di `<html data-overlay>` agar elemen lain
 * (mis. toast) bisa menyingkir dari area tombol aksinya. Mendukung dialog bertumpuk.
 */
export type OverlayKind = 'md' | 'lg' | 'dialog';

const open = new Map<symbol, OverlayKind>();

function sync() {
  const root = document.documentElement;
  const kinds = [...open.values()];
  if (kinds.length === 0) delete root.dataset.overlay;
  else root.dataset.overlay = kinds.includes('lg') ? 'lg' : kinds.includes('md') ? 'md' : 'dialog';
}

export function registerOverlay(kind: OverlayKind): () => void {
  const key = Symbol(kind);
  open.set(key, kind);
  sync();
  return () => {
    open.delete(key);
    sync();
  };
}
