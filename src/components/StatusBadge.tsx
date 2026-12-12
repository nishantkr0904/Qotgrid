import { STATUS_META, type RfqStatusValue } from "@/lib/rfq-types";

export function StatusBadge({ status }: { status: RfqStatusValue }) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.pillClass}`}
    >
      <span className={`size-1.5 rounded-full ${meta.dotClass}`} aria-hidden="true" />
      {meta.label}
    </span>
  );
}
