import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import type { Prototype } from "@/lib/prototypes";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Light and dark thumbnails are both rendered and swapped with the `dark:`
 * variant, so the right one shows on first paint with no JavaScript.
 */
function Thumbnail({ prototype }: { prototype: Prototype }) {
  const { light, dark } = prototype.thumbnails;
  if (!light && !dark) {
    return (
      <div className="flex size-full items-center justify-center text-sm text-muted-foreground">
        No preview yet
      </div>
    );
  }
  // unoptimized: /_next/image sits outside the password gate, /thumbnails does not.
  const imageProps = { fill: true, unoptimized: true };
  return (
    <>
      <Image {...imageProps} alt="" src={(light ?? dark)!} className="object-cover dark:hidden" />
      <Image {...imageProps} alt="" src={(dark ?? light)!} className="hidden object-cover dark:block" />
    </>
  );
}

export function PrototypeCard({ prototype }: { prototype: Prototype }) {
  return (
    <Link
      href={`/prototypes/${prototype.slug}`}
      className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground outline-none transition-colors hover:border-foreground/25 focus-visible:ring-3 focus-visible:ring-ring/50 active:border-foreground/25"
    >
      <div className="relative aspect-[8/5] overflow-hidden border-b border-border bg-muted">
        <Thumbnail prototype={prototype} />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-medium leading-snug">{prototype.title}</h2>
          <time dateTime={prototype.updatedAt} className="shrink-0 pt-0.5 text-xs text-muted-foreground">
            {formatDate(prototype.updatedAt)}
          </time>
        </div>
        <p className="line-clamp-2 text-sm text-muted-foreground">{prototype.description}</p>
        {(prototype.tags.length > 0 || prototype.hidden || prototype.public) && (
          <div className="mt-auto flex flex-wrap gap-1.5 pt-1">
            {prototype.public && <Badge variant="secondary">Public</Badge>}
            {prototype.hidden && <Badge variant="secondary">Hidden</Badge>}
            {prototype.tags.map((tag) => (
              <Badge key={tag} variant="outline">
                {tag}
              </Badge>
            ))}
          </div>
        )}
      </div>
    </Link>
  );
}
