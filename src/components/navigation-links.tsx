"use client";

import {
  BookOpenText,
  Clock3,
  LayoutDashboard,
  Mic2,
  Settings2,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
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

export function NavigationLinks() {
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
