/** Pure helpers for company-wide sidebar menu order. */

export function parseNavOrder(
  value: unknown,
  allowedHrefs: string[]
): string[] {
  const allowed = new Set(allowedHrefs);
  const defaults = [...allowedHrefs];

  if (!Array.isArray(value)) {
    return defaults;
  }

  const seen = new Set<string>();
  const ordered: string[] = [];

  for (const entry of value) {
    if (typeof entry !== "string" || !allowed.has(entry) || seen.has(entry)) {
      continue;
    }
    seen.add(entry);
    ordered.push(entry);
  }

  for (const href of defaults) {
    if (!seen.has(href)) {
      ordered.push(href);
    }
  }

  return ordered;
}

export function applyNavOrder<T extends { href: string }>(
  items: T[],
  order: string[] | undefined | null
): T[] {
  if (!order?.length) {
    return items;
  }

  const rank = new Map(order.map((href, index) => [href, index]));

  return [...items]
    .map((item, originalIndex) => ({ item, originalIndex }))
    .sort((a, b) => {
      const ai = rank.get(a.item.href) ?? 1000 + a.originalIndex;
      const bi = rank.get(b.item.href) ?? 1000 + b.originalIndex;
      if (ai !== bi) return ai - bi;
      return a.originalIndex - b.originalIndex;
    })
    .map(({ item }) => item);
}
