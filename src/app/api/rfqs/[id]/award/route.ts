import { NextResponse } from "next/server";
import { RfqStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { serializeRfqDetail } from "@/lib/rfq-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const rfqId = id.trim();
    if (!rfqId) {
      return NextResponse.json({ error: "Missing RFQ ID" }, { status: 400 });
    }

    let body: { bidId?: unknown };
    try {
      body = (await req.json()) as { bidId?: unknown };
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const bidId = typeof body.bidId === "string" ? body.bidId.trim() : "";
    if (!bidId) {
      return NextResponse.json({ error: "bidId is required" }, { status: 400 });
    }

    const rfq = await prisma.rfq.findUnique({
      where: { id: rfqId },
      select: { id: true },
    });
    if (!rfq) {
      return NextResponse.json({ error: "RFQ not found" }, { status: 404 });
    }

    const bid = await prisma.vendorBid.findFirst({
      where: { id: bidId, rfqId },
      select: { id: true },
    });
    if (!bid) {
      return NextResponse.json(
        { error: "Bid not found for this RFQ" },
        { status: 404 },
      );
    }

    const updated = await prisma.rfq.update({
      where: { id: rfqId },
      data: {
        status: RfqStatus.AWARDED,
        awardedBidId: bidId,
      },
      include: {
        items: { orderBy: { id: "asc" } },
        bids: { orderBy: { submittedAt: "asc" } },
      },
    });

    return NextResponse.json(serializeRfqDetail(updated));
  } catch (error) {
    console.error("POST /api/rfqs/[id]/award error:", error);
    return NextResponse.json({ error: "Failed to award bid" }, { status: 500 });
  }
}
