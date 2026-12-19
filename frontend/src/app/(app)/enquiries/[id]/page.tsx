
"use client";
import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, CalendarClock, Pencil, UserPlus } from "lucide-react";
import { enquiryService } from "@/services";
import { convertSchema, type ConvertValues } from "@/schemas";
import { calculateAge, cleanPayload, formatDate, formatPhone, getApiError, labelize } from "@/utils/format";
import { toast } from "@/stores/toast";
import { Button, Card, DetailRow, EmptyState, ErrorState, PageHeader, Select, Skeleton, StatusPill } from "@/components/ui/primitives";
import { Dialog } from "@/components/dialogs/dialog";
import { FormError, FormField } from "@/components/forms/fields";
import { Input, Textarea } from "@/components/ui/primitives";
import { EnquiryForm } from "@/features/enquiries/enquiry-form";
import { TrialForm } from "@/features/trials/trial-form";
import { HistoryTimeline } from "@/features/learners/history-timeline";

const STATUSES = ["new","contacted","trial_requested","trial_scheduled","trial_completed","not_interested"] as const;

function ConvertForm({ enquiryId, onDone, onCancel }: { enquiryId: string; onDone: (learnerId: string) => void; onCancel: () => void }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<ConvertValues>({
    resolver: zodResolver(convertSchema), defaultValues: { gender: "" },
  });
  const onSubmit = async (values: ConvertValues) => {
    setServerError(null);
    try {
      const learner = await enquiryService.convert(enquiryId, cleanPayload({ ...values }));
      onDone(learner.id);
    } catch (error) { setServerError(getApiError(error).detail); }
  };
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {serverError ? <FormError message={serverError} /> : null}
      <p className="text-sm text-slate-500">Personal details already on the enquiry are reused automatically. Add any learner-only details below.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Emergency contact name" htmlFor="emergency_contact_name" error={errors.emergency_contact_name?.message}>
          <Input id="emergency_contact_name" {...register("emergency_contact_name")} /></FormField>
        <FormField label="Emergency contact number" htmlFor="emergency_contact_phone" error={errors.emergency_contact_phone?.message}>
          <Input id="emergency_contact_phone" type="tel" {...register("emergency_contact_phone")} /></FormField>
        <FormField label="Gender (optional)" htmlFor="gender" error={errors.gender?.message}>
          <Select id="gender" {...register("gender")}>
            <option value="">Not provided</option><option value="female">Female</option>
            <option value="male">Male</option><option value="other">Other</option>
            <option value="prefer_not_to_say">Prefer not to say</option>
          </Select></FormField>
        <FormField label="Date of birth (if not on enquiry)" htmlFor="date_of_birth" error={errors.date_of_birth?.message}>
          <Input id="date_of_birth" type="date" {...register("date_of_birth")} /></FormField>
        <FormField label="Learner's licence number" htmlFor="learner_licence_number" error={errors.learner_licence_number?.message}>
          <Input id="learner_licence_number" {...register("learner_licence_number")} /></FormField>
        <FormField label="Previous driving experience" htmlFor="previous_experience" error={errors.previous_experience?.message}>
          <Textarea id="previous_experience" rows={2} {...register("previous_experience")} /></FormField>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={isSubmitting}><UserPlus className="h-4 w-4" /> Convert to learner</Button>
      </div>
    </form>
  );
}

export default function EnquiryDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const queryClient = useQueryClient();
  const [editOpen, setEditOpen] = useState(false);
  const [convertOpen, setConvertOpen] = useState(false);
  const [trialOpen, setTrialOpen] = useState(false);
  const query = useQuery({ queryKey: ["enquiry", id], queryFn: () => enquiryService.get(id) });
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["enquiry", id] });
    queryClient.invalidateQueries({ queryKey: ["enquiries"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
  };
  const statusMutation = useMutation({
    mutationFn: (status: string) => enquiryService.update(id, { status }),
    onSuccess: () => { toast.success("Enquiry status updated."); invalidate(); },
    onError: (e) => toast.error(getApiError(e).detail),
  });

  if (query.isLoading) return <div className="space-y-4" role="status" aria-label="Loading enquiry"><Skeleton className="h-9 w-64" /><Skeleton className="h-64 w-full" /></div>;
  if (query.isError || !query.data) return <Card><ErrorState message={getApiError(query.error).detail} onRetry={() => query.refetch()} /></Card>;
  const e = query.data;
  const age = calculateAge(e.date_of_birth);
  return (
    <div>
      <Link href="/enquiries" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Back to enquiries</Link>
      <PageHeader title={e.full_name} subtitle={`${e.enquiry_code} · Received ${formatDate(e.created_at)}${e.registered_by_name ? ` · Registered by ${e.registered_by_name}` : ""}`}
        action={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setEditOpen(true)}><Pencil className="h-4 w-4" /> Edit</Button>
            <Button variant="secondary" onClick={() => setTrialOpen(true)}><CalendarClock className="h-4 w-4" /> Request trial</Button>
            {e.converted_learner ? (
              <Link href={`/learners/${e.converted_learner.id}`}><Button>View learner profile</Button></Link>
            ) : (
              <Button onClick={() => setConvertOpen(true)}><UserPlus className="h-4 w-4" /> Convert to learner</Button>
            )}
          </div>
        } />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <StatusPill status={e.status} />
            {e.status !== "converted" ? (
              <label className="flex items-center gap-2 text-sm text-slate-600">Update status
                <Select aria-label="Update enquiry status" value={e.status} disabled={statusMutation.isPending}
                  onChange={(ev) => statusMutation.mutate(ev.target.value)} className="w-auto py-1.5">
                  {STATUSES.map((s) => <option key={s} value={s}>{labelize(s)}</option>)}
                </Select>
              </label>
            ) : e.converted_learner ? (
              <span className="text-sm text-slate-500">Converted to learner{" "}
                <Link href={`/learners/${e.converted_learner.id}`} className="font-medium text-amber-700 hover:underline">
                  {e.converted_learner.learner_code} — {e.converted_learner.full_name}</Link></span>
            ) : null}
          </div>
          <dl className="divide-y divide-slate-100">
            <DetailRow label="Phone" value={formatPhone(e.phone_number)} />
            <DetailRow label="Email" value={e.email} />
            <DetailRow label="Date of birth" value={e.date_of_birth ? `${formatDate(e.date_of_birth)}${age !== null ? ` (age ${age})` : ""}` : null} />
            <DetailRow label="Address" value={e.address} />
            <DetailRow label="Source" value={labelize(e.source)} />
            <DetailRow label="Interested course" value={e.interested_course?.name} />
            <DetailRow label="Preferred vehicle" value={labelize(e.preferred_vehicle_type)} />
            <DetailRow label="Pickup location" value={e.pickup_location} />
            <DetailRow label="Learner's licence" value={e.has_learner_licence ? "Yes" : "No"} />
            <DetailRow label="Preferred contact time" value={e.preferred_contact_time} />
            <DetailRow label="Additional requirements" value={e.additional_requirements} />
          </dl>
        </Card>
        <div className="space-y-6">
          <Card className="p-5">
            <h2 className="mb-3 font-semibold text-slate-900">Trial lessons</h2>
            {e.trials.length === 0 ? <EmptyState title="No trials yet" message="Request a trial lesson for this enquiry." />
              : <ul className="space-y-3">{e.trials.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-2 text-sm">
                    <span>{t.trial_code} · {formatDate(t.preferred_date)}{t.preferred_time ? ` ${t.preferred_time}` : ""}</span>
                    <StatusPill status={t.status} />
                  </li>))}</ul>}
          </Card>
          <Card className="p-5">
            <h2 className="mb-4 font-semibold text-slate-900">History</h2>
            <HistoryTimeline history={e.history ?? []} />
          </Card>
        </div>
      </div>
      <Dialog open={editOpen} title="Edit enquiry" onClose={() => setEditOpen(false)} wide>
        <EnquiryForm initial={e} onCancel={() => setEditOpen(false)}
          onSuccess={() => { setEditOpen(false); toast.success("Enquiry updated."); invalidate(); }} />
      </Dialog>
      <Dialog open={convertOpen} title="Convert to learner" onClose={() => setConvertOpen(false)} wide>
        <ConvertForm enquiryId={id} onCancel={() => setConvertOpen(false)}
          onDone={(learnerId) => { setConvertOpen(false); toast.success("Enquiry converted to learner."); invalidate(); router.push(`/learners/${learnerId}`); }} />
      </Dialog>
      <Dialog open={trialOpen} title="Request trial lesson" onClose={() => setTrialOpen(false)} wide>
        <TrialForm presetEnquiryId={id} presetName={e.full_name} presetPhone={e.phone_number}
          onCancel={() => setTrialOpen(false)}
          onSuccess={() => { setTrialOpen(false); toast.success("Trial request recorded."); invalidate(); }} />
      </Dialog>
    </div>
  );
}
