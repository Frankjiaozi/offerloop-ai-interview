import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { AppShell } from "@/components/app-shell";
import "./globals.css";
import "./styles/workspace.css";
import "./styles/interview.css";
import "./styles/report.css";
import "./styles/knowledge.css";
import "./styles/print.css";

export const metadata: Metadata = {
  title: "OfferLoop | AI 模拟面试",
  description: "面向计算机专业学生的岗位化 AI 模拟面试与能力提升平台",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN" data-scroll-behavior="smooth">
      <body>
        <AppShell>{children}</AppShell>
        <Toaster richColors position="top-center" />
      </body>
    </html>
  );
}
