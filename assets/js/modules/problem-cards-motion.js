// Revela las tarjetas de problemas cuando la sección entra en pantalla.
const CARD_DURATION = 400;
const CARD_STAGGER = 70;

// Inicializa la observación y la animación de las tarjetas de problemas.
export function initProblemCardsMotion(motionPreferences) {
  const grid = document.querySelector('[data-rw-problems]');
  const cards = [...document.querySelectorAll('[data-rw-problem-card]')];
  if (!(grid instanceof HTMLElement) || !cards.length) return () => {};

  let animations = [];
  // Garantiza que la entrada suceda una sola vez por carga.
  let hasPlayed = false;
  let unsubscribe = () => {};

  // Cancela transiciones y deja todas las tarjetas disponibles.
  const showFinalState = () => {
    animations.forEach((animation) => animation.cancel());
    animations = [];
    cards.forEach((card) => {
      // Cancela incluso animaciones internas iniciadas por el navegador.
      card.querySelector('.rw-problem-card__content')?.getAnimations().forEach((animation) => animation.cancel());
      card.dataset.rwProblemState = 'complete';
    });
  };

  // Anima desde los laterales en escritorio y desde arriba en móvil.
  const play = () => {
    if (hasPlayed) return;
    hasPlayed = true;
    grid.dataset.rwMotionReady = 'true';
    if (motionPreferences.reduced || typeof HTMLElement.prototype.animate !== 'function') {
      showFinalState();
      return;
    }

    const desktop = matchMedia('(min-width: 48rem)').matches;
    animations = cards.flatMap((card, index) => {
      const content = card.querySelector('.rw-problem-card__content');
      if (!(content instanceof HTMLElement)) return [];
      const distance = desktop ? (index % 2 === 0 ? '-13px' : '13px') : 'translateY(-10px)';
      // Alterna lados en dos columnas; en móvil conserva una entrada vertical.
      const initialTransform = desktop ? `translateX(${distance})` : distance;
      card.dataset.rwProblemState = 'playing';
      const animation = content.animate(
        [{ opacity: 0, transform: initialTransform }, { opacity: 1, transform: 'none' }],
        { duration: CARD_DURATION, delay: index * CARD_STAGGER, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'both' },
      );
      return [animation];
    });

    Promise.allSettled(animations.map((animation) => animation.finished)).then(() => {
      if (!motionPreferences.reduced) showFinalState();
    });
  };

  // Inicia la animación al ver un cuarto de la grilla.
  const observer = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        play();
      }
    }, { threshold: 0.25 })
    : null;

  grid.dataset.rwMotionReady = 'true';
  // Sin IntersectionObserver se muestra el contenido sin esperar scroll.
  if (observer) observer.observe(grid);
  else play();

  // Prioriza contenido visible si se solicita movimiento reducido.
  unsubscribe = motionPreferences.subscribe((reduced) => {
    if (reduced) showFinalState();
  });

  return () => {
    // Restablece marcas CSS para un eventual montaje posterior.
    observer?.disconnect();
    unsubscribe();
    showFinalState();
    delete grid.dataset.rwMotionReady;
    cards.forEach((card) => delete card.dataset.rwProblemState);
  };
}
