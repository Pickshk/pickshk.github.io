// Static pages never submit a search term or a bookmark to a server.
const storageKey = 'gapkiller.saved.v1';
const search = document.querySelector('input[type="search"]');
const filters = [...document.querySelectorAll('[data-filter]')];
const savedOnly = document.querySelector('[data-saved-only]');
const entries = [...document.querySelectorAll('[data-search]')];
const bookmarks = document.querySelectorAll('[data-save]');
const detail = document.querySelector('.detail-actions[data-expires]');
const fold = text => text.normalize('NFKC').toLowerCase();
const terms = entries.map(node => fold(node.dataset.search));
const storageError = document.querySelector('[data-storage-error]');

function readSaved() {
  try {
    const ids = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (Array.isArray(ids)) return new Set(ids.filter(id => typeof id === 'string'));
  } catch {
    storageError.hidden = false;
  }
  return new Set();
}

function expired(node) {
  return node.dataset.expires && Number(node.dataset.expires) <= Date.now();
}

function refresh() {
  const saved = readSaved();
  for (const button of bookmarks) {
    button.hidden = false;
    button.setAttribute('aria-pressed', String(saved.has(button.dataset.save)));
  }
  if (detail) {
    const stale = Boolean(expired(detail));
    detail.querySelector('[data-expired]').hidden = !stale;
    for (const link of detail.querySelectorAll('[data-live-only]')) link.hidden = stale;
  }
  if (!search) {
    if (savedOnly) savedOnly.hidden = false;
    return;
  }
  const requested = new URLSearchParams(location.hash.slice(1)).get('filter');
  const active = filters.find(link => link.dataset.filter === requested) || filters[0];
  for (const link of filters) {
    if (link === active) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  const key = active.dataset.filter;
  const words = fold(search.value.trim()).split(/\s+/);
  let total = 0;
  entries.forEach((node, index) => {
    node.hidden = Boolean(expired(node)) || (savedOnly && !saved.has(node.dataset.id))
      || (key === 'saved' ? !saved.has(node.dataset.id) : key && !node.dataset.groups.split(' ').includes(key))
      || !words.every(word => terms[index].includes(word));
    if (!node.hidden) total++;
  });
  const counter = document.querySelector('.result-total');
  counter.hidden = false;
  counter.textContent = total;
  document.querySelector('[data-empty]').hidden = total !== 0;
  if (savedOnly) savedOnly.hidden = false;
}

for (const button of bookmarks) {
  button.addEventListener('click', () => {
    const saved = readSaved();
    const id = button.dataset.save;
    if (!saved.delete(id)) saved.add(id);
    try {
      localStorage.setItem(storageKey, JSON.stringify([...saved]));
      refresh();
    } catch {
      storageError.hidden = false;
    }
  });
}

for (const group of document.querySelectorAll('[data-controls]')) group.hidden = false;
search?.addEventListener('input', refresh);
document.querySelector('.search button')?.addEventListener('click', () => search.focus());
document.querySelector('[data-reset]')?.addEventListener('click', () => {
  search.value = '';
  history.replaceState(null, '', location.pathname);
  refresh();
  search.focus();
});
for (const event of ['pageshow', 'storage', 'hashchange', 'focus']) window.addEventListener(event, refresh);
document.addEventListener('visibilitychange', refresh);
document.addEventListener('click', event => {
  for (const menu of document.querySelectorAll('.popover[open]')) {
    if (!menu.contains(event.target)) menu.open = false;
  }
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  for (const menu of document.querySelectorAll('.popover[open]')) {
    menu.open = false;
    menu.querySelector('summary').focus();
  }
});
refresh();
if (detail || document.querySelector('[data-expires]')) setInterval(refresh, 30000);
