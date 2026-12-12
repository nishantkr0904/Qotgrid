"use client";

import { useState } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/StatusBadge";
import {
  formatUtcDate,
  type RfqStatusValue,
  type RfqSummaryRow,
} from "@/lib/rfq-types";

type StatusFilter = "ALL" | RfqStatusValue;

const FILTERS: Array<{ value: StatusFilter; label: string }> = [
  { value: "ALL", label: "All" },
  { value: "OPEN", label: "Open" },
  { value: "CLOSED", label: "Closed" },
  { value: "AWARDED", label: "Awarded" },
];

export function RfqDashboardList({ rfqs }: { rfqs: RfqSummaryRow[] }) {
  const [filter, setFilter] = useState<StatusFilter>("ALL");

  const counts: Record<StatusFilter, number> = {
    ALL: rfqs.length,
    OPEN: rfqs.filter((r) => r.status === "OPEN").length,
    CLOSED: rfqs.filter((r) => r.status === "CLOSED").length,
    AWARDED: rfqs.filter((r) => r.status === "AWARDED").length,
  };

  const filtered = filter === "ALL" ? rfqs : rfqs.filter((r) => r.status === filter);

  return (
    <section aria-labelledby="rfq-list-heading" className="rounded-xl border border-slate-200 bg-white shadow-xs">
      <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 id="rfq-list-heading" className="text-sm font-semibold text-slate-900">
            Active &amp; Past RFQs
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Select an RFQ to edit specifications, copy the vendor link, or compare submitted bids.
          </p>
        </div>

        <div role="group" aria-label="Filter RFQs by status" className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
          {FILTERS.map((item) => {
            const active = filter === item.value;
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(item.value)}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "bg-white text-slate-900 shadow-2xs ring-1 ring-slate-200/80"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <span>{item.label}</span>
                <span className="tabular-nums text-[11px] text-slate-400">
                  {counts[item.value]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <p className="text-sm font-medium text-slate-700">
            {rfqs.length === 0 ? "No RFQs created yet." : `No ${filter.toLowerCase()} RFQs found.`}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {rfqs.length === 0
              ? "Ask Claude to create an RFQ via the /api/mcp connector to get started."
              : "Switch the status filter above to view your other RFQs."}
          </p>
        </div>
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-labelledby="rfq-list-heading"
          className="table-scroll-region"
        >
          <table className="w-full min-w-[680px] border-collapse text-left">
            <caption className="sr-only">Requests for Quote dashboard list</caption>
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/75 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th scope="col" className="py-3 pl-5 pr-4">
                  RFQ
                </th>
                <th scope="col" className="px-4 py-3">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Items
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Bids
                </th>
                <th scope="col" className="px-4 py-3">
                  Deadline
                </th>
                <th scope="col" className="px-4 py-3">
                  Created
                </th>
                <th scope="col" className="py-3 pl-4 pr-5 text-right">
                  <span className="sr-only">Open RFQ</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((rfq) => (
                <tr
                  key={rfq.id}
                  className="group transition-colors hover:bg-slate-50/80"
                >
                  <th scope="row" className="py-3.5 pl-5 pr-4 font-normal">
                    <Link
                      href={`/rfq/${rfq.id}`}
                      className="block font-medium text-slate-900 group-hover:text-indigo-600"
                    >
                      {rfq.title}
                    </Link>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span>{rfq.companyName}</span>
                      {rfq.deliveryLocation ? (
                        <>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span>{rfq.deliveryLocation}</span>
                        </>
                      ) : null}
                    </div>
                  </th>
                  <td className="whitespace-nowrap px-4 py-3.5">
                    <StatusBadge status={rfq.status} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums text-slate-600">
                    {rfq.itemCount}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-right tabular-nums">
                    <span
                      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${
                        rfq.bidCount > 0
                          ? "bg-indigo-50 text-indigo-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {rfq.bidCount} {rfq.bidCount === 1 ? "bid" : "bids"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-xs tabular-nums text-slate-600">
                    {formatUtcDate(rfq.deadline)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-xs tabular-nums text-slate-500">
                    {formatUtcDate(rfq.createdAt)}
                  </td>
                  <td className="whitespace-nowrap py-3.5 pl-4 pr-5 text-right">
                    <Link
                      href={`/rfq/${rfq.id}`}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-2xs transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
                    >
                      <span>Open</span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
