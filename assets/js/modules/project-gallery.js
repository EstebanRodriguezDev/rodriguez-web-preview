// Recorre las capturas de un proyecto con flechas, teclado y aviso accesible.
// Sin JavaScript las flechas quedan ocultas y se ve la primera captura.

// Devuelve el índice siguiente dando la vuelta en los extremos.
const wrap = (next, total) => (next + total) % total;

// Activa cada galería declarada y elimina sus listeners al desmontar el módulo.
export function initProjectGallery() {
  const cleanups = [];

  document.querySelectorAll('[data-rw-gallery]').forEach((gallery) => {
    if (!(gallery instanceof HTMLElement)) return;

    const items = [...gallery.querySelectorAll('[data-rw-gallery-item]')];
    // Las flechas viven en la barra del navegador, fuera del contenedor de la galería.
    const scope = gallery.closest('.rw-project__visual') ?? gallery.parentElement ?? gallery;
    const prevButton = scope.querySelector('[data-rw-gallery-prev]');
    const nextButton = scope.querySelector('[data-rw-gallery-next]');
    // Una galería de una sola captura o sin sus dos botones no necesita el módulo.
    if (items.length < 2) return;
    if (!(prevButton instanceof HTMLButtonElement) || !(nextButton instanceof HTMLButtonElement)) return;

    // El contador y la región viva viven fuera del marco, en la columna visual.
    const frame = gallery.closest('.rw-project__visual') ?? gallery.parentElement;
    const counter = frame?.querySelector('[data-rw-gallery-count]') ?? null;
    const status = frame?.querySelector('[data-rw-gallery-status]') ?? null;
    let index = 0;

    // Muestra solo la captura activa y, si corresponde, la anuncia.
    const render = (announce) => {
      items.forEach((item, position) => {
        item.hidden = position !== index;
      });
      if (counter) counter.textContent = `${index + 1} / ${items.length}`;
      if (announce && status) {
        const alt = items[index].getAttribute('alt') ?? '';
        status.textContent = `Imagen ${index + 1} de ${items.length}: ${alt}`;
      }
    };

    const show = (nextIndex) => {
      index = wrap(nextIndex, items.length);
      render(true);
    };

    const onPrev = () => show(index - 1);
    const onNext = () => show(index + 1);

    // Solo responde a las flechas del teclado cuando el foco está dentro del grupo.
    const onKeydown = (event) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (!gallery.contains(event.target)) return;
      event.preventDefault();
      show(event.key === 'ArrowLeft' ? index - 1 : index + 1);
    };

    // Marca la mejora y revela los botones que el HTML entrega ocultos.
    gallery.dataset.rwGalleryEnhanced = 'true';
    prevButton.hidden = false;
    nextButton.hidden = false;
    render(false);

    prevButton.addEventListener('click', onPrev);
    nextButton.addEventListener('click', onNext);
    gallery.addEventListener('keydown', onKeydown);

    // Restaura el estado sin JavaScript y libera los listeners.
    cleanups.push(() => {
      prevButton.removeEventListener('click', onPrev);
      nextButton.removeEventListener('click', onNext);
      gallery.removeEventListener('keydown', onKeydown);
      delete gallery.dataset.rwGalleryEnhanced;
      prevButton.hidden = true;
      nextButton.hidden = true;
      index = 0;
      render(false);
      if (status) status.textContent = '';
    });
  });

  return () => {
    cleanups.splice(0).forEach((dispose) => dispose());
  };
}
