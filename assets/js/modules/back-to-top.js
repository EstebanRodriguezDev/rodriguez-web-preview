// Gestiona el botón para volver al inicio y conserva el foco al usarlo.
export function initBackToTop(motionPreferences) {
  // El botón depende de un bloque de referencia para saber cuándo el usuario ya avanzó.
  // En el inicio es el hero; en las páginas de servicio, el hero de la página.
  const button = document.querySelector('[data-rw-back-to-top]');
  const reference = document.querySelector('[data-rw-motion="hero"]')
    ?? document.querySelector('.rw-lp-hero');
  if (!(button instanceof HTMLAnchorElement) || !(reference instanceof HTMLElement)) return () => {};

  let visible = false;
  // Cambia visibilidad visual, foco y semántica en conjunto.
  const setVisible = (nextVisible) => {
    visible = nextVisible;
    button.dataset.rwVisible = String(nextVisible);
    button.setAttribute('aria-hidden', String(!nextVisible));
    button.tabIndex = nextVisible ? 0 : -1;
  };

  button.dataset.rwEnhanced = 'true';
  // Empieza oculto porque el hero es visible al cargar la página.
  setVisible(false);

  // Observa el bloque de referencia para evitar cálculos continuos al desplazarse.
  const observer = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(([entry]) => setVisible(!entry.isIntersecting), { threshold: 0 })
    : null;
  observer?.observe(reference);

  // Desplaza al destino y le da foco para navegación por teclado.
  const onClick = (event) => {
    event.preventDefault();
    // Usa el hash del enlace como destino único de desplazamiento.
    const target = document.querySelector(button.hash);
    if (!(target instanceof HTMLElement)) return;
    target.tabIndex = -1;
    // El foco conserva el contexto para usuarios de teclado y lectores.
    target.focus({ preventScroll: true });
    target.scrollIntoView({ behavior: motionPreferences.reduced ? 'auto' : 'smooth', block: 'start' });
  };
  button.addEventListener('click', onClick);

  // Libera observadores y restablece el enlace si se desmonta el módulo.
  return () => {
    observer?.disconnect();
    button.removeEventListener('click', onClick);
    delete button.dataset.rwEnhanced;
    delete button.dataset.rwVisible;
    button.removeAttribute('aria-hidden');
    button.removeAttribute('tabindex');
    visible = false;
  };
}
