/*
 * Entradas de la portada (S0, S8, S9) — solo se encola en la portada.
 *
 * Las unidades son los encabezados reales de la página servida:
 * - Problemas: .rw-problem-cards__intro + .rw-problem-cards__closing (misma
 *   unidad, mismo disparador, misma animación);
 * - Proyectos: .rw-projects__header (o .rw-projects__title + .rw-projects__intro
 *   si no comparten wrapper);
 * - Servicios: .rw-services__header;
 * - Proceso: .rw-process__header;
 * - Sobre mí: .rw-about__title;
 * - Preguntas: solo si tiene .rw-faq-list__header o título + .rw-faq-list__intro;
 * - Contacto: .rw-contact__intro;
 * - S9: .rw-projects__closing con .rw-projects__guide y .rw-projects__cue.
 *
 * El texto nunca depende de este script: no se agrega ninguna clase hasta
 * observar una unidad que está completamente debajo del viewport y solo con
 * IntersectionObserver + Element.animate + movimiento permitido. Las unidades
 * ya pintadas en pantalla se completan sin animación. Cualquier excepción
 * muestra todo. El módulo no toca las tarjetas de Problemas (S3 tiene su
 * propio módulo) ni listas.
 */
(function () {
  'use strict';

  const ARMED_CLASS = 'is-armed';
  const CURVE = 'cubic-bezier(0.22, 1, 0.36, 1)';
  const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';
  const OBSERVER_MARGIN = '0px 0px -12% 0px';
  const RECOVERY_MARGIN = '100000px 0px -12% 0px';
  const ANCHOR_WINDOW = 700;
  const ENTER_DURATION = 420;
  const ENTER_DISTANCE = 8;
  const ARROW = {
    afterEntrance: ENTER_DURATION,
    delay: 300,
    distance: 6,
    cycleMs: 1100,
    cycles: 2,
    easing: CURVE,
  };

  // Failsafe outside init: if anything throws before the groups exist, wipe
  // the hook from the document and rest the cue.
  function clearDocumentHook() {
    if (typeof document === 'undefined') return;
    try {
      if (typeof document.querySelectorAll === 'function') {
        Array.prototype.forEach.call(document.querySelectorAll('.' + ARMED_CLASS), (element) => {
          try {
            if (typeof element.getAnimations === 'function') {
              element.getAnimations().forEach((animation) => {
                try { animation.cancel(); } catch (error) {}
              });
            }
          } catch (error) {}
          if (element.classList) element.classList.remove(ARMED_CLASS);
        });
      }
      const cue = document.querySelector('.rw-projects__cue');
      if (cue && cue.style) {
        cue.style.transform = 'translateY(0)';
        cue.style.opacity = '1';
      }
    } catch (error) {}
  }

  function init() {
    const doc = document;
    const win = window;

    if (!doc || !win) return;

    const canUseMatchMedia = typeof win.matchMedia === 'function';
    const reducedQuery = canUseMatchMedia ? win.matchMedia(REDUCED_QUERY) : null;
    const supportsMotion = () =>
      typeof win.IntersectionObserver === 'function' &&
      typeof Element !== 'undefined' &&
      Element.prototype &&
      typeof Element.prototype.animate === 'function' &&
      canUseMatchMedia;

    const now = () =>
      typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now();

    const prefersReduced = () => !!(reducedQuery && reducedQuery.matches);

    let failed = false;
    let started = false;
    let lastAnchorAt = -Infinity;

    const m6Groups = [];
    const allUnitItems = [];

    const q = (selector, root) => (root || doc).querySelector(selector);
    const addGroup = (trigger, items) => {
      const unique = [];
      (items || []).forEach((item) => {
        if (item && unique.indexOf(item) === -1) unique.push(item);
      });
      if (!unique.length) return;
      const head = trigger || unique[0];
      const group = {
        trigger: head,
        items: unique,
        revealed: false,
        armed: false,
      };
      m6Groups.push(group);
      unique.forEach((item) => {
        if (allUnitItems.indexOf(item) === -1) allUnitItems.push(item);
      });
    };

    // --- Real units of the served home -----------------------------------
    const problemsIntro = q('.rw-problem-cards__intro');
    const problemsClosing =
      q('.rw-problem-cards__closing') || q('.rw-problem-cards__closing-text');
    if (problemsIntro || problemsClosing) {
      addGroup(problemsIntro || problemsClosing, [problemsIntro, problemsClosing]);
    }

    const projectsHeader = q('.rw-projects__header');
    if (projectsHeader) {
      addGroup(projectsHeader, [projectsHeader]);
    } else {
      const projectsTitle = q('.rw-projects__title');
      const projectsIntro = q('.rw-projects__intro');
      if (projectsTitle || projectsIntro) {
        addGroup(projectsTitle || projectsIntro, [projectsTitle, projectsIntro]);
      }
    }

    const servicesHeader = q('.rw-services__header');
    if (servicesHeader) addGroup(servicesHeader, [servicesHeader]);

    const processHeader = q('.rw-process__header');
    if (processHeader) addGroup(processHeader, [processHeader]);

    const aboutTitle = q('.rw-about__title');
    if (aboutTitle) addGroup(aboutTitle, [aboutTitle]);

    // Preguntas only when it owns a heading with an intro.
    const faqHeader = q('.rw-faq-list__header');
    if (faqHeader && q('.rw-faq-list__title', faqHeader) && q('.rw-faq-list__intro', faqHeader)) {
      addGroup(faqHeader, [faqHeader]);
    } else {
      const faqTitle = q('.rw-faq-list__title');
      if (faqTitle) {
        let faqIntro = null;
        if (faqTitle.parentElement) {
          faqIntro = q('.rw-faq-list__intro', faqTitle.parentElement);
        }
        const next = faqTitle.nextElementSibling;
        if (!faqIntro && next && typeof next.matches === 'function' && next.matches('.rw-faq-list__intro')) {
          faqIntro = next;
        }
        if (faqIntro) addGroup(faqTitle, [faqTitle, faqIntro]);
      }
    }

    const contactIntro = q('.rw-contact__intro');
    if (contactIntro) addGroup(contactIntro, [contactIntro]);

    // --- S9: Projects closing guide + cue as one unit --------------------
    const projectsGuide = q('.rw-projects__guide');
    const projectsCue = q('.rw-projects__cue');
    let m7 = null;

    if (projectsGuide || projectsCue) {
      let wrapper = null;
      if (projectsGuide && typeof projectsGuide.closest === 'function') {
        wrapper = projectsGuide.closest('.rw-projects__closing');
      }
      if (!wrapper && projectsCue && typeof projectsCue.closest === 'function') {
        wrapper = projectsCue.closest('.rw-projects__closing');
      }

      const wrapperHasBoth =
        wrapper &&
        projectsGuide &&
        wrapper.contains(projectsGuide) &&
        (!projectsCue || wrapper.contains(projectsCue));

      if (wrapperHasBoth) {
        m7 = {
          trigger: wrapper,
          items: [wrapper],
          arrow: projectsCue,
          question: projectsGuide,
          revealed: false,
          armed: false,
        };
      } else {
        const items = [projectsGuide, projectsCue].filter(Boolean);
        m7 = {
          trigger: projectsGuide || projectsCue,
          items,
          arrow: projectsCue,
          question: projectsGuide,
          revealed: false,
          armed: false,
        };
      }
      m7.items.forEach((item) => {
        if (allUnitItems.indexOf(item) === -1) allUnitItems.push(item);
      });
    }

    // --- Observers (created only when motion is allowed) -----------------
    let m6Observer = null;
    let m6RecoveryObserver = null;
    let m7Observer = null;
    let m7RecoveryObserver = null;
    let m7VisibilityObserver = null;

    const arrow = {
      state: 'idle',
      timer: 0,
      anim: null,
    };

    function guard(fn) {
      return function guarded() {
        if (failed) return undefined;
        try {
          return fn.apply(this, arguments);
        } catch (error) {
          failSafe();
          return undefined;
        }
      };
    }

    function clearElement(element) {
      if (!element) return;
      try {
        if (typeof element.getAnimations === 'function') {
          element.getAnimations().forEach((animation) => {
            try { animation.cancel(); } catch (error) {}
          });
        }
      } catch (error) {}
      if (element.classList) element.classList.remove(ARMED_CLASS);
    }

    function disconnectObservers() {
      [m6Observer, m6RecoveryObserver, m7Observer, m7RecoveryObserver, m7VisibilityObserver].forEach(
        (observer) => {
          if (!observer) return;
          try { observer.disconnect(); } catch (error) {}
        }
      );
      m6Observer = null;
      m6RecoveryObserver = null;
      m7Observer = null;
      m7RecoveryObserver = null;
      m7VisibilityObserver = null;
    }

    function clearArrowTimer() {
      if (!arrow.timer) return;
      try { win.clearTimeout(arrow.timer); } catch (error) {}
      arrow.timer = 0;
    }

    function setArrowRest() {
      if (!m7 || !m7.arrow) return;
      if (arrow.anim) {
        const animation = arrow.anim;
        arrow.anim = null;
        try { animation.cancel(); } catch (error) {}
      }
      if (m7.arrow.style) {
        m7.arrow.style.transform = 'translateY(0)';
        m7.arrow.style.opacity = '1';
      }
    }

    function failSafe() {
      if (failed) return;
      failed = true;
      clearArrowTimer();
      setArrowRest();
      disconnectObservers();
      m6Groups.forEach((group) => {
        group.revealed = true;
        group.armed = false;
        group.items.forEach(clearElement);
      });
      if (m7) {
        m7.revealed = true;
        m7.armed = false;
        m7.items.forEach(clearElement);
      }
      clearDocumentHook();
    }

    function showAllNow() {
      clearArrowTimer();
      setArrowRest();
      arrow.state = 'done';
      disconnectObservers();
      m6Groups.forEach((group) => {
        group.revealed = true;
        group.armed = false;
        group.items.forEach(clearElement);
      });
      if (m7) {
        m7.revealed = true;
        m7.armed = false;
        m7.items.forEach(clearElement);
      }
    }

    function canAnimate() {
      return !failed && started && supportsMotion() && !prefersReduced();
    }

    function anchorRecent() {
      return now() - lastAnchorAt < ANCHOR_WINDOW;
    }

    function isBelowViewport(element) {
      const rect = element.getBoundingClientRect();
      return rect.top >= win.innerHeight;
    }

    function groupBelowViewport(group) {
      return group.items.every(isBelowViewport);
    }

    function m7IsVisible() {
      if (!m7) return false;
      const rect = m7.trigger.getBoundingClientRect();
      return rect.top < win.innerHeight && rect.bottom > 0;
    }

    function unobserveGroupObservers(group) {
      if (m6Observer) m6Observer.unobserve(group.trigger);
      if (m6RecoveryObserver) m6RecoveryObserver.unobserve(group.trigger);
    }

    function unobserveM7() {
      if (!m7) return;
      if (m7Observer) m7Observer.unobserve(m7.trigger);
      if (m7RecoveryObserver) m7RecoveryObserver.unobserve(m7.trigger);
    }

    function animateEntrance(element) {
      const animation = element.animate(
        [
          { opacity: 0, transform: 'translateY(' + ENTER_DISTANCE + 'px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: ENTER_DURATION, delay: 0, easing: CURVE, fill: 'both' }
      );
      // Release the fill as soon as the entrance ends so the element rests on
      // plain CSS (opacity 1, no transform) with no persistent animation.
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        try { animation.cancel(); } catch (error) {}
      };
      animation.onfinish = release;
      if (animation.finished && typeof animation.finished.then === 'function') {
        animation.finished.then(release, release);
      }
      return animation;
    }

    function completeM6(group) {
      group.revealed = true;
      group.armed = false;
      group.items.forEach(clearElement);
      unobserveGroupObservers(group);
    }

    function revealM6(group) {
      if (!canAnimate()) {
        completeM6(group);
        return;
      }
      group.revealed = true;
      group.armed = false;
      group.items.forEach((element) => {
        clearElement(element);
        animateEntrance(element);
      });
      unobserveGroupObservers(group);
    }

    function armM6(group) {
      if (!group || group.revealed || failed) return;
      if (!canAnimate()) {
        group.items.forEach(clearElement);
        return;
      }
      // Never hide a unit that is already in view or above the viewport.
      if (!groupBelowViewport(group)) {
        completeM6(group);
        return;
      }
      if (!group.armed) {
        group.armed = true;
        group.items.forEach((element) => {
          if (element.classList) element.classList.add(ARMED_CLASS);
        });
      }
      // Only at the moment it is about to be observed.
      m6Observer.observe(group.trigger);
      m6RecoveryObserver.observe(group.trigger);
    }

    function findGroup(trigger) {
      for (let index = 0; index < m6Groups.length; index += 1) {
        if (m6Groups[index].trigger === trigger) return m6Groups[index];
      }
      return null;
    }

    function onM6Entries(entries) {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const group = findGroup(entry.target);
        if (!group || group.revealed) return;
        unobserveGroupObservers(group);
        if (!canAnimate() || anchorRecent()) {
          completeM6(group);
          return;
        }
        revealM6(group);
      });
    }

    function onM6Recovery(entries) {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const group = findGroup(entry.target);
        if (!group || group.revealed) return;
        if (entry.target.getBoundingClientRect().bottom <= 0) completeM6(group);
      });
    }

    function scheduleArrow(delay) {
      if (!m7 || !m7.arrow) return;
      if (!canAnimate()) {
        clearArrowTimer();
        setArrowRest();
        arrow.state = 'idle';
        return;
      }
      if (arrow.state === 'done' || arrow.state === 'running' || arrow.state === 'scheduled') return;
      clearArrowTimer();
      arrow.state = 'scheduled';
      arrow.timer = win.setTimeout(
        guard(() => {
          arrow.timer = 0;
          if (arrow.state !== 'scheduled') return;
          arrow.state = 'waiting';
          startArrow();
        }),
        delay
      );
    }

    function startArrow() {
      if (!m7 || !m7.arrow) return;
      if (!canAnimate() || arrow.state === 'done' || arrow.state === 'running') return;
      if (!m7IsVisible()) {
        arrow.state = 'waiting';
        return;
      }
      clearArrowTimer();
      arrow.state = 'running';
      const animation = m7.arrow.animate(
        [
          { transform: 'translateY(0)', easing: ARROW.easing },
          { transform: 'translateY(' + ARROW.distance + 'px)', easing: ARROW.easing },
          { transform: 'translateY(0)' },
        ],
        { duration: ARROW.cycleMs, iterations: ARROW.cycles, fill: 'both' }
      );
      arrow.anim = animation;
      animation.onfinish = guard(() => {
        if (arrow.anim !== animation) return;
        arrow.anim = null;
        arrow.state = 'done';
        if (m7.arrow.style) {
          m7.arrow.style.transform = 'translateY(0)';
          m7.arrow.style.opacity = '1';
        }
        try { animation.cancel(); } catch (error) {}
      });
    }

    function onM7VisibilityChange(visible) {
      if (!m7) return;
      if (!visible) {
        if (arrow.state === 'running') {
          clearArrowTimer();
          setArrowRest();
          arrow.state = 'done';
        } else if (arrow.state === 'scheduled') {
          clearArrowTimer();
          arrow.state = 'waiting';
        }
        return;
      }
      if (!m7.revealed || !canAnimate()) return;
      if (arrow.state === 'idle' || arrow.state === 'waiting') {
        scheduleArrow(ARROW.delay);
      }
    }

    function completeM7() {
      if (!m7) return;
      m7.revealed = true;
      m7.armed = false;
      m7.items.forEach(clearElement);
      unobserveM7();
      if (!canAnimate()) {
        clearArrowTimer();
        setArrowRest();
        arrow.state = 'idle';
        return;
      }
      if (arrow.state === 'done' || arrow.state === 'running' || arrow.state === 'scheduled') return;
      arrow.state = 'waiting';
      if (m7IsVisible()) scheduleArrow(ARROW.delay);
    }

    function revealM7() {
      if (!m7) return;
      if (!canAnimate()) {
        completeM7();
        return;
      }
      m7.revealed = true;
      m7.armed = false;
      m7.items.forEach((element) => {
        clearElement(element);
        animateEntrance(element);
      });
      unobserveM7();
      scheduleArrow(ARROW.afterEntrance + ARROW.delay);
    }

    function armM7() {
      if (!m7 || failed) return;
      if (m7.revealed) {
        if (canAnimate() && (arrow.state === 'idle' || arrow.state === 'waiting') && m7IsVisible()) {
          arrow.state = 'waiting';
          scheduleArrow(ARROW.delay);
        }
        return;
      }
      if (!canAnimate()) {
        m7.items.forEach(clearElement);
        return;
      }
      if (!m7.items.every(isBelowViewport)) {
        completeM7();
        return;
      }
      if (!m7.armed) {
        m7.armed = true;
        m7.items.forEach((element) => {
          if (element.classList) element.classList.add(ARMED_CLASS);
        });
      }
      m7Observer.observe(m7.trigger);
      m7RecoveryObserver.observe(m7.trigger);
    }

    function ensureObservers() {
      if (!supportsMotion()) return;
      if (!m6Observer) {
        m6Observer = new win.IntersectionObserver(
          guard(onM6Entries),
          { threshold: 0, rootMargin: OBSERVER_MARGIN }
        );
      }
      if (!m6RecoveryObserver) {
        m6RecoveryObserver = new win.IntersectionObserver(
          guard(onM6Recovery),
          { threshold: 0, rootMargin: RECOVERY_MARGIN }
        );
      }
      if (m7 && !m7Observer) {
        m7Observer = new win.IntersectionObserver(
          guard((entries) => {
            entries.forEach((entry) => {
              if (!entry.isIntersecting) return;
              if (m7.revealed) return;
              unobserveM7();
              if (!canAnimate() || anchorRecent()) {
                completeM7();
                return;
              }
              revealM7();
            });
          }),
          { threshold: 0, rootMargin: OBSERVER_MARGIN }
        );
        m7RecoveryObserver = new win.IntersectionObserver(
          guard((entries) => {
            entries.forEach((entry) => {
              if (!entry.isIntersecting) return;
              if (m7.revealed) return;
              if (entry.target.getBoundingClientRect().bottom <= 0) completeM7();
            });
          }),
          { threshold: 0, rootMargin: RECOVERY_MARGIN }
        );
        m7VisibilityObserver = new win.IntersectionObserver(
          guard((entries) => {
            entries.forEach((entry) => onM7VisibilityChange(entry.isIntersecting));
          }),
          { threshold: 0 }
        );
      }
      if (m7 && m7VisibilityObserver) m7VisibilityObserver.observe(m7.trigger);
    }

    function pauseForReduced() {
      disconnectObservers();
      m6Groups.forEach((group) => {
        group.armed = false;
        group.items.forEach(clearElement);
      });
      if (m7) {
        m7.armed = false;
        m7.items.forEach(clearElement);
        if (arrow.state === 'running') {
          clearArrowTimer();
          setArrowRest();
          arrow.state = 'done';
        } else {
          clearArrowTimer();
          setArrowRest();
          if (arrow.state === 'scheduled') arrow.state = 'waiting';
        }
      }
    }

    function syncMotion() {
      if (failed) return;
      if (!supportsMotion()) {
        m6Groups.forEach((group) => {
          group.armed = false;
          group.items.forEach(clearElement);
        });
        if (m7) {
          m7.armed = false;
          m7.items.forEach(clearElement);
        }
        setArrowRest();
        return;
      }
      if (prefersReduced()) {
        pauseForReduced();
        return;
      }
      ensureObservers();
      m6Groups.forEach(armM6);
      if (m7) armM7();
    }

    function targetFromHash(hash) {
      if (!hash || !doc.getElementById) return null;
      let id = String(hash).replace(/^#/, '');
      if (!id) return null;
      try { id = decodeURIComponent(id); } catch (error) {}
      return doc.getElementById(id);
    }

    function preRevealIn(target) {
      if (!target) return;
      m6Groups.forEach((group) => {
        if (group.revealed) return;
        if (
          group.items.some(
            (item) => item === target || target.contains(item) || item.contains(target)
          )
        ) {
          completeM6(group);
        }
      });
      if (m7 && !m7.revealed) {
        if (
          m7.trigger === target ||
          target.contains(m7.trigger) ||
          m7.trigger.contains(target) ||
          m7.items.some((item) => item === target || target.contains(item))
        ) {
          completeM7();
        }
      }
    }

    function resolveSamePageHash(anchor) {
      const href = anchor && anchor.getAttribute ? anchor.getAttribute('href') : '';
      if (!href || href === '#') return '';
      if (!win.location || typeof URL === 'undefined') return '';
      let url;
      try {
        url = new URL(href, win.location.href);
      } catch (error) {
        return '';
      }
      if (!url.hash) return '';
      const normalize = (path) => path.replace(/\/+$/, '') || '/';
      if (
        url.origin !== win.location.origin ||
        normalize(url.pathname) !== normalize(win.location.pathname)
      ) {
        return '';
      }
      return url.hash;
    }

    function start() {
      if (started || failed) return;
      started = true;
      if (win.location && win.location.hash) {
        lastAnchorAt = now();
        preRevealIn(targetFromHash(win.location.hash));
      }
      syncMotion();
    }

    function documentHidden() {
      return doc.hidden === true || doc.visibilityState === 'hidden';
    }

    // --- Focus completion -------------------------------------------------
    m6Groups.forEach((group) => {
      group.items.forEach((item) => {
        item.addEventListener(
          'focusin',
          guard(() => {
            if (!group.revealed) completeM6(group);
            else group.items.forEach(clearElement);
          })
        );
      });
    });
    if (m7) {
      m7.items.forEach((item) => {
        item.addEventListener(
          'focusin',
          guard(() => {
            if (!m7.revealed) completeM7();
            else m7.items.forEach(clearElement);
          })
        );
      });
    }

    // --- Anchor and history coverage -------------------------------------
    doc.addEventListener(
      'click',
      guard((event) => {
        const target = event.target;
        const anchor =
          target && typeof target.closest === 'function' ? target.closest('a') : null;
        if (!anchor) return;
        const hash = resolveSamePageHash(anchor);
        if (!hash) return;
        lastAnchorAt = now();
        preRevealIn(targetFromHash(hash));
      })
    );

    win.addEventListener(
      'hashchange',
      guard(() => {
        lastAnchorAt = now();
        preRevealIn(targetFromHash(win.location ? win.location.hash : ''));
      })
    );

    // Back/forward cache restore shows everything at once.
    win.addEventListener(
      'pageshow',
      guard((event) => {
        if (!event || !event.persisted) return;
        showAllNow();
      })
    );

    // Print always shows every unit.
    win.addEventListener('beforeprint', guard(showAllNow));

    // Hidden tab: never arm while hidden; recover on visibility.
    doc.addEventListener(
      'visibilitychange',
      guard(() => {
        if (failed) return;
        if (documentHidden()) return;
        if (!started) {
          start();
          return;
        }
        if (!canAnimate()) return;
        m6Groups.forEach((group) => {
          if (group.revealed || !group.armed) return;
          const rect = group.trigger.getBoundingClientRect();
          if (rect.bottom <= 0 || rect.top < win.innerHeight) completeM6(group);
        });
        if (m7) {
          if (!m7.revealed && m7.armed) {
            const rect = m7.trigger.getBoundingClientRect();
            if (rect.bottom <= 0 || rect.top < win.innerHeight) completeM7();
          } else if (
            m7.revealed &&
            (arrow.state === 'idle' || arrow.state === 'waiting') &&
            m7IsVisible()
          ) {
            arrow.state = 'waiting';
            scheduleArrow(ARROW.delay);
          }
        }
      })
    );

    if (reducedQuery && typeof reducedQuery.addEventListener === 'function') {
      reducedQuery.addEventListener(
        'change',
        guard(() => {
          if (!started) return;
          syncMotion();
        })
      );
    }

    const begin = () => {
      if (documentHidden()) return;
      start();
    };

    guard(begin)();
  }

  function boot() {
    try {
      init();
    } catch (error) {
      clearDocumentHook();
    }
  }

  if (
    typeof document !== 'undefined' &&
    document.readyState === 'loading' &&
    typeof document.addEventListener === 'function'
  ) {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
