"use client";
import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Check, Link2, ShieldCheck, UserPlus, X } from "lucide-react";
import { learnerService, userService } from "@/services";
import { guardianService } from "@/services/training";
import { toast } from "@/stores/toast";
import { formatDate, getApiError } from "@/utils/format";
import {
  Button, Card, EmptyState, Input, PageHeader, Select, StatusPill,
} from "@/components/ui/primitives";
import { FormError, FormField } from "@/components/forms/fields";
import { FilterSelect, Pagination } from "@/components/tables/data-table";
import {
  QueryPlaceholder, SectionCard, useInvalidateTraining, useTrainingRole,
} from "@/features/training/shared";
import type { User } from "@/types";

function CreateGuardianAccount({ onCreated }: { onCreated: (guardianUserId: string) => void }) {
  const invalidate = useInvalidateTraining();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) { setError("Guardian name is required."); return; }
    if (!email.trim()) { setError("Guardian email is required."); return; }
    if (password.length < 8) { setError("Set a temporary password of at least 8 characters."); return; }
    setSaving(true); setError(null);
    try {
      const account = await guardianService.createAccount({
        email: email.trim(), full_name: fullName.trim(), password,
      });
      toast.success(`Guardian account created for ${account.full_name}. Share the temporary password with them securely.`);
      setFullName(""); setEmail(""); setPassword("");
      invalidate(); onCreated(account.id);
    } catch (err) { setError(getApiError(err).detail); } finally { setSaving(false); }
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {error ? <FormError message={error} /> : null}
      <FormField label="Guardian full name" htmlFor="guardian-name" required>
        <Input id="guardian-name" value={fullName} onChange={(e) => setFullName(e.target.value)}
          placeholder="e.g. Priya Menon" autoComplete="off" />
      </FormField>
      <FormField label="Guardian email" htmlFor="guardian-email" required>
        <Input id="guardian-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)}
          placeholder="guardian@example.com" autoComplete="off" />
      </FormField>
      <FormField label="Temporary password" htmlFor="guardian-password" required
        hint="Share this with the guardian securely; they sign in with their email and this password.">
        <Input id="guardian-password" type="password" value={password}
          onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
      </FormField>
      <Button type="submit" loading={saving}><UserPlus className="h-4 w-4" /> Create guardian account</Button>
    </form>
  );
}

function LinkGuardianForm({ presetGuardianId }: { presetGuardianId: string }) {
  const invalidate = useInvalidateTraining();
  const [learnerId, setLearnerId] = useState("");
  const [guardianUserId, setGuardianUserId] = useState("");
  const [relationship, setRelationship] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const learners = useQuery({
    queryKey: ["learner-options", "guardians"],
    queryFn: () => learnerService.list({ page: 1, page_size: 100 }),
  });
  const users = useQuery({ queryKey: ["users", "guardians"], queryFn: () => userService.list() });
  const guardianUsers: User[] = (Array.isArray(users.data) ? users.data : users.data?.items ?? [])
    .filter((u) => u.role === "guardian");
  const effectiveGuardianId = guardianUserId || presetGuardianId;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!learnerId) { setError("Select a learner."); return; }
    if (!effectiveGuardianId) { setError("Select a guardian account (create one first if needed)."); return; }
    setSaving(true); setError(null);
    try {
      await guardianService.createAccessRequest({
        learner_id: learnerId, guardian_user_id: effectiveGuardianId,
        relationship: relationship.trim() || undefined,
      });
      toast.success("Guardian link requested. Approve it below to grant access.");
      setLearnerId(""); setRelationship("");
      invalidate();
    } catch (err) { setError(getApiError(err).detail); } finally { setSaving(false); }
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {error ? <FormError message={error} /> : null}
      <FormField label="Learner" htmlFor="link-learner" required>
        <Select id="link-learner" value={learnerId} onChange={(e) => setLearnerId(e.target.value)}>
          <option value="">{learners.isLoading ? "Loading learners…" : "Select learner"}</option>
          {(learners.data?.items ?? []).map((learner) => (
            <option key={learner.id} value={learner.id}>{learner.full_name} ({learner.learner_code})</option>
          ))}
        </Select>
      </FormField>
      <FormField label="Guardian account" htmlFor="link-guardian" required>
        <Select id="link-guardian" value={effectiveGuardianId}
          onChange={(e) => setGuardianUserId(e.target.value)}>
          <option value="">{users.isLoading ? "Loading guardians…" : "Select guardian"}</option>
          {guardianUsers.map((guardian) => (
            <option key={guardian.id} value={guardian.id}>{guardian.full_name} ({guardian.email})</option>
          ))}
          {presetGuardianId && !guardianUsers.some((g) => g.id === presetGuardianId) ? (
            <option value={presetGuardianId}>Newly created guardian account</option>
          ) : null}
        </Select>
      </FormField>
      <FormField label="Relationship" htmlFor="link-relationship">
        <Input id="link-relationship" value={relationship} onChange={(e) => setRelationship(e.target.value)}
          placeholder="e.g. Mother, Father, Spouse" />
      </FormField>
      <Button type="submit" loading={saving}><Link2 className="h-4 w-4" /> Request guardian link</Button>
    </form>
  );
}

function AccessRequests() {
  const invalidate = useInvalidateTraining();
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["guardian-access", status, page],
    queryFn: () => guardianService.accessRequests({
      status: status || undefined, page, page_size: 20,
    }),
  });
  const act = async (id: string, action: "approve" | "revoke") => {
    setBusyId(id); setError(null);
    try {
      if (action === "approve") await guardianService.approve(id);
      else await guardianService.revoke(id);
      toast.success(action === "approve" ? "Guardian access approved." : "Guardian access revoked.");
      invalidate();
    } catch (err) { setError(getApiError(err).detail); } finally { setBusyId(null); }
  };
  return (
    <SectionCard title="Guardian access requests"
      action={
        <FilterSelect label="Filter by access status" value={status}
          onChange={(v) => { setStatus(v); setPage(1); }}
          options={[
            { value: "", label: "All statuses" },
            { value: "pending", label: "Pending" },
            { value: "approved", label: "Approved" },
            { value: "revoked", label: "Revoked" },
          ]} />
      }>
      {error ? <div className="mb-3"><FormError message={error} /></div> : null}
      {query.isLoading || query.isError ? (
        <QueryPlaceholder isLoading={query.isLoading} isError={query.isError}
          error={query.error} onRetry={() => query.refetch()} />
      ) : (query.data?.items ?? []).length === 0 ? (
        <EmptyState title="No guardian access requests" message="Requests to link a guardian to a learner will appear here." />
      ) : (
        <>
          <ul className="divide-y divide-slate-100">
            {(query.data?.items ?? []).map((request) => (
              <li key={request.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-900">
                    {request.guardian_name ?? "Guardian"}
                    {request.guardian_email ? <span className="font-normal text-slate-500"> ({request.guardian_email})</span> : null}
                  </p>
                  <p className="text-xs text-slate-500">
                    Learner:{" "}
                    <Link href={`/training/learners/${request.learner_id}`} className="text-amber-700 hover:underline">
                      {request.learner_name ?? request.learner_code ?? request.learner_id}
                    </Link>
                    {request.learner_code && request.learner_name ? ` (${request.learner_code})` : ""}
                    {request.relationship ? ` · ${request.relationship}` : ""}
                    {request.created_at ? ` · requested ${formatDate(request.created_at)}` : ""}
                  </p>
                </div>
                <StatusPill status={request.access_status} />
                {request.access_status !== "approved" ? (
                  <Button loading={busyId === request.id} onClick={() => void act(request.id, "approve")}
                    aria-label={`Approve guardian access for ${request.guardian_name ?? "guardian"}`}>
                    <Check className="h-4 w-4" /> Approve
                  </Button>
                ) : null}
                {request.access_status !== "revoked" ? (
                  <Button variant="danger" loading={busyId === request.id}
                    onClick={() => void act(request.id, "revoke")}
                    aria-label={`Revoke guardian access for ${request.guardian_name ?? "guardian"}`}>
                    <X className="h-4 w-4" /> Revoke
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
          {query.data ? (
            <Pagination page={query.data.page} pageSize={query.data.page_size}
              total={query.data.total} onPageChange={setPage} />
          ) : null}
        </>
      )}
    </SectionCard>
  );
}

function GuardianView() {
  const invalidate = useInvalidateTraining();
  const links = useQuery({ queryKey: ["guardian-learners"], queryFn: () => guardianService.learners() });
  const [learnerId, setLearnerId] = useState("");
  const [relationship, setRelationship] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const request = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!learnerId.trim()) { setError("Enter the learner ID given to you by the school office."); return; }
    setSaving(true); setError(null);
    try {
      await guardianService.createAccessRequest({
        learner_id: learnerId.trim(), relationship: relationship.trim() || undefined,
      });
      toast.success("Access requested. The school office will review and approve it.");
      setLearnerId(""); setRelationship("");
      invalidate();
    } catch (err) { setError(getApiError(err).detail); } finally { setSaving(false); }
  };
  return (
    <div className="space-y-6">
      <SectionCard title="My linked learners">
        {links.isLoading || links.isError ? (
          <QueryPlaceholder isLoading={links.isLoading} isError={links.isError}
            error={links.error} onRetry={() => links.refetch()} />
        ) : (links.data ?? []).length === 0 ? (
          <EmptyState title="No linked learners yet"
            message="Once the school approves your access, your linked learners and their training progress will appear here." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {(links.data ?? []).map((link) => (
              <li key={link.learner_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-900">{link.full_name}</p>
                  <p className="text-xs text-slate-500">
                    {link.learner_code}{link.relationship ? ` · ${link.relationship}` : ""}
                    {link.approved_at ? ` · approved ${formatDate(link.approved_at)}` : ""}
                  </p>
                </div>
                <Link href={`/training/learners/${link.learner_id}`}>
                  <Button variant="secondary">View progress</Button>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
      <SectionCard title="Request access to a learner"
        subtitle="Ask the school office for the learner ID, then request access. Staff must approve before you can view progress.">
        <form onSubmit={request} noValidate className="space-y-4">
          {error ? <FormError message={error} /> : null}
          <FormField label="Learner ID" htmlFor="request-learner-id" required>
            <Input id="request-learner-id" value={learnerId} onChange={(e) => setLearnerId(e.target.value)} />
          </FormField>
          <FormField label="Relationship" htmlFor="request-relationship">
            <Input id="request-relationship" value={relationship}
              onChange={(e) => setRelationship(e.target.value)} placeholder="e.g. Mother, Father, Spouse" />
          </FormField>
          <Button type="submit" loading={saving}><ShieldCheck className="h-4 w-4" /> Request access</Button>
        </form>
      </SectionCard>
    </div>
  );
}

export default function GuardiansPage() {
  const { isStaff, isGuardian } = useTrainingRole();
  const [createdGuardianId, setCreatedGuardianId] = useState("");
  return (
    <div>
      <PageHeader title="Guardians"
        subtitle="Guardian accounts can view a linked learner's training progress, lesson reports and practice results. They cannot make changes." />
      {isStaff ? (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <SectionCard title="Create guardian account">
              <CreateGuardianAccount onCreated={setCreatedGuardianId} />
            </SectionCard>
            <SectionCard title="Link guardian to learner"
              subtitle="Creates a pending link — approve it below to grant access.">
              <LinkGuardianForm presetGuardianId={createdGuardianId} />
            </SectionCard>
          </div>
          <AccessRequests />
        </div>
      ) : null}
      {isGuardian ? <GuardianView /> : null}
      {!isStaff && !isGuardian ? (
        <Card>
          <EmptyState title="Guardians"
            message="Guardian access is managed by office staff. Guardians sign in to view their linked learners." />
        </Card>
      ) : null}
    </div>
  );
}
