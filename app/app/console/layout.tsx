import ConsoleSidebar from "@/components/ai/console-sidebar";

export default function ConsoleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen bg-slate-50">

      {/* Sidebar */}

      <ConsoleSidebar />

      {/* Main Content */}

      <main className="flex-1 overflow-y-auto">

        {children}

      </main>

    </div>
  );
}