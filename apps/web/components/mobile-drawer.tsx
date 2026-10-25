"use client";

import { SidebarContent } from "@/components/sidebar";

export function MobileDrawer({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <div
        className="absolute inset-0 bg-foreground/35 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden
      />
      <aside className="absolute inset-y-0 left-0 flex w-[84vw] max-w-[322px] flex-col overflow-hidden border-r border-border bg-background shadow-float">
        <SidebarContent onNavigate={onClose} />
      </aside>
    </div>
  );
}
