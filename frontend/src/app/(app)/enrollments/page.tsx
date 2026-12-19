
"use client";
import { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { enrollmentService } from "@/services";
import { useDebounced } from "@/hooks/useDebounced";
import { useAuthStore, isAdminRole } from "@/stores/auth";
import { formatDate, formatPaise, getApiError, labelize } from "@/utils/format";
import type { Enrollment } from "@/types";
import { toast } from "@/stores/toast";
import { Button, Card, EmptyState, ErrorState, PageHeader, StatusPill, TableSkeleton } from "@/components/ui/primitives";
import { DataTable, FilterBar, FilterSelect, Pagination, SearchInput } from "@/components/tables/data-table";
import { Dialog } from "@/components/dialogs/dialog";
import { EnrollmentForm } from "@/features/enrollment/enrollment-form";

const PAGE_SIZE = 20;
export default function EnrollmentsPage() {
  const user = useAuthStore((s) => s.user);
  const canManage = isAdminRole(user?.role);
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const debounced = useDebounced(search);
  const [status, setStatus] = useState("");
  const [payment, setPayment] = useState("");
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);
  const query = useQuery({
    queryKey: ["enrollments", { search: debounced, status, payment, page }],
    queryFn: () => enrollmentService.list({ search: debounced, status, payment_status: payment, page, page_size: PAGE_SIZE }),
  });
  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setPage(1); };
  return (
    <div>
      <PageHeader title={canManage ? "Enrollments" : "My Enrollments"} subtitle="Course enrollments, fees and signed forms"
        action={canManage ? <Button onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> New enrollment</Button> : undefined} />
      <Card>
        <FilterBar>
          <SearchInput label="Search enrollments" placeholder="Search by learner or enrollment ID…" value={search} onChange={resetPage(setSearch)} />
          <FilterSelect label="Filter by enrollment status" value={status} onChange={resetPage(setStatus)} options={[
            { value: "", label: "All statuses" },
            ...["draft","pending_documents","pending_signature","confirmed","cancelled"].map((s) => ({ value: s, label: labelize(s) })),
          ]} />
          <FilterSelect label="Filter by payment status" value={payment} onChange={resetPage(setPayment)} options={[
            { value: "", label: "All payments" },
            ...["unpaid","partially_paid","paid"].map((s) => ({ value: s, label: labelize(s) })),
          ]} />
        </FilterBar>
        {query.isLoading ? <TableSkeleton />
          : query.isError ? <ErrorState message={getApiError(query.error).detail} onRetry={() => query.refetch()} />
          : !query.data || query.data.items.length === 0 ? (
            <EmptyState title="No enrollments found" message="Enroll a learner in a course to create the first enrollment."
              action={canManage ? <Button onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> New enrollment</Button> : undefined} />
          ) : (
            <>
              <DataTable<Enrollment> rows={query.data.items} columns={[
                { key: "code", header: "Enrollment", render: (en) => <Link href={`/enrollments/${en.id}`} className="font-medium text-slate-900 hover:underline">{en.enrollment_code}<span className="block text-xs font-normal text-slate-400">{formatDate(en.enrollment_date ?? en.created_at)}</span></Link> },
                { key: "learner", header: "Learner", render: (en) => en.learner ? <Link href={`/learners/${en.learner.id}`} className="hover:underline">{en.learner.full_name}<span className="block text-xs text-slate-400">{en.learner.learner_code}</span></Link> : "—" },
                { key: "course", header: "Course", render: (en) => en.course?.name ?? "—" },
                { key: "fee", header: "Final fee", render: (en) => formatPaise(en.final_fee_paise) },
                { key: "payment", header: "Payment", render: (en) => <StatusPill status={en.payment_status} /> },
                { key: "status", header: "Status", render: (en) => <StatusPill status={en.status} /> },
                { key: "signed", header: "Form signed", render: (en) => en.terms_accepted ? "Yes" : "No" },
              ]} />
              <Pagination page={page} pageSize={PAGE_SIZE} total={query.data.total} onPageChange={setPage} />
            </>
          )}
      </Card>
      <Dialog open={addOpen} title="New enrollment" onClose={() => setAddOpen(false)} wide>
        <EnrollmentForm onCancel={() => setAddOpen(false)} onSuccess={(enrollment) => {
          setAddOpen(false); toast.success(`Enrollment ${enrollment.enrollment_code} created.`);
          queryClient.invalidateQueries({ queryKey: ["enrollments"] });
          queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
        }} />
      </Dialog>
    </div>
  );
}
