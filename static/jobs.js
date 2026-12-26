// Match portal.jobs.retired_jobs for bookmarks on static hosting.
(() => {
  const { root, regions } = document.currentScript.dataset;
  const params = new URLSearchParams(location.search);
  const last = key => params.getAll(key).at(-1) || '';
  const kind = last('kind');
  const query = Array.from(last('q').trim()).slice(0, 120).join('');
  const target = new URL(kind === 'directory' ? root + 'sources/' : root, location.origin);
  if (kind !== 'directory') {
    target.searchParams.set('category', kind === 'graduate' ? 'graduate' : 'internship');
    const region = last('region');
    if (region && regions.split(' ').includes(region)) target.searchParams.set('region', region);
  }
  if (query) target.searchParams.set('q', query);
  location.replace(target.href);
})();
