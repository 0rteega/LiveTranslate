"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  Activity,
  Settings2,
  FlaskConical,
  ScrollText,
  Circle,
} from "lucide-react";

const menu = [
  {
    title: "Monitoring",
    href: "/console/monitoring",
    icon: Activity,
  },
  {
    title: "Control Center",
    href: "/console/control-center",
    icon: Settings2,
  },
  {
    title: "Testing",
    href: "/console/testing",
    icon: FlaskConical,
  },
  {
    title: "Logs",
    href: "/console/logs",
    icon: ScrollText,
  },
];

export default function ConsoleSidebar() {
  const pathname = usePathname();

  return (
    <aside className="flex h-screen w-72 flex-col border-r bg-white">

      {/* Header */}

      <div className="border-b p-6">

        <h1 className="text-2xl font-bold">
          AI Console
        </h1>

        <p className="mt-1 text-sm text-muted-foreground">
          LiveTranslate Platform
        </p>

      </div>

      {/* AI Status */}

      <div className="border-b p-6">

        <p className="mb-4 text-xs font-semibold uppercase tracking-wider text-gray-500">
          Services
        </p>

        <div className="space-y-3">

          {[
            "Speech",
            "Translation",
            "Ollama",
            "Database",
          ].map((service) => (

            <div
              key={service}
              className="flex items-center justify-between"
            >

              <span className="text-sm">
                {service}
              </span>

              <span className="flex items-center gap-2 text-sm text-green-600">

                <Circle
                  size={10}
                  fill="currentColor"
                />

                Online

              </span>

            </div>

          ))}

        </div>

      </div>

      {/* Navigation */}

      <nav className="flex-1 space-y-2 p-4">

        {menu.map((item) => {

          const Icon = item.icon;

          const active =
            pathname === item.href;

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 rounded-lg px-4 py-3 transition-colors ${
                active
                  ? "bg-indigo-600 text-white"
                  : "hover:bg-slate-100"
              }`}
            >

              <Icon size={20} />

              <span className="font-medium">
                {item.title}
              </span>

            </Link>
          );

        })}

      </nav>

      {/* Footer */}

      <div className="border-t p-6">

        <div className="rounded-lg border bg-slate-50 p-4">

          <p className="text-xs uppercase tracking-wide text-gray-500">
            Version
          </p>

          <p className="mt-1 font-semibold">
            v0.6.0
          </p>

        </div>

      </div>

    </aside>
  );
}