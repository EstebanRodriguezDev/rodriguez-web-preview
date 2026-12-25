// Gestiona el menú móvil, sus eventos y su estado accesible.
const DESKTOP_QUERY = '(min-width: 64rem)';

// Inicializa los controles del menú sin afectar la navegación sin JavaScript.
export function initNavigation() {
  // Busca únicamente los controles de la navegación principal.
  const toggle = document.querySelector('.rw-nav-toggle');
  const navigation = document.querySelector('.rw-nav');

  if (!(toggle instanceof HTMLButtonElement) || !(navigation instanceof HTMLElement)) {
    // Mantiene el HTML funcional si esta variante del menú no está presente.
    document.documentElement.removeAttribute('data-rw-nav-starting');
    return;
  }

  // El CTA del encabezado viaja fuera del panel para funcionar sin JavaScript.
  // Al iniciar se mueve al <nav> para quedar último en la fila de escritorio y
  // en el panel móvil, y así el clic en un enlace cierre el menú.
  const cta = document.querySelector('.rw-header-cta');
  if (cta instanceof HTMLAnchorElement && !navigation.contains(cta)) {
    navigation.append(cta);
  }

  const label = toggle.querySelector('.rw-visually-hidden');
  // Detecta en tiempo real cuándo CSS cambia a disposición de escritorio.
  const desktop = window.matchMedia(DESKTOP_QUERY);

  // Sincroniza apariencia, ARIA y foco al abrir o cerrar el menú.
  const setOpen = (open, { restoreFocus = false } = {}) => {
    navigation.dataset.open = String(open);
    // aria-expanded comunica el mismo estado a tecnologías asistivas.
    toggle.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('rw-page--nav-open', open && !desktop.matches);

    if (label) {
      label.textContent = open ? 'Cerrar menú' : 'Abrir menú';
    }

    if (!open && restoreFocus) {
      toggle.focus();
    }
  };

  // Activa la versión JavaScript sin afectar la navegación sin JS.
  navigation.dataset.enhanced = 'true';
  setOpen(false);
  toggle.hidden = false;
  // Recién con el panel en su estado cerrado se retira la marca temporal.
  document.documentElement.removeAttribute('data-rw-nav-starting');

  toggle.addEventListener('click', () => {
    // Lee el estado actual del atributo para invertirlo sin estado duplicado.
    setOpen(toggle.getAttribute('aria-expanded') !== 'true');
  });

  // Cierra el menú al seguir uno de sus enlaces.
  navigation.addEventListener('click', (event) => {
    if (event.target instanceof HTMLAnchorElement) {
      setOpen(false);
    }
  });

  // Escape cierra el menú y restablece el foco en su botón.
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
      setOpen(false, { restoreFocus: true });
    }
  });

  // Un clic fuera del panel también lo cierra.
  document.addEventListener('click', (event) => {
    if (
      toggle.getAttribute('aria-expanded') === 'true' &&
      event.target instanceof Node &&
      !navigation.contains(event.target) &&
      !toggle.contains(event.target)
    ) {
      setOpen(false);
    }
  });

  desktop.addEventListener('change', () => setOpen(false));
  // Al cambiar de breakpoint se cierra para evitar un menú móvil residual.
}
