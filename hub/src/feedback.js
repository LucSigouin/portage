// Filter player notes only. Follow-ups remain available under all three filters.
for (const button of tools.querySelectorAll('[data-show]')) {
  button.addEventListener('click', () => filter(button.dataset.show));
}
