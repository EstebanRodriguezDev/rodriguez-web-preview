// Controla la apertura y el cierre animado y accesible de las FAQ.
const FAQ_DURATION = 240;
const FAQ_EASING = getComputedStyle(document.documentElement).getPropertyValue('--rw-motion-ease-standard').trim() || 'cubic-bezier(0.4, 0, 0.2, 1)';

// Inicializa el acordeón y coordina sus transiciones de apertura y cierre.
export function initFaq(motionPreferences) {
  const faqs = [...document.querySelectorAll('.rw-faq')];
  if (!faqs.length) return () => {};
  const animations = new Map();
  // Relaciona cada <details> con sus animaciones activas.
  // Expone el estado para que CSS acompañe la apertura o cierre.
  const setState = (faq, state) => { faq.dataset.rwFaqState = state; };
  // Elimina medidas temporales al finalizar una transición.
  const clearStyles = (faq) => {
    faq.style.removeProperty('height');
    const answer = faq.querySelector('.rw-faq__answer');
    if (answer instanceof HTMLElement) {
      answer.style.removeProperty('opacity');
      answer.style.removeProperty('transform');
    }
  };
  // Conserva el fotograma actual antes de invertir una animación activa.
  const cancelAnimation = (faq) => {
    const active = animations.get(faq);
    if (!active) return;
    const height = faq.getBoundingClientRect().height;
    // Lee los estilos actuales para que una inversión no dé un salto visual.
    const answer = faq.querySelector('.rw-faq__answer');
    const opacity = answer instanceof HTMLElement ? getComputedStyle(answer).opacity : '';
    const transform = answer instanceof HTMLElement ? getComputedStyle(answer).transform : '';
    active.forEach((animation) => animation.cancel());
    faq.style.height = `${height}px`;
    if (answer instanceof HTMLElement) {
      answer.style.opacity = opacity;
      answer.style.transform = transform;
    }
    animations.delete(faq);
  };
  // Actualiza el acordeón sin animar cuando corresponde.
  const setImmediate = (faq, open) => {
    cancelAnimation(faq);
    faq.open = open;
    clearStyles(faq);
    setState(faq, open ? 'open' : 'closed');
  };
  // Anima altura y contenido de una respuesta entre sus dos estados.
  const animateFaq = (faq, open) => {
    cancelAnimation(faq);
    if (motionPreferences?.reduced || typeof HTMLElement.prototype.animate !== 'function') {
      setImmediate(faq, open);
      return;
    }
    const answer = faq.querySelector('.rw-faq__answer');
    if (!(answer instanceof HTMLElement)) return setImmediate(faq, open);
    const currentHeight = faq.getBoundingClientRect().height;
    // Para medir una apertura, details debe estar abierto temporalmente.
    if (open) faq.open = true;
    const summaryHeight = faq.querySelector('summary')?.getBoundingClientRect().height ?? currentHeight;
    const totalHeight = faq.getBoundingClientRect().height;
    const fromHeight = currentHeight || summaryHeight;
    // El cierre termina en el alto del título; la apertura en el alto completo.
    const toHeight = open ? totalHeight : summaryHeight;
    const fromOpacity = getComputedStyle(answer).opacity || '1';
    const fromTransform = getComputedStyle(answer).transform;
    faq.style.height = `${fromHeight}px`;
    setState(faq, open ? 'opening' : 'closing');
    // Se animan contenedor y respuesta por separado para evitar saltos visuales.
    const heightAnimation = faq.animate(
      [{ height: `${fromHeight}px` }, { height: `${toHeight}px` }],
      { duration: FAQ_DURATION, easing: FAQ_EASING, fill: 'forwards' },
    );
    const answerAnimation = answer.animate(
      open
        ? [{ opacity: fromOpacity, transform: fromTransform === 'none' ? 'translateY(-4px)' : fromTransform }, { opacity: 1, transform: 'none' }]
        : [{ opacity: fromOpacity, transform: fromTransform }, { opacity: 0.55, transform: 'translateY(-4px)' }],
      { duration: FAQ_DURATION, easing: FAQ_EASING, fill: 'forwards' },
    );
    const active = [heightAnimation, answerAnimation];
    animations.set(faq, active);
    Promise.allSettled(active.map((animation) => animation.finished)).then(() => {
      if (animations.get(faq) !== active) return;
      animations.delete(faq);
      // Libera las animaciones terminadas: con fill forwards seguirían fijando
      // la altura medida y recortarían la respuesta al cambiar de tamaño.
      active.forEach((animation) => animation.cancel());
      if (!open) faq.open = false;
      // El estado semántico final se aplica luego de que CSS termina de animar.
      clearStyles(faq);
      setState(faq, open ? 'open' : 'closed');
    });
  };
  // Mantiene una sola respuesta abierta a la vez.
  const closeOthers = (current) => {
    faqs.filter((faq) => faq !== current && (faq.open || animations.has(faq))).forEach((faq) => animateFaq(faq, false));
  };
  // Reemplaza el comportamiento nativo para controlar la transición.
  const onSummaryClick = (event) => {
    const summary = event.currentTarget;
    const faq = summary.parentElement;
    if (!(summary instanceof HTMLElement) || !(faq instanceof HTMLDetailsElement)) return;
    event.preventDefault();
    const shouldOpen = !faq.open || faq.dataset.rwFaqState === 'closing';
    // Si estaba cerrándose, un nuevo clic invierte la intención a apertura.
    if (shouldOpen) closeOthers(faq);
    animateFaq(faq, shouldOpen);
  };
  // Inicializa los estados y conecta cada título del acordeón.
  faqs.forEach((faq) => {
    setState(faq, faq.open ? 'open' : 'closed');
    faq.querySelector('summary')?.addEventListener('click', onSummaryClick);
  });
  // Finaliza de inmediato si la preferencia cambia durante una animación.
  const unsubscribe = motionPreferences?.subscribe((reduced) => {
    if (reduced) faqs.forEach((faq) => setImmediate(faq, faq.dataset.rwFaqState === 'opening' || (faq.open && faq.dataset.rwFaqState !== 'closing')));
  }) ?? (() => {});
  return () => {
    // Cancela transiciones y retira handlers para dejar el HTML limpio.
    unsubscribe();
    faqs.forEach((faq) => {
      cancelAnimation(faq);
      faq.querySelector('summary')?.removeEventListener('click', onSummaryClick);
      clearStyles(faq);
      delete faq.dataset.rwFaqState;
    });
  };
}
