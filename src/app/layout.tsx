import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "PMCC Desk",
  description: "A local workbench for managing Poor Man’s Covered Call campaigns.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <header className="border-b border-slate-800 bg-[#101217]">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
            <div className="flex items-center gap-3 text-lg font-semibold tracking-tight">
              <span aria-hidden="true" className="h-4 w-4 -skew-x-12 rounded-sm bg-emerald-300" />
              PMCC Desk
            </div>
            <span className="text-sm text-slate-400">Development scaffold</span>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-6 py-10">{children}</main>
      </body>
    </html>
  );
}
