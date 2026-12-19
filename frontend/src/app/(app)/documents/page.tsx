
"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { documentService } from "@/services";
import { useDebounced } from "@/hooks/useDebounced";
import { formatBytes, formatDate, getApiError, labelize } from "@/utils/format";
import type { LearnerDocument } from "@/types";
import { Card, EmptyState, ErrorState, PageHeader, StatusPill, TableSkeleton } from "@/components/ui/primitives";
import { DataTable, FilterBar, FilterSelect, Pagination, SearchInput } from "@/components/tables/data-table";
import { DocumentActions } from "@/features/documents/document-actions";

const PAGE_SIZE = 20;
function DocumentsContent() {
  const [search, setSearch] = useState("");
  const debounced = useDebounced(search);
  const [verification, setVerification] = useState("");
  const [docType, setDocType] = useState("");
  const [page, setPage] = useState(1);
  const query = useQuery({
    queryKey: ["documents", { search: debounced, verification, docType, page }],
    queryFn: () => documentService.listAll({ search: debounced, verification_status: verification, document_type: docType, page, page_size: PAGE_SIZE }),
  });
  const resetPage = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setPage(1); };
  return (
    <div>
      <PageHeader title="Documents" subtitle="Learner documents and verification across the school" />
      <Card>
        <FilterBar>
          <SearchInput label="Search documents" placeholder="Search by learner or file name…" value={search} onChange={resetPage(setSearch)} />
          <FilterSelect label="Filter by verification status" value={verification} onChange={resetPage(setVerification)} options={[
            { value: "", label: "All verification statuses" },
            ...["not_uploaded","uploaded","under_review","verified","rejected","reupload_required"].map((s) => ({ value: s, label: labelize(s) })),
          ]} />
          <FilterSelect label="Filter by document type" value={docType} onChange={resetPage(setDocType)} options={[
            { value: "", label: "All document types" },
            ...["government_id","address_proof","photograph","other"].map((s) => ({ value: s, label: labelize(s) })),
          ]} />
        </FilterBar>
        {query.isLoading ? <TableSkeleton />
          : query.isError ? <ErrorState message={getApiError(query.error).detail} onRetry={() => query.refetch()} />
          : !query.data || query.data.items.length === 0 ? (
            <EmptyState title="No documents found" message="Documents uploaded from learner profiles will appear here for verification." />
          ) : (
            <>
              <DataTable<LearnerDocument> rows={query.data.items} columns={[
                { key: "learner", header: "Learner", render: (d) => d.learner ? <Link href={`/learners/${d.learner.id}`} className="font-medium text-slate-900 hover:underline">{d.learner.full_name}<span className="block text-xs font-normal text-slate-400">{d.learner.learner_code}</span></Link> : "—" },
                { key: "type", header: "Document", render: (d) => <span>{labelize(d.document_type)}<span className="block text-xs text-slate-400">{d.original_filename} · {formatBytes(d.size_bytes)}</span></span> },
                { key: "status", header: "Verification", render: (d) => <span><StatusPill status={d.verification_status} />{d.review_notes ? <span className="block text-xs text-slate-400">{d.review_notes}</span> : null}</span> },
                { key: "uploaded", header: "Uploaded", render: (d) => <span>{formatDate(d.created_at)}{d.uploaded_by_name ? <span className="block text-xs text-slate-400">by {d.uploaded_by_name}</span> : null}</span> },
                { key: "actions", header: "Actions", render: (d) => <DocumentActions doc={d} canManage invalidateKeys={[["documents"], ["learner", d.learner_id]]} /> },
              ]} />
              <Pagination page={page} pageSize={PAGE_SIZE} total={query.data.total} onPageChange={setPage} />
            </>
          )}
      </Card>
    </div>
  );
}
export default function DocumentsPage() {
  return <Suspense fallback={<TableSkeleton />}><DocumentsContent /></Suspense>;
}
