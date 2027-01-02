type Searchable = { label: string; detail?: string };

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Options that contain every typed word, in any order, ignoring capitals and accents.
 * An exact abbreviation ("KJV") comes first, then abbreviations that start with the text, then the rest.
 */
export function filterOptions<T extends Searchable>(options: T[], query: string): T[] {
  const q = fold(query).trim();
  if (!q) return options;
  const words = q.split(/\s+/);
  const rank = (label: string) => {
    const short = label.split(' · ')[0];
    return short === q ? 0 : short.startsWith(q) ? 1 : 2;
  };
  return options
    .map((o) => ({ o, label: fold(o.label), all: fold(`${o.label} ${o.detail ?? ''}`) }))
    .filter((x) => words.every((w) => x.all.includes(w)))
    .sort((a, b) => rank(a.label) - rank(b.label)) // stable, so equal ranks keep the list's order
    .map((x) => x.o);
}
