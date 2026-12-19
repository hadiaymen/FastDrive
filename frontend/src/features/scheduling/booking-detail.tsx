"use client";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle, CalendarClock, CheckCircle2, Pencil, RefreshCw, UserX, XCircle } from "lucide-react";
import { availabilityService, bookingService, learnerSchedulingService } from "@/services/scheduling";
import { useInstructors, useVehicles } from "@/hooks/scheduling";
import { useAuthStore, isAdminRole } from "@/stores/auth";
import { toast } from "@/stores/toast";
import { reasonSchema, rescheduleSchema, type ReasonValues, type RescheduleValues } from "@/schemas/scheduling";
import type { Booking } from "@/types/scheduling";
import { formatBookingRange, formatKolkata, isoToKolkataLocal, kolkataLocalToISO } from "@/utils/scheduling";
import { formatPaise, getApiError, labelize } from "@/utils/format";
import { Button, DetailRow, EmptyState, ErrorState, Input, Select, Skeleton, StatusPill, Textarea } from "@/components/ui/primitives";
import { Dialog } from "@/components/dialogs/dialog";
import { FormError, FormField } from "@/components/forms/fields";
import { HistoryTimeline } from "@/features/learners/history-timeline";

type ActionKind = "cancel" | "complete" | "no_show" | "reschedule" | "edit" | null;

export function BookingDetail({ bookingId, onClose, onChanged }: {
  bookingId: string; onClose: () => void; onChanged: () => void;
}) {
  const user = useAuthStore((s) => s.user);
  const staff = isAdminRole(user?.role);
  const isInstructor = user?.role === "instructor";
  const isLearner = user?.role === "learner";
  const [action, setAction] = useState<ActionKind>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const query = useQuery({ queryKey: ["booking", bookingId], queryFn: () => bookingService.get(bookingId) });
  const history = useQuery({ queryKey: ["booking-history", bookingId], queryFn: () => bookingService.history(bookingId) });
  const booking = query.data;
  const balanceQuery = useQuery({
    queryKey: ["learner-balance", booking?.learner_id], enabled: Boolean(booking?.learner_id),
    queryFn: () => learnerSchedulingService.balance(booking!.learner_id),
  });
  const balance = (balanceQuery.data ?? []).find((b) => b.enrollment_id === booking?.enrollment_id) ?? balanceQuery.data?.[0];
  const instructors = useInstructors({ page: 1, page_size: 100 }, staff);
  const vehicles = useVehicles({ page: 1, page_size: 100 }, staff);

  const finish = (message: string) => {
    toast.success(message); setAction(null); setActionError(null);
    query.refetch(); history.refetch(); onChanged();
  };
  const fail = (e: unknown) => {
    const info = getApiError(e);
    setActionError(info.status === 409 ? `Conflict: ${info.detail}` : info.detail);
  };
  const confirmMutation = useMutation({
    mutationFn: () => bookingService.update(bookingId, { status: "confirmed" }),
    onSuccess: () => finish("Booking confirmed."), onError: fail,
  });

  if (query.isLoading) return <div role="status" aria-label="Loading booking"><Skeleton className="h-48 w-full" /></div>;
  if (query.isError || !booking) return <ErrorState message={getApiError(query.error).detail} onRetry={() => query.refetch()} />;

  const active = ["scheduled", "confirmed", "rescheduled"].includes(booking.status);
  const canConfirm = staff && booking.status === "scheduled";
  const canEdit = staff && active;
  const canReschedule = staff && active;
  const canCancel = active && (staff || isInstructor || isLearner);
  const canComplete = active && (staff || isInstructor);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill status={booking.status} />
        <StatusPill status={booking.lesson_type} />
        <span className="text-sm text-slate-500">{booking.booking_code}</span>
        {booking.cancellation_requested_at && booking.status !== "cancelled" ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
            <AlertTriangle className="h-3.5 w-3.5" /> Cancellation requested
          </span>
        ) : null}
      </div>
      <dl className="divide-y divide-slate-100">
        <DetailRow label="Learner" value={`${booking.learner_name} (${booking.learner_code})`} />
        <DetailRow label="Course" value={`${booking.course_name}${booking.enrollment_code ? ` · ${booking.enrollment_code}` : ""}`} />
        <DetailRow label="When" value={formatBookingRange(booking)} />
        <DetailRow label="Duration" value={`${booking.lesson_duration_minutes} minutes`} />
        <DetailRow label="Instructor" value={booking.instructor_name} />
        <DetailRow label="Vehicle" value={`${booking.vehicle_registration_number} · ${labelize(booking.vehicle_type)}`} />
        <DetailRow label="Pickup" value={booking.pickup_location} />
        <DetailRow label="Instructions" value={booking.special_instructions} />
        {booking.lesson_type === "extra" ? (
          <DetailRow label="Extra price" value={`${formatPaise(booking.extra_lesson_price_paise)}${booking.payment_reference ? ` · Ref ${booking.payment_reference}` : ""}`} />
        ) : null}
        <DetailRow label="Lesson balance" value={balanceQuery.isLoading ? "Loading…"
          : balance ? (balance.remaining_lessons === null
            ? `Pay-per-lesson · ${balance.completed_lessons} completed · ${balance.upcoming_lessons} upcoming`
            : `${balance.remaining_lessons} remaining · ${balance.completed_lessons} completed · ${balance.upcoming_lessons} upcoming${balance.total_lessons !== null ? ` of ${balance.total_lessons}` : ""}`)
          : "Unavailable"} />
        <DetailRow label="Reschedules" value={String(booking.reschedule_count)} />
        <DetailRow label="Created by" value={booking.created_by_name} />
        {booking.cancellation_reason ? <DetailRow label="Cancellation reason" value={booking.cancellation_reason} /> : null}
        {booking.cancellation_request_reason ? <DetailRow label="Cancellation request" value={booking.cancellation_request_reason} /> : null}
        {booking.cancelled_at ? <DetailRow label="Cancelled at" value={`${formatKolkata(booking.cancelled_at)} IST${booking.cancellation_counts_as_used ? " · counted as used lesson" : ""}`} /> : null}
      </dl>

      {actionError && !action ? <FormError message={actionError} /> : null}
      <div className="flex flex-wrap gap-2">
        {canConfirm ? <Button loading={confirmMutation.isPending} onClick={() => confirmMutation.mutate()}><CheckCircle2 className="h-4 w-4" /> Confirm booking</Button> : null}
        {canEdit ? <Button variant="secondary" onClick={() => setAction("edit")}><Pencil className="h-4 w-4" /> Edit / reassign</Button> : null}
        {canReschedule ? <Button variant="secondary" onClick={() => setAction("reschedule")}><CalendarClock className="h-4 w-4" /> Reschedule</Button> : null}
        {canComplete ? <Button variant="secondary" onClick={() => setAction("complete")}><CheckCircle2 className="h-4 w-4" /> Mark completed</Button> : null}
        {canComplete ? <Button variant="secondary" onClick={() => setAction("no_show")}><UserX className="h-4 w-4" /> No-show</Button> : null}
        {canCancel ? (
          <Button variant="danger" onClick={() => setAction("cancel")}>
            <XCircle className="h-4 w-4" /> {staff ? "Cancel booking" : "Request cancellation"}
          </Button>
        ) : null}
        <Button variant="ghost" onClick={onClose}>Close</Button>
      </div>
      {!staff && active ? (
        <p className="text-xs text-slate-500">
          {isLearner ? "You can request cancellation; the office confirms it and any lesson-balance effect."
            : "You can complete, mark no-show, or request cancellation for your assigned lessons."}
        </p>
      ) : null}

      <div>
        <h3 className="mb-2 font-semibold text-slate-900">History</h3>
        {history.isLoading ? <Skeleton className="h-20 w-full" />
          : history.isError ? <ErrorState message={getApiError(history.error).detail} onRetry={() => history.refetch()} />
          : (history.data ?? []).length === 0 ? <EmptyState title="No history yet" />
          : <HistoryTimeline history={(history.data ?? []).map((h) => ({ ...h, id: String(h.id) }))} />}
      </div>

      <Dialog open={action === "cancel"} title={staff ? "Cancel booking" : "Request cancellation"} onClose={() => setAction(null)}>
        <ReasonForm label={staff ? "Cancellation reason" : "Reason for cancellation request"}
          submitLabel={staff ? "Cancel booking" : "Send request"} danger
          onCancel={() => setAction(null)}
          onSubmit={async (reason) => {
            try { await bookingService.cancel(bookingId, reason); finish(staff ? "Booking cancelled." : "Cancellation requested."); }
            catch (e) { fail(e); throw e; }
          }} />
        {actionError && action === "cancel" ? <div className="mt-3"><FormError message={actionError} /></div> : null}
      </Dialog>
      <Dialog open={action === "complete" || action === "no_show"}
        title={action === "complete" ? "Mark lesson completed" : "Mark learner no-show"} onClose={() => setAction(null)}>
        <ReasonForm label="Note (optional)" submitLabel={action === "complete" ? "Mark completed" : "Mark no-show"} optional
          onCancel={() => setAction(null)}
          onSubmit={async (reason) => {
            try {
              if (action === "complete") await bookingService.complete(bookingId, reason || undefined);
              else await bookingService.noShow(bookingId, reason || undefined);
              finish(action === "complete" ? "Lesson marked completed." : "Marked as no-show.");
            } catch (e) { fail(e); throw e; }
          }} />
        {actionError && (action === "complete" || action === "no_show") ? <div className="mt-3"><FormError message={actionError} /></div> : null}
      </Dialog>
      <Dialog open={action === "reschedule"} title="Reschedule booking" onClose={() => setAction(null)} wide>
        <RescheduleForm booking={booking} onCancel={() => setAction(null)}
          onDone={() => finish("Booking rescheduled.")} onError={fail} />
        {actionError && action === "reschedule" ? <div className="mt-3"><FormError message={actionError} /></div> : null}
      </Dialog>
      <Dialog open={action === "edit"} title="Edit booking" onClose={() => setAction(null)} wide>
        <EditBookingForm booking={booking}
          instructorOptions={instructors.data?.items ?? []} vehicleOptions={vehicles.data?.items ?? []}
          onCancel={() => setAction(null)} onDone={() => finish("Booking updated.")} onError={fail} />
        {actionError && action === "edit" ? <div className="mt-3"><FormError message={actionError} /></div> : null}
      </Dialog>
    </div>
  );
}

function ReasonForm({ label, submitLabel, danger, optional, onCancel, onSubmit }: {
  label: string; submitLabel: string; danger?: boolean; optional?: boolean;
  onCancel: () => void; onSubmit: (reason: string) => Promise<void>;
}) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<ReasonValues>({
    resolver: optional ? undefined : zodResolver(reasonSchema), defaultValues: { reason: "" },
  });
  return (
    <form noValidate className="space-y-4" onSubmit={handleSubmit(async (v) => { try { await onSubmit(v.reason.trim()); } catch { /* error shown by parent */ } })}>
      <FormField label={label} htmlFor="booking_reason" required={!optional} error={errors.reason?.message}>
        <Textarea id="booking_reason" rows={3} {...register("reason")} />
      </FormField>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Back</Button>
        <Button type="submit" variant={danger ? "danger" : "primary"} loading={isSubmitting}>{submitLabel}</Button>
      </div>
    </form>
  );
}

function RescheduleForm({ booking, onCancel, onDone, onError }: {
  booking: Booking; onCancel: () => void; onDone: () => void; onError: (e: unknown) => void;
}) {
  const [checking, setChecking] = useState(false);
  const [availNote, setAvailNote] = useState<string | null>(null);
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<RescheduleValues>({
    resolver: zodResolver(rescheduleSchema),
    defaultValues: { start_local: isoToKolkataLocal(booking.start_datetime), instructor_id: "", vehicle_id: "", reason: "" },
  });
  const startLocal = watch("start_local");
  const checkAvailability = async () => {
    setChecking(true); setAvailNote(null);
    try {
      const data = await availabilityService.check({
        start_datetime: kolkataLocalToISO(startLocal), learner_id: booking.learner_id,
        enrollment_id: booking.enrollment_id ?? undefined, course_id: booking.course_id,
      });
      const ins = data.instructors.find((i) => i.instructor.id === booking.instructor_id);
      const veh = data.vehicles.find((v) => v.vehicle.id === booking.vehicle_id);
      const parts: string[] = [];
      parts.push(ins ? (ins.available ? `${booking.instructor_name} available` : `${booking.instructor_name} unavailable: ${ins.reasons.join("; ")}`) : "Instructor not in availability result");
      parts.push(veh ? (veh.available ? `${booking.vehicle_registration_number} available` : `${booking.vehicle_registration_number} unavailable: ${veh.reasons.join("; ")}`) : "Vehicle not in availability result");
      if (data.preference_warning) parts.push(data.preference_warning);
      setAvailNote(parts.join(" · "));
    } catch (e) { setAvailNote(getApiError(e).detail); }
    finally { setChecking(false); }
  };
  return (
    <form noValidate className="space-y-4" onSubmit={handleSubmit(async (v) => {
      try {
        await bookingService.reschedule(booking.id, {
          new_start_datetime: kolkataLocalToISO(v.start_local),
          instructor_id: v.instructor_id || undefined,
          vehicle_id: v.vehicle_id || undefined,
          reason: v.reason?.trim() || undefined,
        });
        onDone();
      } catch (e) { onError(e); }
    })}>
      <p className="text-sm text-slate-600">Current: {formatBookingRange(booking)}</p>
      <FormField label="New date and time (Asia/Kolkata)" htmlFor="reschedule_start" required error={errors.start_local?.message}>
        <Input id="reschedule_start" type="datetime-local" {...register("start_local")} />
      </FormField>
      <div className="flex items-center gap-3">
        <Button type="button" variant="secondary" loading={checking} onClick={checkAvailability}>
          <RefreshCw className="h-4 w-4" /> Check availability
        </Button>
        {availNote ? <p role="status" className="text-sm text-slate-600">{availNote}</p> : null}
      </div>
      <FormField label="Reason" htmlFor="reschedule_reason" error={errors.reason?.message}>
        <Textarea id="reschedule_reason" rows={2} {...register("reason")} placeholder="Why is this lesson moving?" />
      </FormField>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Back</Button>
        <Button type="submit" loading={isSubmitting}>Reschedule booking</Button>
      </div>
    </form>
  );
}

function EditBookingForm({ booking, instructorOptions, vehicleOptions, onCancel, onDone, onError }: {
  booking: Booking;
  instructorOptions: Array<{ id: string; full_name: string; is_active: boolean }>;
  vehicleOptions: Array<{ id: string; registration_number: string; vehicle_type: string; status: string }>;
  onCancel: () => void; onDone: () => void; onError: (e: unknown) => void;
}) {
  const [instructorId, setInstructorId] = useState(booking.instructor_id);
  const [vehicleId, setVehicleId] = useState(booking.vehicle_id);
  const [pickup, setPickup] = useState(booking.pickup_location ?? "");
  const [instructions, setInstructions] = useState(booking.special_instructions ?? "");
  const [status, setStatus] = useState<"scheduled" | "confirmed">(booking.status === "confirmed" ? "confirmed" : "scheduled");
  const [paymentRef, setPaymentRef] = useState(booking.payment_reference ?? "");
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      await bookingService.update(booking.id, {
        instructor_id: instructorId, vehicle_id: vehicleId,
        pickup_location: pickup.trim() || null, special_instructions: instructions.trim() || null,
        status, payment_reference: paymentRef.trim() || null,
      });
      onDone();
    } catch (err) { onError(err); }
    finally { setSaving(false); }
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Instructor" htmlFor="edit_instructor">
          <Select id="edit_instructor" value={instructorId} onChange={(e) => setInstructorId(e.target.value)}>
            {instructorOptions.length === 0 ? <option value={booking.instructor_id}>{booking.instructor_name}</option> : null}
            {instructorOptions.map((i) => <option key={i.id} value={i.id}>{i.full_name}{i.is_active ? "" : " (inactive)"}</option>)}
          </Select>
        </FormField>
        <FormField label="Vehicle" htmlFor="edit_vehicle">
          <Select id="edit_vehicle" value={vehicleId} onChange={(e) => setVehicleId(e.target.value)}>
            {vehicleOptions.length === 0 ? <option value={booking.vehicle_id}>{booking.vehicle_registration_number}</option> : null}
            {vehicleOptions.map((v) => <option key={v.id} value={v.id}>{v.registration_number} · {labelize(v.vehicle_type)} · {labelize(v.status)}</option>)}
          </Select>
        </FormField>
        <FormField label="Status" htmlFor="edit_status">
          <Select id="edit_status" value={status} onChange={(e) => setStatus(e.target.value as "scheduled" | "confirmed")}>
            <option value="scheduled">Scheduled</option><option value="confirmed">Confirmed</option>
          </Select>
        </FormField>
        <FormField label="Pickup location" htmlFor="edit_pickup">
          <Input id="edit_pickup" value={pickup} onChange={(e) => setPickup(e.target.value)} />
        </FormField>
      </div>
      <FormField label="Special instructions" htmlFor="edit_instructions">
        <Textarea id="edit_instructions" rows={2} value={instructions} onChange={(e) => setInstructions(e.target.value)} />
      </FormField>
      <FormField label="Payment reference" htmlFor="edit_payment_ref">
        <Input id="edit_payment_ref" value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} />
      </FormField>
      <p className="text-xs text-slate-500">Reassigning checks instructor/vehicle conflicts on the server; a conflict is shown here without saving.</p>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Back</Button>
        <Button type="submit" loading={saving}>Save changes</Button>
      </div>
    </form>
  );
}
