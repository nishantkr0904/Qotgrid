import { NextResponse } from "next/server";
import type { RfqStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { serializeRfqDetail } from "@/lib/rfq-types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_STATUSES = new Set(["OPEN", "CLOSED", "AWARDED"]);

interface PatchItemPayload {
  id?: unknown;
  name?: unknown;
  specs?: unknown;
  quantity?: unknown;
  unit?: unknown;
}

interface PatchRfqPayload {
  title?: unknown;
  companyName?: unknown;
  deliveryLocation?: unknown;
  deadline?: unknown;
  notes?: unknown;
  status?: unknown;
  items?: unknown;
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const rfqId = id.trim();
    if (!rfqId) {
      return NextResponse.json({ error: "Missing RFQ ID" }, { status: 400 });
    }

    let body: PatchRfqPayload;
    try {
      body = (await req.json()) as PatchRfqPayload;
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const existing = await prisma.rfq.findUnique({
      where: { id: rfqId },
      include: { items: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "RFQ not found" }, { status: 404 });
    }

    const updateData: {
      title?: string;
      companyName?: string;
      deliveryLocation?: string | null;
      deadline?: Date | null;
      notes?: string | null;
      status?: RfqStatus;
      awardedBidId?: string | null;
    } = {};

    if (body.title !== undefined) {
      if (typeof body.title !== "string" || !body.title.trim()) {
        return NextResponse.json({ error: "Title is required" }, { status: 400 });
      }
      updateData.title = body.title.trim();
    }

    if (body.companyName !== undefined) {
      if (typeof body.companyName !== "string" || !body.companyName.trim()) {
        return NextResponse.json({ error: "Company name is required" }, { status: 400 });
      }
      updateData.companyName = body.companyName.trim();
    }

    if (body.deliveryLocation !== undefined) {
      if (body.deliveryLocation !== null && typeof body.deliveryLocation !== "string") {
        return NextResponse.json({ error: "Invalid delivery location" }, { status: 400 });
      }
      updateData.deliveryLocation = body.deliveryLocation?.trim() || null;
    }

    if (body.deadline !== undefined) {
      if (body.deadline === null || body.deadline === "") {
        updateData.deadline = null;
      } else if (typeof body.deadline === "string") {
        const parsed = new Date(body.deadline);
        if (Number.isNaN(parsed.getTime())) {
          return NextResponse.json({ error: "Invalid deadline date" }, { status: 400 });
        }
        updateData.deadline = parsed;
      } else {
        return NextResponse.json({ error: "Invalid deadline date" }, { status: 400 });
      }
    }

    if (body.notes !== undefined) {
      if (body.notes !== null && typeof body.notes !== "string") {
        return NextResponse.json({ error: "Invalid notes" }, { status: 400 });
      }
      updateData.notes = body.notes?.trim() || null;
    }

    if (body.status !== undefined) {
      if (typeof body.status !== "string" || !VALID_STATUSES.has(body.status)) {
        return NextResponse.json({ error: "Invalid RFQ status" }, { status: 400 });
      }
      updateData.status = body.status as RfqStatus;
      if (body.status !== "AWARDED") {
        updateData.awardedBidId = null;
      }
    }

    let parsedItems:
      | Array<{
          id?: string;
          name: string;
          specs: string | null;
          quantity: number;
          unit: string | null;
        }>
      | undefined;

    if (body.items !== undefined) {
      if (!Array.isArray(body.items) || body.items.length === 0) {
        return NextResponse.json(
          { error: "At least one line item is required" },
          { status: 400 },
        );
      }

      const existingItemIds = new Set(existing.items.map((item) => item.id));
      parsedItems = [];

      for (let i = 0; i < body.items.length; i++) {
        const raw = body.items[i] as PatchItemPayload;
        const name = typeof raw.name === "string" ? raw.name.trim() : "";
        if (!name) {
          return NextResponse.json(
            { error: `Line item ${i + 1} requires a name` },
            { status: 400 },
          );
        }

        const qty = Number(raw.quantity);
        if (!Number.isInteger(qty) || qty <= 0) {
          return NextResponse.json(
            { error: `Line item "${name}" quantity must be a positive whole number` },
            { status: 400 },
          );
        }

        let itemId: string | undefined;
        if (typeof raw.id === "string" && raw.id.trim()) {
          if (!existingItemIds.has(raw.id.trim())) {
            return NextResponse.json(
              { error: `Unknown line item ID: ${raw.id}` },
              { status: 400 },
            );
          }
          itemId = raw.id.trim();
        }

        parsedItems.push({
          id: itemId,
          name,
          specs: typeof raw.specs === "string" ? raw.specs.trim() || null : null,
          quantity: qty,
          unit: typeof raw.unit === "string" ? raw.unit.trim() || null : null,
        });
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (parsedItems !== undefined) {
        const keptIds = parsedItems
          .map((item) => item.id)
          .filter((itemId): itemId is string => Boolean(itemId));

        await tx.rfqItem.deleteMany({
          where: {
            rfqId,
            ...(keptIds.length > 0 ? { id: { notIn: keptIds } } : {}),
          },
        });

        for (const item of parsedItems) {
          if (item.id) {
            await tx.rfqItem.update({
              where: { id: item.id },
              data: {
                name: item.name,
                specs: item.specs,
                quantity: item.quantity,
                unit: item.unit,
              },
            });
          } else {
            await tx.rfqItem.create({
              data: {
                rfqId,
                name: item.name,
                specs: item.specs,
                quantity: item.quantity,
                unit: item.unit,
              },
            });
          }
        }
      }

      return tx.rfq.update({
        where: { id: rfqId },
        data: updateData,
        include: {
          items: { orderBy: { id: "asc" } },
          bids: { orderBy: { submittedAt: "asc" } },
        },
      });
    });

    return NextResponse.json(serializeRfqDetail(updated));
  } catch (error) {
    console.error("PATCH /api/rfqs/[id] error:", error);
    return NextResponse.json({ error: "Failed to update RFQ" }, { status: 500 });
  }
}
