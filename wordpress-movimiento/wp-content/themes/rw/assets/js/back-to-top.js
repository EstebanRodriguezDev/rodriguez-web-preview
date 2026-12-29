// Gestiona el botón para volver al inicio y conserva el foco al usarlo.
// Port de assets/js/modules/back-to-top.js del estático (preaudit §7 y G1):
// el enlace existe sin JavaScript y el módulo solo lo oculta cuando el hero
// deja de estar en pantalla (mejora progresiva, sin estilos en línea).
// Abajo de 48rem, además, una vez pasado el hero solo se muestra mientras el
// visitante sube (intención de volver): mientras lee queda escondido para no
// tapar el texto, pero sigue en el orden de tabulación y el foco lo devuelve.
//
// S13 (C2): mientras el mensaje de éxito del formulario tiene el foco, y como
// máximo 6 s después de aparecer, la píldora conserva el estado de bajada; se
// detecta por la aparición del mensaje y su foco, sin listener de scroll ni
// trabajo por cuadro.
//
// S12 (M10): un anillo de lectura de 52 px y 2 px de trazo vive dentro del
// enlace, decorativo y sin eventos de puntero. La ruta principal es una
// animación ligada al scroll por CSS detrás de @supports; el fallback mide el
// máximo fuera del scroll y escribe como mucho una vez por cuadro, solo con
// cambios de 1 % o más, inactivo mientras la píldora está oculta o la pestaña
// en segundo plano.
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

  const doc = document;
  const win = window;
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const CONFIRMATION_WINDOW = 6000;

  // El estático recibe la preferencia del módulo compartido; el tema no tiene
  // ese módulo, así que la lee acá con la misma media query.
  const reduced = typeof motionPreferences?.reduced === 'boolean'
    ? motionPreferences.reduced
    : window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Misma media query que la hoja: abajo de 48rem manda la dirección del scroll.
  const narrowQuery = window.matchMedia('(width < 48rem)');
  // Umbral que ignora el temblor del scroll (y el margen del borde inferior).
  const SCROLL_THRESHOLD = 8;

  const now = () => (typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now());

  let visible = false;
  let pastHero = false;
  let narrow = narrowQuery.matches;
  let directionHidden = false;
  let lastY = window.scrollY;
  let active = true;

  // S13: ventana de la confirmación del formulario.
  let c2Active = false;
  let c2Timer = 0;
  let c2AppearedAt = -1;
  let c2Status = null;
  const statusRecords = new Map();
  const statusCleanups = [];
  const statusObservers = [];

  // S12: anillo de lectura y su fallback.
  let ringElement = null;
  let ringProgress = null;
  let ringFallback = false;
  let ringResizeObserver = null;
  let maxScroll = 0;
  let lastPct = -1;
  let ringPending = false;
  let ringSavedY = 0;

  // Cambia visibilidad visual, foco y semántica en conjunto.
  const setVisible = (nextVisible) => {
    visible = nextVisible;
    button.dataset.rwVisible = String(nextVisible);
    button.setAttribute('aria-hidden', String(!nextVisible));
    button.tabIndex = nextVisible ? 0 : -1;
  };

  const atBottom = () =>
    window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - SCROLL_THRESHOLD;

  // Nunca se esconde mientras tenga el foco de teclado.
  const focused = () => document.activeElement === button;

  // Publica el estado: el hero decide la visibilidad y, abajo de 48rem o durante
  // la confirmación, la marca data-rw-scroll esconde la píldora solo por CSS
  // (opacidad), sin sacarla del árbol ni del orden de tabulación.
  const sync = () => {
    setVisible(pastHero);
    if (pastHero && directionHidden && !focused()) {
      button.dataset.rwScroll = 'down';
    } else {
      delete button.dataset.rwScroll;
    }
    syncRingForce();
  };

  const hideByDirection = (hidden) => {
    const next = hidden && !focused();
    if (next === directionHidden) return;
    directionHidden = next;
    sync();
  };

  // S13 ---------------------------------------------------------------------
  const isSuccessMessage = (status) => {
    if (!status) return false;
    const state = status.dataset?.state ?? status.getAttribute?.('data-state');
    return state === 'success' && String(status.textContent || '').trim() !== '';
  };

  const clearC2Timer = () => {
    if (!c2Timer) return;
    if (typeof window.clearTimeout === 'function') {
      window.clearTimeout(c2Timer);
    } else {
      clearTimeout(c2Timer);
    }
    c2Timer = 0;
  };

  const scheduleC2Timer = (callback, delay) => (typeof window.setTimeout === 'function'
    ? window.setTimeout(callback, delay)
    : setTimeout(callback, delay));

  function endC2() {
    if (!c2Active && !c2Timer) return;
    c2Active = false;
    clearC2Timer();
    directionHidden = false;
    sync();
  }

  function startC2() {
    const elapsed = now() - c2AppearedAt;
    if (c2AppearedAt < 0 || elapsed >= CONFIRMATION_WINDOW) return;
    c2Active = true;
    clearC2Timer();
    c2Timer = scheduleC2Timer(() => endC2(), Math.max(0, CONFIRMATION_WINDOW - elapsed));
    if (!focused()) {
      directionHidden = true;
      sync();
    }
  }

  const updateStatus = (status) => {
    if (!status) return null;
    let record = statusRecords.get(status);
    if (!record) {
      record = { success: false, appearedAt: 0 };
      statusRecords.set(status, record);
    }

    const success = isSuccessMessage(status);

    if (success && !record.success) {
      record.success = true;
      record.appearedAt = now();
      c2AppearedAt = record.appearedAt;
      c2Status = status;
      if (document.activeElement === status) {
        startC2();
      }
    } else if (!success && record.success) {
      record.success = false;
      record.appearedAt = 0;
      if (c2Status === status) {
        if (c2Active) {
          endC2();
        }
        c2Status = null;
      }
    }

    return record;
  };

  const onStatusFocus = (status) => {
    let record = statusRecords.get(status);
    if (!record || !record.success) {
      record = updateStatus(status);
    }
    if (!record || !record.success) return;
    c2AppearedAt = record.appearedAt;
    c2Status = status;
    startC2();
  };

  const onStatusBlur = () => {
    if (c2Active) {
      endC2();
    }
  };

  // S12 ---------------------------------------------------------------------
  const measureMaxScroll = () => {
    const scroller = doc.scrollingElement || doc.documentElement;
    const height = scroller && typeof scroller.scrollHeight === 'number'
      ? scroller.scrollHeight
      : 0;
    maxScroll = Math.max(0, height - window.innerHeight);
  };

  const ringProgressAt = (y) => {
    if (maxScroll <= 0) return 0;
    const progress = y / maxScroll;
    return progress < 0 ? 0 : (progress > 1 ? 1 : progress);
  };

  const writeRing = (progress, force) => {
    if (!ringProgress || !ringProgress.style) return;
    const pct = progress * 100;
    if (!force && Math.abs(pct - lastPct) < 1 && pct > 0 && pct < 100) return;
    ringProgress.style.strokeDashoffset = (100 * (1 - progress)).toFixed(2);
    lastPct = pct;
  };

  const ringEligible = () =>
    !!(
      ringFallback &&
      pastHero &&
      !directionHidden &&
      !doc.hidden &&
      button.dataset.rwVisible === 'true'
    );

  function syncRingForce() {
    if (!ringFallback) return;
    if (!ringEligible()) return;
    writeRing(ringProgressAt(window.scrollY), true);
  }

  function flushRing() {
    ringPending = false;
    if (!active) return;
    if (!ringFallback || !ringEligible()) return;
    writeRing(ringProgressAt(ringSavedY), false);
  }

  function onRingScroll() {
    if (!active || !ringFallback || !ringEligible()) return;
    ringSavedY = window.scrollY;
    if (ringPending) return;
    ringPending = true;
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(flushRing);
    } else {
      flushRing();
    }
  }

  function onRingMeasure() {
    if (!active || !ringFallback) return;
    measureMaxScroll();
    syncRingForce();
  }

  function onRingVisibility() {
    if (!active || !ringFallback || doc.hidden) return;
    measureMaxScroll();
    syncRingForce();
  }

  // Anillo decorativo dentro del enlace existente; sin createElementNS no se
  // agrega nada y el botón conserva su comportamiento.
  if (typeof doc.createElementNS === 'function') {
    ringElement = doc.createElementNS(SVG_NS, 'svg');
    ringElement.setAttribute('class', 'rw-back-to-top__ring');
    ringElement.setAttribute('viewBox', '0 0 52 52');
    ringElement.setAttribute('aria-hidden', 'true');
    ringElement.setAttribute('focusable', 'false');

    const track = doc.createElementNS(SVG_NS, 'circle');
    track.setAttribute('class', 'rw-back-to-top__ring-track');
    track.setAttribute('cx', '26');
    track.setAttribute('cy', '26');
    track.setAttribute('r', '23');
    track.setAttribute('pathLength', '100');

    ringProgress = doc.createElementNS(SVG_NS, 'circle');
    ringProgress.setAttribute('class', 'rw-back-to-top__ring-progress');
    ringProgress.setAttribute('cx', '26');
    ringProgress.setAttribute('cy', '26');
    ringProgress.setAttribute('r', '23');
    ringProgress.setAttribute('pathLength', '100');

    ringElement.appendChild(track);
    ringElement.appendChild(ringProgress);
    button.appendChild(ringElement);
  }

  let ringUsesCss = false;
  try {
    ringUsesCss = Boolean(
      window.CSS &&
      typeof window.CSS.supports === 'function' &&
      window.CSS.supports('animation-timeline: scroll()')
    );
  } catch {
    ringUsesCss = false;
  }
  ringFallback = Boolean(!ringUsesCss && ringProgress);

  if (ringFallback) {
    measureMaxScroll();
    window.addEventListener('scroll', onRingScroll, { passive: true });
    window.addEventListener('resize', onRingMeasure);
    window.addEventListener('orientationchange', onRingMeasure);
    window.addEventListener('load', onRingMeasure);

    if (doc.fonts && doc.fonts.ready && typeof doc.fonts.ready.then === 'function') {
      doc.fonts.ready.then(onRingMeasure);
    }

    if (typeof window.ResizeObserver === 'function') {
      ringResizeObserver = new window.ResizeObserver(onRingMeasure);
      if (doc.body) ringResizeObserver.observe(doc.body);
      if (doc.documentElement) ringResizeObserver.observe(doc.documentElement);
    }

    if (typeof doc.addEventListener === 'function') {
      doc.addEventListener('toggle', onRingMeasure, true);
      doc.addEventListener('visibilitychange', onRingVisibility);
    }
  }

  button.dataset.rwEnhanced = 'true';
  // Empieza oculto porque el hero es visible al cargar la página.
  sync();

  // Observa el bloque de referencia para evitar cálculos continuos al desplazarse.
  const observer = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver(([entry]) => {
        pastHero = !entry.isIntersecting;
        directionHidden = pastHero && (
          (narrow && !atBottom() && !focused()) ||
          (c2Active && !focused())
        );
        lastY = window.scrollY;
        sync();
      }, { threshold: 0 })
    : null;
  observer?.observe(reference);

  // Abajo de 48rem solo se muestra al subir; el resto del ancho no cambia.
  const onScroll = () => {
    const y = window.scrollY;
    if (c2Active) {
      endC2();
    }
    if (!narrow || !pastHero) return;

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
    directionHidden = (c2Active && !focused()) || (
      narrow ? pastHero && !atBottom() && !focused() : false
    );
    sync();
  };
  narrowQuery.addEventListener('change', onNarrowChange);

  // El foco de teclado alcanza la píldora aunque esté escondida por dirección.
  const onFocus = () => {
    if (c2Active) {
      endC2();
    }
    hideByDirection(false);
  };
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

  // S13: la aparición del mensaje de éxito y su foco manejan la ventana de 6 s.
  const statuses = typeof doc.querySelectorAll === 'function'
    ? [...doc.querySelectorAll('[data-form-status]')]
    : [];

  statuses.forEach((status) => {
    updateStatus(status);
    const focusHandler = () => onStatusFocus(status);
    const blurHandler = () => onStatusBlur(status);
    status.addEventListener('focus', focusHandler);
    status.addEventListener('blur', blurHandler);
    statusCleanups.push(() => {
      status.removeEventListener('focus', focusHandler);
      status.removeEventListener('blur', blurHandler);
    });
  });

  if (statuses.length > 0 && typeof MutationObserver === 'function') {
    const mutationObserver = new MutationObserver(() => {
      if (!active) return;
      statuses.forEach((status) => updateStatus(status));
    });
    statuses.forEach((status) => {
      mutationObserver.observe(status, {
        attributes: true,
        childList: true,
        characterData: true,
        subtree: true,
      });
    });
    statusObservers.push(mutationObserver);
  }

  // Libera observadores y restablece el enlace si se desmonta el módulo.
  return () => {
    active = false;
    observer?.disconnect();
    window.removeEventListener('scroll', onScroll, { passive: true });
    narrowQuery.removeEventListener('change', onNarrowChange);
    button.removeEventListener('focus', onFocus);
    button.removeEventListener('click', onClick);

    statusCleanups.forEach((cleanup) => cleanup());
    statusObservers.forEach((statusObserver) => statusObserver.disconnect());
    clearC2Timer();
    c2Active = false;
    c2Status = null;
    statusRecords.clear();

    if (ringFallback) {
      window.removeEventListener('scroll', onRingScroll, { passive: true });
      window.removeEventListener('resize', onRingMeasure);
      window.removeEventListener('orientationchange', onRingMeasure);
      window.removeEventListener('load', onRingMeasure);
      if (typeof doc.removeEventListener === 'function') {
        doc.removeEventListener('toggle', onRingMeasure, true);
        doc.removeEventListener('visibilitychange', onRingVisibility);
      }
      ringResizeObserver?.disconnect();
    }
    ringResizeObserver = null;
    ringPending = false;
    ringFallback = false;

    if (ringElement && typeof button.removeChild === 'function') {
      button.removeChild(ringElement);
    } else if (ringElement && ringElement.parentNode === button) {
      button.removeChild(ringElement);
    }
    ringElement = null;
    ringProgress = null;

    delete button.dataset.rwEnhanced;
    delete button.dataset.rwVisible;
    delete button.dataset.rwScroll;
    button.removeAttribute('aria-hidden');
    button.removeAttribute('tabindex');
    visible = false;
  };
}
