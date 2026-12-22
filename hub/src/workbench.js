// Keep every screenshot and caption in the document for readers without scripts.
for (const gallery of document.querySelectorAll('.pics')) {
  const photos = gallery.querySelectorAll('.pic');
  if (photos.length < 2) continue;
  const controls = document.createElement('div');
  controls.className = 'pages';
  const count = document.createElement('span');
  count.setAttribute('aria-live', 'polite');
  controls.append(count);
  let current = 0;
  function show(index) {
    current = (index + photos.length) % photos.length;
    photos.forEach((figure, i) => { figure.hidden = i !== current; });
    count.textContent = `Image ${current + 1} of ${photos.length}`;
  }
  for (const direction of [-1, 1]) {
    const button = document.createElement('button');
    button.textContent = direction === 1 ? '→' : '←';
    button.setAttribute('aria-label', direction === 1 ? 'Next image' : 'Previous image');
    button.addEventListener('click', () => show(current + direction));
    controls.append(button);
  }
  gallery.append(controls);
  show(0);
}
