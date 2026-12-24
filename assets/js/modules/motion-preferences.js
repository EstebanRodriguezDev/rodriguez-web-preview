// Centraliza la preferencia del sistema sobre animaciones reducidas.
export function initMotionPreferences() {
  // Consulta la configuración nativa de accesibilidad del sistema.
  const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Conserva los módulos interesados para avisarles en un solo lugar.
  const listeners = new Set();

  // Avisa a cada módulo cuando el usuario cambia su preferencia.
  const notify = () => {
    listeners.forEach((listener) => listener(mediaQuery.matches));
  };

  // Registra un módulo y retorna una función para cancelar la suscripción.
  const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  // Mantiene compatibilidad con navegadores que usan la API anterior.
  if (typeof mediaQuery.addEventListener === 'function') {
    mediaQuery.addEventListener('change', notify);
  } else {
    mediaQuery.addListener(notify);
  }

  return {
    // Permite consultar siempre el valor actual, no una copia inicial.
    get reduced() {
      return mediaQuery.matches;
    },
    subscribe,
  };
}
