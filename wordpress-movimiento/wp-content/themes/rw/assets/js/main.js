// Coordina las mejoras interactivas de la cabecera y del pie (Fase 7, T1-T4).
// Equivale a las llamadas de assets/js/main.js del estático: primero el menú
// móvil, después el scrollspy y al final el botón «Volver arriba» (preaudit
// §1, §4 y §7).
import { initNavigation } from './navigation.js';
import { initScrollspy } from './scrollspy.js';
import { initBackToTop } from './back-to-top.js';
import { initFooterNavigation } from './footer-navigation.js';
import { initHeaderShadow } from './header-shadow.js';

// S1: un escuchador pasivo vacío habilita :active en iOS Safari.
document.addEventListener('touchstart', () => {}, { passive: true });

// Gestiona la apertura, cierre y accesibilidad del menú.
initNavigation();
// Sincroniza el enlace de navegación con la sección visible.
initScrollspy();
// Oculta el botón mientras el hero está en pantalla y lo muestra después.
initBackToTop();
initFooterNavigation();
// S11: sombra de la cabecera con centinelas, sin listener de scroll.
initHeaderShadow();
