
"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2, FileSignature, FileText, RefreshCw } from "lucide-react";
import { enrollmentService } from "@/services";
import { useAuthStore, isAdminRole } from "@/stores/auth";
import { formatDate, formatDateTime, formatPaise, formatPhone, getApiError, labelize, rupeesToPaise } from "@/utils/format";
import type { EnrollmentDetail, EnrollmentForm } from "@/types";
import { toast } from "@/stores/toast";
import { Button, Card, DetailRow, ErrorState, Input, PageHeader, Select, Skeleton, StatusPill } from "@/components/ui/primitives";
import { CheckboxField, FormError, FormField } from "@/components/forms/fields";
import { SignatureCanvas, type SignatureCanvasHandle } from "@/features/enrollment/signature-canvas";

function snapshotSection(snapshot: Record<string, unknown>, keys: string[]): Record<string, unknown> | null {
  for (const key of keys) {
    const value = snapshot[key];
    if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  }
  return null;
}
function snapshotText(snapshot: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) { const v = snapshot[key]; if (typeof v === "string" && v.trim()) return v; }
  return null;
}
function SnapshotRows({ data }: { data: Record<string, unknown> }) {
  const entries = Object.entries(data).filter(([, v]) => v !== null && v !== undefined && v !== "" && typeof v !== "object");
  if (entries.length === 0) return null;
  return (
    <dl className="divide-y divide-slate-100">
      {entries.map(([key, value]) => (
        <DetailRow key={key} label={labelize(key)}
          value={key.endsWith("_paise") && typeof value === "number" ? formatPaise(value)
            : typeof value === "boolean" ? (value ? "Yes" : "No") : String(value)} />
      ))}
    </dl>
  );
}

function EnrollmentFormView({ enrollment, form }: { enrollment: EnrollmentDetail; form: EnrollmentForm }) {
  const snapshot = form.snapshot ?? {};
  const learnerSnap = snapshotSection(snapshot, ["learner", "learner_info", "personal_info"]);
  const courseSnap = snapshotSection(snapshot, ["course", "course_details"]);
  // Backend snapshot shape (form_service._build_snapshot): fee breakdown
  // lives under "enrollment" (course_price_paise/discount_paise/final_fee_paise).
  const feeSnap = snapshotSection(snapshot, ["enrollment", "fee", "fee_breakdown", "fees"]);
  const terms = snapshotText(snapshot, ["terms", "terms_text", "terms_and_conditions"]);
  return (
    <div className="space-y-5">
      <div>
        <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-slate-500">Learner information</h3>
        {learnerSnap ? <SnapshotRows data={learnerSnap} /> : (
          <dl className="divide-y divide-slate-100">
            <DetailRow label="Name" value={enrollment.learner?.full_name} />
            <DetailRow label="Learner ID" value={enrollment.learner?.learner_code} />
            <DetailRow label="Phone" value={formatPhone(enrollment.learner?.phone_number)} />
          </dl>
        )}
      </div>
      <div>
        <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-slate-500">Course</h3>
        {courseSnap ? <SnapshotRows data={courseSnap} /> : (
          <dl className="divide-y divide-slate-100"><DetailRow label="Course" value={enrollment.course?.name} /></dl>
        )}
      </div>
      <div>
        <h3 className="mb-1 text-sm font-semibold uppercase tracking-wide text-slate-500">Agreed fee</h3>
        {feeSnap ? <SnapshotRows data={feeSnap} /> : (
          <dl className="divide-y divide-slate-100">
            <DetailRow label="Course price" value={formatPaise(enrollment.course_price_paise)} />
            <DetailRow label="Discount" value={formatPaise(enrollment.discount_paise)} />
            <DetailRow label="Final fee" value={formatPaise(enrollment.final_fee_paise)} />
          </dl>
        )}
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
          Terms and conditions <span className="normal-case text-slate-400">(version {form.terms_version}, form v{form.version})</span>
        </h3>
        <div className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-4 text-sm leading-relaxed text-slate-700">
          {terms ?? "Terms text is included in the generated form snapshot."}
        </div>
      </div>
    </div>
  );
}

export default function EnrollmentDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const user = useAuthStore((s) => s.user);
  const canManage = isAdminRole(user?.role);
  const queryClient = useQueryClient();
  const signatureRef = useRef<SignatureCanvasHandle>(null);
  const [hasDrawing, setHasDrawing] = useState(false);
  const [consent, setConsent] = useState(false);
  const [signerName, setSignerName] = useState("");
  const [signError, setSignError] = useState<string | null>(null);
  const [discountRupees, setDiscountRupees] = useState<string | null>(null);

  const query = useQuery({ queryKey: ["enrollment", id], queryFn: () => enrollmentService.get(id) });
  const formQuery = useQuery({
    queryKey: ["enrollment-form", id], queryFn: () => enrollmentService.getForm(id),
    retry: false, enabled: Boolean(query.data?.form),
  });
  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["enrollment", id] });
    queryClient.invalidateQueries({ queryKey: ["enrollment-form", id] });
    queryClient.invalidateQueries({ queryKey: ["enrollments"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard-stats"] });
  };
  const updateMutation = useMutation({
    mutationFn: (body: Record<string, unknown>) => enrollmentService.update(id, body),
    onSuccess: () => { toast.success("Enrollment updated."); invalidate(); },
    onError: (e) => toast.error(getApiError(e).detail),
  });
  const generateMutation = useMutation({
    mutationFn: () => enrollmentService.generateForm(id),
    onSuccess: () => { toast.success("Enrollment form generated."); invalidate(); },
    onError: (e) => toast.error(getApiError(e).detail),
  });
  const signMutation = useMutation({
    mutationFn: () => enrollmentService.sign(id, {
      signature_data_url: signatureRef.current?.toDataURL() ?? undefined,
      consent, signer_name: signerName.trim(),
    }),
    onSuccess: () => { toast.success("Enrollment form signed."); setSignError(null); invalidate(); },
    onError: (e) => setSignError(getApiError(e).detail),
  });

  if (query.isLoading) return <div className="space-y-4" role="status" aria-label="Loading enrollment"><Skeleton className="h-9 w-64" /><Skeleton className="h-64 w-full" /></div>;
  if (query.isError || !query.data) return <Card><ErrorState message={getApiError(query.error).detail} onRetry={() => query.refetch()} /></Card>;
  const en = query.data;
  const signature = formQuery.data?.signature ?? en.signature;
  const signed = Boolean(signature) || en.terms_accepted;
  const discountValue = discountRupees ?? String(en.discount_paise / 100);

  const submitSign = () => {
    setSignError(null);
    if (!signerName.trim()) { setSignError("Enter the signer's full name."); return; }
    if (!consent) { setSignError("Please tick the consent checkbox to accept the terms."); return; }
    if (!hasDrawing && !signatureRef.current?.toDataURL()) {
      // Consent-only signing is allowed by the API; drawing is optional.
    }
    signMutation.mutate();
  };

  return (
    <div>
      <Link href="/enrollments" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800"><ArrowLeft className="h-4 w-4" /> Back to enrollments</Link>
      <PageHeader title={`Enrollment ${en.enrollment_code}`}
        subtitle={`${en.course?.name ?? "Course"} · Enrolled ${formatDate(en.enrollment_date ?? en.created_at)}`} />
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="h-fit p-5">
          <h2 className="mb-3 font-semibold text-slate-900">Enrollment details</h2>
          <div className="mb-3 flex flex-wrap gap-2"><StatusPill status={en.status} /><StatusPill status={en.payment_status} /></div>
          <dl className="divide-y divide-slate-100">
            <DetailRow label="Learner" value={en.learner ? (
              <Link href={`/learners/${en.learner.id}`} className="font-medium text-amber-700 hover:underline">
                {en.learner.full_name} ({en.learner.learner_code})</Link>) : null} />
            <DetailRow label="Course" value={en.course?.name} />
            <DetailRow label="Course price" value={formatPaise(en.course_price_paise)} />
            <DetailRow label="Discount" value={formatPaise(en.discount_paise)} />
            <DetailRow label="Final fee" value={<strong>{formatPaise(en.final_fee_paise)}</strong>} />
            <DetailRow label="Terms accepted" value={en.terms_accepted ? "Yes" : "No"} />
          </dl>
          {canManage ? (
            <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
              <FormField label="Enrollment status" htmlFor="enrollment_status">
                <Select id="enrollment_status" value={en.status} disabled={updateMutation.isPending}
                  onChange={(e) => updateMutation.mutate({ status: e.target.value })}>
                  {["draft","pending_documents","pending_signature","confirmed","cancelled"].map((s) => <option key={s} value={s}>{labelize(s)}</option>)}
                </Select>
              </FormField>
              <FormField label="Payment status" htmlFor="payment_status">
                <Select id="payment_status" value={en.payment_status} disabled={updateMutation.isPending}
                  onChange={(e) => updateMutation.mutate({ payment_status: e.target.value })}>
                  {["unpaid","partially_paid","paid"].map((s) => <option key={s} value={s}>{labelize(s)}</option>)}
                </Select>
              </FormField>
              <FormField label="Discount (₹)" htmlFor="discount_rupees">
                <div className="flex gap-2">
                  <Input id="discount_rupees" type="number" min="0" value={discountValue} onChange={(e) => setDiscountRupees(e.target.value)} />
                  <Button variant="secondary" loading={updateMutation.isPending}
                    onClick={() => updateMutation.mutate({ discount_paise: rupeesToPaise(Number(discountValue) || 0) })}>Apply</Button>
                </div>
              </FormField>
            </div>
          ) : null}
        </Card>
        <Card className="p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 font-semibold text-slate-900"><FileText className="h-5 w-5 text-slate-400" /> Digital enrollment form</h2>
            {canManage && !signed ? (
              <Button variant="secondary" loading={generateMutation.isPending} onClick={() => generateMutation.mutate()}>
                {en.form ? <><RefreshCw className="h-4 w-4" /> Regenerate form</> : <><FileSignature className="h-4 w-4" /> Generate form</>}
              </Button>
            ) : null}
          </div>
          {!en.form ? (
            <div className="rounded-lg bg-slate-50 p-6 text-center text-sm text-slate-500">
              <p>No enrollment form has been generated yet.</p>
              {canManage ? <Button className="mt-3" loading={generateMutation.isPending} onClick={() => generateMutation.mutate()}>Generate enrollment form</Button>
                : <p className="mt-2">Please ask office staff to generate your form.</p>}
            </div>
          ) : formQuery.isLoading ? (
            <div className="space-y-3" role="status" aria-label="Loading form"><Skeleton className="h-6 w-48" /><Skeleton className="h-40 w-full" /></div>
          ) : formQuery.isError || !formQuery.data ? (
            <ErrorState message={getApiError(formQuery.error).detail} onRetry={() => formQuery.refetch()} />
          ) : (
            <>
              <EnrollmentFormView enrollment={en} form={formQuery.data} />
              <div className="mt-6 border-t border-slate-100 pt-5">
                {signed && signature ? (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900" role="status">
                    <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5" /> Form signed</p>
                    <p className="mt-1">Signed by {signature.signer_name} on {formatDateTime(signature.signed_at)}
                      {" "}(document version {String(signature.document_version)}
                      {signature.has_signature_image ? ", signature image captured" : ", electronic consent recorded"}).
                      The signed version is retained as accepted.</p>
                  </div>
                ) : signed ? (
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900" role="status">
                    <p className="flex items-center gap-2 font-semibold"><CheckCircle2 className="h-5 w-5" /> Terms accepted</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <h3 className="font-semibold text-slate-900">Sign the enrollment form</h3>
                    <p className="text-sm text-slate-500">Review the details above. Draw your signature, or give explicit electronic consent below. Corrections to learner details should be made by office staff before signing.</p>
                    {signError ? <FormError message={signError} /> : null}
                    <SignatureCanvas ref={signatureRef} onChange={setHasDrawing} />
                    <FormField label="Signer full name" htmlFor="signer_name" required>
                      <Input id="signer_name" value={signerName} onChange={(e) => setSignerName(e.target.value)} placeholder="Full name of the person signing" />
                    </FormField>
                    <CheckboxField label="I have reviewed the enrollment details and I accept the terms and conditions above."
                      htmlFor="consent" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                    <Button loading={signMutation.isPending} onClick={submitSign}><FileSignature className="h-4 w-4" /> Sign enrollment form</Button>
                  </div>
                )}
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
