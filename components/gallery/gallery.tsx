"use client";

import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import type { Prototype } from "@/lib/prototypes";
import { allTags, filterPrototypes } from "./filter";
import { PrototypeCard } from "./prototype-card";
import { TagFilter } from "./tag-filter";

export function Gallery({ prototypes }: { prototypes: Prototype[] }) {
  const [query, setQuery] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [showHidden, setShowHidden] = useState(false);

  const tagOptions = useMemo(() => allTags(prototypes), [prototypes]);
  const visible = useMemo(
    () => filterPrototypes(prototypes, { query, tags, showHidden }),
    [prototypes, query, tags, showHidden],
  );
  const hiddenCount = prototypes.filter((p) => p.hidden).length;

  function toggleTag(tag: string) {
    setTags((current) =>
      current.includes(tag) ? current.filter((t) => t !== tag) : [...current, tag],
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Input
          type="search"
          placeholder="Search"
          aria-label="Search prototypes"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="h-11 sm:h-9 sm:max-w-xs"
        />
        <div className="flex min-h-11 items-center gap-2 sm:ml-auto sm:min-h-0">
          <Switch id="show-hidden" checked={showHidden} onCheckedChange={setShowHidden} />
          <Label htmlFor="show-hidden" className="text-muted-foreground">
            Show hidden{hiddenCount > 0 ? ` (${hiddenCount})` : ""}
          </Label>
        </div>
      </div>

      {tagOptions.length > 0 && (
        <TagFilter tags={tagOptions} selected={tags} onToggle={toggleTag} />
      )}

      {visible.length > 0 ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((prototype) => (
            <li key={prototype.slug}>
              <PrototypeCard prototype={prototype} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-16 text-center text-sm text-muted-foreground">
          {prototypes.length === 0 ? "No prototypes yet." : "Nothing matches."}
        </p>
      )}
    </div>
  );
}
