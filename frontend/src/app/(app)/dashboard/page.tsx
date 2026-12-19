
"use client";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, FileCheck2, FileSignature, MessageSquareText, Sparkles, UserCheck, Users } from "lucide-react";
import { dashboardService } from "@/services";
import { useAuthStore, isAdminRole } from "@/stores/auth";
import { formatDate, formatPhone, getApiError } from "@/utils/format";
import { Button, Card, EmptyState, ErrorState, PageHeader, Skeleton, StatusPill } from "@/components/ui/primitives";
import { DataTable } from "@/components/tables/data-table";
import type { Enquiry, Learner } from "@/types";

export default function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const admin = isAdminRole(user?.role);
  const stats = useQuery({ queryKey: ["dashboard-stats"], queryFn: () => dashboardService.stats(), enabled: admin });

  if (user?.role === "instructor") {
    return (
      <div>
        <PageHeader title="Overview" subtitle={`Welcome, ${user.full_name}`} />
        <Card className="p-6">
          <h2 className="font-semibold text-slate-900">Your lessons</h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            See your assigned lessons on the schedule, mark lessons completed or no-show, request
            cancellations, and manage leave requests from your instructor record. Learner administration
            stays with office staff.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/scheduling"><Button>View my schedule</Button></Link>
            <Link href="/instructors"><Button variant="secondary">My instructor record</Button></Link>
            <Link href="/courses"><Button variant="secondary">View courses</Button></Link>
          </div>
        </Card>
      </div>
    );
  }
  if (user?.role === "learner") {
    return (
      <div>
        <PageHeader title="Overview" subtitle={`Welcome, ${user.full_name}`} />
        <Card className="p-6">
          <p className="text-sm text-slate-600">View your schedule, lesson balance, profile, enrollments and documents from the menu.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/scheduling"><Button>My schedule</Button></Link>
            {user.learner_id ? <Link href={`/learners/${user.learner_id}`}><Button variant="secondary">My profile</Button></Link> : null}
            <Link href="/enrollments"><Button variant="secondary">My enrollments</Button></Link>
          </div>
        </Card>
      </div>
    );
  }
  if (user?.role === "guardian") {
    return (
      <div>
        <PageHeader title="Overview" subtitle={`Welcome, ${user.full_name}`} />
        <Card className="p-6">
          <h2 className="font-semibold text-slate-900">Your linked learners</h2>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            View training progress, lesson reports and internal practice test results for the
            learners linked to your guardian account.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/training"><Button>View training progress</Button></Link>
            <Link href="/guardians"><Button variant="secondary">My linked learners</Button></Link>
          </div>
        </Card>
      </div>
    );
  }
  const cards = stats.data ? [
    { label: "Total enquiries", value: stats.data.total_enquiries, icon: MessageSquareText, href: "/enquiries" },
    { label: "New enquiries", value: stats.data.new_enquiries, icon: Sparkles, href: "/enquiries?status=new" },
    { label: "Registered learners", value: stats.data.registered_learners, icon: Users, href: "/learners" },
    { label: "Active learners", value: stats.data.active_learners, icon: UserCheck, href: "/learners?status=active" },
    { label: "Pending enrollments", value: stats.data.pending_enrollments, icon: FileSignature, href: "/enrollments" },
    { label: "Pending documents", value: stats.data.pending_documents, icon: FileCheck2, href: "/documents" },
  ] : [];
  return (
    <div>
      <PageHeader title="Overview" subtitle="FirstGear Driving School at a glance"
        action={<Link href="/enquiries"><Button><CalendarClock className="h-4 w-4" /> Add enquiry</Button></Link>} />
      {stats.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading statistics">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-28 w-full" />)}
        </div>
      ) : stats.isError ? (
        <Card><ErrorState message={getApiError(stats.error).detail} onRetry={() => stats.refetch()} /></Card>
      ) : stats.data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map((c) => {
              const Icon = c.icon;
              return (
                <Link key={c.label} href={c.href}>
                  <Card className="flex items-center gap-4 p-5 transition hover:border-amber-300">
                    <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-amber-700"><Icon className="h-6 w-6" /></span>
                    <span><span className="block text-2xl font-bold text-slate-900">{c.value}</span>
                    <span className="block text-sm text-slate-500">{c.label}</span></span>
                  </Card>
                </Link>
              );
            })}
          </div>
          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <Card>
              <div className="flex items-center justify-between px-4 py-3">
                <h2 className="font-semibold text-slate-900">Recent registrations</h2>
                <Link href="/learners" className="text-sm font-medium text-amber-700 hover:underline">View all</Link>
              </div>
              {stats.data.recent_registrations.length === 0
                ? <EmptyState title="No learners yet" message="Registered learners will appear here." />
                : <DataTable<Learner> rows={stats.data.recent_registrations} columns={[
                    { key: "name", header: "Learner", render: (l) => <Link href={`/learners/${l.id}`} className="font-medium text-slate-900 hover:underline">{l.full_name}<span className="block text-xs font-normal text-slate-400">{l.learner_code}</span></Link> },
                    { key: "phone", header: "Phone", render: (l) => formatPhone(l.phone_number) },
                    { key: "status", header: "Status", render: (l) => <StatusPill status={l.status} /> },
                    { key: "date", header: "Registered", render: (l) => formatDate(l.registration_date ?? l.created_at) },
                  ]} />}
            </Card>
            <Card>
              <div className="flex items-center justify-between px-4 py-3">
                <h2 className="font-semibold text-slate-900">Recent enquiries</h2>
                <Link href="/enquiries" className="text-sm font-medium text-amber-700 hover:underline">View all</Link>
              </div>
              {stats.data.recent_enquiries.length === 0
                ? <EmptyState title="No enquiries yet" message="New enquiries will appear here." />
                : <DataTable<Enquiry> rows={stats.data.recent_enquiries} columns={[
                    { key: "name", header: "Name", render: (e) => <Link href={`/enquiries/${e.id}`} className="font-medium text-slate-900 hover:underline">{e.full_name}<span className="block text-xs font-normal text-slate-400">{e.enquiry_code}</span></Link> },
                    { key: "course", header: "Course", render: (e) => e.interested_course?.name ?? "—" },
                    { key: "status", header: "Status", render: (e) => <StatusPill status={e.status} /> },
                    { key: "date", header: "Received", render: (e) => formatDate(e.created_at) },
                  ]} />}
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
