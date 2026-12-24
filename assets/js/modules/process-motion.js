// Anima las etapas del proceso de acuerdo con el viewport y la accesibilidad.
const DESKTOP_QUERY = '(min-width: 64rem)';

// Inicializa la estrategia de revelado y su limpieza posterior.
export function initProcessMotion(motionPreferences) {
  const steps = document.querySelector('[data-rw-process]');
  if (!(steps instanceof HTMLOListElement)) return;

  const processSteps = [...steps.querySelectorAll('[data-rw-process-step]')];
  // CSS usa esta marca para preparar los pasos antes de la primera entrada.
  steps.dataset.rwMotionReady = 'true';
  let sectionObserver;
  let stepObserver;
  let desktopTimers = [];
  // Evita que observadores o temporizadores terminen la secuencia dos veces.
  let completed = false;

  // Activa todas las fases previas hasta la fase indicada.
  const setPhase = (phase) => {
    processSteps.forEach((step, index) => {
      if (index < phase) step.dataset.rwActive = 'true';
    });
    // La fase permite dibujar el progreso global en CSS.
    steps.dataset.rwPhase = String(Math.min(phase, processSteps.length));
  };

  // Muestra el proceso completo cuando no deben ejecutarse animaciones.
  const completeImmediately = () => {
    completed = true;
    desktopTimers.forEach((timer) => window.clearTimeout(timer));
    desktopTimers = [];
    steps.dataset.rwProgress = 'complete';
    steps.dataset.rwPhase = String(processSteps.length);
    processSteps.forEach((step) => { step.dataset.rwActive = 'true'; });
  };

  // Escalona las tres fases al entrar el bloque en el viewport de escritorio.
  const startDesktopSequence = () => {
    if (completed) return;
    completed = true;
    steps.dataset.rwProgress = 'active';
    setPhase(1);
    desktopTimers = [
      // La primera fase se activa al instante; las siguientes se escalonan.
      window.setTimeout(() => setPhase(2), 300),
      window.setTimeout(() => setPhase(3), 600),
    ];
  };

  // En móvil activa cada paso al hacerlo visible para acompañar el scroll.
  const startMobileProgress = (step) => {
    if (completed) return;
    const phase = Number(step.dataset.rwProcessStep);
    // El atributo HTML determina qué nivel debe quedar activo.
    if (!Number.isFinite(phase)) return;
    steps.dataset.rwProgress = 'active';
    setPhase(Math.max(Number(steps.dataset.rwPhase) || 0, phase));
    if (phase === processSteps.length) completed = true;
  };

  // Elige una estrategia segura según soporte, preferencias y ancho.
  if (motionPreferences.reduced || !('IntersectionObserver' in window)) {
    completeImmediately();
  } else if (window.matchMedia(DESKTOP_QUERY).matches) {
    sectionObserver = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      startDesktopSequence();
      sectionObserver.disconnect();
    }, { rootMargin: '-35% 0px -55% 0px', threshold: 0 });
    sectionObserver.observe(steps);
  } else {
    stepObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        startMobileProgress(entry.target);
        // Un paso revelado no necesita volver a observarse.
        stepObserver.unobserve(entry.target);
      });
    }, { rootMargin: '-45% 0px -45% 0px', threshold: 0 });
    processSteps.forEach((step) => stepObserver.observe(step));
  }

  // Cambia a estado final si se reduce el movimiento durante la sesión.
  const unsubscribe = motionPreferences.subscribe((reduced) => {
    if (!reduced) return;
    sectionObserver?.disconnect();
    stepObserver?.disconnect();
    completeImmediately();
  });

  return () => {
    // Limpia observadores, temporizadores y suscripción de accesibilidad.
    sectionObserver?.disconnect();
    stepObserver?.disconnect();
    desktopTimers.forEach((timer) => window.clearTimeout(timer));
    unsubscribe();
  };
}
