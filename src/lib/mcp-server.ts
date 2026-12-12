import { randomBytes } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { Prisma, RfqStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

type ToolItemInput = {
  name: string;
  specs?: string | null;
  quantity: number;
  unit?: string | null;
};

type NormalizedRfqItem = {
  name: string;
  specs: string | null;
  quantity: number;
  unit: string | null;
};

function jsonToolResult(payload: unknown, isError = false) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(payload) }],
    ...(isError ? { isError: true } : {}),
  };
}

function toolError(message: string) {
  return jsonToolResult({ error: message }, true);
}

function buildUniqueSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  const suffix = randomBytes(4).toString("hex");
  return base ? `${base}-${suffix}` : `rfq-${suffix}`;
}

function buildRfqUrls(baseUrl: string, id: string, slug: string) {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return {
    buyer_edit_url: `${cleanBase}/rfq/${id}`,
    public_vendor_url: `${cleanBase}/v/${slug}`,
  };
}

function parseOptionalDeadline(
  value: string | null | undefined,
): { ok: true; date: Date | null | undefined } | { ok: false; error: string } {
  if (value === undefined) {
    return { ok: true, date: undefined };
  }
  if (value === null || value.trim() === "") {
    return { ok: true, date: null };
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return { ok: false, error: `Invalid deadline ISO date string: "${value}"` };
  }
  return { ok: true, date: parsed };
}

function validateItems(
  items: ToolItemInput[],
): { ok: true; items: NormalizedRfqItem[] } | { ok: false; error: string } {
  if (items.length === 0) {
    return { ok: false, error: "items must include at least one line item" };
  }
  const normalized: NormalizedRfqItem[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const name = item.name.trim();
    if (!name) {
      return { ok: false, error: `items[${i}].name must be a non-empty string` };
    }
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      return { ok: false, error: `items[${i}].quantity must be a positive integer` };
    }
    normalized.push({
      name,
      specs: item.specs?.trim() || null,
      quantity: item.quantity,
      unit: item.unit?.trim() || null,
    });
  }
  return { ok: true, items: normalized };
}

const rfqItemSchema = z.object({
  name: z.string().describe("Line item name, e.g. '14-inch Business Laptop'"),
  specs: z.string().optional().describe("Optional technical specs or requirements"),
  quantity: z.number().describe("Requested quantity (positive integer)"),
  unit: z.string().optional().describe("Optional unit label, e.g. 'unit' or 'box of 10'"),
});

/**
 * Creates a stateless McpServer instance bound to the given request base URL
 * and registers the 4 Qotgrid RFQ tools specified in SPEC.md §4.
 */
export function createQotgridMcpServer(baseUrl: string): McpServer {
  const server = new McpServer({
    name: "qotgrid",
    version: "0.1.0",
  });

  server.registerTool(
    "create_rfq",
    {
      title: "Create RFQ",
      description:
        "Create a new Request for Quote (RFQ) with line items and return buyer edit and public vendor quote URLs.",
      inputSchema: {
        title: z.string().describe("RFQ title, e.g. '50 laptops, 50 monitors, office chairs — due March 15'"),
        company_name: z.string().describe("Buying company name"),
        delivery_location: z.string().optional().describe("Optional delivery location"),
        deadline: z.string().optional().describe("Optional ISO 8601 deadline date string"),
        notes: z.string().optional().describe("Optional notes or delivery/payment terms"),
        items: z.array(rfqItemSchema).describe("Line items requested in this RFQ"),
      },
    },
    async (args) => {
      try {
        const title = args.title.trim();
        const companyName = args.company_name.trim();
        if (!title) {
          return toolError("title must be a non-empty string");
        }
        if (!companyName) {
          return toolError("company_name must be a non-empty string");
        }

        const parsedDeadline = parseOptionalDeadline(args.deadline);
        if (!parsedDeadline.ok) {
          return toolError(parsedDeadline.error);
        }

        const validatedItems = validateItems(args.items);
        if (!validatedItems.ok) {
          return toolError(validatedItems.error);
        }

        const createData = {
          title,
          companyName,
          deliveryLocation: args.delivery_location?.trim() || null,
          deadline: parsedDeadline.date ?? null,
          notes: args.notes?.trim() || null,
          items: {
            create: validatedItems.items,
          },
        };

        let created;
        try {
          created = await prisma.rfq.create({
            data: {
              ...createData,
              slug: buildUniqueSlug(title),
            },
            select: { id: true, slug: true },
          });
        } catch (err) {
          if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
            created = await prisma.rfq.create({
              data: {
                ...createData,
                slug: buildUniqueSlug(title),
              },
              select: { id: true, slug: true },
            });
          } else {
            throw err;
          }
        }

        const urls = buildRfqUrls(baseUrl, created.id, created.slug);
        return jsonToolResult({
          rfq_id: created.id,
          slug: created.slug,
          ...urls,
        });
      } catch (error) {
        console.error("create_rfq error:", error);
        return toolError(error instanceof Error ? error.message : "Failed to create RFQ");
      }
    },
  );

  server.registerTool(
    "update_rfq",
    {
      title: "Update RFQ",
      description:
        "Update fields or replace line items on an existing RFQ by rfq_id.",
      inputSchema: {
        rfq_id: z.string().describe("ID of the RFQ to update"),
        title: z.string().optional().describe("Updated RFQ title"),
        delivery_location: z
          .string()
          .nullable()
          .optional()
          .describe("Updated delivery location (or null/empty to clear)"),
        deadline: z
          .string()
          .nullable()
          .optional()
          .describe("Updated ISO 8601 deadline date string (or null/empty to clear)"),
        notes: z
          .string()
          .nullable()
          .optional()
          .describe("Updated notes (or null/empty to clear)"),
        status: z
          .enum(["OPEN", "CLOSED", "AWARDED"])
          .optional()
          .describe("Updated RFQ status: OPEN, CLOSED, or AWARDED"),
        items: z
          .array(rfqItemSchema)
          .optional()
          .describe("Replacement line items list (replaces all existing items on this RFQ)"),
      },
    },
    async (args) => {
      try {
        const rfqId = args.rfq_id.trim();
        if (!rfqId) {
          return toolError("rfq_id is required");
        }

        const existing = await prisma.rfq.findUnique({
          where: { id: rfqId },
          select: { id: true },
        });
        if (!existing) {
          return toolError("RFQ not found");
        }

        if (args.title !== undefined && !args.title.trim()) {
          return toolError("title must be a non-empty string");
        }

        const parsedDeadline = parseOptionalDeadline(args.deadline);
        if (!parsedDeadline.ok) {
          return toolError(parsedDeadline.error);
        }

        let replacementItems: NormalizedRfqItem[] | undefined;
        if (args.items !== undefined) {
          const validatedItems = validateItems(args.items);
          if (!validatedItems.ok) {
            return toolError(validatedItems.error);
          }
          replacementItems = validatedItems.items;
        }

        const updated = await prisma.$transaction(async (tx) => {
          if (replacementItems !== undefined) {
            await tx.rfqItem.deleteMany({ where: { rfqId } });
            await tx.rfqItem.createMany({
              data: replacementItems.map((item) => ({
                rfqId,
                ...item,
              })),
            });
          }

          return tx.rfq.update({
            where: { id: rfqId },
            data: {
              ...(args.title !== undefined ? { title: args.title.trim() } : {}),
              ...(args.delivery_location !== undefined
                ? { deliveryLocation: args.delivery_location?.trim() || null }
                : {}),
              ...(parsedDeadline.date !== undefined ? { deadline: parsedDeadline.date } : {}),
              ...(args.notes !== undefined ? { notes: args.notes?.trim() || null } : {}),
              ...(args.status !== undefined ? { status: args.status as RfqStatus } : {}),
            },
            include: { items: true },
          });
        });

        const urls = buildRfqUrls(baseUrl, updated.id, updated.slug);
        return jsonToolResult({
          rfq_id: updated.id,
          slug: updated.slug,
          ...urls,
          title: updated.title,
          company_name: updated.companyName,
          delivery_location: updated.deliveryLocation,
          deadline: updated.deadline ? updated.deadline.toISOString() : null,
          notes: updated.notes,
          status: updated.status,
          awarded_bid_id: updated.awardedBidId,
          items: updated.items.map((item) => ({
            id: item.id,
            name: item.name,
            specs: item.specs,
            quantity: item.quantity,
            unit: item.unit,
          })),
        });
      } catch (error) {
        console.error("update_rfq error:", error);
        return toolError(error instanceof Error ? error.message : "Failed to update RFQ");
      }
    },
  );

  server.registerTool(
    "list_rfqs",
    {
      title: "List RFQs",
      description: "List RFQs with status, bid count, and buyer edit URL, optionally filtered by status.",
      inputSchema: {
        status: z
          .enum(["OPEN", "CLOSED", "AWARDED"])
          .optional()
          .describe("Optional status filter: OPEN, CLOSED, or AWARDED"),
      },
    },
    async (args) => {
      try {
        const rfqs = await prisma.rfq.findMany({
          where: args.status ? { status: args.status as RfqStatus } : undefined,
          orderBy: { createdAt: "desc" },
          include: {
            _count: {
              select: { bids: true },
            },
          },
        });

        return jsonToolResult({
          rfqs: rfqs.map((rfq) => ({
            rfq_id: rfq.id,
            title: rfq.title,
            status: rfq.status,
            bid_count: rfq._count.bids,
            buyer_edit_url: buildRfqUrls(baseUrl, rfq.id, rfq.slug).buyer_edit_url,
          })),
        });
      } catch (error) {
        console.error("list_rfqs error:", error);
        return toolError(error instanceof Error ? error.message : "Failed to list RFQs");
      }
    },
  );

  server.registerTool(
    "get_rfq_bids",
    {
      title: "Get RFQ Bids",
      description:
        "Retrieve an RFQ's line items and all submitted vendor bids with human-readable item names and numeric prices.",
      inputSchema: {
        rfq_id: z.string().describe("ID of the RFQ to retrieve bids for"),
      },
    },
    async (args) => {
      try {
        const rfqId = args.rfq_id.trim();
        if (!rfqId) {
          return toolError("rfq_id is required");
        }

        const rfq = await prisma.rfq.findUnique({
          where: { id: rfqId },
          include: {
            items: true,
            bids: {
              orderBy: { submittedAt: "asc" },
            },
          },
        });

        if (!rfq) {
          return toolError("RFQ not found");
        }

        const itemNameById = new Map(rfq.items.map((item) => [item.id, item.name]));

        return jsonToolResult({
          rfq_title: rfq.title,
          items: rfq.items.map((item) => ({
            name: item.name,
            quantity: item.quantity,
          })),
          bids: rfq.bids.map((bid) => {
            const rawPrices =
              bid.itemPricesJson &&
              typeof bid.itemPricesJson === "object" &&
              !Array.isArray(bid.itemPricesJson)
                ? (bid.itemPricesJson as Record<string, unknown>)
                : {};

            const itemPrices: Record<string, number> = {};
            for (const [itemId, unitPrice] of Object.entries(rawPrices)) {
              const itemName = itemNameById.get(itemId) ?? itemId;
              itemPrices[itemName] = Number(unitPrice);
            }

            return {
              vendor_name: bid.vendorName,
              vendor_email: bid.vendorEmail,
              lead_time_days: bid.leadTimeDays,
              total_price: Number(bid.totalPrice),
              item_prices: itemPrices,
              notes: bid.notes ?? "",
            };
          }),
        });
      } catch (error) {
        console.error("get_rfq_bids error:", error);
        return toolError(error instanceof Error ? error.message : "Failed to fetch RFQ bids");
      }
    },
  );

  return server;
}
