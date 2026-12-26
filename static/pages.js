(() => {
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


const facets = [...document.querySelectorAll('[data-facet]')];
const sorts = [...document.querySelectorAll('[data-sort]')];
const due = document.querySelector('.due-toggle');
const chosen = document.querySelector('[data-chosen]');
const related = document.querySelector('[data-related]');
const day = instant => Math.floor((instant + 8 * 3600000) / 86400000);
const wordsIn = text => text ? text.split(' ') : [];
const selected = (node, yes) => yes ? node.setAttribute('aria-current', 'true') : node.removeAttribute('aria-current');
const hash = params => '#' + (params.toString() || 'all');

function locationState() {
  const from = new URLSearchParams(location.hash.length > 1 ? location.hash.slice(1) : location.search);
  const state = new URLSearchParams();
  const category = from.get('filter') || from.get('category');
  if (category && filters.some(link => link.dataset.filter === category)) state.set('filter', category);
  if (from.get('q')) state.set('q', from.get('q').slice(0, 120));
  if (sorts.some(link => link.dataset.sort === from.get('sort'))) state.set('sort', from.get('sort'));
  if (due && from.get('due') === '7') state.set('due', '7');
  for (const group of facets) {
    const { scope, facet } = group.dataset;
    if (scope && scope !== category) continue;
    const code = from.get(facet);
    if (code && [...group.querySelectorAll('[data-value]')].some(a => a.dataset.value === code)) {
      state.set(facet, code);
    }
  }
  return state;
}

function changed(params, key, value) {
  const next = new URLSearchParams(params);
  if (key === 'filter') {
    for (const group of facets) if (group.dataset.scope) next.delete(group.dataset.facet);
    next.delete('sort');
  }
  if (value && value !== next.get(key)) next.set(key, value);
  else next.delete(key);
  return hash(next);
}

function matchesFacet(entry, group, code) {
  if (!code) return true;
  const { scope, facet } = group.dataset;
  if (facet === 'due') {
    if (!entry.dataset.closes) return code === 'unknown';
    return code === 'known' || day(Number(entry.dataset.closes)) - day(Date.now()) <= Number(code);
  }
  if (scope) return wordsIn(entry.dataset.specific).includes([scope, facet, code].join(':'));
  return wordsIn(entry.dataset[facet]).includes(code);
}

function updateFilters(state, candidates) {
  const active = state.get('filter') || '';
  for (const link of filters) {
    selected(link, link.dataset.filter === active);
    link.href = changed(state, 'filter', link.dataset.filter);
  }
  const groups = facets.filter(group => !group.dataset.scope || group.dataset.scope === active);
  const matches = (row, except) => groups.every(g => g === except || matchesFacet(row, g, state.get(g.dataset.facet)));
  chosen.querySelectorAll('.chip').forEach(link => link.remove());
  chosen.hidden = !state.size;
  for (const group of facets) {
    group.hidden = true;
    if (!groups.includes(group)) continue;
    const name = group.dataset.facet;
    const subset = candidates.filter(row => matches(row, group));
    for (const link of group.querySelectorAll('[data-value]')) {
      const value = link.dataset.value;
      const current = value === (state.get(name) || '');
      selected(link, current);
      link.href = changed(state, name, value);
      const geographic = name === 'region' && value && value !== 'online';
      link.hidden = !!value && !current && !geographic && !subset.some(row => matchesFacet(row, group, value));
      if (value && !link.hidden) group.hidden = false;
      if (current && value) {
        const chip = document.createElement('a');
        chip.className = 'chip';
        chip.href = link.href;
        chip.textContent = link.textContent + ' ×';
        chosen.prepend(chip);
      }
    }
  }
  if (due) {
    document.querySelector('[data-none]').hidden = groups.some(group => !group.hidden);
    due.href = changed(state, 'due', '7');
    selected(due, state.get('due') === '7');
    const follow = document.querySelector('[data-follow]');
    if (follow) {
      const params = new URLSearchParams();
      if (active) params.set('category', active);
      if (state.has('region')) params.set('region', state.get('region'));
      follow.search = params.toString();
    }
  }
  return candidates.filter(row => matches(row));
}

function reorder(rows, state) {
  if (!sorts.length) return;
  const dated = ['internship', 'graduate'].includes(state.get('filter')) || Number(state.get('due'));
  const normal = dated ? 'deadline' : state.size || savedOnly ? 'recent' : 'priority';
  const order = state.get('sort') || normal;
  for (const link of sorts) {
    const current = order === link.dataset.sort;
    selected(link, current);
    if (current) document.querySelector('[data-order]').textContent = link.textContent;
    link.href = current ? hash(state) : changed(state, 'sort', link.dataset.sort);
  }
  const revision = (a, b) => Number(b.dataset.revision) - Number(a.dataset.revision);
  const deadline = row => Number(row.dataset.closes) || Infinity;
  if (order === 'recent') rows.sort(revision);
  if (order === 'deadline') rows.sort((a, b) => deadline(a) - deadline(b) || revision(a, b));
  const parent = document.querySelector('#opportunities .entries');
  const previous = [...parent.children].filter(row => !row.hidden);
  if (rows.some((row, i) => row !== previous[i])) parent.append(...rows);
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
  if (related) {
    for (const row of related.querySelectorAll('[data-expires]')) row.hidden = Boolean(expired(row));
    related.hidden = !related.querySelector('[data-expires]:not([hidden])');
  }
  if (!filters.length) return;
  const state = locationState();
  const query = state.get('q') || '';
  if (search.value !== query) search.value = query;
  const key = state.get('filter');
  const words = fold(query.trim()).split(/\s+/);
  const candidates = entries.filter((node, index) =>
    !expired(node) && (!(savedOnly || key === 'saved') || saved.has(node.dataset.id))
    && (!key || key === 'saved' || wordsIn(node.dataset.groups).includes(key))
    && words.every(word => terms[index].includes(word)));
  const shown = updateFilters(state, candidates);
  const visible = new Set(shown);
  for (const row of entries) row.hidden = !visible.has(row);
  const notices = document.querySelector('[data-notices]');
  if (notices) {
    const count = shown.filter(row => row.hasAttribute('data-notice')).length;
    notices.querySelector('[data-notice-total]').textContent = count;
    notices.hidden = !count;
    if (savedOnly || (count && count === shown.length)) notices.open = true;
  }
  const campus = document.querySelector('[data-campus-work]');
  if (campus) campus.hidden = key !== 'campus' || (state.has('region') && state.get('region') !== 'hk')
    || (state.has('source') && state.get('source') !== 'polyu') || !!query;
  reorder(shown.filter(row => !row.hasAttribute('data-notice')), state);
  const counter = document.querySelector('.page-title .result-total');
  counter.hidden = false;
  counter.textContent = shown.length;
  document.querySelector('[data-empty]').hidden = !!shown.length;
  if (savedOnly) savedOnly.hidden = false;
  for (const link of document.querySelectorAll('.language a[hreflang]')) link.hash = hash(state);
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
if (filters.length) search.addEventListener('input', () => {
  const state = locationState();
  if (search.value) state.set('q', search.value);
  else state.delete('q');
  history.replaceState(null, '', location.pathname + hash(state));
  refresh();
});
for (const link of sorts) link.addEventListener('click', () => link.closest('details').open = false);
document.querySelector('[data-back]')?.addEventListener('click', event => {
  if (!document.referrer || new URL(document.referrer).origin !== location.origin) return;
  event.preventDefault();
  history.back();
});
document.querySelector('.search button')?.addEventListener('click', () => search.focus());
for (const link of document.querySelectorAll('[data-reset]')) link.addEventListener('click', event => {
  event.preventDefault();
  search.value = '';
  history.replaceState(null, '', location.pathname);
  refresh();
  search.focus();
});
for (const event of ['pageshow', 'storage', 'hashchange', 'focus']) window.addEventListener(event, refresh);
document.addEventListener('visibilitychange', refresh);
document.addEventListener('click', event => {
  for (const menu of document.querySelectorAll('.popover[open], .facets[open]')) {
    if (!menu.contains(event.target)) menu.open = false;
  }
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  for (const menu of document.querySelectorAll('.popover[open], .facets[open]')) {
    menu.open = false;
    menu.querySelector('summary').focus();
  }
});
refresh();
if (detail || document.querySelector('[data-expires]')) setInterval(refresh, 30000);

})();
