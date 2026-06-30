/** Rewrite activation links to match the site you are actually using in the browser. */
export function activationUrlForBrowser(url: string): string {
  if (!url || typeof window === "undefined") {
    return url;
  }

  try {
    const parsed = new URL(url);
    return `${window.location.origin}${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}
