import Link from "next/link";

interface AppHeaderProps {
  activePath?: "/" | "rfq";
}

export function AppHeader({ activePath = "/" }: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-slate-900"
          >
            <span className="flex size-7 items-center justify-center rounded-md bg-slate-900 text-xs font-bold text-white shadow-xs">
              Q
            </span>
            <span>Qotgrid</span>
          </Link>

          <nav aria-label="Primary" className="flex items-center gap-1">
            <Link
              href="/"
              aria-current={activePath === "/" ? "page" : undefined}
              className={`rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors ${
                activePath === "/"
                  ? "bg-slate-100 text-slate-900"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              RFQs
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-medium text-slate-600 sm:inline-flex">
            <span className="size-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            MCP Ready
            <code className="font-mono text-[11px] text-slate-500">/api/mcp</code>
          </span>
        </div>
      </div>
    </header>
  );
}
