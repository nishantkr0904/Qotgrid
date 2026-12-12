"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CopyVendorLinkButton } from "@/components/CopyVendorLinkButton";
import { StatusBadge } from "@/components/StatusBadge";
import {
  formatCurrency,
  formatUtcDate,
  toDateInputValue,
  type RfqStatusValue,
  type SerializedRfqDetail,
} from "@/lib/rfq-types";

interface DraftItem {
  clientKey: string;
  id?: string;
  name: string;
  specs: string;
  quantity: string;
  unit: string;
}

interface DraftRfq {
  title: string;
  companyName: string;
  deliveryLocation: string;
  deadline: string;
  notes: string;
  status: RfqStatusValue;
  items: DraftItem[];
}

function toDraft(rfq: SerializedRfqDetail): DraftRfq {
  return {
    title: rfq.title,
    companyName: rfq.companyName,
    deliveryLocation: rfq.deliveryLocation ?? "",
    deadline: toDateInputValue(rfq.deadline),
    notes: rfq.notes ?? "",
    status: rfq.status,
    items: rfq.items.map((item) => ({
      clientKey: item.id,
      id: item.id,
      name: item.name,
      specs: item.specs ?? "",
      quantity: String(item.quantity),
      unit: item.unit ?? "",
    })),
  };
}

export function RfqWorkspace({ initialRfq }: { initialRfq: SerializedRfqDetail }) {
  const router = useRouter();
  const [rfq, setRfq] = useState<SerializedRfqDetail>(initialRfq);
  const [draft, setDraft] = useState<DraftRfq>(() => toDraft(initialRfq));
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [awardingBidId, setAwardingBidId] = useState<string | null>(null);
  const [awardError, setAwardError] = useState<string | null>(null);

  const isDirty = useMemo(() => {
    const baseline = toDraft(rfq);
    return JSON.stringify(draft) !== JSON.stringify(baseline);
  }, [draft, rfq]);

  const awardedBid = useMemo(
    () =>
      rfq.status === "AWARDED" && rfq.awardedBidId
        ? rfq.bids.find((b) => b.id === rfq.awardedBidId) ?? null
        : null,
    [rfq.awardedBidId, rfq.bids, rfq.status],
  );

  const minTotalPrice = useMemo(() => {
    if (rfq.bids.length === 0) return null;
    return Math.min(...rfq.bids.map((b) => b.totalPrice));
  }, [rfq.bids]);

  const minLeadTimeDays = useMemo(() => {
    if (rfq.bids.length === 0) return null;
    return Math.min(...rfq.bids.map((b) => b.leadTimeDays));
  }, [rfq.bids]);

  function updateItem(
    clientKey: string,
    field: keyof Omit<DraftItem, "clientKey" | "id">,
    value: string,
  ) {
    setSaveMessage(null);
    setDraft((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.clientKey === clientKey ? { ...item, [field]: value } : item,
      ),
    }));
  }

  function addItem() {
    setSaveMessage(null);
    setDraft((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          clientKey: `new-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          name: "",
          specs: "",
          quantity: "1",
          unit: "unit",
        },
      ],
    }));
  }

  function removeItem(clientKey: string) {
    setSaveMessage(null);
    setDraft((prev) => {
      if (prev.items.length <= 1) return prev;
      return {
        ...prev,
        items: prev.items.filter((item) => item.clientKey !== clientKey),
      };
    });
  }

  function handleReset() {
    setDraft(toDraft(rfq));
    setSaveMessage(null);
  }

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaveMessage(null);

    if (!draft.title.trim()) {
      setSaveMessage({ type: "error", text: "RFQ title is required." });
      return;
    }
    if (!draft.companyName.trim()) {
      setSaveMessage({ type: "error", text: "Company name is required." });
      return;
    }
    if (draft.items.length === 0) {
      setSaveMessage({ type: "error", text: "Add at least one line item." });
      return;
    }

    for (let i = 0; i < draft.items.length; i++) {
      const item = draft.items[i];
      if (!item.name.trim()) {
        setSaveMessage({
          type: "error",
          text: `Line item ${i + 1} needs a name.`,
        });
        return;
      }
      const qty = Number(item.quantity);
      if (!Number.isInteger(qty) || qty <= 0) {
        setSaveMessage({
          type: "error",
          text: `Quantity for "${item.name.trim()}" must be a positive whole number.`,
        });
        return;
      }
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/rfqs/${rfq.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: draft.title.trim(),
          companyName: draft.companyName.trim(),
          deliveryLocation: draft.deliveryLocation.trim() || null,
          deadline: draft.deadline ? `${draft.deadline}T00:00:00.000Z` : null,
          notes: draft.notes.trim() || null,
          status: draft.status,
          items: draft.items.map((item) => ({
            ...(item.id ? { id: item.id } : {}),
            name: item.name.trim(),
            specs: item.specs.trim() || null,
            quantity: Number(item.quantity),
            unit: item.unit.trim() || null,
          })),
        }),
      });

      const payload = (await res.json()) as SerializedRfqDetail & { error?: string };
      if (!res.ok) {
        setSaveMessage({
          type: "error",
          text: payload.error || "Failed to save RFQ changes.",
        });
        return;
      }

      setRfq(payload);
      setDraft(toDraft(payload));
      setSaveMessage({ type: "success", text: "Changes saved." });
      router.refresh();
    } catch {
      setSaveMessage({
        type: "error",
        text: "Network error while saving changes. Please retry.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleAwardBid(bidId: string) {
    setAwardError(null);
    setAwardingBidId(bidId);
    try {
      const res = await fetch(`/api/rfqs/${rfq.id}/award`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bidId }),
      });
      const payload = (await res.json()) as SerializedRfqDetail & { error?: string };
      if (!res.ok) {
        setAwardError(payload.error || "Could not award bid.");
        return;
      }

      setRfq(payload);
      setDraft((prev) => ({ ...prev, status: payload.status }));
      router.refresh();
    } catch {
      setAwardError("Network error while awarding bid. Please retry.");
    } finally {
      setAwardingBidId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb + RFQ Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900"
          >
            <span aria-hidden="true">←</span>
            <span>All RFQs</span>
          </Link>

          <div className="mt-2 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
              {rfq.title}
            </h1>
            <StatusBadge status={rfq.status} />
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            <span className="font-medium text-slate-700">{rfq.companyName}</span>
            {rfq.deliveryLocation ? (
              <>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span>{rfq.deliveryLocation}</span>
              </>
            ) : null}
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>Created {formatUtcDate(rfq.createdAt)}</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span>
              {rfq.bids.length} {rfq.bids.length === 1 ? "bid" : "bids"}
            </span>
          </div>
        </div>

        <div className="flex flex-col items-start gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 shadow-2xs sm:flex-row sm:items-center lg:max-w-md">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Public Vendor Link
            </p>
            <p
              title={`/v/${rfq.slug}`}
              className="truncate font-mono text-xs text-slate-700"
            >
              /v/{rfq.slug}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <CopyVendorLinkButton slug={rfq.slug} variant="primary" />
            <Link
              href={`/v/${rfq.slug}`}
              prefetch={false}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50"
            >
              <span>Open</span>
              <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Awarded Banner */}
      {awardedBid ? (
        <div
          role="status"
          className="flex flex-col justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-5 py-3.5 sm:flex-row sm:items-center"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
              ✓
            </span>
            <div>
              <p className="text-sm font-semibold text-emerald-950">
                Bid awarded to {awardedBid.vendorName}
              </p>
              <p className="text-xs text-emerald-800">
                {awardedBid.vendorEmail} · {formatCurrency(awardedBid.totalPrice)} total ·{" "}
                {awardedBid.leadTimeDays}{" "}
                {awardedBid.leadTimeDays === 1 ? "day" : "days"} lead time
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* Bid Comparison Matrix */}
      <section
        aria-labelledby="comparison-matrix-heading"
        className="rounded-xl border border-slate-200 bg-white shadow-xs"
      >
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <h2
                id="comparison-matrix-heading"
                className="text-sm font-semibold text-slate-900"
              >
                Bid Comparison Matrix
              </h2>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium tabular-nums text-slate-600">
                {rfq.bids.length}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Side-by-side unit prices, total quote value, and fulfillment lead times.
            </p>
          </div>

          {rfq.bids.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-800">
                <span className="size-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
                Lowest Price / Fastest Lead Time
              </span>
            </div>
          ) : null}
        </div>

        {awardError ? (
          <div
            role="alert"
            className="mx-5 mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
          >
            {awardError}
          </div>
        ) : null}

        {rfq.bids.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-800">
              No vendor bids submitted yet
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
              Share your public vendor quote link so suppliers can submit itemized pricing and lead times.
            </p>
            <div className="mt-4">
              <CopyVendorLinkButton slug={rfq.slug} variant="secondary" />
            </div>
          </div>
        ) : (
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="comparison-matrix-heading"
            className="table-scroll-region"
          >
            <table className="w-full min-w-[760px] border-collapse text-left">
              <caption className="sr-only">
                Vendor bid comparison matrix for {rfq.title}
              </caption>
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th
                    scope="col"
                    className="py-3 pl-5 pr-4 sm:sticky sm:left-0 sm:z-10 sm:bg-slate-50"
                  >
                    Vendor
                  </th>
                  {rfq.items.map((item) => (
                    <th key={item.id} scope="col" className="px-4 py-3 text-right">
                      <span className="block text-slate-700">{item.name}</span>
                      <span className="mt-0.5 block font-normal normal-case tracking-normal text-slate-400">
                        Qty {item.quantity}
                        {item.unit ? ` ${item.unit}` : ""}
                      </span>
                    </th>
                  ))}
                  <th scope="col" className="px-4 py-3 text-right">
                    Total Price
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Lead Time
                  </th>
                  <th scope="col" className="py-3 pl-4 pr-5 text-right">
                    Award
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {rfq.bids.map((bid) => {
                  const isAwarded =
                    rfq.status === "AWARDED" && rfq.awardedBidId === bid.id;
                  const isLowestTotal =
                    minTotalPrice !== null && bid.totalPrice === minTotalPrice;
                  const isFastestLead =
                    minLeadTimeDays !== null && bid.leadTimeDays === minLeadTimeDays;

                  return (
                    <tr
                      key={bid.id}
                      className={
                        isAwarded
                          ? "bg-emerald-50/35"
                          : "transition-colors hover:bg-slate-50/70"
                      }
                    >
                      <th
                        scope="row"
                        className={`py-4 pl-5 pr-4 align-top font-normal sm:sticky sm:left-0 sm:z-10 ${
                          isAwarded ? "sm:bg-emerald-50/95" : "sm:bg-white"
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900">
                            {bid.vendorName}
                          </span>
                          {isAwarded ? (
                            <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                              Awarded
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {bid.vendorEmail}
                        </p>
                        {bid.notes ? (
                          <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-slate-600">
                            {bid.notes}
                          </p>
                        ) : null}
                      </th>

                      {rfq.items.map((item) => {
                        const unitPrice = bid.itemPrices[item.id];
                        const hasPrice = typeof unitPrice === "number";
                        return (
                          <td
                            key={item.id}
                            className="whitespace-nowrap px-4 py-4 text-right align-top tabular-nums"
                          >
                            {hasPrice ? (
                              <div>
                                <span className="font-medium text-slate-900">
                                  {formatCurrency(unitPrice)}
                                </span>
                                <span className="block text-[11px] text-slate-400">
                                  {formatCurrency(unitPrice * item.quantity)} line
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                        );
                      })}

                      <td
                        className={`whitespace-nowrap px-4 py-4 text-right align-top tabular-nums ${
                          isLowestTotal
                            ? "bg-emerald-50 text-emerald-950 ring-1 ring-inset ring-emerald-200"
                            : ""
                        }`}
                      >
                        <span className="font-semibold">
                          {formatCurrency(bid.totalPrice)}
                        </span>
                        {isLowestTotal ? (
                          <span className="mt-1 block">
                            <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800">
                              Lowest
                            </span>
                          </span>
                        ) : null}
                      </td>

                      <td
                        className={`whitespace-nowrap px-4 py-4 text-right align-top tabular-nums ${
                          isFastestLead
                            ? "bg-emerald-50 text-emerald-950 ring-1 ring-inset ring-emerald-200"
                            : ""
                        }`}
                      >
                        <span className="font-semibold">
                          {bid.leadTimeDays}{" "}
                          {bid.leadTimeDays === 1 ? "day" : "days"}
                        </span>
                        {isFastestLead ? (
                          <span className="mt-1 block">
                            <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-800">
                              Fastest
                            </span>
                          </span>
                        ) : null}
                      </td>

                      <td className="whitespace-nowrap py-4 pl-4 pr-5 text-right align-top">
                        {isAwarded ? (
                          <span className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-100 px-3 py-1.5 text-xs font-semibold text-emerald-900">
                            <span aria-hidden="true">✓</span>
                            <span>Awarded</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={awardingBidId !== null}
                            onClick={() => handleAwardBid(bid.id)}
                            className="inline-flex min-h-8 items-center justify-center rounded-lg border border-slate-900 bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-2xs transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {awardingBidId === bid.id ? (
                              "Awarding…"
                            ) : (
                              <>
                                <span>
                                  {rfq.status === "AWARDED" ? "Switch Award" : "Award Bid"}
                                </span>
                                <span className="sr-only"> to {bid.vendorName}</span>
                              </>
                            )}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Inline RFQ Details & Line Items Editor */}
      <section
        aria-labelledby="rfq-editor-heading"
        className="rounded-xl border border-slate-200 bg-white shadow-xs"
      >
        <form onSubmit={handleSave} aria-labelledby="rfq-editor-heading">
          <div className="flex flex-col gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2
                id="rfq-editor-heading"
                className="text-sm font-semibold text-slate-900"
              >
                RFQ Specifications &amp; Line Items
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Edit any field or line item inline—existing bid item links are preserved automatically.
              </p>
            </div>
            <div className="text-xs">
              {isDirty ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                  Unsaved changes
                </span>
              ) : (
                <span className="text-slate-400">Saved</span>
              )}
            </div>
          </div>

          <div className="space-y-6 p-5">
            {/* Core RFQ Metadata Fields */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="sm:col-span-2">
                <label
                  htmlFor="rfq-title"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  RFQ Title <span aria-hidden="true" className="text-rose-500">*</span>
                </label>
                <input
                  id="rfq-title"
                  name="title"
                  type="text"
                  required
                  value={draft.title}
                  onChange={(e) => {
                    setSaveMessage(null);
                    setDraft((prev) => ({ ...prev, title: e.target.value }));
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-2xs transition-colors hover:border-slate-400 sm:text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="rfq-status"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Status
                </label>
                <div className="relative">
                  <select
                    id="rfq-status"
                    name="status"
                    value={draft.status}
                    onChange={(e) => {
                      setSaveMessage(null);
                      setDraft((prev) => ({
                        ...prev,
                        status: e.target.value as RfqStatusValue,
                      }));
                    }}
                    className="w-full appearance-none rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-9 text-base text-slate-900 shadow-2xs transition-colors hover:border-slate-400 sm:text-sm"
                  >
                    <option value="OPEN">Open</option>
                    <option value="CLOSED">Closed</option>
                    <option value="AWARDED">Awarded</option>
                  </select>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    fill="none"
                    className="pointer-events-none absolute right-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-500"
                    stroke="currentColor"
                    strokeWidth={1.75}
                  >
                    <path d="M4 6l4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
              </div>

              <div>
                <label
                  htmlFor="rfq-company"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Company Name <span aria-hidden="true" className="text-rose-500">*</span>
                </label>
                <input
                  id="rfq-company"
                  name="companyName"
                  type="text"
                  required
                  value={draft.companyName}
                  onChange={(e) => {
                    setSaveMessage(null);
                    setDraft((prev) => ({ ...prev, companyName: e.target.value }));
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-2xs transition-colors hover:border-slate-400 sm:text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="rfq-location"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Delivery Location
                </label>
                <input
                  id="rfq-location"
                  name="deliveryLocation"
                  type="text"
                  placeholder="e.g. Austin, TX (HQ Dock)"
                  value={draft.deliveryLocation}
                  onChange={(e) => {
                    setSaveMessage(null);
                    setDraft((prev) => ({
                      ...prev,
                      deliveryLocation: e.target.value,
                    }));
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-2xs transition-colors hover:border-slate-400 sm:text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="rfq-deadline"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Deadline
                </label>
                <input
                  id="rfq-deadline"
                  name="deadline"
                  type="date"
                  value={draft.deadline}
                  onChange={(e) => {
                    setSaveMessage(null);
                    setDraft((prev) => ({ ...prev, deadline: e.target.value }));
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-2xs transition-colors hover:border-slate-400 sm:text-sm"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3">
                <label
                  htmlFor="rfq-notes"
                  className="mb-1.5 block text-xs font-medium text-slate-700"
                >
                  Notes &amp; Terms
                </label>
                <textarea
                  id="rfq-notes"
                  name="notes"
                  rows={2}
                  placeholder="Delivery requirements, payment terms, warranty expectations..."
                  value={draft.notes}
                  onChange={(e) => {
                    setSaveMessage(null);
                    setDraft((prev) => ({ ...prev, notes: e.target.value }));
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-2xs transition-colors hover:border-slate-400 sm:text-sm"
                />
              </div>
            </div>

            {/* Line Items Editor */}
            <fieldset className="space-y-3 border-t border-slate-200 pt-5">
              <div className="flex items-center justify-between gap-2">
                <legend className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Requested Line Items ({draft.items.length})
                </legend>
                <button
                  type="button"
                  onClick={addItem}
                  className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50"
                >
                  <span aria-hidden="true">+</span>
                  <span>Add Line Item</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {draft.items.map((item, idx) => (
                  <div
                    key={item.clientKey}
                    className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 sm:grid-cols-12 sm:items-end"
                  >
                    <div className="sm:col-span-3">
                      <label
                        htmlFor={`item-name-${item.clientKey}`}
                        className="mb-1 block text-[11px] font-medium text-slate-600"
                      >
                        Item Name <span aria-hidden="true" className="text-rose-500">*</span>
                      </label>
                      <input
                        id={`item-name-${item.clientKey}`}
                        name={`items[${idx}].name`}
                        type="text"
                        required
                        value={item.name}
                        onChange={(e) =>
                          updateItem(item.clientKey, "name", e.target.value)
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-base text-slate-900 sm:text-sm"
                      />
                    </div>

                    <div className="sm:col-span-5">
                      <label
                        htmlFor={`item-specs-${item.clientKey}`}
                        className="mb-1 block text-[11px] font-medium text-slate-600"
                      >
                        Specifications
                      </label>
                      <input
                        id={`item-specs-${item.clientKey}`}
                        name={`items[${idx}].specs`}
                        type="text"
                        placeholder="Optional specs"
                        value={item.specs}
                        onChange={(e) =>
                          updateItem(item.clientKey, "specs", e.target.value)
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-base text-slate-900 sm:text-sm"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor={`item-qty-${item.clientKey}`}
                        className="mb-1 block text-[11px] font-medium text-slate-600"
                      >
                        Qty <span aria-hidden="true" className="text-rose-500">*</span>
                      </label>
                      <input
                        id={`item-qty-${item.clientKey}`}
                        name={`items[${idx}].quantity`}
                        type="number"
                        min={1}
                        step={1}
                        required
                        value={item.quantity}
                        onChange={(e) =>
                          updateItem(item.clientKey, "quantity", e.target.value)
                        }
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-base tabular-nums text-slate-900 sm:text-sm"
                      />
                    </div>

                    <div className="flex items-end gap-2 sm:col-span-2">
                      <div className="min-w-0 flex-1">
                        <label
                          htmlFor={`item-unit-${item.clientKey}`}
                          className="mb-1 block text-[11px] font-medium text-slate-600"
                        >
                          Unit
                        </label>
                        <input
                          id={`item-unit-${item.clientKey}`}
                          name={`items[${idx}].unit`}
                          type="text"
                          placeholder="unit"
                          value={item.unit}
                          onChange={(e) =>
                            updateItem(item.clientKey, "unit", e.target.value)
                          }
                          className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-base text-slate-900 sm:text-sm"
                        />
                      </div>

                      {draft.items.length > 1 ? (
                        <button
                          type="button"
                          onClick={() => removeItem(item.clientKey)}
                          aria-label={`Remove line item ${item.name || idx + 1}`}
                          className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-500 transition-colors hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <span aria-hidden="true">✕</span>
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            </fieldset>
          </div>

          <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-h-5">
              {saveMessage ? (
                <p
                  role={saveMessage.type === "error" ? "alert" : "status"}
                  aria-live="polite"
                  className={`text-xs font-medium ${
                    saveMessage.type === "error"
                      ? "text-rose-700"
                      : "text-emerald-700"
                  }`}
                >
                  {saveMessage.text}
                </p>
              ) : null}
            </div>

            <div className="flex items-center justify-end gap-2">
              {isDirty ? (
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={saving}
                  className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-50"
                >
                  Discard
                </button>
              ) : null}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-9 items-center rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white shadow-2xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
