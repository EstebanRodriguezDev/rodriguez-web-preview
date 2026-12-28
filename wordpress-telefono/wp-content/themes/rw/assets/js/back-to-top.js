// Gestiona el botón para volver al inicio y conserva el foco al usarlo.
// Port de assets/js/modules/back-to-top.js del estático (preaudit §7 y G1):
// el enlace existe sin JavaScript y el módulo solo lo oculta cuando el hero
// deja de estar en pantalla (mejora progresiva, sin estilos en línea).
// Abajo de 48rem, además, una vez pasado el hero solo se muestra mientras el
// visitante sube (intención de volver): mientras lee queda escondido para no
// tapar el texto, pero sigue en el orden de tabulación y el foco lo devuelve.
export function initBackToTop(motionPreferences) {
  // El botón depende de un bloque de referencia para saber cuándo el usuario ya
  // avanzó. En la home el hero actual (rw/animated-hero) imprime la clase
  // .rw-animated-hero; el hook data-rw-motion="hero" queda para el hero anterior
  // (rw/hero) y no se toca. En las fichas es el hero del servicio
  // (rw/service-hero, el .rw-lp-hero medido del estático).
  const button = document.querySelector('[data-rw-back-to-top]');
  const reference = document.querySelector('[data-rw-motion="hero"]')
    ?? document.querySelector('.rw-service-hero')
    ?? document.querySelector('.rw-animated-hero');
  if (!(button instanceof HTMLAnchorElement) || !(reference instanceof HTMLElement)) return () => {};

  // El estático recibe la preferencia del módulo compartido; el tema no tiene
  // ese módulo, así que la lee acá con la misma media query.
  const reduced = typeof motionPreferences?.reduced === 'boolean'
    ? motionPreferences.reduced
    : window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Misma media query que la hoja: abajo de 48rem manda la dirección del scroll.
  const narrowQuery = window.matchMedia('(width < 48rem)');
  // Umbral que ignora el temblor del scroll (y el margen del borde inferior).
  const SCROLL_THRESHOLD = 8;

  let visible = false;
  let pastHero = false;
  let narrow = narrowQuery.matches;
  let directionHidden = false;
  let lastY = window.scrollY;

  // Cambia visibilidad visual, foco y semántica en conjunto.
  const setVisible = (nextVisible) => {
    visible = nextVisible;
    button.dataset.rwVisible = String(nextVisible);
    button.setAttribute('aria-hidden', String(!nextVisible));
    button.tabIndex = nextVisible ? 0 : -1;
  };

  const atBottom = () =>
    window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - SCROLL_THRESHOLD;

  // Publica el estado: el hero decide la visibilidad y, abajo de 48rem, la
  // marca data-rw-scroll esconde la píldora solo por CSS (opacidad), sin
  // sacarla del árbol ni del orden de tabulación.
  const sync = () => {
    setVisible(pastHero);
    if (pastHero && narrow && directionHidden) {
      button.dataset.rwScroll = 'down';
    } else {
      delete button.dataset.rwScroll;
    }
  };

  // Nunca se esconde mientras tenga el foco de teclado.
  const focused = () => document.activeElement === button;
  const hideByDirection = (hidden) => {
    const next = hidden && !focused();
    if (next === directionHidden) return;
    directionHidden = next;
    sync();
  };

  button.dataset.rwEnhanced = 'true';
  // Empieza oculto porque el hero es visible al cargar la página.
  sync();

  // Observa el bloque de referencia para evitar cálculos continuos al desplazarse.
  const observer = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(([entry]) => {
        pastHero = !entry.isIntersecting;
        if (pastHero && narrow) {
          // Al entrar angosto se está leyendo: oculto salvo que ya esté al pie.
          directionHidden = !atBottom() && !focused();
        }
        lastY = window.scrollY;
        sync();
      }, { threshold: 0 })
    : null;
  observer?.observe(reference);

  // Abajo de 48rem solo se muestra al subir; el resto del ancho no cambia.
  const onScroll = () => {
    if (!narrow || !pastHero) return;

    const y = window.scrollY;
    if (atBottom()) {
      lastY = y;
      hideByDirection(false);
      return;
    }

    const delta = y - lastY;
    // Ignora el temblor: conserva la referencia para detectar un scroll lento.
    if (Math.abs(delta) < SCROLL_THRESHOLD) return;

    lastY = y;
    hideByDirection(delta > 0);
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  // Cruzar el umbral de 48rem reevalúa el estado: afuera manda solo el hero.
  const onNarrowChange = () => {
    narrow = narrowQuery.matches;
    lastY = window.scrollY;
    directionHidden = narrow ? pastHero && !atBottom() && !focused() : false;
    sync();
  };
  narrowQuery.addEventListener('change', onNarrowChange);

  // El foco de teclado alcanza la píldora aunque esté escondida por dirección.
  const onFocus = () => hideByDirection(false);
  button.addEventListener('focus', onFocus);

  // Vuelve al inicio del documento y conserva el foco para navegación por teclado.
  const onClick = (event) => {
    event.preventDefault();
    // Usa el hash del enlace como destino de foco.
    const target = document.querySelector(button.hash);
    if (!(target instanceof HTMLElement)) return;
    target.tabIndex = -1;
    // El foco conserva el contexto para usuarios de teclado y lectores.
    target.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  };
  button.addEventListener('click', onClick);

  // Libera observadores y restablece el enlace si se desmonta el módulo.
  return () => {
    observer?.disconnect();
    window.removeEventListener('scroll', onScroll, { passive: true });
    narrowQuery.removeEventListener('change', onNarrowChange);
    button.removeEventListener('focus', onFocus);
    button.removeEventListener('click', onClick);
    delete button.dataset.rwEnhanced;
    delete button.dataset.rwVisible;
    delete button.dataset.rwScroll;
    button.removeAttribute('aria-hidden');
    button.removeAttribute('tabindex');
    visible = false;
  };
}
