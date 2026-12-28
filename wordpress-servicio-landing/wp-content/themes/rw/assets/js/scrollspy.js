// Mantiene activo el enlace de navegación de la sección visible.
// Port de assets/js/modules/scrollspy.js del estático (preaudit §4).
//
// Desvío documentado: el menú del header se siembra con URLs raíz-relativas
// (/#servicios, decisión del dueño D1), no con "#servicios". El estático
// comparaba el href crudo; acá se resuelve el enlace contra la página actual y
// solo se observan las anclas de esta ruta, así que las fichas (que llevan
// /#… y no inicializan el spy) siguen muertas por diseño, igual que el
// estático.
// Resuelve un enlace a su sección solo cuando apunta a esta misma página.
const resolveSamePageSection = (link) => {
  const href = link.getAttribute('href');
  if (!href || !href.includes('#')) return null;

  let url;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return null;
  }

  if (!url.hash || url.origin !== window.location.origin) return null;
  // Compara rutas sin la barra final: / y /#servicios son la misma página.
  const normalize = (path) => path.replace(/\/+$/, '') || '/';
  if (normalize(url.pathname) !== normalize(window.location.pathname)) return null;

  try {
    return document.querySelector(url.hash);
  } catch {
    return null;
  }
};

export function initScrollspy() {
  // El <nav> de core es .wp-block-navigation; el id y la clase rw-nav llegan al
  // mismo bloque y, en core, también al contenedor interno. Se acepta cualquiera
  // de los dos hooks reales (preaudit §4: el estático usa [data-rw-scrollspy]).
  const navigation = document.querySelector( '[data-rw-scrollspy], #navegacion-principal, .rw-site-header .wp-block-navigation, .rw-nav' );
  if (!(navigation instanceof HTMLElement) || !('IntersectionObserver' in window)) return;

  // The header CTA is an action, not a section link; keep it out of the spy.
  // Convierte los destinos de los enlaces en secciones observables reales.
  const links = [...navigation.querySelectorAll('a[href]:not(.rw-header-cta)')]
    .map((link) => ({ link, section: resolveSamePageSection(link) }))
    .filter(({ section }) => section instanceof HTMLElement);
  const sections = links.map(({ section }) => section);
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
    links.forEach(({ link, section }) => {
      if (section === active) {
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
