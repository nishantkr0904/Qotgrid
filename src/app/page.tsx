import { AppHeader } from "@/components/AppHeader";
import { RfqDashboardList } from "@/components/RfqDashboardList";
import { prisma } from "@/lib/prisma";
import type { RfqStatusValue, RfqSummaryRow } from "@/lib/rfq-types";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const rfqs = await prisma.rfq.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: {
        select: {
          bids: true,
          items: true,
        },
      },
    },
  });

  const rows: RfqSummaryRow[] = rfqs.map((rfq) => ({
    id: rfq.id,
    slug: rfq.slug,
    title: rfq.title,
    companyName: rfq.companyName,
    deliveryLocation: rfq.deliveryLocation,
    deadline: rfq.deadline ? rfq.deadline.toISOString() : null,
    status: rfq.status as RfqStatusValue,
    awardedBidId: rfq.awardedBidId,
    createdAt: rfq.createdAt.toISOString(),
    bidCount: rfq._count.bids,
    itemCount: rfq._count.items,
  }));

  const openCount = rows.filter((r) => r.status === "OPEN").length;
  const awardedCount = rows.filter((r) => r.status === "AWARDED").length;
  const totalBids = rows.reduce((sum, r) => sum + r.bidCount, 0);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <AppHeader activePath="/" />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Buyer Workspace
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
              Requests for Quote
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Review RFQs created via Claude or the portal, refine requirements, and award vendor bids.
            </p>
          </div>
        </div>

        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-xs font-medium text-slate-500">Total RFQs</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
              {rows.length}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-xs font-medium text-slate-500">Open</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-sky-700">
              {openCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-xs font-medium text-slate-500">Awarded</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-emerald-700">
              {awardedCount}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
            <p className="text-xs font-medium text-slate-500">Bids Received</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
              {totalBids}
            </p>
          </div>
        </div>

        <RfqDashboardList rfqs={rows} />
      </main>
    </div>
  );
}
