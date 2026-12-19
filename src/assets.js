// The portable HTML edition supplies its data locally, with no server or CDN.
export function asset(path) {
  return window.solarFiles?.[path] ?? import.meta.env.BASE_URL+path
}
