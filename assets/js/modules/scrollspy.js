// Mantiene activo el enlace de navegación de la sección visible.
export function initScrollspy() {
  const navigation = document.querySelector('[data-rw-scrollspy]');
  if (!(navigation instanceof HTMLElement) || !('IntersectionObserver' in window)) return;

  // El CTA del encabezado es una acción, no un enlace de sección: queda fuera del spy.
  const links = [...navigation.querySelectorAll('a[href^="#"]:not(.rw-header-cta)')];
  // Convierte los destinos de los enlaces en secciones observables reales.
  const sections = links
    .map((link) => document.querySelector(link.getAttribute('href')))
    .filter((section) => section instanceof HTMLElement);
  const visibility = new Map(sections.map((section) => [section, false]));
  // Evita reescribir atributos si la sección activa no cambió.
  let activeId = '';

  // Calcula la sección activa entre las que están visibles.
  const update = () => {
    const candidates = sections.filter((section) => visibility.get(section));
    if (candidates.length === 0) return;

    const viewportCenter = window.innerHeight / 2;
    // Entre candidatas visibles, elige la que está más centrada.
    const active = candidates.reduce((closest, section) => {
      const distance = Math.abs(section.getBoundingClientRect().top + section.getBoundingClientRect().height / 2 - viewportCenter);
      const closestDistance = Math.abs(closest.getBoundingClientRect().top + closest.getBoundingClientRect().height / 2 - viewportCenter);
      return distance < closestDistance ? section : closest;
    });
    const nextId = active.id;
    if (nextId === activeId) return;
    activeId = nextId;
    // Expone la ubicación actual para lectores de pantalla.
    links.forEach((link) => {
      if (link.getAttribute('href') === `#${nextId}`) {
        link.setAttribute('aria-current', 'location');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  };

  // Actualiza visibilidad sin escuchar cada evento de scroll.
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => visibility.set(entry.target, entry.isIntersecting));
    update();
  }, { rootMargin: '-42% 0px -48% 0px', threshold: [0, 0.25, 0.5, 0.75, 1] });

  sections.forEach((section) => observer.observe(section));
  // Retorna una limpieza para integraciones que desmonten la página.
  return () => observer.disconnect();
}
