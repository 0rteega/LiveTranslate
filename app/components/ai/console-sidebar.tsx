"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, ArrowLeft, FlaskConical, Languages, Settings, Settings2, Users } from "lucide-react";

const menu = [
  { title: "Monitoring", href: "/console/monitoring", icon: Activity },
  { title: "Control Center", href: "/console/control-center", icon: Settings2 },
  { title: "Testing", href: "/console/testing", icon: FlaskConical },
  { title: "Accounts", href: "/console/users", icon: Users },
  { title: "App Settings", href: "/console/app-settings", icon: Settings },
];

export default function ConsoleSidebar() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-[#1f1f20]">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <div className="flex min-h-16 items-center justify-between gap-4">
          <Link href="/operator" className="flex items-center gap-3 text-white">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-800">
              <Languages className="h-5 w-5" />
            </span>
            <span className="text-lg font-bold tracking-tight sm:text-xl">LiveTranslate</span>
            <span className="hidden border-l border-white/15 pl-3 text-sm text-white/50 sm:inline">AI Console</span>
          </Link>
          <Link href="/operator" className="flex shrink-0 items-center gap-2 text-sm text-white/60 transition-colors hover:text-white">
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Operator</span>
          </Link>
        </div>
        <nav aria-label="AI console" className="-mb-px flex gap-1 overflow-x-auto">
          {menu.map(({ title, href, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined}
                className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-400 ${active ? "border-teal-400 text-teal-300" : "border-transparent text-white/60 hover:text-white"}`}>
                <Icon className="h-4 w-4" />{title}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
