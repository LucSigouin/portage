// Shared by the build history and the feedback list. All entries remain readable without JS.
const tools = document.querySelector('.tools');
const search = tools.querySelector('input');
const entries = [...document.querySelectorAll('.note, .step')].map(row => ({
  row,
  text: [row.id, ...Array.from(row.querySelectorAll('summary, p, li, blockquote, figcaption'), item => item.textContent)]
    .join(' ').toLowerCase()
}));
let statusFilter = 'all';

function filter(status = statusFilter) {
  statusFilter = status;
  for (const button of tools.querySelectorAll('[data-show]')) {
    button.setAttribute('aria-pressed', String(button.dataset.show === status));
  }
  const keywords = search.value.trim().toLowerCase().split(/\s+/);
  let shown = 0;
  for (const { row, text } of entries) {
    row.hidden = (status !== 'all' && status !== row.dataset.state) || !keywords.every(word => text.includes(word));
    if (!row.hidden) shown++;
  }
  document.querySelector('.empty').hidden = shown > 0;
}
tools.hidden = false;
search.addEventListener('input', () => filter());

function follow() {
  const target = document.getElementById(location.hash.slice(1));
  if (!target?.matches('.note, .job, .step')) return;
  if (target.hidden) {
    search.value = '';
    filter('all');
  }
  const details = target.querySelector('details');
  details.open = true;
  details.querySelector('summary').focus({ preventScroll: true });
  target.scrollIntoView();
}
window.addEventListener('hashchange', follow);
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (link && link.hash === location.hash) follow();
});
if (location.hash) requestAnimationFrame(follow);
const back = document.querySelector('.to-run');
new IntersectionObserver(([entry]) => {
  back.hidden = entry.isIntersecting || entry.boundingClientRect.top >= 0;
}).observe(tools);
