
"use client";
import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, FileSignature, GraduationCap, Pencil } from "lucide-react";
import { learnerService } from "@/services";
import { useAuthStore, isAdminRole } from "@/stores/auth";
import { formatBytes, formatDate, formatPaise, formatPhone, getApiError, labelize } from "@/utils/format";
import { toast } from "@/stores/toast";
import { Button, Card, DetailRow, EmptyState, ErrorState, PageHeader, Skeleton, StatusPill } from "@/components/ui/primitives";
import { DataTable } from "@/components/tables/data-table";
import { Dialog } from "@/components/dialogs/dialog";
import { LearnerForm } from "@/features/learners/learner-form";
import { EnrollmentForm } from "@/features/enrollment/enrollment-form";
import { DocumentUpload } from "@/features/documents/document-upload";
import { DocumentActions } from "@/features/documents/document-actions";
import { HistoryTimeline } from "@/features/learners/history-timeline";
import { LearnerSchedulingSection } from "@/features/scheduling/learner-scheduling";
import type { Enrollment, LearnerDocument, Trial } from "@/types";

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <Card className="p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="font-semibold text-slate-900">{title}</h2>{action}
      </div>{children}
    </Card>
  );
}

export default function LearnerDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const user = useAuthStore((s) => s.user);
  const canManage = isAdminRole(user?.role);
  const queryClient = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const query = useQuery({ queryKey: ["learner", id], queryFn: () => learnerService.get(id) });
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["learner", id] });
    queryClient.invalidateQueries({ queryKey: ["learners"] });
    queryClient.invalidateQueries({ queryKey: ["documents"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
  };
  if (query.isLoading) return <div className="space-y-4" role="status" aria-label="Loading learner"><Skeleton className="h-9 w-64" /><Skeleton className="h-64 w-full" /></div>;
  if (query.isError || !query.data) return <Card><ErrorState message={getApiError(query.error).detail} onRetry={() => query.refetch()} /></Card>;
  const l = query.data;
  return (
    <div>
      {canManage ? <Link href="/learners" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Back to learners</Link> : null}
      <PageHeader title={l.full_name}
        subtitle={`${l.learner_code} · Registered ${formatDate(l.registration_date ?? l.created_at)}${l.registration_source ? ` · via ${l.registration_source}` : ""}`}
        action={(
          <div className="flex flex-wrap gap-2">
            <Link href={`/training/learners/${id}`}><Button><GraduationCap className="h-4 w-4" /> Training progress</Button></Link>
            {canManage ? (
              <>
                <Button variant="secondary" onClick={() => setEditOpen(true)}><Pencil className="h-4 w-4" /> Edit profile</Button>
                <Button onClick={() => setEnrollOpen(true)}><FileSignature className="h-4 w-4" /> Enroll in course</Button>
              </>
            ) : null}
          </div>
        )} />
      <div className="mb-6"><StatusPill status={l.status} /></div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Personal Information">
          <dl className="divide-y divide-slate-100">
            <DetailRow label="Learner ID" value={l.learner_code} />
            <DetailRow label="Date of birth" value={l.date_of_birth ? `${formatDate(l.date_of_birth)}${l.age !== null ? ` (age ${l.age})` : ""}` : null} />
            <DetailRow label="Gender" value={l.gender ? labelize(l.gender) : null} />
            <DetailRow label="Phone" value={formatPhone(l.phone_number)} />
            <DetailRow label="Email" value={l.email} />
            <DetailRow label="Address" value={l.address} />
            <DetailRow label="Emergency contact" value={l.emergency_contact_name ? `${l.emergency_contact_name}${l.emergency_contact_phone ? ` · ${formatPhone(l.emergency_contact_phone)}` : ""}` : null} />
          </dl>
        </Section>
        <Section title="Driving Information">
          <dl className="divide-y divide-slate-100">
            <DetailRow label="Preferred vehicle" value={labelize(l.preferred_vehicle_type)} />
            <DetailRow label="Learner's licence" value={l.has_learner_licence ? `Yes${l.learner_licence_number ? ` · ${l.learner_licence_number}` : ""}` : "No"} />
            <DetailRow label="Previous experience" value={l.previous_experience} />
            <DetailRow label="Pickup location" value={l.pickup_location} />
            <DetailRow label="Special requirements" value={l.special_requirements} />
            <DetailRow label="Assigned staff" value={l.assigned_staff_name} />
            <DetailRow label="Linked enquiry" value={l.enquiry ? (
              <Link href={`/enquiries/${l.enquiry.id}`} className="font-medium text-amber-700 hover:underline">{l.enquiry.enquiry_code}</Link>) : null} />
          </dl>
        </Section>
        <Section title="Enrollment Details" action={canManage ? <Button variant="secondary" onClick={() => setEnrollOpen(true)}>New enrollment</Button> : undefined}>
          {l.enrollments.length === 0 ? <EmptyState title="No enrollments yet" message="Enroll this learner in a course to get started." />
            : <DataTable<Enrollment> rows={l.enrollments} columns={[
                { key: "code", header: "Enrollment", render: (en) => <Link href={`/enrollments/${en.id}`} className="font-medium text-slate-900 hover:underline">{en.enrollment_code}<span className="block text-xs font-normal text-slate-400">{en.course?.name ?? ""}</span></Link> },
                { key: "fee", header: "Final fee", render: (en) => formatPaise(en.final_fee_paise) },
                { key: "payment", header: "Payment", render: (en) => <StatusPill status={en.payment_status} /> },
                { key: "status", header: "Status", render: (en) => <StatusPill status={en.status} /> },
              ]} />}
        </Section>
        <Section title="Documents">
          {canManage ? (
            <div className="mb-4 border-b border-slate-100 pb-4">
              <DocumentUpload learnerId={id} onUploaded={() => { toast.success("Document uploaded."); invalidate(); }} />
            </div>
          ) : null}
          {l.documents.length === 0 ? <EmptyState title="No documents uploaded" message="ID proof, address proof and photograph will appear here." />
            : <DataTable<LearnerDocument> rows={l.documents} columns={[
                { key: "type", header: "Document", render: (d) => <span className="font-medium text-slate-900">{labelize(d.document_type)}<span className="block text-xs font-normal text-slate-400">{d.original_filename} · {formatBytes(d.size_bytes)} · {formatDate(d.created_at)}</span></span> },
                { key: "status", header: "Verification", render: (d) => <span><StatusPill status={d.verification_status} />{d.review_notes ? <span className="block text-xs text-slate-400">{d.review_notes}</span> : null}</span> },
                { key: "actions", header: "Actions", render: (d) => <DocumentActions doc={d} canManage={canManage} invalidateKeys={[["learner", id], ["documents"]]} /> },
              ]} />}
        </Section>
        <Section title="Trial History">
          {l.trials.length === 0 ? <EmptyState title="No trial lessons" message="Trial requests for this learner will appear here." />
            : <DataTable<Trial> rows={l.trials} columns={[
                { key: "code", header: "Trial", render: (t) => <span className="font-medium text-slate-900">{t.trial_code}<span className="block text-xs font-normal text-slate-400">{labelize(t.vehicle_type)}</span></span> },
                { key: "when", header: "Preferred time", render: (t) => `${formatDate(t.preferred_date)}${t.preferred_time ? ` ${t.preferred_time}` : ""}` },
                { key: "status", header: "Status", render: (t) => <StatusPill status={t.status} /> },
                { key: "feedback", header: "Feedback", render: (t) => t.feedback ?? "—" },
              ]} />}
        </Section>
        <LearnerSchedulingSection learnerId={id} learnerName={l.full_name} />
        <Section title="Registration History">
          <HistoryTimeline history={l.history ?? []} />
        </Section>
      </div>
      <Dialog open={editOpen} title="Edit learner profile" onClose={() => setEditOpen(false)} wide>
        <LearnerForm initial={l} onCancel={() => setEditOpen(false)}
          onSuccess={() => { setEditOpen(false); toast.success("Learner profile updated."); invalidate(); }} />
      </Dialog>
      <Dialog open={enrollOpen} title={`Enroll ${l.full_name}`} onClose={() => setEnrollOpen(false)} wide>
        <EnrollmentForm presetLearnerId={id} onCancel={() => setEnrollOpen(false)}
          onSuccess={(enrollment) => {
            setEnrollOpen(false); toast.success(`Enrollment ${enrollment.enrollment_code} created.`); invalidate();
            queryClient.invalidateQueries({ queryKey: ["enrollments"] });
          }} />
      </Dialog>
    </div>
  );
}
