"use client";

import {
  BookOpenText,
  ChartNoAxesColumnIncreasing,
  Clock3,
  LayoutDashboard,
  Mic2,
  Settings2,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import type { Route } from "next";
import { cn } from "@/lib/utils";

const navItems: {
  href: Route;
  label: string;
  icon: typeof LayoutDashboard;
  exact?: boolean;
}[] = [
  { href: "/", label: "训练总览", icon: LayoutDashboard, exact: true },
  { href: "/interview/new", label: "开始面试", icon: Mic2 },
  { href: "/history", label: "练习记录", icon: Clock3 },
  { href: "/knowledge", label: "知识库", icon: BookOpenText },
  { href: "/settings", label: "模型设置", icon: Settings2 },
] as const;

function NavLinks() {
  const pathname = usePathname();
  return (
    <>
      {navItems.map((item) => {
        const active = item.exact
          ? pathname === item.href
          : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn("nav-link", active && "active")}
            aria-current={active ? "page" : undefined}
          >
            <Icon size={18} strokeWidth={1.8} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-frame">
      <aside className="app-sidebar">
        <Link href="/" className="brand">
          <span className="brand-mark">
            <Sparkles size={19} />
          </span>
          OfferLoop
        </Link>

        <nav className="nav-group" aria-label="主导航">
          <div className="nav-label">Workspace</div>
          <NavLinks />
        </nav>

        <div className="nav-group">
          <div className="nav-label">Practice</div>
          <Link href="/interview/new" className="nav-link">
            <ChartNoAxesColumnIncreasing size={18} strokeWidth={1.8} />
            <span>专项提升</span>
          </Link>
        </div>

        <div className="sidebar-bottom">
          <div className="sidebar-note">
            <div className="page-eyebrow">
              <Sparkles size={12} />
              Daily cue
            </div>
            <p className="mt-2 text-xs leading-5 text-[var(--ink-soft)]">
              今天先练一道岗位场景题，再用 STAR 结构复述一次。
            </p>
          </div>
          <div className="user-strip">
            <div className="user-avatar">林</div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-bold">林同学</div>
              <div className="mt-0.5 text-[10px] text-[var(--muted)]">
                2027 届 · 计算机科学
              </div>
            </div>
          </div>
        </div>
      </aside>

      <main className="app-main">{children}</main>

      <nav className="mobile-nav" aria-label="移动端导航">
        <NavLinks />
      </nav>
    </div>
  );
}
