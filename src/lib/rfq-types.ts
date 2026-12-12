import type { Prisma, RfqStatus } from "@prisma/client";

export type RfqStatusValue = "OPEN" | "CLOSED" | "AWARDED";

export interface SerializedRfqItem {
  id: string;
  rfqId: string;
  name: string;
  specs: string | null;
  quantity: number;
  unit: string | null;
}

export interface SerializedVendorBid {
  id: string;
  rfqId: string;
  vendorName: string;
  vendorEmail: string;
  leadTimeDays: number;
  notes: string | null;
  totalPrice: number;
  itemPrices: Record<string, number>;
  submittedAt: string;
}

export interface SerializedRfqDetail {
  id: string;
  slug: string;
  title: string;
  companyName: string;
  deliveryLocation: string | null;
  deadline: string | null;
  notes: string | null;
  status: RfqStatusValue;
  awardedBidId: string | null;
  createdAt: string;
  updatedAt: string;
  items: SerializedRfqItem[];
  bids: SerializedVendorBid[];
}

export interface RfqSummaryRow {
  id: string;
  slug: string;
  title: string;
  companyName: string;
  deliveryLocation: string | null;
  deadline: string | null;
  status: RfqStatusValue;
  awardedBidId: string | null;
  createdAt: string;
  bidCount: number;
  itemCount: number;
}

export const STATUS_META: Record<
  RfqStatusValue,
  { label: string; pillClass: string; dotClass: string }
> = {
  OPEN: {
    label: "Open",
    pillClass: "bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-200",
    dotClass: "bg-sky-500",
  },
  CLOSED: {
    label: "Closed",
    pillClass: "bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200",
    dotClass: "bg-slate-400",
  },
  AWARDED: {
    label: "Awarded",
    pillClass: "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200",
    dotClass: "bg-emerald-500",
  },
};

type PrismaRfqWithRelations = Prisma.RfqGetPayload<{
  include: { items: true; bids: true };
}>;

export function parseItemPrices(raw: Prisma.JsonValue): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, number> = {};
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const num = Number(value);
    if (Number.isFinite(num)) {
      result[key] = num;
    }
  }
  return result;
}

export function serializeRfqDetail(rfq: PrismaRfqWithRelations): SerializedRfqDetail {
  return {
    id: rfq.id,
    slug: rfq.slug,
    title: rfq.title,
    companyName: rfq.companyName,
    deliveryLocation: rfq.deliveryLocation,
    deadline: rfq.deadline ? rfq.deadline.toISOString() : null,
    notes: rfq.notes,
    status: rfq.status as RfqStatus,
    awardedBidId: rfq.awardedBidId,
    createdAt: rfq.createdAt.toISOString(),
    updatedAt: rfq.updatedAt.toISOString(),
    items: rfq.items.map((item) => ({
      id: item.id,
      rfqId: item.rfqId,
      name: item.name,
      specs: item.specs,
      quantity: item.quantity,
      unit: item.unit,
    })),
    bids: rfq.bids.map((bid) => ({
      id: bid.id,
      rfqId: bid.rfqId,
      vendorName: bid.vendorName,
      vendorEmail: bid.vendorEmail,
      leadTimeDays: bid.leadTimeDays,
      notes: bid.notes,
      totalPrice: Number(bid.totalPrice),
      itemPrices: parseItemPrices(bid.itemPricesJson),
      submittedAt: bid.submittedAt.toISOString(),
    })),
  };
}

export function formatCurrency(amount: number): string {
  const isWhole = Math.abs(amount - Math.round(amount)) < 1e-9;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatUtcDate(isoOrDate: string | Date | null | undefined): string {
  if (!isoOrDate) return "—";
  const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

export function toDateInputValue(iso: string | null | undefined): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}
