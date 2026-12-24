// Valida los datos de contacto y comunica los errores de forma accesible.
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Aplica la regla específica de cada campo del formulario.
function fieldIsValid(field) {
  // El valor se limpia antes de medirlo o compararlo.
  const value = field.value.trim();

  if (field.id === 'nombre') {
    return value.length >= 2;
  }

  if (field.id === 'contacto-medio') {
    // El contacto inicial se realiza exclusivamente por correo electrónico.
    return emailPattern.test(value);
  }

  if (field.id === 'objetivo') {
    return value.length >= 10;
  }

  return field.checkValidity();
}

// Sincroniza el error visible con los atributos accesibles del campo.
function setFieldState(field, valid) {
  const error = document.getElementById(`${field.id}-error`);
  const errorId = error?.id;
  const describedBy = new Set((field.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
  // Usa Set para no duplicar las ayudas existentes al alternar el error.

  if (valid) {
    field.removeAttribute('aria-invalid');
    if (errorId) describedBy.delete(errorId);
  } else {
    field.setAttribute('aria-invalid', 'true');
    if (errorId) describedBy.add(errorId);
  }

  if (describedBy.size > 0) {
    field.setAttribute('aria-describedby', [...describedBy].join(' '));
  } else {
    field.removeAttribute('aria-describedby');
  }

  if (error) {
    // hidden oculta el mensaje hasta que el campo no sea válido.
    error.hidden = valid;
  }
}

// Habilita la validación progresiva y evita un envío sin endpoint configurado.
export function initContactForm() {
  const form = document.querySelector('[data-contact-form]');
  const status = document.querySelector('[data-form-status]');

  if (!(form instanceof HTMLFormElement) || !(status instanceof HTMLElement)) {
    return;
  }

  const fields = [...form.querySelectorAll('.rw-field__control')].filter(
    (field) => field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
  );
  // Solo se validan controles de texto: los demás conservan su regla nativa.

  // Reemplaza los mensajes nativos por los mensajes propios del formulario.
  form.noValidate = true;

  // El error aparece al enviar, no al salir del campo: nadie recibe un
  // señalamiento por un campo que todavía no completó.
  fields.forEach((field) => {
    // Revalida un campo ya marcado y limpia el estado general.
    field.addEventListener('input', () => {
      if (field.hasAttribute('aria-invalid')) {
        setFieldState(field, fieldIsValid(field));
      }

      status.textContent = '';
      status.removeAttribute('data-state');
    });

  });

  // Revisa todos los campos y enfoca el primero que requiere corrección.
  form.addEventListener('submit', (event) => {
    event.preventDefault();

    const invalidFields = fields.filter((field) => {
      const valid = fieldIsValid(field);
      setFieldState(field, valid);
      return !valid;
    });

    if (invalidFields.length > 0) {
      // El estado global explica el error y el foco lleva al primer campo.
      status.dataset.state = 'error';
      status.textContent = 'Revisá los campos indicados antes de continuar.';
      invalidFields[0].focus();
      return;
    }

    status.dataset.state = 'pending';
    // Aún no hay backend: informa que la validación no equivale a un envío.
    status.textContent = 'El formulario está completo, pero el envío todavía no está habilitado. Escribime a estebanrodriguezdev@gmail.com.';
  });
}
