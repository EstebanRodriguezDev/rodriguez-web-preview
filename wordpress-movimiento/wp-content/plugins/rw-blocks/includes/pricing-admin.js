(() => {
  const plain = /^[0-9]+$/;
  const grouped = /^[0-9]{1,3}(?:\.[0-9]{3})+$/;
  const complete = (value) => plain.test(value) || grouped.test(value);
  const digitsOnly = (value) => value.replace(/\./g, '');
  const format = (digits) => digits.replace(/\B(?=(?:[0-9]{3})+$)/g, '.');

  for (const field of document.querySelectorAll('[data-rw-price-input]')) {
    if (complete(field.value)) field.value = format(digitsOnly(field.value));
    let previous = field.value;

    field.addEventListener('input', (event) => {
      if (event.isComposing) return;
      const value = field.value;
      const digits = digitsOnly(value);
      const deleting = event.inputType.startsWith('delete');
      const typingDigit = event.inputType === 'insertText' && /^[0-9]$/.test(event.data ?? '');
      const editingFormatted = complete(previous) && (deleting || typingDigit) && /^[0-9.]*$/.test(value);

      // Accept complete plain/grouped values. Only native keystrokes may repair
      // punctuation displaced by editing a value that was already valid.
      if (!complete(value) && !editingFormatted) {
        previous = value;
        return;
      }

      const left = digitsOnly(value.slice(0, field.selectionStart)).length;
      const formatted = format(digits);
      if (formatted !== value) {
        let caret = 0;
        let seen = 0;
        while (seen < left) {
          if (formatted[caret++] !== '.') seen++;
        }
        // A forward delete over a generated dot should move past it.
        if (event.inputType === 'deleteContentForward' && digits === digitsOnly(previous) && formatted[caret] === '.') caret++;
        field.value = formatted;
        field.setSelectionRange(caret, caret);
      }
      previous = formatted;
    });
  }
})();
