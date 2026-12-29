// S11: sombra de la cabecera al bajar, con dos centinelas e IntersectionObserver.
// El centinela de 8 px sale del viewport cuando la página baja más de 8 px
// (enciende la sombra); el de 4 px vuelve a entrar al subir por encima de 4 px
// (la apaga). No hay listener de scroll. Sin IntersectionObserver no se crea
// nada y la cabecera queda como hoy.
export function initHeaderShadow() {
  const header = document.querySelector('.rw-site-header');
  if (!(header instanceof HTMLElement)) return () => {};
  if (typeof window === 'undefined' || typeof window.IntersectionObserver !== 'function') {
    return () => {};
  }

  const createSentinel = (modifier) => {
    const sentinel = document.createElement('div');
    sentinel.className = `rw-header-sentinel rw-header-sentinel--${modifier}`;
    sentinel.setAttribute('aria-hidden', 'true');
    return sentinel;
  };

  const sentinelOn = createSentinel('on');
  const sentinelOff = createSentinel('off');
  document.body.appendChild(sentinelOn);
  document.body.appendChild(sentinelOff);

  const setScrolled = (value) => {
    if (value) {
      header.setAttribute('data-scrolled', 'true');
    } else {
      header.removeAttribute('data-scrolled');
    }
  };

  const onObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) setScrolled(true);
    });
  }, { threshold: 0 });

  const offObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) setScrolled(false);
    });
  }, { threshold: 0 });

  onObserver.observe(sentinelOn);
  offObserver.observe(sentinelOff);

  return () => {
    onObserver.disconnect();
    offObserver.disconnect();
    if (typeof sentinelOn.remove === 'function') sentinelOn.remove();
    if (typeof sentinelOff.remove === 'function') sentinelOff.remove();
    header.removeAttribute('data-scrolled');
  };
}
