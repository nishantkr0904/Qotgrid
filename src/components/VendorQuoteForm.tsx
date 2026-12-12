"use client";

import { useMemo, useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import {
  formatCurrency,
  formatUtcDate,
  type RfqStatusValue,
  type SerializedRfqItem,
  type SerializedVendorBid,
} from "@/lib/rfq-types";

export interface PublicRfqView {
  id: string;
  slug: string;
  title: string;
  companyName: string;
  deliveryLocation: string | null;
  deadline: string | null;
  notes: string | null;
  status: RfqStatusValue;
  items: SerializedRfqItem[];
}

export function VendorQuoteForm({ rfq }: { rfq: PublicRfqView }) {
  const isClosed = rfq.status !== "OPEN";

  const [vendorName, setVendorName] = useState("");
  const [vendorEmail, setVendorEmail] = useState("");
  const [leadTimeDays, setLeadTimeDays] = useState("");
  const [notes, setNotes] = useState("");
  const [unitPrices, setUnitPrices] = useState<Record<string, string>>(() =>
    Object.fromEntries(rfq.items.map((item) => [item.id, ""])),
  );

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedBid, setSubmittedBid] = useState<SerializedVendorBid | null>(
    null,
  );

  const lineCalculations = useMemo(() => {
    let grandTotal = 0;
    let allItemsPriced = rfq.items.length > 0;
    const byItemId: Record<string, { unitPrice: number | null; lineTotal: number | null }> =
      {};

    for (const item of rfq.items) {
      const raw = unitPrices[item.id] ?? "";
      const parsed = raw.trim() === "" ? NaN : Number(raw);
      if (Number.isFinite(parsed) && parsed > 0) {
        const lineTotal = Math.round(parsed * item.quantity * 100) / 100;
        byItemId[item.id] = { unitPrice: parsed, lineTotal };
        grandTotal += lineTotal;
      } else {
        byItemId[item.id] = { unitPrice: null, lineTotal: null };
        allItemsPriced = false;
      }
    }

    return {
      byItemId,
      grandTotal: Math.round(grandTotal * 100) / 100,
      allItemsPriced,
    };
  }, [rfq.items, unitPrices]);

  function resetForAnotherQuote() {
    setVendorName("");
    setVendorEmail("");
    setLeadTimeDays("");
    setNotes("");
    setUnitPrices(Object.fromEntries(rfq.items.map((item) => [item.id, ""])));
    setErrorMessage(null);
    setSubmittedBid(null);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isClosed) return;
    setErrorMessage(null);

    if (!vendorName.trim()) {
      setErrorMessage("Please enter your company or vendor name.");
      return;
    }
    if (!vendorEmail.trim()) {
      setErrorMessage("Please enter a contact email address.");
      return;
    }

    const numericLeadTime = Number(leadTimeDays);
    if (!Number.isInteger(numericLeadTime) || numericLeadTime <= 0) {
      setErrorMessage("Lead time must be a positive whole number of days.");
      return;
    }

    const numericPrices: Record<string, number> = {};
    for (const item of rfq.items) {
      const parsed = Number(unitPrices[item.id]);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setErrorMessage(
          `Please enter a valid unit price greater than $0 for "${item.name}".`,
        );
        return;
      }
      numericPrices[item.id] = Math.round(parsed * 100) / 100;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/vendor-bids", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slug: rfq.slug,
          vendorName: vendorName.trim(),
          vendorEmail: vendorEmail.trim(),
          leadTimeDays: numericLeadTime,
          notes: notes.trim() || null,
          itemPrices: numericPrices,
        }),
      });

      const payload = (await res.json()) as {
        bid?: SerializedVendorBid;
        error?: string;
      };

      if (!res.ok || !payload.bid) {
        setErrorMessage(payload.error || "Unable to submit quote. Please check your entries.");
        return;
      }

      setSubmittedBid(payload.bid);
    } catch {
      setErrorMessage("Network error while submitting quote. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Read-only RFQ Summary */}
      <section
        aria-labelledby="vendor-rfq-summary-heading"
        className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
              Request for Quote · {rfq.companyName}
            </p>
            <h1
              id="vendor-rfq-summary-heading"
              className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900"
            >
              {rfq.title}
            </h1>
          </div>
          <StatusBadge status={rfq.status} />
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium text-slate-500">Buyer</dt>
            <dd className="mt-1 font-medium text-slate-900">{rfq.companyName}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Delivery Location</dt>
            <dd className="mt-1 font-medium text-slate-900">
              {rfq.deliveryLocation || "Not specified"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium text-slate-500">Target Deadline</dt>
            <dd className="mt-1 font-medium tabular-nums text-slate-900">
              {formatUtcDate(rfq.deadline)}
            </dd>
          </div>
        </dl>

        {rfq.notes ? (
          <div className="mt-4 rounded-lg border border-slate-200/80 bg-slate-50 px-4 py-3 text-xs leading-relaxed text-slate-700">
            <span className="font-semibold text-slate-800">Notes &amp; Terms: </span>
            {rfq.notes}
          </div>
        ) : null}
      </section>

      {/* Closed / Awarded Notice */}
      {isClosed ? (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-950"
        >
          <p className="font-semibold">
            {rfq.status === "AWARDED"
              ? "Bidding closed — RFQ already awarded"
              : "Bidding closed"}
          </p>
          <p className="mt-1 text-xs text-amber-800">
            This Request for Quote is currently marked as {rfq.status.toLowerCase()} and is no longer accepting new vendor submissions.
          </p>
        </div>
      ) : null}

      {/* Confirmation State or Quote Submission Form */}
      {submittedBid ? (
        <section
          aria-labelledby="quote-confirmation-heading"
          role="status"
          className="rounded-xl border border-emerald-200 bg-white p-6 shadow-xs"
        >
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-sm font-bold text-white">
              ✓
            </span>
            <div className="min-w-0 flex-1">
              <h2
                id="quote-confirmation-heading"
                className="text-lg font-semibold text-slate-900"
              >
                Quote submitted
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Thank you, <span className="font-medium text-slate-900">{submittedBid.vendorName}</span>. Your quote has been recorded for <span className="font-medium text-slate-900">{rfq.companyName}</span>.
              </p>
            </div>
          </div>

          <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-xs font-medium text-slate-500">Total Quoted Price</dt>
                <dd className="mt-0.5 text-lg font-semibold tabular-nums text-emerald-700">
                  {formatCurrency(submittedBid.totalPrice)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Lead Time</dt>
                <dd className="mt-0.5 font-medium tabular-nums text-slate-900">
                  {submittedBid.leadTimeDays}{" "}
                  {submittedBid.leadTimeDays === 1 ? "day" : "days"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500">Reference ID</dt>
                <dd className="mt-0.5 truncate font-mono text-xs text-slate-700">
                  {submittedBid.id}
                </dd>
              </div>
            </dl>

            <ul className="mt-4 divide-y divide-slate-200/70 border-t border-slate-200 pt-3 text-xs">
              {rfq.items.map((item) => {
                const unitPrice = submittedBid.itemPrices[item.id] ?? 0;
                return (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-4 py-2"
                  >
                    <span className="text-slate-700">
                      <span className="font-medium text-slate-900">{item.name}</span>{" "}
                      <span className="text-slate-500">
                        ({item.quantity} {item.unit || "units"} × {formatCurrency(unitPrice)})
                      </span>
                    </span>
                    <span className="font-semibold tabular-nums text-slate-900">
                      {formatCurrency(unitPrice * item.quantity)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={resetForAnotherQuote}
              className="inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
            >
              Submit another quote
            </button>
          </div>
        </section>
      ) : (
        <section
          aria-labelledby="submit-quote-heading"
          className="rounded-xl border border-slate-200 bg-white shadow-xs"
        >
          <div className="border-b border-slate-200 px-6 py-4">
            <h2
              id="submit-quote-heading"
              className="text-sm font-semibold text-slate-900"
            >
              Submit Your Quote
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Enter your unit price for each requested item. Line subtotals and the total quote update live.
            </p>
          </div>

          <form onSubmit={handleSubmit} aria-labelledby="submit-quote-heading">
            <fieldset disabled={isClosed || submitting} className="divide-y divide-slate-200 disabled:opacity-65">
              {/* Line Item Pricing Table */}
              <div className="p-6">
                <div
                  tabIndex={0}
                  role="region"
                  aria-label="Requested line items pricing"
                  className="table-scroll-region"
                >
                  <table className="w-full min-w-[640px] border-collapse text-left">
                    <caption className="sr-only">
                      Requested items and unit price inputs for {rfq.title}
                    </caption>
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th scope="col" className="py-2.5 pl-3 pr-4">
                          Line Item
                        </th>
                        <th scope="col" className="px-4 py-2.5 text-right">
                          Qty
                        </th>
                        <th scope="col" className="px-4 py-2.5 text-right">
                          Unit Price (USD)
                        </th>
                        <th scope="col" className="py-2.5 pl-4 pr-3 text-right">
                          Line Subtotal
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {rfq.items.map((item) => {
                        const calc = lineCalculations.byItemId[item.id];
                        const inputId = `unit-price-${item.id}`;
                        return (
                          <tr key={item.id}>
                            <th scope="row" className="py-3.5 pl-3 pr-4 align-top font-normal">
                              <p className="font-medium text-slate-900">{item.name}</p>
                              {item.specs ? (
                                <p className="mt-0.5 max-w-md text-xs text-slate-500">
                                  {item.specs}
                                </p>
                              ) : null}
                            </th>
                            <td className="whitespace-nowrap px-4 py-3.5 text-right align-top tabular-nums text-slate-700">
                              <span className="font-medium">{item.quantity}</span>
                              {item.unit ? (
                                <span className="ml-1 text-xs text-slate-500">
                                  {item.unit}
                                </span>
                              ) : null}
                            </td>
                            <td className="whitespace-nowrap px-4 py-3 text-right align-top">
                              <label htmlFor={inputId} className="sr-only">
                                Unit price in USD for {item.name}
                              </label>
                              <div className="relative ml-auto w-36">
                                <span
                                  aria-hidden="true"
                                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400"
                                >
                                  $
                                </span>
                                <input
                                  id={inputId}
                                  name={`price_${item.id}`}
                                  type="number"
                                  inputMode="decimal"
                                  min="0.01"
                                  step="0.01"
                                  required
                                  placeholder="0.00"
                                  value={unitPrices[item.id] ?? ""}
                                  onChange={(e) => {
                                    setErrorMessage(null);
                                    setUnitPrices((prev) => ({
                                      ...prev,
                                      [item.id]: e.target.value,
                                    }));
                                  }}
                                  className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-7 pr-3 text-right text-base tabular-nums text-slate-900 shadow-2xs transition-colors hover:border-slate-400 sm:text-sm"
                                />
                              </div>
                            </td>
                            <td className="whitespace-nowrap py-3.5 pl-4 pr-3 text-right align-top font-medium tabular-nums text-slate-900">
                              {calc && calc.lineTotal !== null
                                ? formatCurrency(calc.lineTotal)
                                : "—"}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Live Total Price Banner */}
                <div className="mt-4 flex flex-col justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-xs font-medium text-slate-700">
                      Calculated Total Quote
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {lineCalculations.allItemsPriced
                        ? "Sum of all line subtotals above."
                        : "Updates live as you enter unit prices for each line item."}
                    </p>
                  </div>
                  <p
                    aria-live="polite"
                    className="text-xl font-semibold tabular-nums text-slate-900"
                  >
                    {formatCurrency(lineCalculations.grandTotal)}
                  </p>
                </div>
              </div>

              {/* Vendor Contact & Lead Time Details */}
              <div className="grid grid-cols-1 gap-4 p-6 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label
                    htmlFor="vendor-name"
                    className="mb-1.5 block text-xs font-medium text-slate-700"
                  >
                    Vendor / Company Name{" "}
                    <span aria-hidden="true" className="text-rose-500">*</span>
                  </label>
                  <input
                    id="vendor-name"
                    name="vendorName"
                    type="text"
                    required
                    autoComplete="organization"
                    placeholder="e.g. Summit Office Supply"
                    value={vendorName}
                    onChange={(e) => {
                      setErrorMessage(null);
                      setVendorName(e.target.value);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-2xs transition-colors hover:border-slate-400 sm:text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="vendor-email"
                    className="mb-1.5 block text-xs font-medium text-slate-700"
                  >
                    Contact Email{" "}
                    <span aria-hidden="true" className="text-rose-500">*</span>
                  </label>
                  <input
                    id="vendor-email"
                    name="vendorEmail"
                    type="email"
                    required
                    autoComplete="email"
                    autoCorrect="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="quotes@company.com"
                    value={vendorEmail}
                    onChange={(e) => {
                      setErrorMessage(null);
                      setVendorEmail(e.target.value);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-2xs transition-colors hover:border-slate-400 sm:text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="vendor-lead-time"
                    className="mb-1.5 block text-xs font-medium text-slate-700"
                  >
                    Lead Time (days){" "}
                    <span aria-hidden="true" className="text-rose-500">*</span>
                  </label>
                  <input
                    id="vendor-lead-time"
                    name="leadTimeDays"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    required
                    placeholder="e.g. 10"
                    value={leadTimeDays}
                    onChange={(e) => {
                      setErrorMessage(null);
                      setLeadTimeDays(e.target.value);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base tabular-nums text-slate-900 shadow-2xs transition-colors hover:border-slate-400 sm:text-sm"
                  />
                </div>

                <div className="sm:col-span-2 lg:col-span-3">
                  <label
                    htmlFor="vendor-notes"
                    className="mb-1.5 block text-xs font-medium text-slate-700"
                  >
                    Notes &amp; Quote Conditions (optional)
                  </label>
                  <textarea
                    id="vendor-notes"
                    name="notes"
                    rows={3}
                    placeholder="Shipping details, warranty coverage, payment terms, or bundle notes..."
                    value={notes}
                    onChange={(e) => {
                      setErrorMessage(null);
                      setNotes(e.target.value);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-2xs transition-colors hover:border-slate-400 sm:text-sm"
                  />
                </div>
              </div>
            </fieldset>

            <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/70 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-h-5">
                {errorMessage ? (
                  <p role="alert" className="text-xs font-medium text-rose-700">
                    {errorMessage}
                  </p>
                ) : (
                  <p className="text-xs text-slate-500">
                    {isClosed
                      ? "Submissions are disabled because this RFQ is closed."
                      : "No account required. Your quote will appear immediately for the buyer."}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={isClosed || submitting}
                className="inline-flex min-h-10 items-center justify-center rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? "Submitting Quote…" : "Submit Quote"}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
