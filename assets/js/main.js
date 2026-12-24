// Coordina la inicialización de las mejoras interactivas del sitio.
import { initContactForm } from './modules/form-validation.js';
import { initWebFonts } from './modules/fonts.js';
import { initNavigation } from './modules/navigation.js';
import { initMotionPreferences } from './modules/motion-preferences.js';
import { initProcessMotion } from './modules/process-motion.js';
import { initScrollspy } from './modules/scrollspy.js';
import { initProjectTilt } from './modules/project-tilt.js';
import { initProjectGallery } from './modules/project-gallery.js';
import { initFaq } from './modules/faq.js';
import { initProblemCardsMotion } from './modules/problem-cards-motion.js';
import { initBackToTop } from './modules/back-to-top.js';

// Inicia mejoras que no dependen de las preferencias de movimiento.
// Gestiona la apertura, cierre y accesibilidad del menú.
initNavigation();
// Valida los datos de contacto antes de intentar enviarlos.
initContactForm();
// Inserta las fuentes externas una vez que la página no las necesita para pintar.
initWebFonts();

// Comparte la preferencia de movimiento reducido entre las animaciones.
const motionPreferences = initMotionPreferences();
// Anima el recorrido de trabajo.
initProcessMotion(motionPreferences);
// Sincroniza el enlace de navegación con la sección visible.
initScrollspy();
// Inicia efectos opcionales que respetan las preferencias del visitante.
initProjectTilt(motionPreferences);
// Permite recorrer las capturas del proyecto con flechas y teclado.
initProjectGallery();
initFaq(motionPreferences);
initProblemCardsMotion(motionPreferences);
initBackToTop(motionPreferences);
