"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCheck, Pencil, RefreshCw } from "lucide-react";
import { notificationService } from "@/services/scheduling";
import { useNotifications } from "@/hooks/scheduling";
import { useAuthStore, isAdminRole } from "@/stores/auth";
import { toast } from "@/stores/toast";
import { notificationStatus, notificationType, type AppNotification, type NotificationTemplate } from "@/types/scheduling";
import { formatKolkata } from "@/utils/scheduling";
import { getApiError, labelize } from "@/utils/format";
import { Button, Card, EmptyState, ErrorState, Input, PageHeader, StatusPill, TableSkeleton, Textarea } from "@/components/ui/primitives";
import { DataTable, FilterBar, FilterSelect, Pagination } from "@/components/tables/data-table";
import { Dialog } from "@/components/dialogs/dialog";
import { FormField } from "@/components/forms/fields";

const CHANNELS = ["in_app", "email", "whatsapp", "sms"];
const STATUSES = ["scheduled", "pending", "sent", "failed", "cancelled", "mock_not_sent", "read"];

function TemplateEditor({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ["notification-templates"], queryFn: () => notificationService.templates() });
  const [drafts, setDrafts] = useState<Record<string, NotificationTemplate>>({});
  const save = useMutation({
    mutationFn: () => notificationService.updateTemplates(Object.values(drafts)),
    onSuccess: () => {
      toast.success("Notification templates saved.");
      queryClient.invalidateQueries({ queryKey: ["notification-templates"] });
      onClose();
    },
    onError: (e) => toast.error(getApiError(e).detail),
  });
  const templates = (query.data ?? []).map((t) => drafts[`${t.template_key}:${t.channel}`] ?? t);
  const update = (t: NotificationTemplate, patch: Partial<NotificationTemplate>) =>
    setDrafts((prev) => ({ ...prev, [`${t.template_key}:${t.channel}`]: { ...t, ...patch } }));
  if (query.isLoading) return <p role="status" className="text-sm text-slate-500">Loading templates…</p>;
  if (query.isError) return <ErrorState message={getApiError(query.error).detail} onRetry={() => query.refetch()} />;
  if (templates.length === 0) return <EmptyState title="No templates returned by the server" message="Templates appear here once the backend seeds them." />;
  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-600">
        Placeholders like {"{{learner_name}}"}, {"{{lesson_time}}"} are filled by the server.
        External channels are not delivered until providers are configured — those messages stay labelled “Mock — not sent”.
      </p>
      {templates.map((t) => {
        const key = `${t.template_key}:${t.channel}`;
        return (
          <fieldset key={key} className="rounded-lg border border-slate-200 p-3">
            <legend className="px-1 text-sm font-medium text-slate-800">{labelize(t.template_key)} · {labelize(t.channel)}</legend>
            <div className="space-y-3">
              <FormField label="Subject / title" htmlFor={`tpl_subject_${key}`}>
                <Input id={`tpl_subject_${key}`} value={t.subject ?? t.subject_template ?? t.title ?? ""}
                  onChange={(e) => update(t, { subject: e.target.value })} /></FormField>
              <FormField label="Message body" htmlFor={`tpl_body_${key}`}>
                <Textarea id={`tpl_body_${key}`} rows={3} value={t.body ?? t.body_template ?? ""}
                  onChange={(e) => update(t, { body: e.target.value })} /></FormField>
            </div>
          </fieldset>
        );
      })}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>Cancel</Button>
        <Button loading={save.isPending} disabled={Object.keys(drafts).length === 0} onClick={() => save.mutate()}>
          Save templates
        </Button>
      </div>
    </div>
  );
}

export default function NotificationsPage() {
  const user = useAuthStore((s) => s.user);
  const staff = isAdminRole(user?.role);
  const queryClient = useQueryClient();
  const [status, setStatus] = useState("");
  const [channel, setChannel] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [templatesOpen, setTemplatesOpen] = useState(false);

  const query = useNotifications({
    status: status || undefined, channel: channel || undefined,
    type: type || undefined, template_key: type || undefined, page, page_size: 20,
  });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["notifications"] });
  const markRead = useMutation({
    mutationFn: (id: string) => notificationService.markRead(id),
    onSuccess: () => { toast.success("Marked as read."); invalidate(); },
    onError: (e) => toast.error(getApiError(e).detail),
  });
  const retry = useMutation({
    mutationFn: (id: string) => notificationService.retry(id),
    onSuccess: () => { toast.success("Retry queued. External delivery is not active, so it may remain mock/not sent."); invalidate(); },
    onError: (e) => toast.error(getApiError(e).detail),
  });

  return (
    <div>
      <PageHeader title="Notifications"
        subtitle={staff ? "Lesson reminders and booking updates for learners and instructors" : "Your lesson reminders and booking updates"}
        action={staff ? (
          <Button variant="secondary" onClick={() => setTemplatesOpen(true)}><Pencil className="h-4 w-4" /> Edit templates</Button>
        ) : undefined} />
      <div role="status" className="mb-4 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>External delivery (email / WhatsApp / SMS) is <strong>not active</strong> yet. Messages on those channels are recorded as
          “Mock — not sent” and are not delivered. In-app notifications work normally.</span>
      </div>
      <Card>
        <FilterBar>
          <FilterSelect label="Filter by status" value={status} onChange={(v) => { setStatus(v); setPage(1); }}
            options={[{ value: "", label: "All statuses" }, ...STATUSES.map((s) => ({ value: s, label: labelize(s) }))]} />
          <FilterSelect label="Filter by channel" value={channel} onChange={(v) => { setChannel(v); setPage(1); }}
            options={[{ value: "", label: "All channels" }, ...CHANNELS.map((c) => ({ value: c, label: labelize(c) }))]} />
          <FilterSelect label="Filter by type" value={type} onChange={(v) => { setType(v); setPage(1); }}
            options={[{ value: "", label: "All types" },
              ...["booking_created", "booking_confirmed", "booking_rescheduled", "booking_cancelled", "lesson_reminder", "cancellation_requested"]
                .map((t) => ({ value: t, label: labelize(t) }))]} />
        </FilterBar>
        {query.isLoading ? <TableSkeleton />
          : query.isError ? <ErrorState message={getApiError(query.error).detail} onRetry={() => query.refetch()} />
          : !query.data || query.data.items.length === 0 ? (
            <EmptyState title="No notifications" message="Booking confirmations and lesson reminders will appear here." />
          ) : (
            <>
              <DataTable<AppNotification> rows={query.data.items} columns={[
                { key: "message", header: "Message", render: (n) => (
                  <span className="font-medium text-slate-900">{n.title ?? n.subject ?? labelize(notificationType(n))}
                    <span className="block max-w-md whitespace-normal text-xs font-normal text-slate-500">{n.body ?? n.message ?? ""}</span>
                    {(n.learner_name ?? n.recipient_name ?? n.recipient) ? (
                      <span className="block text-xs font-normal text-slate-400">To: {n.learner_name ?? n.recipient_name ?? n.recipient}</span>
                    ) : null}
                  </span>) },
                { key: "type", header: "Type", render: (n) => labelize(notificationType(n)) },
                { key: "channel", header: "Channel", render: (n) => labelize(n.channel) },
                { key: "status", header: "Status", render: (n) => (
                  <span><StatusPill status={notificationStatus(n)} />
                    {notificationStatus(n) === "mock_not_sent" ? <span className="block text-xs text-slate-400">External delivery not active</span> : null}
                    {(n.error ?? n.error_message ?? n.failure_reason) ? <span className="block text-xs text-red-600">{n.error ?? n.error_message ?? n.failure_reason}</span> : null}
                  </span>) },
                { key: "when", header: "When (IST)", render: (n) => formatKolkata(n.sent_at ?? n.scheduled_at ?? n.scheduled_for ?? n.send_at ?? n.created_at) },
                { key: "actions", header: "Actions", render: (n) => (
                  <span className="flex flex-wrap gap-1">
                    {notificationStatus(n) !== "read" ? (
                      <Button variant="ghost" className="px-2 py-1" loading={markRead.isPending}
                        aria-label="Mark notification as read" onClick={() => markRead.mutate(n.id)}>
                        <CheckCheck className="h-4 w-4" /> Mark read
                      </Button>
                    ) : null}
                    {["failed", "mock_not_sent"].includes(notificationStatus(n)) ? (
                      <Button variant="ghost" className="px-2 py-1" loading={retry.isPending}
                        aria-label="Retry notification" onClick={() => retry.mutate(n.id)}>
                        <RefreshCw className="h-4 w-4" /> Retry
                      </Button>
                    ) : null}
                  </span>) },
              ]} />
              <Pagination page={page} pageSize={20} total={query.data.total} onPageChange={setPage} />
            </>
          )}
      </Card>
      <Dialog open={templatesOpen} title="Notification templates" onClose={() => setTemplatesOpen(false)} wide>
        <TemplateEditor onClose={() => setTemplatesOpen(false)} />
      </Dialog>
    </div>
  );
}
