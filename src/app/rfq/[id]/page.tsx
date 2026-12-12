import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/AppHeader";
import { RfqWorkspace } from "@/components/RfqWorkspace";
import { prisma } from "@/lib/prisma";
import { serializeRfqDetail } from "@/lib/rfq-types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const rfq = await prisma.rfq.findUnique({
    where: { id },
    select: { title: true },
  });
  return {
    title: rfq ? `${rfq.title} | Qotgrid` : "RFQ not found | Qotgrid",
  };
}

export default async function RfqDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const rfq = await prisma.rfq.findUnique({
    where: { id },
    include: {
      items: { orderBy: { id: "asc" } },
      bids: { orderBy: { submittedAt: "asc" } },
    },
  });

  if (!rfq) {
    notFound();
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <AppHeader activePath="rfq" />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <RfqWorkspace initialRfq={serializeRfqDetail(rfq)} />
      </main>
    </div>
  );
}
