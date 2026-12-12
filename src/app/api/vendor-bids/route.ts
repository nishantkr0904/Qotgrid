import { NextResponse } from "next/server";
import { RfqStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { parseItemPrices } from "@/lib/rfq-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface CreateVendorBidBody {
  slug?: unknown;
  vendorName?: unknown;
  vendorEmail?: unknown;
  leadTimeDays?: unknown;
  notes?: unknown;
  itemPrices?: unknown;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: Request) {
  try {
    let body: CreateVendorBidBody;
    try {
      body = (await req.json()) as CreateVendorBidBody;
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const slug = typeof body.slug === "string" ? body.slug.trim() : "";
    if (!slug) {
      return NextResponse.json({ error: "RFQ slug is required" }, { status: 400 });
    }

    const vendorName =
      typeof body.vendorName === "string" ? body.vendorName.trim() : "";
    if (!vendorName) {
      return NextResponse.json(
        { error: "Vendor name is required" },
        { status: 400 },
      );
    }

    const vendorEmail =
      typeof body.vendorEmail === "string" ? body.vendorEmail.trim() : "";
    if (!vendorEmail || !EMAIL_RE.test(vendorEmail)) {
      return NextResponse.json(
        { error: "Please enter a valid vendor email address" },
        { status: 400 },
      );
    }

    const leadTimeDays = Number(body.leadTimeDays);
    if (!Number.isInteger(leadTimeDays) || leadTimeDays <= 0) {
      return NextResponse.json(
        { error: "Lead time must be a positive whole number of days" },
        { status: 400 },
      );
    }

    if (body.notes !== undefined && body.notes !== null && typeof body.notes !== "string") {
      return NextResponse.json({ error: "Invalid notes field" }, { status: 400 });
    }
    const notes = typeof body.notes === "string" ? body.notes.trim() || null : null;

    if (
      !body.itemPrices ||
      typeof body.itemPrices !== "object" ||
      Array.isArray(body.itemPrices)
    ) {
      return NextResponse.json(
        { error: "Unit prices for each line item are required" },
        { status: 400 },
      );
    }

    const rfq = await prisma.rfq.findUnique({
      where: { slug },
      include: { items: { orderBy: { id: "asc" } } },
    });

    if (!rfq) {
      return NextResponse.json({ error: "RFQ not found" }, { status: 404 });
    }

    if (rfq.status !== RfqStatus.OPEN) {
      return NextResponse.json(
        { error: "Bidding is closed for this RFQ" },
        { status: 400 },
      );
    }

    if (rfq.items.length === 0) {
      return NextResponse.json(
        { error: "RFQ has no line items to quote" },
        { status: 400 },
      );
    }

    const rawItemPrices = body.itemPrices as Record<string, unknown>;
    const normalizedItemPrices: Record<string, number> = {};
    let computedTotal = 0;

    for (const item of rfq.items) {
      const unitPrice = Number(rawItemPrices[item.id]);
      if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
        return NextResponse.json(
          { error: `Please enter a valid positive unit price for "${item.name}"` },
          { status: 400 },
        );
      }
      const cleanUnitPrice = Math.round(unitPrice * 100) / 100;
      normalizedItemPrices[item.id] = cleanUnitPrice;
      computedTotal += cleanUnitPrice * item.quantity;
    }

    const totalPrice = Math.round(computedTotal * 100) / 100;

    const createdBid = await prisma.vendorBid.create({
      data: {
        rfqId: rfq.id,
        vendorName,
        vendorEmail,
        leadTimeDays,
        notes,
        totalPrice,
        itemPricesJson: normalizedItemPrices,
      },
    });

    return NextResponse.json(
      {
        bid: {
          id: createdBid.id,
          rfqId: createdBid.rfqId,
          vendorName: createdBid.vendorName,
          vendorEmail: createdBid.vendorEmail,
          leadTimeDays: createdBid.leadTimeDays,
          notes: createdBid.notes,
          totalPrice: Number(createdBid.totalPrice),
          itemPrices: parseItemPrices(createdBid.itemPricesJson),
          submittedAt: createdBid.submittedAt.toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("POST /api/vendor-bids error:", error);
    return NextResponse.json(
      { error: "Failed to submit vendor quote" },
      { status: 500 },
    );
  }
}
