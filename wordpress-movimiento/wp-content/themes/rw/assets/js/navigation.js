// Gestiona el menú móvil, sus eventos y su estado accesible.
// Port de assets/js/modules/navigation.js del estático (preaudit §1 y G8):
// panel absolute, sin aria-modal ni focus trap; el HTML funciona sin JS.
const DESKTOP_QUERY = '(min-width: 64rem)';

// Inicializa los controles del menú sin afectar la navegación sin JavaScript.
export function initNavigation() {
  // Busca únicamente los controles de la navegación principal. El <nav> de
  // core es .wp-block-navigation (su className también llega al contenedor
  // interno), así que ese elemento es el panel que se abre y se cierra.
  const toggle = document.querySelector('.rw-nav-toggle');
  const navigation = document.querySelector('.rw-site-header .wp-block-navigation') || document.querySelector('.rw-nav');

  if (!(toggle instanceof HTMLButtonElement) || !(navigation instanceof HTMLElement)) {
    // Mantiene el HTML funcional si esta variante del menú no está presente.
    return;
  }

  // The header CTA ships in the raw HTML block, outside the core <nav>. Move it
  // inside the navigation, which is the desktop row and the mobile panel, so it
  // is the last item in both and the anchor click handler closes the panel.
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

  // Un clic fuera del panel también lo cierra y devuelve el foco al botón al
  // instante, sin esperar la transición (S10).
  document.addEventListener('click', (event) => {
    if (
      toggle.getAttribute('aria-expanded') === 'true' &&
      event.target instanceof Node &&
      !navigation.contains(event.target) &&
      !toggle.contains(event.target)
    ) {
      setOpen(false, { restoreFocus: true });
    }
  });

  // Al cambiar de breakpoint se cierra para evitar un menú móvil residual.
  desktop.addEventListener('change', () => setOpen(false));

  // Adopta el estado cerrado antes de retirar la marca temporal del <head>.
  setOpen(false);
  navigation.dataset.enhanced = 'true';
  toggle.hidden = false;
  document.documentElement.removeAttribute('data-rw-nav-starting');
}
