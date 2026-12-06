import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";

export default function PrototypesLayout({ children }: LayoutProps<"/prototypes">) {
  return (
    <>
      <header
        data-playground-chrome
        className="flex items-center justify-between gap-2 px-2 pt-2 sm:px-4 sm:pt-3"
      >
        <Button asChild variant="ghost" size="sm" className="h-11 px-3 sm:h-8">
          <Link href="/" aria-label="All prototypes">
            <ArrowLeft />
            <span className="hidden sm:inline">All prototypes</span>
          </Link>
        </Button>
        <ThemeToggle />
      </header>
      <div className="flex flex-1 flex-col">{children}</div>
    </>
  );
}
