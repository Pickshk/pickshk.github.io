// The snapshot stores only choices from this release. Never forward local settings.
(() => {
  const root = document.querySelector('[data-newsletter]');
  if (!root) return;
  const storageKey = 'gapkiller.preview.v1';
  const settings = root.querySelector('[data-local-settings]');
  const digest = root.querySelector('[data-local-digest]');
  const error = root.querySelector('[data-local-error]');
  const locale = document.documentElement.lang;
  const keys = raw => raw.split(' ').filter(Boolean);
  const categories = keys(root.dataset.categories);
  const tags = keys(root.dataset.tags);
  const regions = keys(root.dataset.regions);
  const topics = [...categories, ...tags];
  const languages = new Map([...document.querySelectorAll('a[hreflang]')].map(a =>
    [a.hreflang, a.pathname.replace(/(?:subscribe|preferences|digest)\/$/, 'digest/')]));
  const query = new URLSearchParams(location.search);
  const scope = new URLSearchParams();
  for (const [key, choices] of [['category', categories], ['tag', tags], ['region', regions]]) {
    if (query.getAll(key).length === 1 && choices.includes(query.get(key))) scope.set(key, query.get(key));
  }
  // Scope comes from public topic shortcuts. Ignore any unrelated query strings.
  function links(language) {
    for (const a of root.querySelectorAll('[data-scope]')) {
      if (a.hasAttribute('data-preview-link') && languages.has(language)) a.pathname = languages.get(language);
      a.search = scope.toString();
    }
  }
  function read() {
    let data;
    try {
      data = JSON.parse(localStorage.getItem(storageKey) || '{}') || {};
    } catch {
      data = {};
      error.hidden = false;
    }
    const selected = (key, choices) => Array.isArray(data[key])
      ? choices.filter(value => data[key].includes(value)) : [];
    const topic = scope.get('tag') || scope.get('category');
    return {
      include: topic ? [topic] : selected('include', topics),
      exclude: topic ? [] : selected('exclude', topics),
      regions: scope.has('region') ? [scope.get('region')] : selected('regions', regions),
      include_unknown: data.include_unknown !== false,
      mail_locale: languages.has(data.mail_locale) ? data.mail_locale : locale,
      interval_days: Number.isInteger(data.interval_days) && data.interval_days >= 1
        && data.interval_days <= 32767 ? data.interval_days : 1,
    };
  }
  function populate(prefs) {
    for (const box of settings.querySelectorAll('input[type=checkbox]')) {
      box.checked = box.name === 'include_unknown' ? prefs.include_unknown : prefs[box.name].includes(box.value);
    }
    settings.querySelector('.exclude').open = Boolean(prefs.exclude.length);
    settings.querySelector('[name=mail_locale]').value = prefs.mail_locale;
    settings.querySelector('[name=interval_days]').value = prefs.interval_days;
    settings.hidden = false;
  }
  if (settings) {
    populate(read());
    settings.querySelector('[data-save-preview]').addEventListener('click', () => {
      const days = settings.querySelector('[name=interval_days]');
      if (!days.reportValidity()) return;
      const checked = name => [...settings.querySelectorAll('input[name="' + name + '"]:checked')].map(el => el.value);
      const language = settings.querySelector('[name=mail_locale]').value;
      try {
        localStorage.setItem(storageKey, JSON.stringify({
          include: checked('include'), exclude: checked('exclude'), regions: checked('regions'),
          include_unknown: settings.querySelector('[name=include_unknown]').checked,
          mail_locale: language, interval_days: days.valueAsNumber,
        }));
      } catch {
        error.hidden = false;
        return;
      }
      location.assign(languages.get(language) || root.querySelector('[data-preview-link]').pathname);
    });
    settings.querySelector('[data-clear-preview]').addEventListener('click', () => {
      try {
        localStorage.removeItem(storageKey);
      } catch {
        error.hidden = false;
        return;
      }
      for (const key of [...scope.keys()]) scope.delete(key);
      history.replaceState(null, '', location.pathname);
      populate(read());
      links(locale);
      settings.querySelector('[data-cleared]').hidden = false;
    });
  }
  function update() {
    const prefs = read();
    links(prefs.mail_locale);
    if (!digest) return;
    let count = 0;
    let dated = false;
    const now = Date.now();
    for (const group of digest.querySelectorAll('.mail-group')) {
      const previous = count;
      for (const row of group.querySelectorAll('.mail-item')) {
        const data = row.dataset;
        const codes = keys(data.topics);
        const places = keys(data.places);
        row.hidden = (data.expires && Number(data.expires) <= now)
          || (!prefs.include_unknown && data.eligibility !== 'eligible')
          || (prefs.regions.length && !prefs.regions.some(place => places.includes(place)))
          || prefs.exclude.some(key => codes.includes(key))
          || (prefs.include.length && !prefs.include.some(key => codes.includes(key)));
        if (!row.hidden) {
          count++;
          dated ||= row.hasAttribute('data-dated');
        }
      }
      group.hidden = count === previous;
    }
    digest.querySelector('[data-match-count]').textContent = count;
    digest.querySelector('[data-no-matches]').hidden = count !== 0;
    digest.querySelector('[data-deadline-heading]').hidden = !dated;
    digest.querySelector('[data-preview-results]').hidden = false;
  }
  update();
  for (const event of ['storage', 'pageshow']) window.addEventListener(event, update);
  if (digest) setInterval(update, 30000);
})();
