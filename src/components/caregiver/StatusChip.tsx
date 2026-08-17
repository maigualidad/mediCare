import { STATUS_META } from "@/lib/display";
import type { DoseStatus } from "@/lib/types";

export function StatusChip({
  status,
  width = 110,
}: {
  status: DoseStatus;
  width?: number;
}) {
  const meta = STATUS_META[status];
  return (
    <div
      className="whitespace-nowrap rounded-xs px-[12px] py-[8px] text-center text-[12.5px] font-semibold"
      style={{ width, background: meta.bg, color: meta.color }}
    >
      {meta.label}
    </div>
  );
}
