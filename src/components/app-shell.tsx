"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { NavigationLinks } from "@/components/navigation-links";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isInterviewRoom =
    pathname.startsWith("/interview/") && pathname !== "/interview/new";

  if (isInterviewRoom) {
    return <main className="app-main interview-room-main">{children}</main>;
  }

  return (
    <div className="app-frame">
      <aside className="app-sidebar">
        <Link href="/" className="brand">
          <span className="brand-bars" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
          <span>AI Interview</span>
        </Link>

        <nav className="nav-group app-primary-nav" aria-label="主导航">
          <NavigationLinks />
        </nav>

        <div className="sidebar-bottom">
          <div className="user-strip">
            <div className="user-avatar" aria-hidden="true">
              林
            </div>
            <div className="min-w-0 flex-1">
              <div className="user-strip-name">林同学</div>
              <div className="user-strip-meta">
                2027 届 · 计算机科学
              </div>
            </div>
          </div>
        </div>
      </aside>

      <main className="app-main">{children}</main>

      <nav className="mobile-nav" aria-label="移动端导航">
        <NavigationLinks />
      </nav>
    </div>
  );
}
