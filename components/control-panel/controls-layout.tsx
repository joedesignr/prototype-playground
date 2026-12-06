"use client";

import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";

type ControlsLayoutProps = {
  panel: React.ReactNode;
  children: React.ReactNode;
};

/**
 * Centered single column for the subject, with the control panel beside it on
 * desktop (lg+) and in a bottom sheet on smaller screens, so it never covers
 * what it controls.
 */
export function ControlsLayout({ panel, children }: ControlsLayoutProps) {
  return (
    <>
      <div className="mx-auto flex w-full max-w-5xl flex-1 gap-8 px-4 pt-4 pb-24 sm:px-6 lg:pb-10">
        <main className="mx-auto w-full max-w-2xl min-w-0 flex-1">{children}</main>
        <aside className="hidden w-72 shrink-0 lg:block" aria-label="Controls">
          <div className="sticky top-4 rounded-xl border border-border bg-card p-4">{panel}</div>
        </aside>
      </div>

      <div
        data-playground-chrome
        className="fixed inset-x-0 bottom-0 flex justify-center p-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        <Drawer>
          <DrawerTrigger asChild>
            <Button size="lg" className="h-11 rounded-full px-4 shadow-lg" aria-label="Controls">
              <SlidersHorizontal />
              <span className="hidden sm:inline">Controls</span>
            </Button>
          </DrawerTrigger>
          <DrawerContent>
            <DrawerHeader>
              <DrawerTitle>Controls</DrawerTitle>
            </DrawerHeader>
            <div className="overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
              {panel}
            </div>
          </DrawerContent>
        </Drawer>
      </div>
    </>
  );
}
