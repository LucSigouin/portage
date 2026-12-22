/**
 * The card in index.html works before this module arrives. Earlier marks are
 * the title and the painted lake (public/loading/first-light.js).
 * These are shares of completed startup work, never elapsed time or network bytes.
 */
const BOOT_STEPS = { code: 45, world: 72, interface: 84, frame: 95, ready: 100 } as const;
type BootStep = keyof typeof BOOT_STEPS | 'failed';

// Enter in the lobby begins a trip, even when no button is focused. Keep keys
// away from those global listeners while preserving native Tab and retry actions.
function keepKeysOnCard(event: KeyboardEvent): void {
  event.stopImmediatePropagation();
}

function mark(card: HTMLElement, step: BootStep): void {
  if (step !== 'failed') {
    const progress = BOOT_STEPS[step];
    if (progress <= Number(card.dataset.progress ?? 0)) return;
    card.dataset.progress = String(progress);
    card.style.setProperty('--progress', String(progress / 100));
    card.querySelector('[role="progressbar"]')?.setAttribute('aria-valuenow', String(progress));
  }
  if (step === 'code' || step === 'ready') {
    const menu = document.getElementById('interface');
    if (menu) menu.inert = step === 'code';
    if (step === 'code') window.addEventListener('keydown', keepKeysOnCard, { capture: true });
    else window.removeEventListener('keydown', keepKeysOnCard, { capture: true });
  }
  card.dataset.step = step;
  card.dispatchEvent(new Event('portage-boot'));
  if (step === 'ready') card.remove();
}

/** Called by main.ts. The first completed app frame, then a browser paint opportunity, put a view underneath. */
export function loadingStep(step: BootStep): void {
  const card = document.getElementById('loading');
  if (!card) return;
  if (step === 'ready') {
    // The menu hides its column until the faces arrive or its own fallback fires.
    // A staged game with no lobby doesn't depend on them.
    const menu = document.querySelector('#interface.iw-faces-pending');
    if (menu?.querySelector('.iw-lobby-col')) {
      const faces = new MutationObserver(() => {
        if (menu.classList.contains('iw-faces-pending')) return;
        faces.disconnect();
        mark(card, 'ready');
      });
      faces.observe(menu, { attributes: true, attributeFilter: ['class'] });
      return;
    }
  }
  mark(card, step);
}
