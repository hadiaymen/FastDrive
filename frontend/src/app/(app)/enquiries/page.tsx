
"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { enquiryService } from "@/services";
import { useCourses } from "@/hooks/queries";
import { useDebounced } from "@/hooks/useDebounced";
import { formatDate, formatPhone, getApiError, labelize } from "@/utils/format";
import type { Enquiry } from "@/types";
import { toast } from "@/stores/toast";
import { Button, Card, EmptyState, ErrorState, PageHeader, StatusPill, TableSkeleton } from "@/components/ui/primitives";
import { DataTable, FilterBar, FilterSelect, Pagination, SearchInput } from "@/components/tables/data-table";
import { Dialog } from "@/components/dialogs/dialog";
import { EnquiryForm } from "@/features/enquiries/enquiry-form";

const PAGE_SIZE = 20;
function EnquiriesContent() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const courses = useCourses();
  const [search, setSearch] = useState("");
  const debounced = useDebounced(search);
  const [status, setStatus] = useState(searchParams.get("status") ?? "");
  const [source, setSource] = useState("");
  const [courseId, setCourseId] = useState("");
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);

  const query = useQuery({
    queryKey: ["enquiries", { search: debounced, status, source, courseId, page }],
    queryFn: () => enquiryService.list({ search: debounced, status, source, course_id: courseId, page, page_size: PAGE_SIZE }),
  });
  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setPage(1); };

  return (
    <div>
      <PageHeader title="Enquiries" subtitle="Every potential learner who contacts the school"
        action={<Button onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add enquiry</Button>} />
      <Card>
        <FilterBar>
          <SearchInput label="Search enquiries" placeholder="Search by name or phone…" value={search} onChange={resetPage(setSearch)} />
          <FilterSelect label="Filter by status" value={status} onChange={resetPage(setStatus)} options={[
            { value: "", label: "All statuses" },
            ...["new","contacted","trial_requested","trial_scheduled","trial_completed","converted","not_interested"]
              .map((s) => ({ value: s, label: labelize(s) })),
          ]} />
          <FilterSelect label="Filter by source" value={source} onChange={resetPage(setSource)} options={[
            { value: "", label: "All sources" },
            ...["phone","walk_in","whatsapp","other"].map((s) => ({ value: s, label: labelize(s) })),
          ]} />
          <FilterSelect label="Filter by course" value={courseId} onChange={resetPage(setCourseId)} options={[
            { value: "", label: "All courses" },
            ...(courses.data ?? []).map((c) => ({ value: c.id, label: c.name })),
          ]} />
        </FilterBar>
        {query.isLoading ? <TableSkeleton />
          : query.isError ? <ErrorState message={getApiError(query.error).detail} onRetry={() => query.refetch()} />
          : !query.data || query.data.items.length === 0 ? (
            <EmptyState title="No enquiries found" message="Try adjusting your search or filters, or add a new enquiry."
              action={<Button onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add enquiry</Button>} />
          ) : (
            <>
              <DataTable<Enquiry> rows={query.data.items} columns={[
                { key: "name", header: "Name", render: (e) => <Link href={`/enquiries/${e.id}`} className="font-medium text-slate-900 hover:underline">{e.full_name}<span className="block text-xs font-normal text-slate-400">{e.enquiry_code}</span></Link> },
                { key: "phone", header: "Phone", render: (e) => formatPhone(e.phone_number) },
                { key: "source", header: "Source", render: (e) => labelize(e.source) },
                { key: "course", header: "Interested course", render: (e) => e.interested_course?.name ?? "—" },
                { key: "vehicle", header: "Vehicle", render: (e) => labelize(e.preferred_vehicle_type) },
                { key: "status", header: "Status", render: (e) => <StatusPill status={e.status} /> },
                { key: "date", header: "Received", render: (e) => formatDate(e.created_at) },
              ]} />
              <Pagination page={page} pageSize={PAGE_SIZE} total={query.data.total} onPageChange={setPage} />
            </>
          )}
      </Card>
      <Dialog open={addOpen} title="Add enquiry" onClose={() => setAddOpen(false)} wide>
        <EnquiryForm onCancel={() => setAddOpen(false)} onSuccess={() => {
          setAddOpen(false); toast.success("Enquiry added.");
          queryClient.invalidateQueries({ queryKey: ["enquiries"] });
          queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
        }} />
      </Dialog>
    </div>
  );
}
export default function EnquiriesPage() {
  return <Suspense fallback={<TableSkeleton />}><EnquiriesContent /></Suspense>;
}
