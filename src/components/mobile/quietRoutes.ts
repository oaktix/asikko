/** Floating prompts would cover the main button on these pages. */
export function isQuietRoute(pathname: string): boolean {
  return (
    /\/events\/(new|[^/]+\/edit)$/.test(pathname) ||
    /^\/events\/[^/]+$/.test(pathname) ||
    /^\/(embed|sites|sponsor|pay|templates)(\/|$)/.test(pathname) ||
    /\/website(\/|$)/.test(pathname)
  );
}
