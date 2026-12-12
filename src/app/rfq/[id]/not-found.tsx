import Link from "next/link";
import { AppHeader } from "@/components/AppHeader";

export default function RfqNotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <AppHeader activePath="rfq" />
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-4 py-16 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          404
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
          RFQ not found
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          This Request for Quote does not exist or may have been removed.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-2xs transition-colors hover:bg-slate-800"
        >
          <span aria-hidden="true">←</span>
          <span>Return to Dashboard</span>
        </Link>
      </main>
    </div>
  );
}
