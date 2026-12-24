// Inclina las maquetas con el puntero en dispositivos compatibles.
const POINTER_QUERY = '(hover: hover) and (pointer: fine)';

// Activa la inclinación y elimina sus listeners al desmontar el módulo.
export function initProjectTilt(motionPreferences) {
  // matchMedia evita el efecto en pantallas táctiles o sin hover real.
  const mediaQuery = window.matchMedia(POINTER_QUERY);
  let cleanups = [];

  // Elimina listeners y estilos antes de volver a configurar el efecto.
  const cleanup = () => {
    cleanups.forEach((dispose) => dispose());
    cleanups = [];
  };

  // Activa el efecto solo cuando el dispositivo y accesibilidad lo permiten.
  const setup = () => {
    if (!mediaQuery.matches || motionPreferences.reduced) return;

    document.querySelectorAll('[data-rw-tilt]').forEach((element) => {
      if (!(element instanceof HTMLElement)) return;
      let rect = element.getBoundingClientRect();
      // Solo se actualiza una vez por frame, aunque lleguen muchos movimientos.
      let frame = 0;
      let resetTimer;

      // Actualiza los límites tras un cambio de tamaño de ventana.
      const updateRect = () => {
        rect = element.getBoundingClientRect();
      };

      // Restablece suavemente la maqueta a su posición de reposo.
      const reset = () => {
        cancelAnimationFrame(frame);
        element.dataset.rwTiltActive = 'true';
        element.style.setProperty('--rw-tilt-x', '0deg');
        element.style.setProperty('--rw-tilt-y', '0deg');
        window.clearTimeout(resetTimer);
        resetTimer = window.setTimeout(() => {
          delete element.dataset.rwTiltActive;
          element.style.removeProperty('--rw-tilt-x');
          element.style.removeProperty('--rw-tilt-y');
        }, 220);
      };

      const onEnter = () => {
        // Mide al entrar porque el layout pudo cambiar desde la carga inicial.
        updateRect();
        window.clearTimeout(resetTimer);
        element.dataset.rwTiltActive = 'true';
      };

      // Convierte la posición del puntero en una rotación limitada.
      const onMove = (event) => {
        const pointerX = (event.clientX - rect.left) / rect.width - 0.5;
        const pointerY = (event.clientY - rect.top) / rect.height - 0.5;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          // Limita los grados para que el detalle no dificulte la lectura.
          const rotateX = Math.max(-0.8, Math.min(0.8, pointerY * -1.6));
          const rotateY = Math.max(-0.8, Math.min(0.8, pointerX * 1.6));
          element.style.setProperty('--rw-tilt-x', `${rotateY}deg`);
          element.style.setProperty('--rw-tilt-y', `${rotateX}deg`);
        });
      };

      element.addEventListener('pointerenter', onEnter);
      element.addEventListener('pointermove', onMove, { passive: true });
      element.addEventListener('pointerleave', reset);
      window.addEventListener('resize', updateRect, { passive: true });
      // Guarda una limpieza por maqueta para evitar listeners residuales.
      cleanups.push(() => {
        cancelAnimationFrame(frame);
        window.clearTimeout(resetTimer);
        element.removeEventListener('pointerenter', onEnter);
        element.removeEventListener('pointermove', onMove);
        element.removeEventListener('pointerleave', reset);
        element.style.removeProperty('--rw-tilt-x');
        element.style.removeProperty('--rw-tilt-y');
        delete element.dataset.rwTiltActive;
        window.removeEventListener('resize', updateRect);
      });
    });
  };

  setup();
  // Reconfigura al cambiar la preferencia o el tipo de puntero.
  const onPreferenceChange = () => {
    cleanup();
    setup();
  };
  const unsubscribe = motionPreferences.subscribe(onPreferenceChange);
  const onPointerChange = () => onPreferenceChange();
  mediaQuery.addEventListener?.('change', onPointerChange);

  return () => {
    // Restaura la maqueta antes de eliminar los listeners globales.
    cleanup();
    unsubscribe();
    mediaQuery.removeEventListener?.('change', onPointerChange);
  };
}
