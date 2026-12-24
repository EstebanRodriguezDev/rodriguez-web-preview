import { initNavigation } from './modules/navigation.js';
import { initWebFonts } from './modules/fonts.js';
import { initMotionPreferences } from './modules/motion-preferences.js';
import { initFaq } from './modules/faq.js';
import { initBackToTop } from './modules/back-to-top.js';
import { initContactForm } from './modules/form-validation.js';
import { initContactPanel } from './modules/contact-panel.js';

initNavigation();
initWebFonts();
// El formulario del panel se comporta como el del inicio, validación incluida.
initContactForm();
// Los CTA del hero y del pie abren ese mismo panel.
initContactPanel();
const preferences = initMotionPreferences();
initFaq(preferences);
initBackToTop(preferences);
