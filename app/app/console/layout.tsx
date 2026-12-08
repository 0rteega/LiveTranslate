import "./console.css";
import ConsoleSidebar from "@/components/ai/console-sidebar";

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="dark min-h-screen bg-[#141415] text-white">
      <ConsoleSidebar />
      <main className="console-content mx-auto max-w-[1200px] px-4 py-6 sm:px-6 sm:py-8">
        {children}
      </main>
    </div>
  );
}
