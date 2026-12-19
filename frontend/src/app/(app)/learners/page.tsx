
"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { learnerService } from "@/services";
import { useCourses } from "@/hooks/queries";
import { useDebounced } from "@/hooks/useDebounced";
import { formatDate, formatPhone, getApiError, labelize } from "@/utils/format";
import type { Learner } from "@/types";
import { toast } from "@/stores/toast";
import { Button, Card, EmptyState, ErrorState, PageHeader, StatusPill, TableSkeleton } from "@/components/ui/primitives";
import { DataTable, FilterBar, FilterSelect, Pagination, SearchInput } from "@/components/tables/data-table";
import { Dialog } from "@/components/dialogs/dialog";
import { LearnerForm } from "@/features/learners/learner-form";

const PAGE_SIZE = 20;
function LearnersContent() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const courses = useCourses();
  const [search, setSearch] = useState("");
  const debounced = useDebounced(search);
  const [status, setStatus] = useState(searchParams.get("status") ?? "");
  const [courseId, setCourseId] = useState("");
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);
  const query = useQuery({
    queryKey: ["learners", { search: debounced, status, courseId, page }],
    queryFn: () => learnerService.list({ search: debounced, status, course_id: courseId, page, page_size: PAGE_SIZE }),
  });
  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setPage(1); };
  return (
    <div>
      <PageHeader title="Learners" subtitle="Central profile for every registered learner"
        action={<Button onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add learner</Button>} />
      <Card>
        <FilterBar>
          <SearchInput label="Search learners" placeholder="Search by name, phone or learner ID…" value={search} onChange={resetPage(setSearch)} />
          <FilterSelect label="Filter by status" value={status} onChange={resetPage(setStatus)} options={[
            { value: "", label: "All statuses" },
            ...["registered","awaiting_documents","enrollment_pending","active","on_hold","completed","cancelled"]
              .map((s) => ({ value: s, label: labelize(s) })),
          ]} />
          <FilterSelect label="Filter by course" value={courseId} onChange={resetPage(setCourseId)} options={[
            { value: "", label: "All courses" },
            ...(courses.data ?? []).map((c) => ({ value: c.id, label: c.name })),
          ]} />
        </FilterBar>
        {query.isLoading ? <TableSkeleton />
          : query.isError ? <ErrorState message={getApiError(query.error).detail} onRetry={() => query.refetch()} />
          : !query.data || query.data.items.length === 0 ? (
            <EmptyState title="No learners found" message="Try adjusting your search or filters, or add a new learner."
              action={<Button onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add learner</Button>} />
          ) : (
            <>
              <DataTable<Learner> rows={query.data.items} columns={[
                { key: "name", header: "Learner", render: (l) => <Link href={`/learners/${l.id}`} className="font-medium text-slate-900 hover:underline">{l.full_name}<span className="block text-xs font-normal text-slate-400">{l.learner_code}</span></Link> },
                { key: "phone", header: "Phone", render: (l) => formatPhone(l.phone_number) },
                { key: "age", header: "Age", render: (l) => l.age ?? "—" },
                { key: "vehicle", header: "Vehicle", render: (l) => labelize(l.preferred_vehicle_type) },
                { key: "status", header: "Status", render: (l) => <StatusPill status={l.status} /> },
                { key: "date", header: "Registered", render: (l) => formatDate(l.registration_date ?? l.created_at) },
              ]} />
              <Pagination page={page} pageSize={PAGE_SIZE} total={query.data.total} onPageChange={setPage} />
            </>
          )}
      </Card>
      <Dialog open={addOpen} title="Add learner" onClose={() => setAddOpen(false)} wide>
        <LearnerForm onCancel={() => setAddOpen(false)} onSuccess={() => {
          setAddOpen(false); toast.success("Learner added.");
          queryClient.invalidateQueries({ queryKey: ["learners"] });
          queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
        }} />
      </Dialog>
    </div>
  );
}
export default function LearnersPage() {
  return <Suspense fallback={<TableSkeleton />}><LearnersContent /></Suspense>;
}
