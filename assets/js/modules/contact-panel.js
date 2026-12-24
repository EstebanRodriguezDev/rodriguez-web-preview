// Abre el panel de contacto de las páginas de servicio sin salir de la página.
const TRIGGER_SELECTOR = '[data-rw-open-contact]';
const CLOSE_SELECTOR = '[data-rw-close-contact]';
const FIELD_SELECTOR = 'input, select, textarea';
// El desplazamiento suave tarda en llegar: el foco espera ese recorrido.
const FOCUS_DELAY = 220;

export function initContactPanel() {
  const panel = document.getElementById('contacto-panel');
  if (!(panel instanceof HTMLElement)) return () => {};

  const triggers = [...document.querySelectorAll(TRIGGER_SELECTOR)];
  const closeControl = panel.querySelector(CLOSE_SELECTOR);
  const firstField = panel.querySelector(FIELD_SELECTOR);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Sin JavaScript el formulario queda a la vista: ese es el estado a restaurar.
  const initialHidden = panel.hidden;
  let opener = null;
  let focusTimer = 0;

  // El disparador declara el estado del panel; el HTML no lo fija.
  const setExpanded = (expanded) => {
    triggers.forEach((trigger) => trigger.setAttribute('aria-expanded', String(expanded)));
  };

  // El primer campo existe porque el formulario ya está en el documento.
  const focusFirstField = () => {
    if (firstField instanceof HTMLElement) firstField.focus({ preventScroll: true });
  };

  // Muestra el bloque: el desplazamiento y el foco dependen de cómo se abrió.
  const openPanel = (trigger, reveal) => {
    opener = trigger ?? null;
    panel.hidden = false;
    setExpanded(true);
    if (!reveal) {
      focusFirstField();
      return;
    }
    panel.scrollIntoView({ behavior: reducedMotion.matches ? 'auto' : 'smooth', block: 'start' });
    window.clearTimeout(focusTimer);
    if (reducedMotion.matches) {
      focusFirstField();
      return;
    }
    focusTimer = window.setTimeout(focusFirstField, FOCUS_DELAY);
  };

  // La cabecera fija no saca al control del flujo: el CTA que abrió el panel sigue
  // dentro de la ventana, solo queda tapado. Se consulta el orden de apilado real en
  // su borde superior, sin repetir en este módulo la altura de la cabecera.
  const isObscured = (element) => {
    const rect = element.getBoundingClientRect();
    if (rect.height === 0) return false;
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + 1);
    if (!(hit instanceof Element)) return false;
    return !element.contains(hit) && !hit.contains(element);
  };

  // El foco no desplaza un control que ya está en la ventana, así que el regreso
  // repite el desplazamiento con scrollIntoView(), que sí respeta el margen de la
  // cabecera que declara la hoja del bloque.
  const restoreFocus = (element) => {
    if (!(element instanceof HTMLElement)) return;
    element.focus();
    if (isObscured(element)) element.scrollIntoView({ behavior: 'instant', block: 'start' });
  };

  // Oculta el bloque y devuelve el foco al control que lo abrió.
  const closePanel = () => {
    window.clearTimeout(focusTimer);
    panel.hidden = true;
    setExpanded(false);
    const returnTarget = opener ?? triggers[0] ?? null;
    opener = null;
    restoreFocus(returnTarget);
  };

  const onClick = (event) => {
    // El panel vive en la página: el enlace no navega a otra dirección.
    event.preventDefault();
    openPanel(event.currentTarget, true);
  };
  triggers.forEach((trigger) => trigger.addEventListener('click', onClick));

  // La X oculta el panel y devuelve el foco al CTA que lo abrió.
  const onCloseClick = () => closePanel();
  if (closeControl instanceof HTMLElement) closeControl.addEventListener('click', onCloseClick);

  // Escape cierra el panel abierto.
  const onKeydown = (event) => {
    if (event.key !== 'Escape' || panel.hidden) return;
    closePanel();
  };
  document.addEventListener('keydown', onKeydown);

  // Un enlace directo mantiene el formulario abierto y lleva el foco al primer campo.
  if (location.hash === '#contacto-panel') {
    openPanel(null, false);
  } else {
    // Con JavaScript disponible el panel arranca plegado.
    panel.hidden = true;
    setExpanded(false);
  }

  // Libera escuchas, temporizadores y devuelve el HTML a su estado inicial.
  return () => {
    window.clearTimeout(focusTimer);
    triggers.forEach((trigger) => trigger.removeEventListener('click', onClick));
    if (closeControl instanceof HTMLElement) closeControl.removeEventListener('click', onCloseClick);
    document.removeEventListener('keydown', onKeydown);
    triggers.forEach((trigger) => trigger.removeAttribute('aria-expanded'));
    panel.hidden = initialHidden;
  };
}
