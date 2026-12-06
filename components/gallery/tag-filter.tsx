import { Button } from "@/components/ui/button";

type TagFilterProps = {
  tags: string[];
  selected: string[];
  onToggle: (tag: string) => void;
};

export function TagFilter({ tags, selected, onToggle }: TagFilterProps) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by tag">
      {tags.map((tag) => {
        const active = selected.includes(tag);
        return (
          <Button
            key={tag}
            type="button"
            size="sm"
            variant={active ? "default" : "outline"}
            aria-pressed={active}
            onClick={() => onToggle(tag)}
            className="h-11 rounded-full px-4 sm:h-7 sm:px-3"
          >
            {tag}
          </Button>
        );
      })}
    </div>
  );
}
