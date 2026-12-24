// Carga las fuentes web después del contenido para no bloquear el renderizado.
export function initWebFonts() {
  // La URL se declara en HTML para poder cambiarla sin editar JavaScript.
  const configuration = document.querySelector('meta[name="rw-font-stylesheet"]');
  const href = configuration?.getAttribute('content');

  if (!href) {
    // Sin configuración, se conservan las fuentes de reserva de CSS.
    return;
  }

  // Evita insertar la hoja de estilos más de una vez.
  const load = () => {
    if (document.querySelector('link[data-web-fonts]')) {
      return;
    }

    const stylesheet = document.createElement('link');
    // Crea una hoja normal para que el navegador gestione caché y carga.
    stylesheet.rel = 'stylesheet';
    stylesheet.href = href;
    stylesheet.dataset.webFonts = '';
    document.head.append(stylesheet);
  };

  // Programa la carga ociosa y usa un temporizador como respaldo.
  const schedule = () => {
    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(load, { timeout: 1500 });
    } else {
      window.setTimeout(load, 0);
    }
  };

  // Espera la carga total si la página todavía no terminó.
  if (document.readyState === 'complete') {
    schedule();
  } else {
    window.addEventListener('load', schedule, { once: true });
  }
}
