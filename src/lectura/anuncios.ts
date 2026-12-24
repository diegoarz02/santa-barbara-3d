/**
 * La única región viva de la página. Las lecturas y los avisos cortos publican aquí su texto y un solo
 * elemento con `aria-live="polite"` (en `RegionViva`) lo lee en voz alta. Así un lector de pantalla no recibe
 * varios anuncios a la vez.
 */
import { create } from 'zustand';

interface Estado {
  texto: string;
  /** Cambia con cada anuncio, para que se lea aunque el texto sea igual al anterior. */
  contador: number;
  anunciar: (texto: string) => void;
}

export const useAnuncios = create<Estado>((set) => ({
  texto: '',
  contador: 0,
  anunciar: (texto) => set((s) => ({ texto, contador: s.contador + 1 })),
}));

/** Espera entre el último cambio de un control y el anuncio (ms). Evita leer cada paso de un deslizador. */
export const RETRASO_ANUNCIO_MS = 600;

export const anunciar = (texto: string) => useAnuncios.getState().anunciar(texto);
