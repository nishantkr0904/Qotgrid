export default function VendorRfqNotFound() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex h-14 max-w-4xl items-center px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 text-sm font-semibold tracking-tight text-slate-900">
            <span className="flex size-7 items-center justify-center rounded-md bg-slate-900 text-xs font-bold text-white shadow-xs">
              Q
            </span>
            <span>Qotgrid</span>
            <span className="text-slate-300" aria-hidden="true">
              /
            </span>
            <span className="font-normal text-slate-500">Supplier Quote Portal</span>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-16 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          404
        </p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
          Quote link not found
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          This vendor RFQ link is invalid or is no longer available. Please check the URL shared by the buyer.
        </p>
      </main>
    </div>
  );
}
