
"use client";
import type { HistoryEntry } from "@/types";
import { formatDateTime, labelize } from "@/utils/format";
import { EmptyState } from "@/components/ui/primitives";

export function HistoryTimeline({ history }: { history: HistoryEntry[] }) {
  if (!history || history.length === 0) return <EmptyState title="No history yet" message="Actions on this record will appear here." />;
  return (
    <ol className="space-y-4">
      {history.map((entry) => (
        <li key={entry.id} className="relative border-l-2 border-slate-200 pl-4">
          <span className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-amber-500" aria-hidden />
          <p className="text-sm text-slate-800">{entry.summary ?? labelize(entry.action ?? "Update")}</p>
          <p className="text-xs text-slate-400">{formatDateTime(entry.created_at)}{entry.actor_name ? ` · ${entry.actor_name}` : ""}</p>
        </li>
      ))}
    </ol>
  );
}
