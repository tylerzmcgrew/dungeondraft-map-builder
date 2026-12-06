/** The art that ships with the module ("Map Builder Basics"), shaped like an imported pack so pickers and presets can use it. */
export const BASICS_SLUG = "map-builder-basics";

export async function loadBasics(moduleId, route) {
  const base = `modules/${moduleId}/assets`;
  const res = await fetch(route(`${base}/index.json`));
  if (!res.ok) throw new Error("Could not read the built-in assets");
  const index = await res.json();
  const items = index.items.map(i => ({
    name: i.n, category: i.c, folders: i.f, tags: i.t, w: i.w, h: i.h, colorable: false,
    src: `${base}/${i.p}`, thumb: null, rel: i.p, orig: i.p, url: route(`${base}/${i.p}`),
    pack: index.name, packSlug: BASICS_SLUG
  }));
  return { slug: BASICS_SLUG, id: index.id, name: index.name + " (built in)", author: index.author, path: base, count: items.length, builtin: true, items };
}
