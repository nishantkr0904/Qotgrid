import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { VendorQuoteForm, type PublicRfqView } from "@/components/VendorQuoteForm";
import { prisma } from "@/lib/prisma";
import type { RfqStatusValue } from "@/lib/rfq-types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const rfq = await prisma.rfq.findUnique({
    where: { slug },
    select: { title: true },
  });
  return {
    title: rfq ? `${rfq.title} — Submit Quote | Qotgrid` : "RFQ not found | Qotgrid",
  };
}

export default async function PublicVendorQuotePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  const rfq = await prisma.rfq.findUnique({
    where: { slug },
    include: {
      items: { orderBy: { id: "asc" } },
    },
  });

  if (!rfq) {
    notFound();
  }

  const view: PublicRfqView = {
    id: rfq.id,
    slug: rfq.slug,
    title: rfq.title,
    companyName: rfq.companyName,
    deliveryLocation: rfq.deliveryLocation,
    deadline: rfq.deadline ? rfq.deadline.toISOString() : null,
    notes: rfq.notes,
    status: rfq.status as RfqStatusValue,
    items: rfq.items.map((item) => ({
      id: item.id,
      rfqId: item.rfqId,
      name: item.name,
      specs: item.specs,
      quantity: item.quantity,
      unit: item.unit,
    })),
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6 lg:px-8">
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

          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600">
            Public Invite · No Login
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <VendorQuoteForm rfq={view} />
      </main>
    </div>
  );
}
