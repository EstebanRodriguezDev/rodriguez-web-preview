// Auto-arranque opcional para páginas estáticas (prototipo). En WordPress se
// omite este archivo y se llama iniciarHeroCapas(raiz, opciones) desde el bloque.
import { iniciarHeroCapas } from './hero-capas.js';

function arrancar() {
  if (typeof document === 'undefined') return;
  const raices = document.querySelectorAll('[data-hero-capas-raiz]');
  for (const raiz of raices) {
    try {
      iniciarHeroCapas(raiz, { search: typeof location !== 'undefined' ? location.search : '' });
    } catch {
      // Si el módulo falla, la raíz queda en su versión quieta/superpuesta.
      raiz.setAttribute('data-portada', 'quieta');
    }
  }
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arrancar, { once: true });
  else arrancar();
}
