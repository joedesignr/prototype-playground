import type { Prototype } from "@/lib/prototypes";

export type GalleryFilter = {
  query: string;
  tags: string[];
  showHidden: boolean;
};

export function allTags(prototypes: Prototype[]): string[] {
  return [...new Set(prototypes.flatMap((p) => p.tags))].sort((a, b) => a.localeCompare(b));
}

/** Keeps input order (already most-recent first). Selected tags must all match. */
export function filterPrototypes(prototypes: Prototype[], filter: GalleryFilter): Prototype[] {
  const terms = filter.query.toLowerCase().split(/\s+/).filter(Boolean);
  return prototypes.filter((p) => {
    if (p.hidden && !filter.showHidden) return false;
    if (!filter.tags.every((tag) => p.tags.includes(tag))) return false;
    const haystack = [p.title, p.description, p.slug, ...p.tags].join(" ").toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}
