
"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, CheckCircle2, Pencil, Plus, UserX, XCircle } from "lucide-react";
import { trialService } from "@/services";
import { useDebounced } from "@/hooks/useDebounced";
import { formatDate, formatPhone, getApiError, labelize } from "@/utils/format";
import type { Trial } from "@/types";
import { toast } from "@/stores/toast";
import { Button, Card, EmptyState, ErrorState, Input, PageHeader, StatusPill, TableSkeleton } from "@/components/ui/primitives";
import { DataTable, FilterBar, FilterSelect, Pagination, SearchInput } from "@/components/tables/data-table";
import { Dialog } from "@/components/dialogs/dialog";
import { TrialForm } from "@/features/trials/trial-form";

const PAGE_SIZE = 20;
export default function TrialsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const debounced = useDebounced(search);
  const [status, setStatus] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<Trial | null>(null);
  const query = useQuery({
    queryKey: ["trials", { search: debounced, status, dateFrom, dateTo, page }],
    queryFn: () => trialService.list({ search: debounced, status, date_from: dateFrom, date_to: dateTo, page, page_size: PAGE_SIZE }),
  });
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["trials"] });
    queryClient.invalidateQueries({ queryKey: ["enquiries"] });
  };
  const statusMutation = useMutation({
    mutationFn: ({ id, status: s }: { id: string; status: string }) => trialService.update(id, { status: s }),
    onSuccess: () => { toast.success("Trial updated."); invalidate(); },
    onError: (e) => toast.error(getApiError(e).detail),
  });
  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setPage(1); };
  return (
    <div>
      <PageHeader title="Trial Lessons" subtitle="Requested / preferred trial times — staff confirm instructor and vehicle availability separately"
        action={<Button onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Request trial</Button>} />
      <Card>
        <FilterBar>
          <SearchInput label="Search trials" placeholder="Search by prospect name or phone…" value={search} onChange={resetPage(setSearch)} />
          <FilterSelect label="Filter by status" value={status} onChange={resetPage(setStatus)} options={[
            { value: "", label: "All statuses" },
            ...["requested","scheduled","completed","cancelled","no_show"].map((s) => ({ value: s, label: labelize(s) })),
          ]} />
          <label className="flex items-center gap-2 text-sm text-slate-500">From
            <Input aria-label="Preferred date from" type="date" value={dateFrom} onChange={(e) => resetPage(setDateFrom)(e.target.value)} className="w-auto" /></label>
          <label className="flex items-center gap-2 text-sm text-slate-500">To
            <Input aria-label="Preferred date to" type="date" value={dateTo} onChange={(e) => resetPage(setDateTo)(e.target.value)} className="w-auto" /></label>
        </FilterBar>
        {query.isLoading ? <TableSkeleton />
          : query.isError ? <ErrorState message={getApiError(query.error).detail} onRetry={() => query.refetch()} />
          : !query.data || query.data.items.length === 0 ? (
            <EmptyState title="No trial lessons found" message="Record a trial request with the prospect's preferred date and time."
              action={<Button onClick={() => setAddOpen(true)}><CalendarClock className="h-4 w-4" /> Request trial</Button>} />
          ) : (
            <>
              <DataTable<Trial> rows={query.data.items} columns={[
                { key: "prospect", header: "Prospect", render: (t) => <span className="font-medium text-slate-900">{t.prospect_name}<span className="block text-xs font-normal text-slate-400">{t.trial_code}{t.phone_number ? ` · ${formatPhone(t.phone_number)}` : ""}</span></span> },
                { key: "vehicle", header: "Vehicle", render: (t) => labelize(t.vehicle_type) },
                { key: "when", header: "Preferred time", render: (t) => `${formatDate(t.preferred_date)}${t.preferred_time ? ` ${t.preferred_time}` : ""}` },
                { key: "pickup", header: "Pickup", render: (t) => t.pickup_location ?? "—" },
                { key: "status", header: "Status", render: (t) => <span><StatusPill status={t.status} />{t.learner_interest !== null ? <span className="block text-xs text-slate-400">{t.learner_interest ? "Interested" : "Not interested"}</span> : null}</span> },
                { key: "actions", header: "Actions", render: (t) => (
                  <span className="flex flex-wrap gap-1">
                    <Button variant="ghost" className="px-2 py-1" onClick={() => setEditing(t)} aria-label={`Edit trial ${t.trial_code}`}><Pencil className="h-4 w-4" /> Edit</Button>
                    {t.status !== "completed" ? <Button variant="ghost" className="px-2 py-1 text-emerald-700" loading={statusMutation.isPending} onClick={() => statusMutation.mutate({ id: t.id, status: "completed" })}><CheckCircle2 className="h-4 w-4" /> Completed</Button> : null}
                    {t.status !== "cancelled" ? <Button variant="ghost" className="px-2 py-1 text-red-700" loading={statusMutation.isPending} onClick={() => statusMutation.mutate({ id: t.id, status: "cancelled" })}><XCircle className="h-4 w-4" /> Cancel</Button> : null}
                    {t.status !== "no_show" ? <Button variant="ghost" className="px-2 py-1 text-orange-700" loading={statusMutation.isPending} onClick={() => statusMutation.mutate({ id: t.id, status: "no_show" })}><UserX className="h-4 w-4" /> No show</Button> : null}
                  </span>) },
              ]} />
              <Pagination page={page} pageSize={PAGE_SIZE} total={query.data.total} onPageChange={setPage} />
            </>
          )}
      </Card>
      <Dialog open={addOpen} title="Request trial lesson" onClose={() => setAddOpen(false)} wide>
        <TrialForm onCancel={() => setAddOpen(false)}
          onSuccess={() => { setAddOpen(false); toast.success("Trial request recorded."); invalidate(); }} />
      </Dialog>
      <Dialog open={Boolean(editing)} title={editing ? `Edit trial ${editing.trial_code}` : "Edit trial"} onClose={() => setEditing(null)} wide>
        {editing ? <TrialForm initial={editing} onCancel={() => setEditing(null)}
          onSuccess={() => { setEditing(null); toast.success("Trial updated."); invalidate(); }} /> : null}
      </Dialog>
    </div>
  );
}
